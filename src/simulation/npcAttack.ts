import {iosRandomIntInRange} from '../engine/nativeRandomRange';
import type {ArmedSeek} from './armedSeek';
import type {AttackSight} from './npcAttackSight';

/** Each new request starts a fresh SeekEntity. A fixed point instead uses
 * GoToPointAndStandStill, in renderer coordinates at the target's feet. */
export type ArmedSeekRequest=ArmedSeek;

/** Persistent fields of CTaskComplexKillPedOnFootArmed. */
export interface ArmedFootAttack {
 sight?:AttackSight;
 waitUntilMs?:number;
 startedMs?:number;
 attackUntilMs?:number;
 /** The current subtask is ThrowControl (0x3fd). */
 throwing?:boolean;
 /** +0x24 survives the transition from either control task to seek. */
 lastControlMs?:number;
 /** +0x68 measures repeated failed seek completions. */
 blockedSinceMs?:number;
 seek?:ArmedSeekRequest;
 finishing?:boolean;
 side?:-1|1;
 advance?:boolean;
 moveUntilMs?:number;
 lastDuckMoveMs?:number;
 reverse?:boolean;
 duckUntilMs?:number;
}

export interface ArmedFootOptions {
 targetMelee:boolean;
 /** CWeaponInfo +0x19 bit 0 selects ThrowControl at creation. */
 throwing?:boolean;
 /** True when the existing ThrowControl has finished its secondary task. */
 throwFinished?:boolean;
 /** Default is the soft stay flag. Hard stay takes priority over free movement. */
 free?:boolean;
 hardStay?:boolean;
 /** Negative dot product of target velocity and attacker's forward axis. */
 targetApproaching?:boolean;
 targetInWater?:boolean;
 inLeaderFiringLine?:()=>boolean;
 /** GunControl +0x49 copies UseGun +0x14 (0x617610–18), set on a
  * suppressed gun pose at 0x6152ac. Separate from the LOS check. */
 gunBlocked?:boolean;
 seekFinished?:(request:ArmedSeekRequest)=>boolean;
 /** A clear point 1.5 m perpendicular to the attacker-to-target vector, at the target. */
 seekOffset?:(side:-1|1)=>ArmedSeekRequest['point'];
 grouped?:boolean;
 targetPlayer?:boolean;
 /** Present for native ped type 6, including mission-created cops. */
 pursuingCops?:number;
 say?:(context:number,delayMs?:number)=>boolean|void;
 reply?:(context:44,delayMs:3500)=>void;
 competence?:number;
 notAllowedToDuck?:boolean;
 /** True once the ending GunControl subtask can be replaced. */
 ready?:()=>boolean;
 /** From the ped's origin along its right axis, testing buildings, vehicles and objects. */
 sideClear:(side:-1|1,metres:2.5)=>boolean;
 duck?:(ms:6000|2500)=>void;
 clearDuck?:()=>void;
 /** CTaskManager::GetTaskSecondary(1), the secondary duck slot. */
 secondaryBusy?:boolean;
 heldCover?:{
  type:number;
  stillValid:()=>boolean;
  /** Horizontal distance from shooter to the resolved point, absent if resolution failed. */
  distance:()=>number|undefined;
  release:()=>void;
 };
 /** The host reserves the point, checks the raised coordinates, releases a failed
  * reservation, and takes over movement on success. The distance limit is horizontal. */
 findCover?:(initial:boolean,mode:boolean,maxDistance?:number)=>boolean|{type:number};
}

type ControlOptions=Pick<ArmedFootOptions,'grouped'|'say'|'throwing'>;

/** GoToPoint (0x384) completion at 0x61d6fc–700 jumps to 0x61d7f0.
 * There is no half-range or cover roll on arrival. */
export function armedFootArrived(state:ArmedFootAttack,nowMs:number,visible:boolean,random:()=>number=Math.random,options?:ControlOptions){
 clearAttack(state);
 state.blockedSinceMs=undefined;
 return visible?startControl(state,nowMs>>>0,random,options):pause(state,nowMs>>>0);
}

/** Android 2.11.311 CTaskComplexKillPedOnFootArmed. The caller supplies
 * LineOfSightClearForAttack. A true result authorizes gunfire or keeps
 * ThrowControl active. The secondary throw animation releases the projectile. */
export function armedFootAttack(state:ArmedFootAttack,nowMs:number,distanceSq:number,range:number,
 sight:boolean|(()=>boolean),random:()=>number=Math.random,options?:ArmedFootOptions){
 const f=Math.fround,now=nowMs>>>0,d2=f(distanceSq),r=f(range);
 const distance=f(Math.sqrt(d2));
 const free=options?.free&&!options.hardStay;
 // A probe changes the task's sight timers. Do not sample it before a
 // successful cover search or while a timed subtask is still running.
 let result:boolean|undefined;
 const visible=()=>result??=typeof sight==='function'?sight():sight;
 if(state.seek)return controlSeek(state,state.seek,now,distance,r,visible,random,options);
 if(state.duckUntilMs!==undefined){
  // 0x6972c0–304, 0x61d820–858: the standalone duck ends strictly after
  // its timer and branches on sight, clearing bIsDucking.
  if(now<=state.duckUntilMs)return false;
  options?.clearDuck?.();
  return armedFootArrived(state,now,visible(),random,options);
 }
 if(state.waitUntilMs!==undefined){
  // 0x42e370 and 0x61d760–81c: once the pause is over, BOTH stay flags allow the full range.
  if(now<state.waitUntilMs)return false;
  if(free){
   // 0x61d85c–8a0: a free guard retries the pursuit even if visibility has changed.
   options.say?.(144);
   startStandardSeek(state,now,options);
   if(!state.blockedSinceMs)state.blockedSinceMs=now;
   return false;
  }
  if(d2>=f(r*r)||!visible())return pause(state,now);
  return startControl(state,now,random,options);
 }
 const competence=options?.competence??1;
 const draw=()=>iosRandomIntInRange(random,0,65536);
 if(state.startedMs===undefined){
  // CreateFirstSubTask 0x61ca34–cb64 draws before checking competence or distance.
  if(options&&!options.hardStay&&(draw()&1)&&competence>=1&&(distance>30||distance>6&&!options.targetMelee)
   &&options.findCover?.(true,false))return takeCover(state,options);
  // 0x61cb68–c8: free pursuit starts without a sight probe beyond half range.
  const far=d2>f(f(.25*r)*r);
  if(free&&(far||!visible()))return startStandardSeek(state,now,options);
  // With stay set, a clear outer-half shot pauses. An obstructed
  // non-throwing guard still creates gun control, initially with command 0.
  if(visible()?far:!options||options.throwing)return pause(state,now);
  startControl(state,now,random,options);
  return visible();
 }

 const wasThrowing=state.throwing;
 if(wasThrowing){
  // 0x61e46c–478 leaves 0x3fd alone. Once ThrowControl finishes, both
  // 0x3fc and 0x3fd enter the same next-subtask code at 0x61d708–14.
  if(!options?.throwFinished)return true;
  state.throwing=undefined;
 }else{
  // 0x61e588–604: these deadlines are measured from GunControl creation, independent of hits.
  if(options?.grouped)options.say?.(207);
  const farExpired=distance>r*.5&&now>((state.startedMs+2500)>>>0);
  const attackExpired=distance>4&&state.attackUntilMs!==undefined&&now>state.attackUntilMs;
  if(!state.finishing&&distance<=r&&(options?.hardStay||!farExpired&&!attackExpired)&&visible())return true;
  if(options?.ready&&!options.ready()){state.finishing=true;return false;}
  state.finishing=undefined;
 }

 // 0x61d714–758, 0x61d8a8–cc: inside three metres restart directly.
 // Beyond the preferred distance soft stay pauses instead of seeking.
 const held=options?.heldCover;
 let coverType=held?.type;
 if(options?.hardStay||distance>=3&&distance>Math.min(f(f(.8)*r),23)){
  if(free)startSeek(state,now,Math.min(f(f(.6)*r),20));
  else pauseAfterAttack();
  return finish();
 }
 if(options&&distance>=3){
  // 0x61d934–950, 0x61da98–aec: an interrupted use-gun pose closes to 2 m.
  if(free&&!wasThrowing&&options.gunBlocked){
   options.say?.(144);
   startSeek(state,now,2);
   return finish();
  }
  if(!options.targetMelee){
   // Unresolved points stay reserved until a new search.
   const gap=held?.stillValid()?held.distance():undefined;
   if(held&&gap!==undefined){
    if(f(gap)<.75&&useHeldCover(state,options,held.type,now,distance,draw))return finish();
    releaseCover();
   }
   // 0x61db34–dcac. A failed cover search falls through to strafing.
   if(distance>6&&competence>=1&&(draw()&1)){
    releaseCover();
    const reservation=options.findCover?.(false,competence===2,f(.75*r));
    if(reservation){
     coverType=reservation===true?undefined:reservation.type;
     if(options.grouped)options.say?.(65);
     takeCover(state,options);
     return finish();
    }
   }
  }
  // 0x61dcbc–dea0: a soft stay consumes the same draw but skips the move.
  // Even a newly created seek still allows the independent strafe roll.
  if(distance>10){
   const choice=draw()&3;
   if(free&&choice===0){
    options.say?.(144);
    startSeek(state,now,f(distance-4));
   }else if(free&&choice===1){
    state.side=undefined;
    state.advance=true;
    state.reverse=false;
    state.moveUntilMs=(now+2000)>>>0;
   }
  }
  if(distance>5)tryStrafe(state,now,draw,options.sideClear);
  if(state.seek)return finish();
  if(!visible()){
   // 0x61deb8–dee4 can replace the chosen side without a second probe.
   tryStrafe(state,now,draw);
   pauseAfterAttack();
   return finish();
  }
 }else if(!options&&!visible())return pause(state,now);
 // A restart within 3 m can bypass the earlier sight test. CreateSubTask
 // still samples sight for the initial gun command before resetting +0x60.
 if(!options?.throwing)visible();
 startControl(state,now,random,options);
 return finish();

 function pauseAfterAttack(){
  pause(state,now);
  state.lastControlMs=now; // 0x61df04
 }
 function releaseCover(){
  if(coverType===undefined)return;
  held?.release();
  coverType=undefined;
 }
 function finish(){
  state.blockedSinceMs=undefined;
  // 0x61df08–94: the chance draw follows subtask creation (including Pause).
  if(options&&(draw()&1)&&competence>=1&&!options.notAllowedToDuck&&coverType!==1&&coverType!==2)options.duck?.(6000);
  return state.startedMs!==undefined&&(!!state.throwing||visible());
 }
}

function startSeek(state:ArmedFootAttack,now:number,radius:number,point?:ArmedSeekRequest['point']){
 state.waitUntilMs=state.startedMs=state.attackUntilMs=undefined;
 state.seek={startedMs:now,radius,point};
 return false;
}

/** CreateSubTask(0x38b), 0x61d0d4–1fc, 0x61d288–554. Only the standard
 * seek shrinks after successive arrivals without a clear line of fire. */
function startStandardSeek(state:ArmedFootAttack,now:number,options:ArmedFootOptions){
 const elapsed=state.blockedSinceMs?(now-state.blockedSinceMs)>>>0:0;
 let radius=6,point:ArmedSeekRequest['point'];
 if(elapsed>8000){
  point=options.seekOffset?.(-1)??options.seekOffset?.(1);
  radius=point ? .5 : 1;
 }else if(elapsed>=3000){
  radius=Math.fround(6+Math.fround(-5*(elapsed-3000)/5000));
 }
 if(options.targetPlayer){
  // 0x61d314–350, 0x61d420–4f4: only the cop branch tests the
  // return of Say before requesting the player's delayed answer.
  if(options.pursuingCops!==undefined){
   if(options.say?.(options.pursuingCops<2?199:43)===true)options.reply?.(44,3500);
  }else if(options.grouped)options.say?.(43);
 }
 return startSeek(state,now,radius,point);
}

/** 0x61e474–528 and 0x61e6c4–740 can replace SeekEntity before it arrives.
 * GoToPointAndStandStill (0x387) only shares its completion branch. */
function controlSeek(state:ArmedFootAttack,request:ArmedSeekRequest,now:number,distance:number,range:number,
 visible:()=>boolean,random:()=>number,options?:ArmedFootOptions){
 if(!request.point){
  const elapsed=(now-(state.lastControlMs??0))>>>0;
  const close=distance<range*.5&&(options?.targetApproaching||elapsed>2000);
  if(options?.inLeaderFiringLine?.()||((close||options?.hardStay||options?.targetInWater)&&visible())){
   const canFire=options?.throwing||visible();
   startControl(state,now,random,options);
   return canFire;
  }
  if(options?.grouped)options.say?.(65);
 }
 if(!options?.seekFinished?.(request))return false;
 // 0x61d6c8–dc: completion tests sight regardless of distance.
 state.seek=undefined;
 if(!visible()){
  if(!state.blockedSinceMs)state.blockedSinceMs=now;
  return pause(state,now);
 }
 state.blockedSinceMs=undefined;
 return startControl(state,now,random,options);
}

/** 0x61d954–db20. A side point allows a peek and return. Type zero
 * can start a primary duck when the secondary duck slot is free. */
function useHeldCover(state:ArmedFootAttack,options:ArmedFootOptions,type:number,now:number,distance:number,draw:()=>number){
 if(type!==0){
  // 0x61d9fc–a08 consumes the peek draw before rejecting a throwable.
  if((draw()&1)||options.throwing)return false;
  state.advance=undefined;
  state.side=type===1?-1:1;
  state.moveUntilMs=(now+2500)>>>0;
  state.reverse=true;
  state.lastControlMs=state.startedMs=now;
  state.attackUntilMs=(now+5000)>>>0;
  options.clearDuck?.();
  return true;
 }
 if(distance>=12||options.notAllowedToDuck||(draw()&3)||options.secondaryBusy)return false;
 options.say?.(85);
 clearAttack(state);
 state.duckUntilMs=(now+2500)>>>0;
 options.duck?.(2500);
 return true;
}

function tryStrafe(state:ArmedFootAttack,now:number,draw:()=>number,sideClear?:ArmedFootOptions['sideClear']){
 if(draw()&3)return;
 const side=draw()&1?1:-1;
 const blocked=sideClear&&!sideClear(side,2.5);
 state.advance=undefined;
 state.side=blocked?(side===1?-1:1):side;
 state.moveUntilMs=(now+2000)>>>0;
 state.reverse=false;
}

function startControl(state:ArmedFootAttack,now:number,random:()=>number,options?:ControlOptions){
 // 0x61cfc4 branches to 0x61d260 for ThrowControl(target, nullptr),
 // skipping the attack deadline draw and the grouped line at 0x61d070.
 state.waitUntilMs=undefined;
 state.seek=undefined;
 state.lastControlMs=state.startedMs=now;
 state.throwing=options?.throwing;
 state.attackUntilMs=state.throwing?undefined:(now+iosRandomIntInRange(random,4000,8000))>>>0;
 if(!state.throwing&&options?.grouped)options.say?.(207);
 // 0x61d27c clears only the blocked timestamp. The held-cover branch
 // constructs GunControl directly and does not clear its sight cache.
 if(state.sight)state.sight.blockedMs=0;
 return true;
}

function clearAttack(state:ArmedFootAttack){
 state.waitUntilMs=state.startedMs=state.attackUntilMs=state.moveUntilMs=state.duckUntilMs=undefined;
 state.throwing=undefined;
 state.seek=undefined;
 state.advance=undefined;
 state.side=undefined;
 state.reverse=undefined;
 state.finishing=undefined;
}

function takeCover(state:ArmedFootAttack,options:ArmedFootOptions){
 clearAttack(state);
 options.duck?.(6000);
 return false;
}

/** ControlSubTask 0x61e620–6c0, 0x61e744–888. Native ControlGunMove /
 * ControlDuckMove local input: positive X is right and positive Y retreats. */
export function armedFootMovement(state:ArmedFootAttack,nowMs:number,distanceSq:number,
 options:{ducking:boolean;targetInWater?:boolean;hardStay?:boolean;ready?:()=>boolean}):{x:-1|0|1;y:-1|0|1}{
 const still={x:0,y:0} as const,now=nowMs>>>0;
 if(state.startedMs===undefined||state.throwing||options.hardStay||options.targetInWater||options.ready?.()===false)return still;
 if(state.advance&&state.moveUntilMs!==undefined&&now<state.moveUntilMs)return {x:0,y:-1};
 if(state.side!==undefined&&state.moveUntilMs!==undefined&&now<state.moveUntilMs){
  if(options.ducking){
   // A duck roll requires strictly more than 3 seconds since the previous command.
   if(now<=(((state.lastDuckMoveMs??0)+3000)>>>0))return still;
   state.lastDuckMoveMs=now;
  }
  return {x:state.side,y:0};
 }
 if(Math.fround(Math.sqrt(Math.fround(distanceSq)))<4)return {x:0,y:1};
 if(state.reverse&&state.side!==undefined){
  // 0x61e768–7a8 arms the opposite leg, with zero input on the transition frame.
  state.side=state.side===1?-1:1;
  state.reverse=false;
  state.moveUntilMs=(now+2500)>>>0;
 }
 return still;
}

/** CreateSubTask(0xca), 0x61d200–58: stand still and start a 100 ms pause. */
function pause(state:ArmedFootAttack,now:number){
 state.startedMs=state.attackUntilMs=undefined;
 state.waitUntilMs=(now+100)>>>0;
 return false;
}
