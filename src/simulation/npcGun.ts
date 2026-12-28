import {WEAPON_FLAG,type NativeWeaponInfo} from '../weapons/weaponData';
import {gameFrameUseGun,nativeUseGunMarkers,stepNativeUseGun} from '../weapons/nativeUseGunStep';
import {iosRandomIntInRange} from '../engine/nativeRandomRange';
import {CHEATS} from './nativeCheats';
type LeftBlocked=boolean|(()=>boolean);
export interface NpcGunState {time:number;rounds:number;reload:number;active:boolean;
 /** UseGun +0x15, consumed in right (1), left (2) order by SetPedPosition. */
 fireFlags?:number;
 /** Stance of the current on-foot animation, independent of the clip name. */
 useGunCrouched?:boolean;
 /** UseGun lost the reload association during a change of stance. */
 restartReload?:boolean;
 /** CTaskSimpleGunControl: the rounds left in the burst, and the seconds until the next one (m_nextAtkTimeMs). */
 burstLeft?:number;burstFired?:boolean;pause?:number;
 /** UseGun changed the burst to aim. GunControl observes that change on its next tick. */
 interruptedBurst?:boolean;
 /** Seconds already animated in the current 30 Hz frame. */
 frameClock?:number}
/** CTaskSimpleGunControl::DEFAULT_GUN_ATTACK_PERIOD at Android 2.11.311 0x883c34. */
export const GUN_ATTACK_PERIOD_MS=2000;
/** Android 0x6177a4–830 uses two independent low-16-bit draws, the first only for the lower-bound check.
 * Even if the second draw leaves a zero count, UseGun fires the initial shot (0x615408–47c). */
export function npcBurstLength(clip:number,shootingRate:number,random:()=>number=Math.random){
 const rate=shootingRate&0xff;
 if(clip<2||rate>=100)return clip;
 const count=Math.min((rate*0x2224)>>>16,clip);
 if(count-iosRandomIntInRange(random,0,2)<1)return 1;
 return Math.max(1,count-iosRandomIntInRange(random,0,2));
}
/** Android 0x6179c4–a34 uses all 31 rand bits, computes a float32 delay and truncates to whole milliseconds.
 * At zero rate FCVTZU saturates to UINT_MAX, so adding it to a running clock gives an already due deadline. */
export function npcBurstPause(projectile:boolean,shootingRate:number,random:()=>number=Math.random){
 const f=Math.fround,rate=shootingRate&0xff;
 const roll=f(Math.trunc(random()*0x80000000)/0x80000000);
 const duration=f((projectile?2:1)*GUN_ATTACK_PERIOD_MS*f(.75+.5*roll));
 return rate?Math.trunc(f(duration/f(rate/25)))/1000:0;
}
/** GunControl +0x44 is -1 while a burst is outstanding. Once UseGun is no
 * longer firing, the next control tick sets a fresh deadline (0x6176b4–cc,
 * 0x617818–28, 0x6179c4–a34), even when the obstruction has already cleared. */
function stepBurstPause(state:NpcGunState,info:NativeWeaponInfo,dt:number,rate:number,random?:()=>number){
 if(state.interruptedBurst){
  state.interruptedBurst=undefined;
  state.pause=npcBurstPause(info.fire==='projectile',rate,random);
  return true;
 }
 if(!state.pause)return false;
 state.pause=Math.max(0,state.pause-dt);
 return true;
}
/** GunControl selects the burst length before the obstruction test (0x61779c–848,
 * 0x617a5c–80). UseGun aborts the fire animation and never reaches the muzzle
 * marker (0x61526c–2bc). The caller handles a running reload separately. */
export function stepObstructedGun(state:NpcGunState,info:NativeWeaponInfo,dt:number,rate:number,random?:()=>number){
 state.fireFlags=0;
 if(state.reload>0)return false;
 const firingPair=state.active&&state.burstFired&&(info.flags&WEAPON_FLAG.twinPistol);
 state.active=false;state.time=0;
 if(stepBurstPause(state,info,dt,rate,random))return false;
 if(!state.burstLeft&&!firingPair)npcBurstLength(info.clip,rate,random);
 state.burstLeft=0;state.burstFired=false;
 state.interruptedBurst=true;
 return false;
}
// ClearAnim drops the association without redrawing the burst. Carrying
// time into a shorter duck loop can put it permanently past the end marker.
export function syncUseGunStance(state:NpcGunState,crouched:boolean){
 const changed=state.useGunCrouched!==undefined&&state.useGunCrouched!==crouched;
 state.useGunCrouched=crouched;
 if(changed){state.time=0;state.active=false;}
 return changed;
}
function continuousFrame(state:NpcGunState,dt:number){
 state.frameClock=(state.frameClock??0)+dt;
 const frame=state.frameClock>=1/30;if(frame)state.frameClock%=1/30;
 return frame;
}
/** Keep the existing vehicle cadence separate from on-foot UseGun. */
function mountedMarker(state:NpcGunState,info:NativeWeaponInfo,dt:number){
 const loop=info.loop,before=state.time;state.time+=dt;
 let fired=before<=loop.fire&&state.time>loop.fire;
 if(state.time>=loop.end){
  state.time=loop.start+(state.time-loop.end);
  fired ||= loop.fire>=loop.start&&state.time>loop.fire;
 }
 if(info.flags&WEAPON_FLAG.continuousFire)return continuousFrame(state,dt)&&state.time>=loop.fire;
 return fired;
}
/** Native weapon.dat fire marker and loop boundaries. With `burst` (a ped's CPed::m_nWeaponShootingRate, 40 unless set)
 * the gun fires in CTaskSimpleGunControl's bursts with a pause before each; without it, it fires every loop. */
export function stepNpcGun(state:NpcGunState,info:NativeWeaponInfo,reloadSeconds:number,dt:number,engaged:boolean,burst?:{rate:number;random?:()=>number},crouched=false,timing:'useGun'|'mounted'='useGun',leftBlocked:LeftBlocked=false,roundsAtFire=state.rounds){
 state.fireFlags=0;
 if(timing==='useGun')syncUseGunStance(state,crouched);
 if(state.reload>0){state.reload=Math.max(0,state.reload-dt);state.active=false;state.time=0;if(!state.reload)state.rounds=info.clip;return false;}
 if(!burst&&state.interruptedBurst)state.interruptedBurst=undefined;
 if(burst&&(engaged||state.interruptedBurst)&&stepBurstPause(state,info,dt,burst.rate,burst.random)){
  state.active=false;state.time=0;return false;
 }
 // The first engagement starts without a pending attack timer.
 if(!engaged){
  // Losing a firing line does not let the gun-control task skip its next-attack timer.
  if(burst&&state.burstFired)state.pause=npcBurstPause(info.fire==='projectile',burst.rate,burst.random);
  state.time=0;state.active=false;state.burstLeft=0;state.burstFired=false;
  if(state.pause!==undefined)state.pause=Math.max(0,state.pause-dt)||undefined;
  return false;
 }
 const twin=timing==='useGun'&&!!(info.flags&WEAPON_FLAG.twinPistol);
 if(burst){
  state.pause??=0;
  if(!state.burstLeft&&!(twin&&state.active&&state.burstFired))state.burstLeft=npcBurstLength(info.clip,burst.rate,burst.random);
 }
 if(timing==='useGun'&&gameFrameUseGun(info.type)){
  // Play the pose between updates but evaluate the marker and loop reset
  // together, once per game frame. A new association starts at time zero.
  const pending=state.time>0?state.frameClock??0:0;
  const elapsed=pending+dt;
  if(elapsed<1/30){
   state.active=true;state.frameClock=elapsed;state.time+=dt;
   return false;
  }
  state.time-=pending;state.frameClock=0;dt=elapsed;
 }
 state.active=true;
 const unlimited=info.fire==='camera'||CHEATS.isActive('infiniteAmmo');
 let finished=false;
 if(timing==='mounted'){
  if(!mountedMarker(state,info,dt))return false;
  state.fireFlags=1;
  if(burst)state.burstLeft=state.burstLeft!-1;
 }else{
  // Android 0x615354–3cc consumes both markers even if the right hand
  // spent the last burst count. Only loop.end can retire that pair.
  const tick=stepNativeUseGun(info,state.time,dt,{crouched,leftBlocked,rounds:unlimited?undefined:roundsAtFire,
   repeat:!burst,burstLeft:burst?state.burstLeft:undefined,alreadyFired:state.burstFired});
  state.time=tick.time;state.fireFlags=tick.fireFlags;finished=tick.finished;
  if(burst)state.burstLeft=tick.burstLeft;
 }
 const shots=Number(!!(state.fireFlags&1))+Number(!!(state.fireFlags&2));
 if(!shots&&!finished)return false;
 // An empty clip and the last shot of a burst can coincide. Both events end
 // the same burst, so draw the next attack time once and pause after reload.
 // A ready empty clip with reserve fills only when Fire is actually called.
 if(shots)state.rounds=unlimited?roundsAtFire:roundsAtFire-shots;
 const empty=!unlimited&&roundsAtFire<=shots;
 if(empty){state.reload=reloadSeconds;state.active=false;state.time=0;}
 if(burst){
  if(empty||(twin?finished:!state.burstLeft)){
   state.burstLeft=0;state.burstFired=false;state.active=false;state.time=0;
   state.pause=npcBurstPause(info.fire==='projectile',burst.rate,burst.random);
  }else state.burstFired=true;
 }
 return shots>0;
}
/** Vehicle shooters retain their own marker and wrap behavior. */
export function stepMountedNpcGun(state:NpcGunState,info:NativeWeaponInfo,reloadSeconds:number,dt:number,engaged:boolean,burst?:{rate:number;random?:()=>number}){
 return stepNpcGun(state,info,reloadSeconds,dt,engaged,burst,false,'mounted');
}
/** CTaskSimpleUseGun's FIREBURST, separate from the rate-based GunControl bursts.
 * END_LEISURE stops queuing commands; an uninterrupted burst can finish. */
export function stepNpcCommandBurst(state:NpcGunState,command:{shotsLeft:number},info:NativeWeaponInfo,reloadSeconds:number,
 dt:number,canFire:boolean,requestsBurst:boolean,crouched=false,leftBlocked:LeftBlocked=false,roundsAtFire=state.rounds){
 // END_LEISURE may arrive between the two markers of the final pair.
 const {right,left}=nativeUseGunMarkers(info,crouched);
 const finishing=left!==undefined&&state.active&&state.useGunCrouched===crouched&&state.time>right&&state.time<=left;
 if(!canFire||state.reload>0&&!requestsBurst)command.shotsLeft=0;
 else if(!state.reload&&requestsBurst&&command.shotsLeft===0&&!finishing)command.shotsLeft=3;
 const fired=stepNpcGun(state,info,reloadSeconds,dt,canFire&&(command.shotsLeft>0||finishing),undefined,crouched,'useGun',leftBlocked,roundsAtFire);
 if(fired)command.shotsLeft=Math.max(0,command.shotsLeft-(state.fireFlags===3?2:1));
 return fired;
}
/** The shotguns, whose shot takes no random end point (their pellets spread instead). */
export const SHOTGUN_TYPES:ReadonlySet<number>=new Set([25,26,27]);
/** CWeapon::FireInstantHit's line for a ped that is not the player, aiming at a target (the iOS executable's, at
 * 0x100494b6c; SA's is unreversed): the line runs from the muzzle through the target to the weapon's range, times
 * TargetWeaponRangeMultiplier (3 for a non-bike vehicle or a ped seated in or attached to one), and its end moves by
 * spread × (U(±0.2), U(±0.2), U(±0.1)) native units, spread being (100 − CPed::m_nWeaponAccuracy) over the weapon.dat
 * row's accuracy (none for a shotgun); against the player it is scaled by 0.8 + 0.3 × min(his speed, 0.33) / 0.33 (units
 * a frame). So the error is fixed at the range's end, an angle that does not grow with the target's distance, and the
 * shooter's own movement does not enter. Renderer axes in and out (native x, y, z are x, −z, y). */
export function npcShotEnd(start:{x:number;y:number;z:number},target:{x:number;y:number;z:number},info:{type:number;weaponRange:number;accuracy:number},accuracy:number,
 o:{targetIsPlayer?:boolean;targetSpeed?:number;rangeMultiplier?:number}={},random:()=>number=Math.random){
 const f=Math.fround,dx=target.x-start.x,dy=target.y-start.y,dz=target.z-start.z,length=Math.max(Math.sqrt(dx*dx+dy*dy+dz*dz),.01),reach=f(info.weaponRange*(o.rangeMultiplier??1));
 const end={x:start.x+dx/length*reach,y:start.y+dy/length*reach,z:start.z+dz/length*reach};
 let spread=SHOTGUN_TYPES.has(info.type)?0:f((100-accuracy)/info.accuracy);
 if(spread>0&&o.targetIsPlayer)spread=f(spread*(.8+.3*Math.min(o.targetSpeed??0,.33)/.33));
 if(spread>0){end.x+=spread*(random()*.4-.2);end.z-=spread*(random()*.4-.2);end.y+=spread*(random()*.2-.1);}
 return end;
}
/** SetUpPelletCol (iOS 0x100499000, Android arm64 0x6FED58): a shotgun's pellets (eight for the SPAS 12, fifteen otherwise), the first down the
 * line and each other at a random angle and a distance from it of U(0.2, 1) × the depth, |hit − start| × 1.3 × the
 * spread rate (0.05 over the weapon's accuracy). */
export const shotgunPelletCount=(type:number)=>type===27?8:15;
export function shotgunPelletOffset(depth:number,random:()=>number=Math.random){
 const angle=random()*2*Math.PI-Math.PI,r=.2*depth+random()*.8*depth;
 return {across:Math.cos(angle)*r,up:Math.sin(angle)*r};
}

type Position={x:number;y:number;z:number};
/** SetUpPelletCol (PC 0x73CA4C). For steep shots use the shooter's
 * horizontal forward vector instead of world up. Otherwise a shot straight
 * up or down collapses every pellet onto the same point. Browser axes. */
export function shotgunPelletFrame(direction:Position,heading:number){
 const {x,y,z}=direction;
 const steep=Math.abs(y)>.9;
 // Android 0x6ff008–070 uses shooter forward × shot for a steep shot,
 // and shot × world up otherwise. Negate the latter reference axis.
 const ax=steep?Math.sin(heading):0,ay=steep?0:-1,az=steep?Math.cos(heading):0;
 const rx=ay*z-az*y,ry=az*x-ax*z,rz=ax*y-ay*x,len=Math.hypot(rx,ry,rz)||1;
 const right={x:rx/len,y:ry/len,z:rz/len};
 return {right,up:{x:right.y*z-right.z*y,y:right.z*x-right.x*z,z:right.x*y-right.y*x}};
}

export type ShotTarget='player'|'bike'|'vehicle'|'ped'|'point';
/** CWeapon::TargetWeaponRangeMultiplier and FireInstantHit. Only a player target
 * receives player movement spread. A nearby pedestrian or coordinate never does. */
export function npcTargetOptions(target:ShotTarget,playerSpeed=0,inNonBike=false){
 return {targetIsPlayer:target==='player',targetSpeed:playerSpeed,
  rangeMultiplier:target==='vehicle'||target==='player'&&inNonBike?3:1};
}

/** CTaskComplexKillPedOnFootArmed::CreateFirstSubTask and ControlSubTask.
 * Use actor origins for range and the intended victim's motion for closing speed.
 * A stationary order still obeys the outer firing range. */
export function armedAttack(shooting:boolean,secondsSinceShot:number,range:number,stationary:boolean,
 origin:Position,heading:number,target:{position:Position;previous:Position}){
 const q=target.position,x=q.x-origin.x,y=q.y-origin.y,z=q.z-origin.z;
 const d2=x*x+y*y+z*z,r2=range*range;
 if(d2>=r2)return false;
 if(stationary)return true;
 if(shooting)return d2<r2/4||secondsSinceShot<2;
 if(d2<=r2/16)return true;
 if(d2>r2/4)return false;
 return secondsSinceShot>=2||(q.x-target.previous.x)*Math.sin(heading)+(q.z-target.previous.z)*Math.cos(heading)<0;
}
