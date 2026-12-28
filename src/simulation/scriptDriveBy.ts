import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {canLeanOut,driveByRayOrigin,pillionClips,pillionDriveByClip,scriptDriveByCarClip,type DriveByFace,type DriveByFirePose,type DriveBySide,type PillionDriveByClip} from './passengerDriveBy';
export {pillionDriveByClip,isPillionDriveByClip,scriptDriveByCarClip} from './passengerDriveBy';
import {npcShotEnd,stepMountedNpcGun,type NpcGunState} from './npcGun';
import {CHEATS} from './nativeCheats';
import {killPedDeadlineMs} from './nativeScriptedPedTasks';
import {bulletTyreHit,pushShotVehicle} from '../weapons/bulletVehicle';
import type {SeatedShot} from '../vehicle/nativeDieInCar';
import type {NpcBulletShooter} from '../weapons/skinnedPedBulletLine';
import type {PedShotPose} from '../weapons/nativeGunshell';
import type {NativeWeaponInfo} from '../weapons/weaponData';
import type {Vec3} from '../core/math';
import type {Simulation} from './Simulation';
import type {WorldCar} from './WorldCar';
import type {WorldBike} from './WorldBike';
/* CTaskSimpleGangDriveBy's range, direction, sight and burst timing. Renderer coordinates throughout. */
export type DriveByEntityTarget={kind:'ped'|'vehicle';handle:number;offset:Vec3};
type DriveByEntityState={position:Vec3;health:number;rayRangeMultiplier?:1|3;targetSpeed?:number};
export type DriveByTarget={kind:'point';x:number;y:number;z:number}|DriveByEntityTarget
 /** A registered CPed reference can exist without a script handle. */
 |{kind:'scannedPed';resolve:()=>DriveByEntityState|undefined;spine:()=>Vec3|undefined;pending:()=>boolean}
 /** A threat the group picked (a street ped, a rider in another car): its feet where it is now, renderer coordinates. */
 |{kind:'live';position:()=>{x:number;y:number;z:number}|undefined};
type DriveByShooter=NpcBulletShooter&{accuracy?:number;shootingRate?:number;health?:number;seat?:'driver'|number};
type PillionFirePose=DriveByFirePose&{clip:PillionDriveByClip};
type DriveByGun=NpcGunState&{burstLeft:number;toShot?:number;hold?:number};
interface DriveByWeapon {ammo:number;rounds?:number;reload?:number}
/** CWeapon::Update runs even when there is no longer a drive-by task. */
export function stepDriveByReload(weapon:DriveByWeapon,clip:number,dt:number){
 advanceReload(weapon,clip,weapon.ammo,dt);
}
function advanceReload(gun:Pick<DriveByWeapon,'rounds'|'reload'>,clip:number,ammo:number,dt:number){
 if(!gun.reload)return false;
 gun.reload=Math.max(0,gun.reload-dt);
 if(!gun.reload)gun.rounds=Math.min(clip,ammo);
 return true;
}
export interface ScriptDriveBy {
 /** An attached shooter has a script timer instead of a passenger window or an abort radius. */
 attachedSeconds?:number;attachedStartedMs?:number;attachedHeading?:number;
 target:DriveByTarget;radius:number;fireRate:number;style:number;
 /** The seat flag and the independently selected firing face. */
 side:DriveBySide;aimSide?:DriveByFace;carAim?:Vec3;gun:DriveByGun;gunType?:number;seconds:number;aimPoint?:{x:number;y:number;z:number};shots:number;shotAge?:number;shotThisStep:boolean;
 /** Seconds within the seated animation, independent of the task lifetime. */
 poseSeconds:number;
 reachedAbortRange:boolean;finished:boolean;
 sight?:{checkAfterMs:number;clear:boolean};
 /** Whether the burst the gun is in (or about to start) was taken, by the fire rate. */
 firing:boolean;
}
export interface ScriptDriveByWorld {
 gameTimeMs?:()=>number;
 sim:Simulation;cars:()=>Iterable<WorldCar>;bikes?:()=>Iterable<WorldBike>;
 /** The transformed aim point, health and hitscan reach; null is a cleared reference, undefined is still loading. */
 entityTarget:(target:DriveByEntityTarget)=>DriveByEntityState|null|undefined;
 /** BONE_SPINE1 for an instant-hit round at a ped without an explicit aim offset. */
 pedShotPosition?:(handle:number)=>Vec3|undefined;
 riderPosition?:(shooter:DriveByShooter|undefined)=>Vec3|undefined;
 pillionFirePose?:(shooter:DriveByShooter|undefined)=>PillionFirePose|undefined;
 carFirePose?:(shooter:DriveByShooter|undefined,clip:string)=>DriveByFirePose|undefined;
 buildingSightClear:(from:Vec3,to:Vec3)=>boolean;
 hitPed:(collider:number,damage:number,weapon:number,direction:{x:number;z:number},end:Vector3,piece?:number,shooter?:NonNullable<Parameters<SeatedShot>[5]>['shooter'])=>boolean;
 /** CEventDamage's raw ped-source guards for CJ, including script/player group membership. */
 canDamagePlayer?:(shooter:NonNullable<Parameters<SeatedShot>[5]>['shooter'],weapon:number)=>boolean;
 friendlyWithPlayer?:(shooter:NonNullable<Parameters<SeatedShot>[5]>['shooter'])=>boolean;
 bulletLine?:import('../weapons/skinnedPedBulletLine').NpcBulletLine;
 prepareBulletImpact?:import('../weapons/skinnedPedBulletLine').NpcBulletImpact;
 onShot?:(from:Vector3,to:Vector3,weapon:number,hit:boolean,pose:PedShotPose)=>void;
 /** CheckForShootingVehicleOccupant for a line whose first hit is `hitBody`: the occupant of that car whose head sphere
  * the line enters within `range`, how far along, and the hit to apply to it. `own` is the shooter's car. */
 seatedShot?:SeatedShot;
 random:()=>number;
}
const copBikeClips=['cop_dvby_ft','cop_dvby_l','cop_dvby_b','cop_dvby_r'] as const;
/** The same four aim quadrants as the pillion, with the cop driver's animation bank. */
export function copBikeDriveByClip(bikeHeading:number,targetHeading:number){
 const pillion=pillionDriveByClip(bikeHeading,targetHeading);
 return pillion&&copBikeClips[pillionClips.indexOf(pillion)];
}
/** The task as given; its magazine fills at the first step, once the weapon is known. */
export function newScriptDriveBy(target:DriveByTarget,radius:number,fireRate:number,rightSide:boolean,style=8):ScriptDriveBy{
 return {target,radius,fireRate:Math.max(0,Math.min(100,fireRate)),style,side:rightSide?'right':'left',gun:{rounds:0,reload:0,burstLeft:0,time:0,active:false},seconds:0,shots:0,shotThisStep:false,firing:false,
  poseSeconds:0,reachedAbortRange:false,finished:false};
}
// CTaskSimpleGangDriveBy::ProcessPed stops the entry at the aim frame.
// A marker starts the short action loop. Playing the whole clip repeatedly
// would include the return to the seat even while the actor is waiting.
const POSE_HOLD=.2667,POSE_MARKER=.3,POSE_END=.4333;
export function stepPassengerPose(seconds:number,dt:number,marker:boolean){
 if(marker)return POSE_MARKER;
 const next=seconds+dt;
 if(seconds<=POSE_HOLD)return Math.min(next,POSE_HOLD);
 return next>=POSE_END?POSE_HOLD:next;
}
/** The attack style selects the allowed sectors relative to the vehicle's forward axis. */
function driveByWithinArc(style:number,angle:number){
 if(style===8)return true;
 const angleFromFront=Math.abs(angle),side=angleFromFront>=Math.PI/4&&angleFromFront<=3*Math.PI/4;
 switch(style){
 case 0:return side&&angle>0;
 case 1:return side&&angle<0;
 case 2:case 3:case 4:return side;
 case 5:return angleFromFront<=Math.PI/4;
 case 6:return angleFromFront>=3*Math.PI/4;
 case 7:return !side;
 default:return false;
 }
}
/** The drive-by pose's fire marker is one frame into its five-frame loop at 30 Hz. Frequency sets the attack delay. */
function stepDriveByBurst(gun:DriveByGun,clip:number,frequency:number,reloadSeconds:number,dt:number,ready:boolean,random:()=>number,ammo:number,infinite:boolean){
 const attackDelay=()=>.2+((100-frequency)*.1-.2)*random();
 if(gun.hold)return false;
 if(!ready||!frequency){
  if(gun.burstLeft){gun.burstLeft=0;gun.toShot=undefined;}
  return false;
 }
 gun.toShot??=attackDelay()+1/30;
 gun.toShot-=dt;
 if(gun.toShot>1e-8)return false;
 if(!gun.burstLeft)gun.burstLeft=2+Math.floor(random()*Math.max(0,Math.floor(clip/2)-1));
 gun.burstLeft--;
 if(!infinite&&--gun.rounds<=0){
  if(ammo>1){gun.reload=reloadSeconds;gun.hold=2;}
  gun.burstLeft=0;
 }
 gun.toShot+=gun.burstLeft?1/6:attackDelay()+1/30;
 return true;
}
/** One frame of the drive-by from `car`. */
export function stepScriptDriveBy(d:ScriptDriveBy,car:WorldCar|WorldBike,info:NativeWeaponInfo,reloadSeconds:number,dt:number,world:ScriptDriveByWorld,shooter?:DriveByShooter,weapon?:DriveByWeapon){
 d.seconds+=dt;
 if(d.shotAge!==undefined)d.shotAge+=dt;
 d.shotThisStep=false;
 d.firing=false;
 if(d.finished)return;
 const body=car.car.body;
 // CTaskSimpleGangDriveBy::ProcessPed ends the task before target resolution or burst timing.
 const attached=d.attachedSeconds!==undefined;
 // An attached kill order keeps its original deadline across inactive areas.
 const started=d.attachedStartedMs??0;
 const expired=attached&&((world.gameTimeMs?.()??started+Math.round(d.seconds*1000))>>>0)>killPedDeadlineMs(started,d.attachedSeconds!);
 if(info.fire!=='instant'||(shooter?.health??100)<1||car.disposed||!body.isValid()||
    (attached?expired:!canLeanOut(car,shooter?.seat))){
  d.finished=true;
  return;
 }
 if(d.gunType!==info.type){
  d.gunType=info.type;
  d.gun={rounds:Math.min(info.clip,weapon?.ammo??info.clip,weapon?.rounds??info.clip),reload:weapon?.reload??0,burstLeft:0,time:0,active:false};
 }
 const ammo=weapon?.ammo??Infinity;
 // The task's two-second hold (ARM64 0x61f208) and the weapon's reload
 // both run while the target is unavailable. Only the reload follows
 // the gun into the next task, including a timed attachment.
 if(d.gun.hold)d.gun.hold=Math.max(0,d.gun.hold-dt);
 const reloading=advanceReload(d.gun,info.clip,ammo,dt);
 if(reloading){
  d.gun.active=false;d.gun.time=0;
  if(weapon){weapon.rounds=d.gun.rounds;weapon.reload=d.gun.reload;}
 }
 if(!d.gun.reload&&!d.gun.rounds&&ammo>0)d.gun.rounds=Math.min(info.clip,ammo);
 let aim:Vec3,entity:DriveByEntityState|undefined;
 if(d.target.kind==='live'){
  const at=d.target.position();if(!at)return;
  aim={...at,y:at.y+1};
 }else if(d.target.kind==='point')aim=d.target;
 else if(d.target.kind==='scannedPed'){
  entity=d.target.resolve();
  if(!entity){if(!d.target.pending())d.finished=true;return;}
  aim=entity.position;
 }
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
 const live=d.target.kind==='live',rider=live?undefined:world.riderPosition?.(shooter),origin=live?window:rider??p;
 const f=Math.fround,dx=aim.x-origin.x,dy=aim.y-origin.y,dz=aim.z-origin.z;
 const dist=live?Math.hypot(dx,dy,dz):f(Math.hypot(f(dx),f(dy),f(dz)));
 let clear=true;
 if(!live){
  // AITarget (0x627600): abort range is only an exit test after the ped has been strictly inside it.
  if(attached){
   if(!entity){d.finished=true;return;}
  }else if(dist<d.radius)d.reachedAbortRange=true;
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
 const angle=Math.atan2(-(dx*right.x+dz*right.z),dx*right.z-dz*right.x);
 let inArc=clear&&driveByWithinArc(d.style,angle);
 // SetupStaticAnimForNPC chooses a window independently of the seat.
 // In a blind sector keep the last pose, but never fire through it.
 if(clear){
  const sector=Math.floor(((angle+Math.PI/4+2*Math.PI)%(2*Math.PI))/(Math.PI/2));
  const face=(['front','left','back','right'] as const)[sector];
  const lateral=face==='left'||face==='right';
  const abs=Math.abs(angle);
  let chosen:DriveByFace|undefined;
  switch(d.style){
   case 0:chosen='left';break;
   case 1:chosen='right';break;
   case 2:case 3:chosen=d.aimSide?(lateral?face:undefined):(d.style===2?'left':'right');break;
   case 4:chosen=d.aimSide?(lateral?face:undefined)
    :abs>Math.PI/12&&abs<11*Math.PI/12?(angle>0?'left':'right'):undefined;break;
   case 5:chosen='front';break;
   case 6:chosen='back';break;
   case 7:chosen=d.aimSide?(!lateral?face:undefined):abs<5*Math.PI/12?'front':undefined;break;
   case 8:chosen=face;break;
  }
  if(chosen){
   if(d.aimSide&&d.aimSide!==chosen)d.poseSeconds=POSE_HOLD;
   d.aimSide=chosen;
   // Track the moving target between bursts. Bike passengers have their
   // own clip selector gated by the first firing command.
   d.carAim={...aim};
  }
  inArc&&=chosen!==undefined;
 }
 const inRange=(weapon?.ammo??1)>0&&inArc
  &&(live?dist<=Math.min(d.radius,info.weaponRange):dist<info.weaponRange);
 // An attached ped is using the on-foot kill task, with the weapon's
 // animation markers and CTaskSimpleGunControl's rate, even on a moving car.
 const infinite=CHEATS.isActive('infiniteAmmo');
 const fire=!reloading&&(attached
  ?stepMountedNpcGun(d.gun,info,reloadSeconds,dt,inRange,{rate:shooter?.shootingRate??d.fireRate,random:world.random})
  :stepDriveByBurst(d.gun,info.clip,d.fireRate,reloadSeconds,dt,inRange,world.random,ammo,infinite));
 if(weapon&&!reloading){
  if(fire&&!infinite&&ammo<25000){
   weapon.ammo--;
   if(!weapon.ammo)d.gun.reload=0;
  }
  weapon.rounds=d.gun.rounds;
  weapon.reload=d.gun.reload;
 }
 if(d.style!==4&&d.style!==7||d.aimSide)d.poseSeconds=stepPassengerPose(d.poseSeconds,dt,fire);
 d.firing=inRange&&(fire||d.gun.burstLeft>0);
 if(d.firing)d.aimPoint={...aim};
 if(fire){
  d.shotThisStep=true;d.shotAge=0;
  // CWeapon::FireInstantHit uses the firing ped's accuracy, including SET_CHAR_ACCURACY.
  const target=d.target,shotAim=target.kind==='scannedPed'?target.spine()??aim
   :target.kind==='ped'&&target.offset.x===0&&target.offset.y===0&&target.offset.z===0
   ?world.pedShotPosition?.(target.handle)??aim:aim;
  const pillion=world.pillionFirePose?.(shooter),carPose=!pillion&&d.aimSide?world.carFirePose?.(shooter,scriptDriveByCarClip(d)):undefined;
  const pose=pillion||carPose,lateral=d.aimSide==='left'||d.aimSide==='right',shotSide=d.aimSide==='left'?-1:1;
  // Attached gunmen stand at their script offsets. Never fire from a
  // door of the carrier, which may be an aircraft without a usable seat.
  const muzzle=attached?new Vector3(origin.x,origin.y+.5,origin.z):pose?new Vector3(...info.fireOffset).applyMatrix4(pose.matrix):lateral&&d.style===4
   ?new Vector3(p.x+right.x*shotSide,p.y+.75,p.z+right.z*shotSide):window;
  const source=pillion?driveByRayOrigin(muzzle,aim,p,q,pillion,pillion.clip==='pass_driveby_lhs'||pillion.clip==='pass_driveby_rhs',
   pillion.clip==='pass_driveby_lhs'||pillion.clip==='pass_driveby_bwd')
   :carPose?driveByRayOrigin(muzzle,aim,p,q,carPose,lateral,d.aimSide==='left'||d.aimSide==='back'):muzzle;
  // Live targets use the window for range. The shell still belongs to the seated shooter.
  const shotPose:PedShotPose={parent:body,origin:(live?world.riderPosition?.(shooter):rider)??shooter?.mountedPosition?.()??p,
   right:new Vector3(1,0,0).applyQuaternion(new Quaternion().copy(q)),start:source,aim:shotAim};
  const targetSpeed=entity?.targetSpeed;
  const endPoint=npcShotEnd(source,shotAim,info,shooter?.accuracy??60,{
   rangeMultiplier:entity?.rayRangeMultiplier,targetIsPlayer:targetSpeed!==undefined,targetSpeed,
  },world.random);
  const direction=new Vector3(endPoint.x,endPoint.y,endPoint.z).sub(source),lineLength=direction.length();direction.divideScalar(lineLength||1);
  const shot:import('../weapons/skinnedPedBulletLine').PedBulletIntersection|null|undefined=world.bulletLine?world.bulletLine(source,direction,lineLength,body):world.sim.world.castRayAndGetNormal(new RAPIER.Ray(source,direction),lineLength,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,body);
  const cars=[...world.cars()].filter(c=>c!==car);
  const reach=shot?.timeOfImpact??lineLength,tyre=bulletTyreHit(cars,source,direction,reach,{bikes:world.bikes?.(),excludeBody:car.car.body.handle,hitCollider:shot?.collider.handle});
  // A line whose first hit is a car may hand the hit on to one of its occupants, along the whole line.
  const seated=world.seatedShot?.(source,direction,lineLength,car,shot?.collider.parent(),{distance:tyre?.t??reach,tyre:!!tyre,shooter});
  if(seated&&seated.t<=lineLength){
   const at=source.clone().addScaledVector(direction,seated.t);d.shots++;world.onShot?.(muzzle,at,info.type,true,shotPose);seated.hit(info.damage,info.type);
   return;
  }
  const end=source.clone().addScaledVector(direction,tyre?tyre.t:reach);d.shots++;
  world.onShot?.(muzzle,end,info.type,!!shot||!!tyre,shotPose);
  const finish=shot&&!tyre?world.prepareBulletImpact?.(shot,end,info.type,direction,shooter):undefined;let accepted=false;
  if(tyre)tyre.car.burstTyre(tyre.wheel,true,'ped');
  else if(shot?.collider.handle===world.sim.playerCollider.handle)accepted=world.canDamagePlayer?.(shooter,info.type)!==false&&world.sim.damagePlayer(info.damage,false,{weapon:info.type,from:{x:muzzle.x,z:muzzle.z},piece:shot.pedPiece,friendly:world.friendlyWithPlayer?.(shooter)},shooter&&{ped:shooter.damageSource??shooter});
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
}
