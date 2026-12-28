import RAPIER from '@dimforge/rapier3d-compat';
import {Matrix4,Quaternion,Vector3} from 'three';
import {rotationRows,type ScmObject,type ScmObjects} from '../engine/ScmObjects';
import {composeVehicleRoot} from '../render/vehiclePose';
import type {FleetVehicle} from './WorldFleet';
import type {WorldBike} from './WorldBike';
import type {Simulation} from './Simulation';
import type {ScriptObjectViews} from './ScriptObjectViews';
import {detachVehicleMotion,isDirectPlayback,updateAttachedMotion,updateObjectAttachmentMotion,
 vehicleAngularVelocity,vehicleLinearVelocity} from './nativeFrozenVehicle';
import {vehicleAttachmentRelease} from './vehicleAttachmentRelease';
import {nativeVehicleDetach} from './nativeVehicleDetach';
import {vehicleHullOverlap,vehicleObjectSpheresTouch,vehicleSpheresTouch} from './vehicleAttachmentCollision';

type Body=RAPIER.RigidBody;
type V={x:number;y:number;z:number};
type Rows={right:V;forward:V;up:V};
type Pose=Rows&{position:V};
type Parent=FleetVehicle|ScmObject;
const isObject=(parent:Parent):parent is ScmObject=>'objectType' in parent;
const toNative=(v:V)=>({x:v.x,y:-v.z,z:v.y});
const toWorld=(v:V)=>({x:v.x,y:v.z,z:-v.y});
const nativeSpeed=(v:V)=>({x:v.x*50,y:v.y*50,z:v.z*50});

export function nativeRowsOf(body:Body,bike?:WorldBike):Pose{
 const q=new Quaternion().copy(body.rotation()),position=new Vector3().copy(body.translation());
 bike?.applyLean(position,q);
 const axis=(x:number,y:number,z:number)=>toNative(new Vector3(x,y,z).applyQuaternion(q));
 return {right:axis(1,0,0),forward:axis(0,0,-1),up:axis(0,1,0),position:toNative(position)};
}
export function rowsToPortQuaternion(rows:Rows){
 const port=(v:V)=>new Vector3(v.x,v.z,-v.y);
 return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(port(rows.right),port(rows.up),port(rows.forward).negate()));
}
export function inFrame(m:Rows,v:V){
 return {x:m.right.x*v.x+m.forward.x*v.y+m.up.x*v.z,y:m.right.y*v.x+m.forward.y*v.y+m.up.y*v.z,z:m.right.z*v.x+m.forward.z*v.y+m.up.z*v.z};
}
function relative(m:Rows,v:V){
 const dot=(r:V)=>r.x*v.x+r.y*v.y+r.z*v.z;
 return {x:dot(m.right),y:dot(m.forward),z:dot(m.up)};
}

interface Link {
 parent:Parent;
 offset:V;
 local:Rows;
 parentBody?:Body;
 releasePair?:()=>void;
 releaseFilter:()=>void;
}

/** A script attachment (+150) positions its child even before a container's
 * model streams. The ignored collision reference (+180) can outlive it. */
export class ScriptVehicleAttachments {
 private attached=new Map<FleetVehicle,Link>();
 private separated=new Map<FleetVehicle,Link>();
 private sphereCenter=new Vector3();

 constructor(private sim:Simulation,private objects:()=>ScmObjects|undefined,private views:()=>ScriptObjectViews|undefined,
  private slotOf:(vehicle:FleetVehicle)=>number){}
 has(child:unknown){return this.attached.has(child as FleetVehicle);}

 private bodyOf(parent:Parent){
  const body=isObject(parent)?this.views()?.bodyOf(parent.handle):parent.body;
  return body?.isValid()?body:undefined;
 }
 private present(parent:Parent){
  if(!isObject(parent))return !parent.disposed&&parent.body.isValid();
  const pool=this.objects();
  return pool?.exists(parent.handle)&&pool.at(parent.handle)===parent;
 }
 private poseOf(parent:Parent,physics=false){
  if(!isObject(parent))return nativeRowsOf(parent.body);
  // Physics can move a dynamic prop before the next render copies its
  // pose back to SCM. Static, unseen and unloaded objects use SCM directly.
  const body=physics&&this.bodyOf(parent);
  if(body&&body.isEnabled()&&body.isDynamic()&&!parent.isStatic)return nativeRowsOf(body);
  return this.objects()!.matrix(parent.handle);
 }
 private bind(child:FleetVehicle,link:Link){
  const body=this.bodyOf(link.parent);
  if(body===link.parentBody)return;
  link.releasePair?.();
  link.parentBody=body;
  link.releasePair=body?this.sim.ignoreBodyPair(child.body.handle,body.handle):undefined;
 }
 private forget(map:Map<FleetVehicle,Link>,child:FleetVehicle){
  const entry=map.get(child);
  if(!entry)return;
  map.delete(child);
  entry.releasePair?.();
  entry.releaseFilter();
 }

 attach(child:FleetVehicle,parent:Parent,offset?:V,rotation?:V){
  if(child===parent||!this.present(child)||!this.present(parent))return;
  const body=child.body,frame=this.poseOf(parent);
  const start=nativeRowsOf(body);
  const delta={x:start.position.x-frame.position.x,y:start.position.y-frame.position.y,z:start.position.z-frame.position.z};
  const local=rotation?rotationRows(rotation):{
   right:relative(frame,start.right),forward:relative(frame,start.forward),up:relative(frame,start.up)
  };
  // Replacing a link doesn't run DETACH_CAR or impart a release impulse.
  this.forget(this.attached,child);
  this.forget(this.separated,child);
  if('fixedPedCollision' in child&&(child.frozen||isDirectPlayback(body)))child.fixedPedCollision=false;
  body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  const link:Link={parent,local,offset:offset?{...offset}:relative(frame,delta),releaseFilter:this.sim.filterObjectContacts(body)};
  this.attached.set(child,link);
  // ProcessAttachedEntities walks the vehicle pool backwards (4cd55c).
  // Keep that order between edits so nested loads tick once in slot order.
  if(this.attached.size>1)this.attached=new Map([...this.attached].sort(([a],[b])=>this.slotOf(b)-this.slotOf(a)));
  this.bind(child,link);
  this.position(child,link,frame);
  // The next command can query the load even if it already tipped off.
  this.sim.world.propagateModifiedBodyPositionsToColliders();
  this.syncRoot(child);
  if('fixedPedCollision' in child)child.car.markStepStart();
 }

 private syncRoot(child:FleetVehicle){
  const root=child.car.root;
  const position=child.body.translation(),rotation=child.body.rotation();
  if('applyLean' in child){
   child.renderBodyPosition.copy(position);
   root.position.copy(position);
   root.quaternion.copy(rotation);
   child.applyLean(root.position,root.quaternion);
  }else{
   const q=root.quaternion;
   if(root.position.equals(position)&&q.x===rotation.x&&q.y===rotation.y&&q.z===rotation.z&&q.w===rotation.w)return;
   root.position.copy(position);
   root.quaternion.copy(rotation);
  }
  // Vehicle roots disable automatic matrix updates for interpolation.
  composeVehicleRoot(root);
 }

 private position(child:FleetVehicle,link:Link,p:Pose,physics=false){
  const {parent,local,offset}=link,body=child.body;
  // Only PositionAttachedEntity selects the lean matrix (+734 == 9).
  // The saved relative pose and the release impulse use the chassis.
  if('applyLean' in parent&&parent.lean&&!parent.quad)p=nativeRowsOf(parent.body,parent);
  const rows={right:inFrame(p,local.right),forward:inFrame(p,local.forward),up:inFrame(p,local.up)};
  const o=inFrame(p,offset),q=rowsToPortQuaternion(rows);
  body.setTranslation({x:p.position.x+o.x,y:p.position.z+o.z,z:-(p.position.y+o.y)},true);
  body.setRotation(q,true);
  if(isObject(parent)){
   // Same-tick SET_OBJECT_VELOCITY and rope constraints live on SCM.
   // Only the in-flight physics pass can have a newer Rapier velocity.
   const physical=physics?link.parentBody:undefined;
   if(physical?.isEnabled()&&physical.isDynamic()&&!parent.isStatic)updateAttachedMotion(body,physical);
   else{
    const c=parent.centreOfMass?inFrame(p,parent.centreOfMass):{x:0,y:0,z:0};
    updateObjectAttachmentMotion(body,toWorld(nativeSpeed(parent.velocity)),toWorld(nativeSpeed(parent.turnSpeed)),
     toWorld({x:o.x-c.x,y:o.y-c.y,z:o.z-c.z}));
   }
   return;
  }
  const release=vehicleAttachmentRelease(parent,child);
  if(release==='tip'){this.detach(child,0,0,1,false);return;}
  if(release){
   // Loader ejection clears both the attachment and ignored parent.
   // The paired store at 0x4ab410 zeros +178 and +180, even when frozen.
   if('resetFakePhysicsCounter' in child)child.resetFakePhysicsCounter();
   if(this.release(child,link,false)){
    body.setLinvel(release.velocity,true);
    body.setAngvel(release.turn,true);
   }
   return;
  }
  updateAttachedMotion(body,parent.body);
 }

 private release(child:FleetVehicle,link:Link,keepPair:boolean){
  if(keepPair){
   this.attached.delete(child);
   this.separated.set(child,link);
  }else this.forget(this.attached,child);
  const onRails='carriage' in child&&!child.carriage.notOnARailRoad;
  if(detachVehicleMotion(child.body,onRails)){
   if('fixedPedCollision' in child)child.fixedPedCollision=true;
   return false;
  }
  // SetIsStatic(false) wakes the body. Only loader ejection resets +e8.
  child.body.wakeUp();
  return true;
 }

 detach(child:FleetVehicle,x:number,y:number,push:number,turn:boolean){
  const link=this.attached.get(child);
  if(!link)return;
  const {parent}=link,body=child.body;
  if(!this.present(child)){this.remove(child);return;}
  if(!this.present(parent)){this.remove(parent);return;}
  const angular=toNative(vehicleAngularVelocity(body));
  // 0684 checks the actual hulls once. Subsequent clearance uses COL spheres.
  if(!this.release(child,link,isObject(parent)||vehicleHullOverlap(child,parent)))return;
  const linear=isObject(parent)?nativeSpeed(parent.velocity):toNative(vehicleLinearVelocity(parent.body));
  const turnMass=('assets' in child?child.assets:child.asset).handling.values.turnMass;
  const result=nativeVehicleDetach({parent:this.poseOf(parent),child:nativeRowsOf(body),linear,angular,
   centreOfMass:toNative(body.localCom()),turnMass,x,y,push,turn});
  body.setLinvel(toWorld(result.linear),true);
  body.setAngvel(toWorld(result.angular),true);
 }

 /** CEntity destruction clears references synchronously, also when an
  * object number is reused on save restore. No script push is applied. */
 remove(entity:Parent){
  if(!isObject(entity)){
   this.forget(this.attached,entity);
   this.forget(this.separated,entity);
  }
  for(const [child,link] of this.attached)if(link.parent===entity){
   this.forget(this.attached,child);
   if(!this.present(child))continue;
   const v=vehicleLinearVelocity(child.body);
   if(!detachVehicleMotion(child.body,'carriage' in child&&!child.carriage.notOnARailRoad))child.body.setLinvel(v,true);
  }
  for(const [child,link] of this.separated)if(link.parent===entity)this.forget(this.separated,child);
 }

 beforeStep(){
  for(const [child,link] of this.attached)this.bind(child,link);
  for(const [child,link] of this.separated){
   const parent=link.parent;
   if(!this.present(child)||!this.present(parent)){this.forget(this.separated,child);continue;}
   this.bind(child,link);
   if(isObject(parent)){
    const views=this.views(),radius=views?.boundingSphere(parent,this.sphereCenter);
    if(radius===undefined){
     // World placements have no script body. A missing COL is distinct
     // from one still streaming in with the object's model.
     if(!parent.worldPlacement&&views?.modelBounds(parent.model)!==null)continue;
    }else if(vehicleObjectSpheresTouch(child,this.sphereCenter,radius))continue;
   }else if(vehicleSpheresTouch(child,parent))continue;
   this.forget(this.separated,child);
  }
 }
 afterPhysics(){
  let moved=false;
  for(const [child,link] of this.attached){
   if(!this.present(child)){this.remove(child);continue;}
   if(!this.present(link.parent)){this.remove(link.parent);continue;}
   this.position(child,link,this.poseOf(link.parent,true),true);
   // A tilt or loader ejection may have just removed the last link.
   moved=true;
  }
  return moved;
 }
 /** The rope solver runs after the vehicle pass. Use its final pose for
  * both the visible cargo and script queries before the next world step. */
 afterObjects(){
  let changed=false;
  for(const [child,link] of this.attached){
   if(!isObject(link.parent)||!this.present(child)||!this.present(link.parent))continue;
   this.bind(child,link);
   this.position(child,link,this.poseOf(link.parent));
   this.syncRoot(child);
   changed=true;
  }
  if(changed)this.sim.world.propagateModifiedBodyPositionsToColliders();
 }
}
