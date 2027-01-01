import {Quaternion,Vector3} from 'three';
import {driveByRightSeat,openDriveByWindow,passengerReturn,stepPassengerTorso,type PassengerTorso,canLeanOut,driveByRayOrigin,pillionClipForFace,pillionClips,pillionDriveByClip,scriptDriveByCarClip,type DriveByFace,type DriveByFirePose,type DriveBySide,type PillionDriveByClip} from './passengerDriveBy';
export {pillionDriveByClip,isPillionDriveByClip,scriptDriveByCarClip} from './passengerDriveBy';
import {npcShotEnd,stepMountedNpcGun,type NpcGunState} from './npcGun';
import {CHEATS} from './nativeCheats';
import {killPedDeadlineMs} from './nativeScriptedPedTasks';
import {applyNpcVehicleHits,traceNpcBullet} from '../weapons/npcBullet';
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
export type DriveByGun=NpcGunState&{burstLeft:number;toShot?:number;hold?:number};
interface DriveByWeapon {ammo:number;rounds?:number;reload?:number}
/** CWeapon::Update runs even when there is no longer a drive-by task. */
export function stepDriveByReload(weapon:DriveByWeapon,clip:number,dt:number){
 advanceReload(weapon,clip,weapon.ammo,dt);
}
export function advanceDriveByGun(gun:DriveByGun,clip:number,ammo:number,dt:number){
 // Consume the step that ends the hold exactly once, even when dt
 // divides two seconds with a small floating-point remainder.
 const held=!!gun.hold;
 if(gun.hold)gun.hold=gun.hold<=dt+1e-8?0:gun.hold-dt;
 const reloading=advanceReload(gun,clip,ammo,dt);
 if(reloading){gun.active=false;gun.time=0;}
 if(!gun.reload&&!gun.rounds&&ammo>0)gun.rounds=Math.min(clip,ammo);
 return reloading||held;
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
 side:DriveBySide;aimSide?:DriveByFace;carAim?:Vec3;torso?:PassengerTorso;gun:DriveByGun;gunType?:number;seconds:number;aimPoint?:{x:number;y:number;z:number};shots:number;shotAge?:number;shotThisStep:boolean;
 /** Seconds within the seated animation, independent of the task lifetime. */
 poseSeconds:number;poseBlend?:number;returnDuration?:number;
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
 riderShoulderHeight?:(shooter:DriveByShooter|undefined)=>number|undefined;
 pillionClipDuration?:(block:'bike_dbz'|'quad_dbz',clip:PillionDriveByClip)=>number|undefined;
 carClipDuration?:(clip:string)=>number|undefined;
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
// ManageAnim switches to AIM for 100 ms. ProcessPed can only unpause
// the new clip once its blend passes ATTACK_ANIM_BLENDED_IN as well.
const BLEND_RATE=4,WINDOW_CHANGE_DELAY=Math.max(.1,.9/BLEND_RATE);
export function stepDriveByBlend(blend=0,dt:number){return Math.min(1,blend+BLEND_RATE*dt);}
export function passengerAiming(blend:number|undefined,seconds:number){return (blend??0)>.5||seconds===POSE_HOLD;}
const LOOP_TIME=1/6,MARKER_DELAY=1/30;
/** ManageAnim switches directly to the aim frame and discards the old burst. */
export function changeDriveByWindow(gun:DriveByGun){
 gun.burstLeft=0;
 gun.toShot=WINDOW_CHANGE_DELAY+MARKER_DELAY;
 return POSE_HOLD;
}
export function stepPassengerPose(seconds:number,dt:number,marker:boolean){
 if(marker)return POSE_MARKER;
 const next=seconds+dt;
 if(seconds<=POSE_HOLD)return Math.min(next,POSE_HOLD);
 return next>=POSE_END?POSE_HOLD:next;
}
/** LookForTarget tests the selected clip, including the first forced
 * window of a START_FROM order. TaskAttack.cpp:6214 uses an inclusive
 * OR for the rear clip, which admits every wrapped angle. */
function driveByWithinArc(face:DriveByFace,angle:number){
 switch(face){
 case 'front':return Math.abs(angle)<=Math.PI/4;
 case 'left':return angle>=Math.PI/4&&angle<=3*Math.PI/4;
 case 'right':return angle>=-3*Math.PI/4&&angle<=-Math.PI/4;
 case 'back':return true;
 }
}
/** The drive-by pose's fire marker is one frame into its five-frame loop at 30 Hz. Frequency sets the attack delay. */
export function stepDriveByBurst(gun:DriveByGun,clip:number,frequency:number,reloadSeconds:number,dt:number,ready:boolean,random:()=>number,ammo:number,infinite:boolean,poseSeconds:number){
 const attackDelay=()=>.2+((100-frequency)*.1-.2)*random();
 if(gun.hold)return false;
 if(!ready||!frequency){
  if(gun.burstLeft){gun.burstLeft=0;gun.toShot=undefined;}
  return false;
 }
 // ManageAnim plays the initial aim up to ANIM_LOOP_START before
 // ProcessPed can resume the clip. The attack timer can run concurrently.
 gun.toShot??=Math.max(POSE_MARKER-poseSeconds,attackDelay()+MARKER_DELAY);
 gun.toShot-=dt;
 if(gun.toShot>1e-8)return false;
 if(!gun.burstLeft)gun.burstLeft=2+Math.floor(random()*Math.max(0,Math.floor(clip/2)-1));
 gun.burstLeft--;
 if(!infinite&&--gun.rounds<=0){
  if(ammo>1){gun.reload=reloadSeconds;gun.hold=2;}
  gun.burstLeft=0;
 }
 // Even the last shot must finish the loop before the next burst.
 // At loop end the reload command replaces the attack timer. Its
 // two-second hold runs in advanceDriveByGun, including frames without
 // a target. Keep the marker-to-marker loop, without a second delay.
 gun.toShot+=LOOP_TIME+(gun.burstLeft||gun.hold?0:attackDelay());
 return true;
}
// AITarget (0x627600). A task can start far away. Equality at the
// boundary neither arms the exit test nor ends an existing attack.
export function driveByOutOfRange(task:{reachedAbortRange:boolean},distance:number,radius:number){
 if(distance<radius)task.reachedAbortRange=true;
 return task.reachedAbortRange&&distance>radius;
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
 // ProcessPed (TaskAttack.cpp:5895–5917) resolves the car door on
 // first use. The SCM side is a fallback for drivers and extra seats.
 if(d.seconds===dt&&!attached&&typeof shooter?.seat==='number'&&!('isBike' in car)){
  d.side=driveByRightSeat(shooter.seat,d.side==='right')?'right':'left';
  openDriveByWindow(car,shooter.seat);
 }
 if(d.gunType!==info.type){
  d.gunType=info.type;
  d.gun={rounds:Math.min(info.clip,weapon?.ammo??info.clip,weapon?.rounds??info.clip),reload:weapon?.reload??0,burstLeft:0,time:0,active:false};
 }
 const ammo=weapon?.ammo??Infinity;
 // The task's two-second hold (ARM64 0x61f208) and the weapon's reload
 // both run while the target is unavailable. Only the reload follows
 // the gun into the next task, including a timed attachment.
 const reloading=advanceDriveByGun(d.gun,info.clip,ammo,dt);
 if(reloading&&weapon){weapon.rounds=d.gun.rounds;weapon.reload=d.gun.reload;}
 // LookForTarget requests END_NOW. An installed car association resumes
 // past the hold and releases the task when it is deleted. The weapon
 // still reloads, but reacquiring a target cannot resume this burst.
 const rear='isBike' in car&&typeof shooter?.seat==='number'?car.quad?'quad_dbz':'bike_dbz':undefined;
 const endAttack=()=>{
  const duration=d.returnDuration??(!attached&&d.aimSide&&d.poseSeconds>0
   ?rear?world.pillionClipDuration?.(rear,pillionClipForFace(d.aimSide))
    :'isBike' in car?undefined:world.carClipDuration?.(scriptDriveByCarClip(d))
   :undefined);
  if(!duration){d.finished=true;return;}
  d.returnDuration=duration;
  const tail=passengerReturn(d.poseSeconds,d.poseBlend??1,dt,duration);
  d.poseSeconds=tail.seconds;d.poseBlend=tail.blend;
  d.finished=!tail.blend;
 };
 if(d.returnDuration)return endAttack();
 let aim:Vec3,entity:DriveByEntityState|undefined;
 if(d.target.kind==='live'){
  const at=d.target.position();if(!at)return;
  aim={...at,y:at.y+1};
 }else if(d.target.kind==='point')aim=d.target;
 else if(d.target.kind==='scannedPed'){
  entity=d.target.resolve();
  if(!entity){if(!d.target.pending())endAttack();return;}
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
  if(attached){
   if(!entity){d.finished=true;return;}
  }else if(driveByOutOfRange(d,dist,d.radius))return endAttack();
  if(entity&&entity.health<=0)return endAttack();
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
 let inArc=false;
 // LookForTarget and the vehicle clearance projection use the entity
 // matrix. AimGun and Fire use SPINE1 unless SCM gave an explicit offset.
 const target=d.target;
 const resolveAim=()=>target.kind==='scannedPed'?target.spine()??aim
  :target.kind==='ped'&&target.offset.x===0&&target.offset.y===0&&target.offset.z===0
  ?world.pedShotPosition?.(target.handle)??aim:aim;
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
   if(d.aimSide&&d.aimSide!==chosen){
    // Attached shooters use their own gun task.
    d.poseSeconds=attached?POSE_HOLD:changeDriveByWindow(d.gun);
    d.poseBlend=0;
   }
   d.aimSide=chosen;
   // Keep tracking the moving target between bursts, including on the rear saddle.
   d.carAim={...(attached?aim:resolveAim())};
  }
  inArc=chosen!==undefined&&driveByWithinArc(chosen,angle);
 }
 const inRange=(weapon?.ammo??1)>0&&inArc
  &&(live?dist<=Math.min(d.radius,info.weaponRange):dist<info.weaponRange);
 // An attached ped is using the on-foot kill task, with the weapon's
 // animation markers and CTaskSimpleGunControl's rate, even on a moving car.
 const infinite=CHEATS.isActive('infiniteAmmo');
 const fire=!reloading&&(attached
  ?stepMountedNpcGun(d.gun,info,reloadSeconds,dt,inRange,{rate:shooter?.shootingRate??d.fireRate,random:world.random})
  :stepDriveByBurst(d.gun,info.clip,d.fireRate,reloadSeconds,dt,inRange,world.random,ammo,infinite,d.poseSeconds));
 if(weapon&&!reloading){
  if(fire&&!infinite&&ammo<25000){
   weapon.ammo--;
   if(!weapon.ammo)d.gun.reload=0;
  }
  weapon.rounds=d.gun.rounds;
  weapon.reload=d.gun.reload;
 }
 // Before the first clear sight check no animation has been selected.
 if(d.aimSide&&(d.poseSeconds>0||dist<info.weaponRange))d.poseSeconds=stepPassengerPose(d.poseSeconds,dt,fire);
 // The seated clip blends at four per second. The PC task points the
 // torso above half blend or while holding aim. Keep the gun arm authored.
 if(d.poseSeconds>0)d.poseBlend=stepDriveByBlend(d.poseBlend,dt);
 if(!attached&&d.aimSide&&d.carAim&&passengerAiming(d.poseBlend,d.poseSeconds)&&(rear||!('isBike' in car))){
  // AimGun uses the seated ped's horizontal position and upper-arm height.
  // Only motorcycles add the lean and road grade to the desired pitch.
  const from=live&&rear?world.riderPosition?.(shooter)??origin:origin;
  const height=rear==='bike_dbz'?world.riderShoulderHeight?.(shooter)??from.y:from.y;
  d.torso=stepPassengerTorso(d.torso,{block:rear??'drivebys',face:d.aimSide},from,height,d.carAim,q,
   'isBike' in car?car.lean:0);
 }
 d.firing=inRange&&(fire||d.gun.burstLeft>0);
 if(d.firing)d.aimPoint={...aim};
 if(fire){
  d.shotThisStep=true;d.shotAge=0;
  // CWeapon::FireInstantHit uses the firing ped's accuracy, including SET_CHAR_ACCURACY.
  const shotAim=attached?resolveAim():d.carAim??aim;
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
  const cars=[...world.cars()].filter(c=>c!==car),bikes=[...world.bikes?.()??[]];
  const {shot,tyre,seated,end,shotDamage,contacts}=traceNpcBullet(source,direction,lineLength,heading,info,{
   sim:world.sim,body,vehicle:car,cars,bikes,shooter,bulletLine:world.bulletLine,seatedShot:world.seatedShot,random:world.random,
  });
  d.shots++;
  world.onShot?.(muzzle,end,info.type,!!shot||!!tyre||!!seated,shotPose);
  if(seated){seated.hit(shotDamage,info.type);return;}
  const finish=shot&&!tyre?world.prepareBulletImpact?.(shot,end,info.type,direction,shooter,contacts):undefined;let accepted=false;
  if(tyre)tyre.car.burstTyre(tyre.wheel,true,'ped');
  else if(shot?.collider.handle===world.sim.playerCollider.handle)accepted=world.canDamagePlayer?.(shooter,info.type)!==false&&world.sim.damagePlayer(shotDamage,false,{weapon:info.type,from:{x:muzzle.x,z:muzzle.z},piece:shot.pedPiece,friendly:world.friendlyWithPlayer?.(shooter)},shooter&&{ped:shooter.damageSource??shooter});
  else if(shot){
   const hitBody=shot.collider.parent()?.handle;
   const hitCar=cars.find(c=>hitBody===c.car.body.handle)??bikes.find(b=>b!==car&&hitBody===b.car.body.handle);
   if(hitCar)applyNpcVehicleHits(hitCar,shot,end,info,contacts,shooter,'isBike' in car&&car.isBike);
   else accepted=world.hitPed(shot.collider.handle,shotDamage,info.type,{x:direction.x,z:direction.z},end,shot.pedPiece,shooter);
  }
  finish?.(accepted);
 }
}
