import type RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import {bulletHitsObject,objectBulletImpacts,sniperHitsObject,type ObjectShotInfo} from './nativeObjectDamage';

type Contact={point:Vec3;normal:Vec3};
export interface ObjectShot extends Contact {
 sniper:boolean;incremental:boolean;pelletHits?:readonly Contact[];lockTraining?:boolean;
}
interface Target {
 info:ObjectShotInfo;
 state:{health:number;destroyed?:boolean;usesCollision?:boolean};
 isStatic:boolean;
 wake():RAPIER.RigidBody|undefined;
 damage(amount:number,contact:Contact):void;
}

function impulse(normal:Vec3,amount:number){
 // Native move speed is in units per 1/50 s frame.
 const k=amount*50;
 return {x:normal.x*k,y:normal.y*k,z:normal.z*k};
}

/** Both map placements and script-created props receive the physical
 * response before ObjectDamage tests proofs (Android 0x6ff8f8–6ffa08).
 * The host retains ownership of activation and damage bookkeeping. */
export function shootObject(shot:ObjectShot,target:Target){
 const {info,state,isStatic}=target;
 const removed=()=>state.destroyed||state.usesCollision===false;
 if(removed())return 0;
 if(shot.sniper){
  // CBulletInfo::Update (0x6f58a0–5970) adds linear momentum only.
  const {moveForce,damages}=sniperHitsObject(info,isStatic);
  if(moveForce!==undefined)target.wake()?.applyImpulse(impulse(shot.normal,moveForce),true);
  for(const damage of damages){
   target.damage(damage,shot);
   if(removed())break;
  }
  return;
 }
 // While a shell is processed the first impulse can wake the body. Reuse
 // it so subsequent pellets add to the existing linear and angular speed.
 const base=bulletHitsObject(info,isStatic,shot.incremental);
 const spread=shot.pelletHits?.length?bulletHitsObject(info,isStatic,true):base;
 const body=base.force!==undefined?target.wake():undefined;
 let index=0;
 return objectBulletImpacts(state,info,shot.pelletHits?.length,pellet=>{
  const contact=pellet?shot.pelletHits![index++]:shot;
  const {force,damage}=pellet?spread:base;
  if(body&&force!==undefined)body.applyImpulseAtPoint(impulse(contact.normal,force),contact.point,true);
  target.damage(damage??50,contact);
 },shot.lockTraining);
}
