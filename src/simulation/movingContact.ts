import type {VehicleProp,VehiclePropContacts} from './vehiclePropContacts';
import {twoBodyCollision,VEHICLE_ELASTICITY,vehicleHitsObject} from './nativeObjectDamage';
import type RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import type {Vec3} from '../core/math';
import type {NativeCollisionSource} from './nativeCollision';
import {MOVING_COMPONENT_SURFACE} from './nativeMovingComponent';

/** AddMovingCollisionSpeed crosses the angular velocity with the arm
 * from the hinge. Only the Packer uses PACKER_COL_PIVOT (0,0,2) instead
 * of its draw frame here. Convert the native frame to renderer axes once. */
export function componentVelocityAt(model:number,speed:number,pivot:readonly number[],position:Vec3,rotation:RAPIER.Rotation){
 const q=new Quaternion(rotation.x,rotation.y,rotation.z,rotation.w);
 if(model===530){
  const lift=new Vector3(0,speed,0).applyQuaternion(q);
  return (_point:Vec3)=>lift;
 }
 const hinge=(model===443?new Vector3(0,2,0):new Vector3(pivot[0],pivot[2],-pivot[1])).applyQuaternion(q).add(position);
 const axis=new Vector3(speed,0,0).applyQuaternion(q);
 return (point:Vec3)=>axis.clone().cross(new Vector3().subVectors(point,hinge));
}

export interface MovingContactFrame {
 sources:ReadonlyMap<number,NativeCollisionSource>;
 velocityAt:(point:Vec3)=>Vec3;
}
interface Contact {
 collider:RAPIER.Collider;other:RAPIER.Collider;point:Vec3;normal:Vec3;extra?:Vec3;intensity:number;
}
const zero={x:0,y:0,z:0};
const perFrame=(a:Vec3,b=zero)=>({x:(a.x+b.x)/50,y:(a.y+b.y)/50,z:(a.z+b.z)/50});
const offset=(p:Vec3,c:Vec3)=>({x:p.x-c.x,y:p.y-c.y,z:p.z-c.z});

/** The strongest incoming hit sets the damage record. Independently, a
 * replaced mesh needs one extra impulse for the surface motion missing
 * from Rapier. Never apply one impulse per triangle or contact point. */
export function movingPropContact(o:VehiclePropContacts,frame:MovingContactFrame,pairs:NonNullable<VehiclePropContacts['pairs']>,
 owner:RAPIER.RigidBody,prop:VehicleProp,pre:Vec3,preTurn:Vec3){
 const body=o.body,com=body.worldCom(),center=owner.worldCom(),dynamic=owner.isDynamic();
 const car={mass:o.mass,turnMass:o.turnMass,elasticity:VEHICLE_ELASTICITY,turnSpeed:perFrame(preTurn)};
 const object={mass:prop.mass,turnMass:prop.turnMass,elasticity:prop.elasticity,
  moveSpeed:perFrame(prop.motion?.move??owner.linvel()),turnSpeed:perFrame(prop.motion?.turn??owner.angvel())};
 let best:Contact|undefined,push:{point:Vec3;normal:Vec3;intensity:number}|undefined,touched=false;
 for(const [collider,other] of pairs){
  if((other as {removed?:boolean}).removed||other.handle===o.playerColliderHandle||other.isSensor()||other.parent()?.handle!==owner.handle)continue;
  if(!solveContactPair(collider,other))continue;
  o.world.contactPair(collider,other,(manifold,flipped)=>{
   const moving=!!poweredSurface(frame,collider,manifold,flipped);
   if(!moving&&(o.componentOnly||!manifold.numSolverContacts()))return;
   const n=manifold.normal(),normal=new Vector3(n.x,n.y,n.z).multiplyScalar(flipped?1:-1);
   const r=collider.rotation(),q=new Quaternion(r.x,r.y,r.z,r.w),at=collider.translation();
   for(let i=0;i<manifold.numContacts();i++){
    if(manifold.contactDist(i)>.02)continue;
    const local=flipped?manifold.localContactPoint2(i):manifold.localContactPoint1(i);
    if(!local)continue;
    touched||=moving;
    const point=new Vector3(local.x,local.y,local.z).applyQuaternion(q).add(at);
    const extra=moving?frame.velocityAt(point):undefined;
    const vehicle={...car,offset:offset(point,com),moveSpeed:perFrame(pre,extra)};
    const entity={...object,offset:offset(point,center)};
    let intensity=0;
    if(dynamic){
     intensity=twoBodyCollision(vehicle,entity,normal)?.intensityA??0;
     // Placed debris may have no incoming sample. Retain a stronger
     // ordinary impact from the solver if the component is advancing.
     if(!prop.motion&&(!extra||normal.dot(extra)<=0))intensity=Math.max(intensity,manifold.contactImpulse(i)/50);
     if(extra&&normal.dot(extra)<0&&intensity>0){
      // Both point velocities include spin and must be from the same
      // post-solver frame. Shared descent produces no additional hit.
      const hit=twoBodyCollision({...vehicle,moveSpeed:perFrame(body.velocityAtPoint(point),extra),turnSpeed:zero},
       {...entity,moveSpeed:perFrame(owner.velocityAtPoint(point)),turnSpeed:zero},normal);
      const residual=Math.min(intensity,hit?.intensityB??0);
      if(residual>(push?.intensity??0))push={point,normal,intensity:residual};
     }
    }else intensity=vehicleHitsObject({...vehicle,normal},prop.state,{...prop,effect:0}).intensity;
    if(!best||intensity>best.intensity)best={collider,other,point,normal,extra,intensity};
   }
  });
 }
 if(!touched||!best)return;
 return {best,push};
}

/** ApplyForce scales the player's lever arm and softens vertical vehicle
 * recoil. A frozen mission vehicle can still drive its ramp. */
export function applyComponentPush(o:VehiclePropContacts,owner:RAPIER.RigidBody,push:{point:Vec3;normal:Vec3;intensity:number}){
 const {point,normal,intensity}=push,scale=intensity*50;
 owner.applyImpulseAtPoint({x:-normal.x*scale,y:-normal.y*scale,z:-normal.z*scale},point,true);
 if(!o.body.isDynamic())return;
 const arm=o.occupied?new Vector3().lerpVectors(o.body.translation(),point,.8):point;
 o.body.applyImpulseAtPoint({x:normal.x*scale,y:normal.y*scale*(normal.y<.7?.3:1),z:normal.z*scale},arm,true);
}

/** The manifold's subshape indices are in Rapier's pair order. A vehicle
 * can have one unsplit mesh with both rigid and powered triangles. */
export function poweredSurface(frame:MovingContactFrame|undefined,collider:RAPIER.Collider,manifold:RAPIER.TempContactManifold,second:boolean){
 const source=frame?.sources.get(collider.handle);
 if(!source)return;
 if(source.kind==='mesh'){
  if(source.component==='fixed'||source.mesh.materials[second?manifold.subshape2():manifold.subshape1()]!==MOVING_COMPONENT_SURFACE)return;
 }else if(source.surface.material!==MOVING_COMPONENT_SURFACE||source.surface.flags>=13&&source.surface.flags<=16)return;
 return frame!.velocityAt;
}

export function solveContactPair(a:RAPIER.Collider,b:RAPIER.Collider){
 const left=a.solverGroups(),right=b.solverGroups();
 return !!((left>>>16)&right)&&!!((right>>>16)&left);
}
