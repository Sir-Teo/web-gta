import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {objectCollisionForceDisabled,type ScmObject} from '../engine/ScmObjects';
import type {ClimbContact,ClimbEntity,ClimbHold,ClimbSphere,ClimbWorld,V3} from '../ped/nativeClimb';
import type {NativeCollisionSource} from './nativeCollision';
import {nativeCollisionSurface} from './nativeWheelSurface';

/** A physics body standing in for one CEntity of ScanToGrab's sector lists. */
export interface ClimbBody extends ClimbEntity{body:RAPIER.RigidBody}
interface Carriage{moveSpeed:readonly [number,number,number]}
export interface ClimbProbeOptions{
 /** The entity list a collider's body belongs to, or undefined for bodies ScanToGrab never sees (peds, loose objects,
  * objects with infinite mass). */
 kind(collider:RAPIER.Collider):ClimbEntity['kind']|undefined;
 /** ScriptObjectViews uses kinematic bodies even for static objects. */
 scriptObject?(collider:RAPIER.Collider):ScmObject|undefined;
 /** Kinematic rail bodies store their per-step move speed on the carriage. */
 train?(body:RAPIER.RigidBody):Carriage|undefined;
 source(collider:RAPIER.Collider):NativeCollisionSource|undefined;
 /** SurfaceInfos_c::CanClimb by surface ID, from SURFINFO.DAT. */
 climbable():ReadonlyMap<number,boolean>|undefined;
}
const IDENTITY={x:0,y:0,z:0,w:1};
const toBrowser=(v:V3)=>({x:v.x,y:v.z,z:-v.y});
const toNative=(v:{x:number;y:number;z:number}):V3=>({x:v.x,y:-v.z,z:v.y});

// Android ScanToGrabSectorList 0x6800d4 and ProcessPed 0x67da24.
// Attached targets can retain a shot collider after losing physical contact.
function supportsHold(o:ScmObject){
 return !o.attachedTo&&!o.hanging&&(o.isStatic||objectCollisionForceDisabled(o));
}
function trainSpeed(train:Carriage){
 const f=Math.fround,v=train.moveSpeed,x=f(v[0]),y=f(v[1]),z=f(v[2]);
 return f(Math.sqrt(f(z*z+f(x*x+f(y*y)))));
}
/** TaskJumpFall.cpp stores a physical handhold and heading relative to the entity. */
function physicalHold(body:RAPIER.RigidBody,hold:ClimbHold,eligible?:()=>boolean){
 const q=new Quaternion().copy(body.rotation());
 const yaw=()=>Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y));
 const angle=hold.heading-yaw();
 const local=new Vector3().copy(toBrowser(hold.position)).sub(body.translation()).applyQuaternion(q.invert());
 const at=new Vector3();
 return {
  update(){
   if(!body.isValid()||!body.isEnabled()||eligible&&!eligible())return false;
   q.copy(body.rotation());
   hold.position=toNative(at.copy(local).applyQuaternion(q).add(body.translation()));
   hold.heading=angle+yaw();
   return true;
  },
  speedAt(target:V3){
   // Rapier includes angular velocity about the body's centre of mass.
   const v=body.velocityAtPoint(toBrowser(target));
   return {x:v.x/50,y:-v.z/50,z:v.y/50};
  },
 };
}

/** ClimbWorld over Rapier. A contact is the deepest penetration of a model sphere into any of the body's colliders,
 * which is CCollision::ProcessSphereTriangle's closest point; the triangle's surface comes from a ray toward that point. */
export function rapierClimbWorld(world:RAPIER.World,options:ClimbProbeOptions):ClimbWorld<ClimbBody>{
 const balls=new Map<number,RAPIER.Ball>(),ball=(radius:number)=>{let b=balls.get(radius);if(!b)balls.set(radius,b=new RAPIER.Ball(radius));return b;};
 const surface=(collider:RAPIER.Collider,center:{x:number;y:number;z:number},point:{x:number;y:number;z:number})=>{
  const source=options.source(collider);if(!source)return undefined;
  if(source.kind!=='mesh')return nativeCollisionSurface(source)?.material;
  const d={x:point.x-center.x,y:point.y-center.y,z:point.z-center.z},length=Math.hypot(d.x,d.y,d.z);
  if(!(length>1e-6))return undefined;
  const hit=collider.castRayAndGetNormal(new RAPIER.Ray(center,{x:d.x/length,y:d.y/length,z:d.z/length}),length+.02,true);
  return hit?nativeCollisionSurface(source,hit)?.material:undefined;
 };
 return {
  entities(center,radius){
   // Collect first: calling back into Rapier from inside a query callback can alias its borrowed sets.
   const hits:RAPIER.Collider[]=[],bodies=new Map<number,ClimbBody>();
   world.intersectionsWithShape(toBrowser(center),IDENTITY,ball(radius),collider=>{hits.push(collider);return true;});
   for(const collider of hits){
    const body=collider.parent();if(!body||bodies.has(body.handle)||collider.isSensor())continue;
    const object=options.scriptObject?.(collider);
    if(object){
     if(object.usesCollision&&supportsHold(object))bodies.set(body.handle,{kind:'object',body,
      trackHold:hold=>physicalHold(body,hold,()=>options.scriptObject?.(collider)===object&&supportsHold(object))});
     continue;
    }
    const kind=options.kind(collider);
    if(kind==='object')bodies.set(body.handle,{kind,body,trackHold:hold=>physicalHold(body,hold,()=>body.isFixed())});
    else if(kind)bodies.set(body.handle,{kind,body,trackHold:kind==='boat'?hold=>physicalHold(body,hold):undefined});
    else if(!body.isFixed()){
     const train=options.train?.(body);
     // ScanToGrabSectorList (Android 0x680260) requires <0.1 to start.
     // ProcessPed (0x67da48) keeps the hold at exactly 0.1. Faster trains still block clearance.
     if(train)bodies.set(body.handle,trainSpeed(train)<Math.fround(.1)?
      {kind:'train',body,trackHold:hold=>physicalHold(body,hold,()=>trainSpeed(train)<=Math.fround(.1))}:{kind:'vehicle',body});
    }
   }
   return bodies.values();
  },
  contact(entity,spheres:readonly ClimbSphere[]):ClimbContact|undefined{
   const colliders:RAPIER.Collider[]=[];
   for(let i=0;i<entity.body.numColliders();i++){
    const c=entity.body.collider(i);
    // ScanToGrabSectorList ignores a boat's collision spheres during both grab and clearance tests.
    if(entity.kind==='boat'&&c.shapeType()===RAPIER.ShapeType.Ball)continue;
    if(c.isEnabled()&&!c.isSensor())colliders.push(c);
   }
   for(let piece=0;piece<spheres.length;piece++){
    const sphere=spheres[piece],center=toBrowser(sphere.center),shape=ball(sphere.radius);
    let best:{collider:RAPIER.Collider;contact:RAPIER.ShapeContact}|undefined;
    for(const collider of colliders){
     const contact=collider.contactShape(shape,center,IDENTITY,0);
     if(contact&&contact.distance<0&&(!best||contact.distance<best.contact.distance))best={collider,contact};
    }
    if(best)return {piece,point:toNative(best.contact.point1),normal:toNative(best.contact.normal1),surface:surface(best.collider,center,best.contact.point1)};
   }
   return undefined;
  },
  // Without SURFINFO.DAT every surface is treated as climbable.
  canClimb(id){const table=options.climbable();return !table||id===undefined||table.get(id)===true;},
 };
}
