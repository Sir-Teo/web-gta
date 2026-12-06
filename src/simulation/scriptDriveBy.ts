import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3,type Matrix4} from 'three';
import {stepNpcGun,npcShotEnd,type NpcGunState} from './npcGun';
import {bulletTyreHit,pushShotVehicle} from '../weapons/bulletVehicle';
import type {SeatedShot} from '../vehicle/nativeDieInCar';
import type {NpcBulletShooter} from '../weapons/skinnedPedBulletLine';
import type {NativeWeaponInfo} from '../weapons/weaponData';
import type {Vec3} from '../core/math';
import type {Simulation} from './Simulation';
import type {WorldCar} from './WorldCar';
/* CTaskSimpleGangDriveBy's range and sight gates, with approximate car window muzzle and burst cadence.
 * Renderer coordinates throughout. */
export type DriveByEntityTarget={kind:'ped'|'vehicle';handle:number;offset:Vec3};
type DriveByEntityState={position:Vec3;health:number;rayRangeMultiplier?:1|3};
export type DriveByTarget={kind:'point';x:number;y:number;z:number}|DriveByEntityTarget
 /** A threat the group picked (a street ped, a rider in another car): its feet where it is now, renderer coordinates. */
 |{kind:'live';position:()=>{x:number;y:number;z:number}|undefined};
type DriveByShooter=NpcBulletShooter&{accuracy?:number};
const pillionClips=['pass_driveby_fwd','pass_driveby_lhs','pass_driveby_bwd','pass_driveby_rhs'] as const;
type PillionDriveByClip=typeof pillionClips[number];
type PillionFirePose={matrix:Matrix4;clip:PillionDriveByClip;boundsMin:Vec3;boundsMax:Vec3};
export interface ScriptDriveBy {
 target:DriveByTarget;radius:number;fireRate:number;
 /** The window it fires from: the task's right-hand-seat flag, or the side facing the target. */
 side:'left'|'right';gun:NpcGunState;gunType?:number;seconds:number;aimPoint?:{x:number;y:number;z:number};shots:number;shotThisStep:boolean;
 reachedAbortRange:boolean;finished:boolean;
 sight?:{checkAfterMs:number;clear:boolean};
 /** Whether the burst the gun is in (or about to start) was taken, by the fire rate. */
 firing:boolean;
}
export interface ScriptDriveByWorld {
 sim:Simulation;cars:()=>Iterable<WorldCar>;
 /** The transformed aim point, health and hitscan reach; null is a cleared reference, undefined is still loading. */
 entityTarget:(target:DriveByEntityTarget)=>DriveByEntityState|null|undefined;
 /** BONE_SPINE1 for an instant-hit round at a ped without an explicit aim offset. */
 pedShotPosition?:(handle:number)=>Vec3|undefined;
 riderPosition?:(shooter:DriveByShooter|undefined)=>Vec3|undefined;
 pillionFirePose?:(shooter:DriveByShooter|undefined)=>PillionFirePose|undefined;
 buildingSightClear:(from:Vec3,to:Vec3)=>boolean;
 hitPed:(collider:number,damage:number,weapon:number,direction:{x:number;z:number},end:Vector3,piece?:number,shooter?:NonNullable<Parameters<SeatedShot>[5]>['shooter'])=>boolean;
 /** CEventDamage's raw ped-source guards for CJ, including script/player group membership. */
 canDamagePlayer?:(shooter:NonNullable<Parameters<SeatedShot>[5]>['shooter'],weapon:number)=>boolean;
 friendlyWithPlayer?:(shooter:NonNullable<Parameters<SeatedShot>[5]>['shooter'])=>boolean;
 bulletLine?:import('../weapons/skinnedPedBulletLine').NpcBulletLine;
 prepareBulletImpact?:import('../weapons/skinnedPedBulletLine').NpcBulletImpact;
 onShot?:(from:Vector3,to:Vector3,weapon:number,hit:boolean)=>void;
 /** CheckForShootingVehicleOccupant for a line whose first hit is `hitBody`: the occupant of that car whose head sphere
  * the line enters within `range`, how far along, and the hit to apply to it. `own` is the shooter's car. */
 seatedShot?:SeatedShot;
 random:()=>number;
}
/** CTaskSimpleGangDriveBy's clip for a bike's pillion (iOS 0x1003b7830): the target's heading against the bike's
 * (CVector::Heading, atan2(-x, y) in the native plane), wrapped, turned an eighth on and cut into quarters, picks
 * BIKE_DBZ's Pass_Driveby_FWD, _LHS, _BWD or _RHS; the angle that lands on a fifth quarter picks none. */
export function pillionDriveByClip(bikeHeading:number,targetHeading:number):PillionDriveByClip|undefined{
 let d=targetHeading-bikeHeading;
 if(d>Math.PI)d-=Math.PI*2;else if(d<-Math.PI)d+=Math.PI*2;
 d+=Math.PI/4;if(d<0)d+=Math.PI*2;
 return pillionClips[Math.trunc(d/(Math.PI/2))];
}
export function isPillionDriveByClip(clip:string):clip is PillionDriveByClip{
 return pillionClips.some(name=>name===clip);
}
/** FireGun (PC 0x627CC0) supplies FireInstantHit a separate ray origin from the animation's bike face. */
function pillionRayOrigin(muzzle:Vector3,aim:Vec3,position:Vec3,rotation:{x:number;y:number;z:number;w:number},pose:PillionFirePose){
 const lateral=pose.clip==='pass_driveby_lhs'||pose.clip==='pass_driveby_rhs';
 const negative=pose.clip==='pass_driveby_lhs'||pose.clip==='pass_driveby_bwd';
 const axis=new Vector3(lateral?1:0,0,lateral?0:-1).applyQuaternion(new Quaternion(rotation.x,rotation.y,rotation.z,rotation.w));
 const direction=new Vector3(aim.x,aim.y,aim.z).sub(muzzle).normalize();
 const sign=negative?-1:1,forward=sign*direction.dot(axis);
 if(forward<=Math.fround(.1))return muzzle;
 const bounds=negative?pose.boundsMin:pose.boundsMax,face=lateral?bounds.x:bounds.y;
 const offset=muzzle.clone().sub(position).dot(axis);
 // The PC test and divisor use the outward dot, but the face and margin retain their signed coordinates.
 return muzzle.clone().addScaledVector(direction,(face-offset+sign*Math.fround(.2))/forward);
}
/** The task as given; its magazine fills at the first step, once the weapon is known. */
export function newScriptDriveBy(target:DriveByTarget,radius:number,fireRate:number,rightSide:boolean):ScriptDriveBy{
 return {target,radius,fireRate,side:rightSide?'right':'left',gun:{time:0,rounds:0,reload:0,active:false},seconds:0,shots:0,shotThisStep:false,firing:false,
  reachedAbortRange:false,finished:false};
}
/** One frame of the drive-by from `car`. */
export function stepScriptDriveBy(d:ScriptDriveBy,car:WorldCar,info:NativeWeaponInfo,reloadSeconds:number,dt:number,world:ScriptDriveByWorld,shooter?:DriveByShooter,weapon?:{ammo:number}){
 d.seconds+=dt;
 d.shotThisStep=false;
 if(d.finished)return;
 const body=car.car.body;
 if(car.disposed||!body.isValid()){
  d.firing=false;
  d.finished=true;
  return;
 }
 if(d.gunType!==info.type){
  d.gunType=info.type;
  d.gun={time:0,rounds:Math.min(info.clip,weapon?.ammo??info.clip),reload:0,active:false};
 }
 let aim:Vec3,entity:DriveByEntityState|undefined;
 if(d.target.kind==='live'){
  const at=d.target.position();if(!at)return;
  aim={...at,y:at.y+1};
 }else if(d.target.kind==='point')aim=d.target;
 else{
  const target=world.entityTarget(d.target);if(target===undefined)return;
  if(target===null){
   // The cleared entity reference leaves the original script coordinates as a world point.
   const {x,y,z}=d.target.offset;
   d.target={kind:'point',x,y:z,z:-y};
   aim=d.target;
  }else{
   entity=target;aim=target.position;
  }
 }
 const p=body.translation(),q=body.rotation();
 const heading=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
 const right={x:Math.cos(heading),z:-Math.sin(heading)},side=d.side==='right'?1:-1;
 const window=new Vector3(p.x+right.x*side,p.y+.75,p.z+right.z*side);
 const live=d.target.kind==='live',origin=live?window:world.riderPosition?.(shooter)??p;
 const f=Math.fround,dx=aim.x-origin.x,dy=aim.y-origin.y,dz=aim.z-origin.z;
 const dist=live?Math.hypot(dx,dy,dz):f(Math.hypot(f(dx),f(dy),f(dz)));
 let clear=true;
 if(!live){
  // AITarget (0x627600): abort range is only an exit test after the ped has been strictly inside it.
  if(dist<d.radius)d.reachedAbortRange=true;
  else if(d.reachedAbortRange&&dist>d.radius){d.finished=true;return;}
  if(entity&&entity.health<=0){d.finished=true;return;}
  // HasClearLineOfSight (0x621B10): only entity targets cast a building ray; keep the answer until the next check.
  const drawMs=(span:number)=>Math.floor(Math.floor(world.random()*32768)*span/32768);
  const now=Math.floor(d.seconds*1000),sight=d.sight??={checkAfterMs:Math.floor((d.seconds-dt)*1000)+drawMs(1000),clear:false};
  if(now>sight.checkAfterMs){
   sight.clear=!entity||world.buildingSightClear({...origin,y:f(origin.y+.5)},aim);
   sight.checkAfterMs=now+1750+drawMs(500);
  }
  clear=sight.clear;
 }
 const inRange=(weapon?.ammo??1)>0&&clear&&(live?dist<=Math.min(d.radius,info.weaponRange):dist<info.weaponRange);
 // A burst starts only when the fire rate lets it.
 if(!d.gun.active&&!d.gun.reload)d.firing=inRange&&world.random()*100<d.fireRate;
 const engaged=inRange&&d.firing;
 if(engaged&&!d.gun.active&&!d.gun.reload)d.aimPoint={...aim};
 const oldTime=d.gun.time;
 const fire=stepNpcGun(d.gun,info,reloadSeconds,dt,engaged);
 if(fire){
  if(weapon&&weapon.ammo<25000)weapon.ammo--;
  d.shotThisStep=true;
  // CWeapon::FireInstantHit uses the firing ped's accuracy, including SET_CHAR_ACCURACY.
  const target=d.target,shotAim=target.kind==='ped'&&target.offset.x===0&&target.offset.y===0&&target.offset.z===0
   ?world.pedShotPosition?.(target.handle)??aim:aim;
  const pose=world.pillionFirePose?.(shooter);
  const muzzle=pose?new Vector3(...info.fireOffset).applyMatrix4(pose.matrix):window;
  const source=pose?pillionRayOrigin(muzzle,aim,p,q,pose):muzzle;
  const endPoint=npcShotEnd(source,shotAim,info,shooter?.accuracy??60,{rangeMultiplier:entity?.rayRangeMultiplier},world.random);
  const direction=new Vector3(endPoint.x,endPoint.y,endPoint.z).sub(source),lineLength=direction.length();direction.divideScalar(lineLength||1);
  const shot:import('../weapons/skinnedPedBulletLine').PedBulletIntersection|null|undefined=world.bulletLine?world.bulletLine(source,direction,lineLength,body):world.sim.world.castRayAndGetNormal(new RAPIER.Ray(source,direction),lineLength,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,body);
  const cars=[...world.cars()].filter(c=>c!==car);
  const reach=shot?.timeOfImpact??lineLength,tyre=bulletTyreHit(cars,source,direction,reach);
  // A line whose first hit is a car may hand the hit on to one of its occupants, along the whole line.
  const seated=world.seatedShot?.(source,direction,lineLength,car,shot?.collider.parent(),{distance:tyre?.t??reach,tyre:!!tyre,shooter});
  if(seated&&seated.t<=lineLength){
   const at=source.clone().addScaledVector(direction,seated.t);d.shots++;world.onShot?.(muzzle,at,info.type,true);seated.hit(info.damage,info.type);
   if(d.gun.active&&d.gun.time<oldTime)d.aimPoint={...aim};
   return;
  }
  const end=source.clone().addScaledVector(direction,tyre?tyre.t:reach);d.shots++;
  world.onShot?.(muzzle,end,info.type,!!shot||!!tyre);
  const finish=shot&&!tyre?world.prepareBulletImpact?.(shot,end,info.type,direction,shooter):undefined;let accepted=false;
  if(tyre)tyre.car.burstTyre(tyre.wheel,true,'ped');
  else if(shot?.collider.handle===world.sim.playerCollider.handle)accepted=world.canDamagePlayer?.(shooter,info.type)!==false&&world.sim.damagePlayer(info.damage,false,{weapon:info.type,from:{x:muzzle.x,z:muzzle.z},piece:shot.pedPiece,friendly:world.friendlyWithPlayer?.(shooter)});
  else if(shot){
   const hitCar=cars.find(c=>shot.collider.parent()?.handle===c.car.body.handle);
   if(hitCar){
    pushShotVehicle(hitCar,shot.normal,end,info.type);
    if(!hitCar.onlyDamagedByPlayer)hitCar.damage(info.damage,undefined,false,undefined,{weapon:info.type,by:shooter&&{ped:shooter.damageSource??shooter}});
   }
   else accepted=world.hitPed(shot.collider.handle,info.damage,info.type,{x:direction.x,z:direction.z},end,shot.pedPiece,shooter);
  }
  finish?.(accepted);
 }
 if(d.gun.active&&d.gun.time<oldTime)d.aimPoint={...aim};
}
