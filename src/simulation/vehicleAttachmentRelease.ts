import {Vector3} from 'three';
import {objectCollisionForceDisabled,type ScmObject} from '../engine/ScmObjects';
import type {WorldCar} from './WorldCar';
import type {Vec3} from '../core/math';
import {isDirectPlayback,vehicleAngularVelocity,vehicleLinearVelocity} from './nativeFrozenVehicle';
import {vehicleLoadDetaches,vehicleLoadReleaseVelocity} from './nativeVehicleLoad';
import type {FleetVehicle} from './WorldFleet';
import type {InstalledCollisionSource} from './nativeScene';
import type {VehicleContactImpact} from './vehiclePropContacts';

const f=Math.fround,tilt=f(.707);

export type AttachmentImpact={intensity:number;normal:Vec3;building:boolean;mass:number};
/** Keep the winning record, even if proofed, without retaining its collider. */
export function recordAttachmentImpact(previous:AttachmentImpact|undefined,hit:Pick<VehicleContactImpact,'other'|'normal'|'intensity'>,
 mass:number,sources?:ReadonlyMap<number,Partial<Pick<InstalledCollisionSource,'entityKind'>>>):AttachmentImpact{
 const {other,intensity,normal}=hit,kind=sources?.get(other.handle)?.entityKind;
 const owner=other.parent(),building=(!owner||owner.isFixed())&&kind!=='dummy'&&kind!=='object';
 if(!previous)return {intensity,normal,building,mass};
 previous.intensity=intensity;previous.normal=normal;previous.building=building;
 return previous;
}

/** CPhysical::PositionAttachedEntity (0x4aad0c–4aaff0). Called after
 * placing a vehicle child on the chassis, before updating deck motion.
 * Only object children use the fork frame (0x4aabc4). */
export function vehicleAttachmentRelease(parent:FleetVehicle,child:FleetVehicle):undefined|'tip'|{velocity:Vec3;turn:Vec3}{
 const model=parent.modelId,body=parent.body,q=body.rotation();
 if((model!==406&&model!==530)||!('previousLoadAngle' in parent)){
  // Native right.z and forward.z in the renderer's Y-up frame.
  const rightY=2*(q.x*q.y+q.w*q.z),forwardY=2*(q.w*q.x-q.y*q.z);
  return f(Math.abs(rightY))>tilt||f(Math.abs(forwardY))>tilt?'tip':undefined;
 }
 const hit='lastAttachmentImpact' in child?child.lastAttachmentImpact:undefined;
 return releaseLoad(parent,model,parent.previousLoadAngle,child.frozen||isDirectPlayback(child.body),hit?.building?hit:undefined);
}

/** ATTACH_OBJECT_TO_CAR bypasses the contact-based load tracker. It must
 * still drop a load on bed movement, e.g. QUARRY job 4 never calls DETACH_OBJECT. */
export function releaseScriptVehicleLoad(parent:WorldCar,child:ScmObject):boolean{
 const model=parent.modelId;
 if((model!==406&&model!==530)||child.hanging||child.attachedTo?.kind!=='vehicle')return false;
 // Scripts run after the physics step has advanced previousLoadAngle.
 const result=releaseLoad(parent,model,parent.movingComponent.previous,objectCollisionForceDisabled(child));
 if(!result)return false;
 const native=(v:Vec3)=>({x:v.x/50,y:-v.z/50,z:v.y/50});
 child.velocity=native(result.velocity);child.turnSpeed=native(result.turn);
 // An automatic release keeps contact with the moving surface. Unlike
 // DETACH_OBJECT there is no ignored collision pair.
 child.attachedTo=child.ignoredAttachment=undefined;
 child.attachedToEntity=false;child.usesCollision=true;
 return true;
}

function releaseLoad(parent:WorldCar,model:406|530,previous:number,locked:boolean,buildingHit?:AttachmentImpact){
 const body=parent.body,q=body.rotation();
 const motion={
  angle:parent.movingComponent.angle,previous,
  forward:new Vector3(0,0,-1).applyQuaternion(q),up:new Vector3(0,1,0).applyQuaternion(q),
  velocity:vehicleLinearVelocity(body)
 };
 if(!vehicleLoadDetaches({...motion,model,impact:parent.lastAttachmentImpact,buildingHit}))return;
 // 0x4ab3a0 and 0x4ab430: a collision-force lock still releases the
 // relationship but clears both speeds and skips the random impulse.
 if(locked)return {velocity:{x:0,y:0,z:0},turn:{x:0,y:0,z:0}};
 return vehicleLoadReleaseVelocity({...motion,right:new Vector3(1,0,0).applyQuaternion(q),turn:vehicleAngularVelocity(body)},Math.random());
}
