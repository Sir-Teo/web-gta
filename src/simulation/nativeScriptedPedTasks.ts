import {followRouteSeconds,FOLLOW_NODE_TARGET_TOLERANCE} from './nativeFollowNodeRoute';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import type {ScmScriptedTask} from '../engine/ScmThread';
import type {Vec3} from '../core/math';

/** The rider follows the registered rope in renderer space. Only helicopters have a preflight ground probe. */
export interface SwatRopeLine {
 readonly active:boolean;
 readonly ground?:number;
 point(share:number):Vec3;
}

/** The three unsigned words copied into CTaskComplexKillPedOnFootArmed at Android 0x61a3a8. */
export interface ArmedTaskAction {flags:number;actionDelay:number;actionChance:number}

/** KillPedOnFoot stores the clock on construction (0x619efc), including
 * when cloned for a sequence. ControlSubTask (0x61abfc) tests unsigned
 * now > start + timeout, and skips nonpositive signed timeouts. */
export function killPedDeadlineMs(startMs:number,seconds:number){
 return seconds>0&&Number.isFinite(seconds)?(startMs+Math.round(seconds*1000))>>>0:Infinity;
}

/* What a script's task asks of a ped, in the script's own terms.
 *
 * A scripted task is a CTask the original pushes onto the ped's intelligence. Only some of those tasks are
 * reversed, and only some of the reversed ones describe something this browser's pedestrians can already do.
 * This turns the tasks in that intersection into an order the world can carry out, and returns nothing for the
 * rest — nothing meaning the runtime gives the asking thread up rather than pretending the ped obeyed. */
export type ScriptedPedOrder=
 /** Ownership changes only when this sequence step runs. */
 |{kind:'pickUpObject';take:()=>void}
 |{kind:'say';speak:()=>void}
 |{kind:'jetpack'}
 /** CTaskSimpleStandStill: stand where you are. `seconds` is Infinity for the looped form, which never ends. */
 |{kind:'standStill';seconds:number;untilControl?:boolean;partnerShift?:{x:number;y:number}}
 /** CTaskSimpleAchieveHeading: turn, at the ped's own heading rate, to a heading in degrees clockwise from north. */
 |{kind:'achieveHeading';degrees:number}
 /** CTaskSimpleSlideToCoord (iOS ProcessPed 0x10040d958): the ped is slid a share of the way left each frame toward the
  * point while it turns to the heading; over within 0.05 and 0.1 rad of them, or after two seconds. */
 |{kind:'slideToCoord';x:number;y:number;z:number;degrees:number;speed:number}
 /** A full pool can leave the ped with a task but no rope to follow. */
 |{kind:'abseil';line:SwatRopeLine|undefined}
 /** CTaskComplexWanderStandard: back to walking the path nodes, which is what a street ped does unasked. */
 |{kind:'wander'}
 /** CTaskComplexDie, with the named clip of TASK_DIE_NAMED_ANIM when one is given. */
 |{kind:'die';file?:string;name?:string}
 /** CTaskComplexSmartFleePoint and CTaskComplexSmartFleeEntity: run from a place until `safe` units away, or
  * for `seconds`. Only the fixed point after a scripted exit uses the full 3D check. */
 |{kind:'smartFlee';threat?:number;sprintWander?:boolean;from:{x:number;y:number;z?:number};safe:number;seconds:number;
   shooting?:{burstSeconds:number;recoverSeconds:number;stealCarDistance:number}}
 /** CTaskComplexGoToPointAndStandStill, or its Timed form when `seconds` is finite: walk, run or sprint (eMoveState)
  * straight at a point in the script's coordinates until within `radius`, then stand. The timed form puts a ped that
  * has not arrived when its time runs out on the point. A `z` at or below MAP_Z_LOW_LIMIT means "on the ground". */
 |{kind:'goToPoint';x:number;y:number;z:number;moveState:number;radius:number;moveStateRadius:number;seconds:number;mapAttractor?:boolean}
 /** CTaskComplexKillPedOnFoot: attack a ped (a script handle, the player's included) until it is dead or gone, or for
  * `seconds`. */
 |{kind:'killPed';target:number;seconds:number;armedAction?:ArmedTaskAction}
 /** CTaskComplexArrestPed tracks its target as they move between a vehicle and the ground. */
 |{kind:'arrestPed';target:number}
 /** CTaskSimpleRunNamedAnim: a clip from a script's animation block, looped or once (then held on its last frame
  * or let go), for `seconds` when the script gives a time. */
 |{kind:'playAnim';file:string;name:string;loop:boolean;keepLastFrame:boolean;seconds:number;
  lockX?:boolean;lockY?:boolean;
  finishFade?:boolean;
  giveCPR?:boolean;
  onClipFinished?:()=>void;
  /** A held last frame is let go when the time runs out rather than kept (CTaskSimpleHandsUp). */
  release?:boolean;
  /** TASK_PLAY_ANIM_NON_INTERRUPTABLE: the clip's task refuses an abort short of an immediate one, so an event
   * response (CEventInAir's fall and landing among them) cannot take the ped off it. */
  uninterruptable?:boolean}
 /** CTaskSimpleTriggerLookAt: the head turns to a ped (a script handle, the player's included) for `seconds`; the
  * task itself is over as soon as it has started the look. */
 |{kind:'lookAt';target:number;seconds:number}
 /** CTaskSimpleClearLookAt: the look the ped has is stopped, and the task is over. */
 |{kind:'clearLookAt'}
 /** CTaskComplexEnterCarAsDriverTimed and CTaskComplexEnterCarAsPassengerTimed: run to the seat's door and get in,
  * or be set in the seat when `seconds` run out. A passenger seat of -1 is any free one. */
 |Extract<ScmScriptedTask,{kind:'warpIntoCar'}>
 |{kind:'enterCar';vehicle:number;seat:'driver'|number;seconds:number;automatic?:boolean;
  /** The eMoveState to the door (SET_NEXT_DESIRED_MOVE_STATE); a run without one. */
  moveState?:number}
 /** CTaskComplexFollowPointRoute: the points in order at eMoveState, each arrived at inside 0.5, then per its mode
  * (0 once, 1 there and back, 2 back and forth for ever, 3 round again for ever). */
 |{kind:'followRoute';points:readonly {x:number;y:number;z:number}[];moveState:number;mode:number;
  /** CTaskComplexFollowPatrolRoute: the clip played on reaching each point (CTaskSimpleRunNamedAnim), none where
   * undefined, and the patrol's own start (patrolRouteStart) rather than the first point. */
  anims?:readonly ({name:string;file:string}|undefined)[];patrol?:boolean}
 /** CTaskComplexSeekEntity for TASK_GOTO_CHAR: to within `radius` of a ped (a handle, the player's included), for
  * `seconds`. */
 /** TASK_GO_TO_OBJECT: the same seek on a script object, wherever it stands each frame. */
 |{kind:'gotoObject';point:()=>{x:number;y:number;z:number}|undefined;radius:number;seconds:number}
 |{kind:'gotoPed';target:number;radius:number;seconds:number;
  /** CEntitySeekPosCalculatorRadiusAngleOffset (TASK_GOTO_CHAR_OFFSET): the point `radius` out from the target at
   * `angle` radians from its heading, 0 being straight ahead of it. */
  offset?:{radius:number;angle:number};
  follow?:boolean;
  footsteps?:boolean;
  alongside?:boolean}
 /** CTaskSimpleDuckToggle (TASK_TOGGLE_DUCK): the ped ducks or stands, and the task is over at once; with `seconds`,
  * CTaskSimpleDuck (TASK_DUCK) holds it ducked where it is for that long. */
 |{kind:'duck';crouch:boolean;seconds?:number}
 /** TASK_USE_MOBILE_PHONE TRUE as a step of a sequence. The iOS handler (0x1001f6590) gives
  * CTaskComplexUseMobilePhone(-1) as the ped's primary scripted task, in a sequence or not; with no duration it never
  * ends, so the step holds the ped standing with the phone out until another task replaces it. */
 |{kind:'mobilePhone'}
 /** The simple tasks that set something on the ped and are over at once: CTaskSimpleTriggerLookAt at a point,
  * CTaskSimpleTogglePedThreatScanner, CTaskSimpleSetCharDecisionMaker (the decision maker's actual index) and
  * CTaskSimpleSetStayInSamePlace and CTaskSimpleSetKindaStayInSamePlace. */
 |{kind:'lookAtPoint';x:number;y:number;z:number;seconds:number}
 /** CTaskComplexEvasiveDiveAndGetUp with its heading first: turn to the dive's way (script x, y), EV_DIVE, lie for
  * `seconds`, turn a quarter back and GETUP_FRONT. */
 |{kind:'diveAndGetUp';x:number;y:number;seconds:number}
 |{kind:'threatScanner';onFoot:boolean;inCar:boolean;duringScriptTask:boolean}
 |{kind:'decisionMaker';index:number}
 |{kind:'stayInSamePlace';state:boolean}
 |{kind:'kindaStayInSamePlace';state:boolean}
 /** CTaskSimpleSetCharIgnoreWeaponRangeFlag (TASK_SET_IGNORE_WEAPON_RANGE_FLAG, reversed): bIgnoreWeaponRange, and the
  * task is over at once. */
 |{kind:'ignoreWeaponRange';state:boolean}
 /** A scripted NPC tests for a hold on TASK_CLIMB at takeoff outdoors. TASK_JUMP and a missed
  * climb launch with a force of 4.5, or 8.5 for a high jump, over the ped's mass. Both commands
  * use the script flag to set m_UsePlayerLaunchForce. */
 |{kind:'jump';forceClimb:boolean;highJump:boolean}
 /** CTaskComplexFallAndGetUp(direction, downTime) for TASK_FALL_AND_GET_UP: CTaskSimpleFall's KO clip, `lieMs` on the
  * ground, then CTaskSimpleGetUp; the task is over once the ped stands. */
 |{kind:'fallAndGetUp';clip:'ko_skid_front'|'ko_spin_r'|'ko_skid_back'|'ko_spin_l';lieMs:number}
 /** CTaskSimpleRunAnim for TASK_WEAPON_ROLL: the default group's CROUCH_ROLL_R or _L at a blend of 4, the ped carried
  * along by the clip's own movement; over when the clip ends. */
 |{kind:'roll';clip:'crouch_roll_r'|'crouch_roll_l'}
 /** CTaskComplexSitDownThenIdleThenStandUp for TASK_SIT_DOWN: a tenth of a second standing, SEAT_down, SEAT_idle for
  * `idleMs`, SEAT_up, and over. */
 |{kind:'sitDown';idleMs:number}
 /** CTaskSimpleGunControl for TASK_AIM_GUN_AT_* and TASK_SHOOT_AT_*: stand, face the target (a point in the script's
  * coordinates, or a ped's handle) and aim, firing when `fire`, for `seconds`.
  * Direct TASK_SHOOT_AT_COORD can use ThrowControl instead, completing after one throw. */
 |{kind:'gunAt';point?:{x:number;y:number;z:number};target?:number;fire:boolean;seconds:number;throwing?:true}
 /** CTaskComplexGoToPointShooting: to a point at eMoveState, stopping inside `radius`, firing at a ped on the way. With
  * `aimOnly`, CTaskComplexGoToPointAiming: the gun aimed and not fired, at the ped (a handle; -1 none) or else at
  * `aimPoint` (script coordinates). */
 |{kind:'goToPointShooting';x:number;y:number;z:number;moveState:number;radius:number;target:number;aimOnly?:boolean;aimPoint?:{x:number;y:number;z:number};
  /** CTaskComplexGoToPointAiming (and Shooting) with a gun aimed from the shoulder (canAim, instant-hit or area):
   * CTaskSimpleGunControl's radius, inside which the ped stops and goes on aiming rather than ending the task. */
  gunControlRadius?:number}
 /** CTaskComplexSeekEntityAiming (0x694B90 on, reversed): seek a ped to `seekRadius` (CTaskComplexSeekEntity, 50 s
  * at most), aiming at it once within `aimRadius`; there, stand still aiming for 2 s, or until it is `seekRadius` off
  * again, and seek again. Never over on its own. */
 |{kind:'seekAiming';target:number;seekRadius:number;aimRadius:number}
 /** CTaskComplexDestroyCar: with a gun, CTaskComplexDestroyCarArmed (seek the car into half the weapon's range and
  * shoot it); unarmed, CTaskComplexDestroyCarMelee (seek it into its bound radius and fight it). Over once the car
  * is wrecked. A ped in a car leaves it first, which the mission does before the ped is given this. */
 |{kind:'destroyCar';vehicle:number}
 /** Resolve the player's ride and any scanned car only when the sequence reaches 0603. */
 |Extract<ScmScriptedTask,{kind:'goToCoordAnyMeans'}>
 /** CTaskComplexFollowNodeRoute: along the ped path nodes to a point at eMoveState, or straight at it when it is near
  * and clear; put on the point when `seconds` run out. */
 |{kind:'followNodeRoute';x:number;y:number;z:number;moveState:number;seconds:number;tolerance?:number;keepNodesHeadingAway?:boolean}
 /** CTaskSimpleSwim (TASK_SWIM_TO_COORD): the ped swims to the point and treads water there, until it stands out of
  * the water. */
 |{kind:'swim';x:number;y:number;z:number}
 /** CTaskComplexChat with a partner (a handle, the player's included): the lead speaker chats (CTaskSimpleChat, IDLE_chat),
  * the other stands and listens, each at the script's stage. */
 |{kind:'chat';partner:number;chatter:boolean;updateDirectionCount:number}
 /** CTaskComplexLeaveCar (and the any-car and immediate forms) for the player: out of the car he is in, the one
  * named or any; the on-foot peds' leave tasks run from the mission. */
 |{kind:'leaveCar';vehicle?:number;immediately:boolean;delayMs?:number;fleeFrom?:{x:number;y:number;z:number}}
 /** The player's driving tasks, on his own car (the script peds' run from the mission): CAutoPilot::SetTempAction for
  * `seconds`, and CCarAI::GetCarToGoToCoors (and its accurate and straight-line forms). */
 |{kind:'carTempAction';vehicle:number;action:number;seconds:number}
 |{kind:'carDriveToCoord';vehicle:number;x:number;y:number;z:number;cruise:number;style:number;mode:number};
/** Where the peds a task names stand, which a turn or a flight is measured against. */
export interface ScriptedTaskWorld{
 isPlayer?:boolean;
 /** The ped being given the task. */
 self():{x:number;y:number;z:number};
 /** A car the task names, where it is, or nothing when the handle names none the browser has built. */
 vehiclePosition?(handle:number):{x:number;y:number;z:number}|undefined;
 /** A script object the task names, where it is. */
 objectPosition?(handle:number):{x:number;y:number;z:number}|undefined;
 /** Another ped the task names, or nothing when the handle names none. */
 ped(handle:number):{x:number;y:number;z:number}|undefined;
 /** A script's decision maker handle as the pool index it stands for (ScmDecisionMakers.actualIndex). */
 decisionMaker?(handle:number):number|undefined;
 /** Whether a car handle names one the browser's peds can get into. */
 vehicle?(handle:number):boolean;
}
/** The target and move-state radii TASK_GO_STRAIGHT_TO_COORD gives CTaskComplexGoToPointAndStandStill. The handler
 * is unreversed. 0.5 is the tightest radius the task itself allows a walking ped (its bStopExactly clamp), and 2 is
 * the constructor's own move-state default. */
export const GO_STRAIGHT_TARGET_RADIUS=.5,GO_STRAIGHT_MOVE_STATE_RADIUS=2;
/** GoToPointAnyMeans::ControlSubTask (ARM64 0x671b08–3c). Native XYZ
 * from the ped origin, including height, with the same single-precision boundary. */
export function anyMeansCanScan(p:Vec3,goal:Vec3){
 const f=Math.fround,dx=f(f(p.x)-f(goal.x)),dy=f(f(p.y)-f(goal.y)),dz=f(f(p.z)-f(goal.z));
 return f(dz*dz+f(dx*dx+f(dy*dy)))>2500;
}
/** GoToPointAnyMeans starts with FollowNodeRoute when it has no car.
 * The mission runner can replace this walk with a vehicle approach. */
export function anyMeansWalk({x,y,z}:{x:number;y:number;z:number},moveState:number):ScriptedPedOrder{
 return {kind:'followNodeRoute',x,y,z,moveState,seconds:Infinity,tolerance:FOLLOW_NODE_TARGET_TOLERANCE,keepNodesHeadingAway:false};
}
/** An enter-car task's move state when the script set one other than the run it defaults to. */
const moveStateOf=(task:{moveState?:number})=>task.moveState!==undefined&&task.moveState!==6?{moveState:task.moveState}:{};
/** A task time in milliseconds as seconds; the original's -1 means for ever. */
export type ScriptedLook=Extract<ScriptedPedOrder,{kind:'lookAt'|'lookAtPoint'}>;
/** PC script.h and the four direct and sequenced look commands in script8/9.cpp. */
function lookSeconds(time:number,foreverMs:number){
 return time===-1?20:time===-2?foreverMs/1000:time/1000;
}
const seconds=(milliseconds:number)=>milliseconds<0?Number.POSITIVE_INFINITY:milliseconds/1000;
/** The direct seek radius used when the player receives TASK_FOLLOW_FOOTSTEPS. */
const FOLLOW_FOOTSTEPS_RADIUS=1.5;
/** CVector2D::Heading, atan2(-x, y), in the degrees a script speaks. */
export const nativeHeadingDegrees=(dx:number,dy:number)=>{
 const degrees=Math.atan2(-dx,dy)*180/Math.PI;
 return ((degrees%360)+360)%360;
};
/** CTaskComplexFallAndGetUp's fall clip by direction (0x678700). */
const FALL_DIRECTION_CLIPS=['ko_skid_front','ko_spin_r','ko_skid_back','ko_spin_l'] as const;
export function scriptedPedOrder(task:ScmScriptedTask,world:ScriptedTaskWorld):ScriptedPedOrder|undefined{
 switch(task.kind){
  case 'jetpack':return world.isPlayer?{kind:'jetpack'}:undefined;
  // CTaskSimpleUseAtm (0x48DFE0): one PED/ATM association; cash is a separate attractor behavior.
  case 'useAtm':return {kind:'playAnim',file:'PED',name:'ATM',loop:false,keepLastFrame:false,seconds:Number.POSITIVE_INFINITY};
  // CTaskSimpleStandStill takes its time in milliseconds; a time of nothing is the looped form, which the
  // original builds from CTaskComplexBeStill and which ends only when something aborts it.
  case 'standStill':
   if(task.time===0&&world.isPlayer)return {kind:'standStill',seconds:Infinity,untilControl:true};
   return {kind:'standStill',seconds:task.time?seconds(task.time):Infinity};
  // CTaskSimpleTriggerLookAt at the car: the head turns to where it is as the task starts.
  case 'lookAtVehicle':{const at=world.vehiclePosition?.(task.vehicle);return at&&{kind:'lookAtPoint',...at,seconds:lookSeconds(task.time,0x7fffffff)};}
  case 'diveAndGetUp':return {kind:'diveAndGetUp',x:task.x,y:task.y,seconds:seconds(Math.max(0,task.time))};
  // CTaskSimplePause only waits out its interval. A ped with nothing else to do waits it out standing, which
  // for a ped a script has just made is the whole of what it does.
  case 'pause':return {kind:'standStill',seconds:seconds(task.time)};
  case 'stayInSamePlace':return {kind:'stayInSamePlace',state:task.state};
  case 'achieveHeading':return {kind:'achieveHeading',degrees:((task.heading%360)+360)%360};
  case 'simpleSlideToCoord':return {kind:'slideToCoord',x:task.x,y:task.y,z:task.z,degrees:task.heading,speed:task.slideSpeed};
  case 'turnToFaceCoord':{
   const from=world.self();
   return {kind:'achieveHeading',degrees:nativeHeadingDegrees(task.x-from.x,task.y-from.y)};
  }
  case 'turnToFaceEntity':{
   const target=world.ped(task.target);if(!target)return undefined;
   const from=world.self();
   return {kind:'achieveHeading',degrees:nativeHeadingDegrees(target.x-from.x,target.y-from.y)};
  }
  case 'wanderStandard':return {kind:'wander'};
  case 'die':return {kind:'die'};
  case 'dieNamedAnim':return {kind:'die',file:task.animationFile,name:task.animationName};
  // CTaskSimpleLookAbout: CTaskSimpleRunTimedAnim of IDLE_HBHB for the script's time.
  case 'lookAbout':return {kind:'playAnim',file:'ped',name:'IDLE_HBHB',loop:true,keepLastFrame:false,seconds:seconds(task.time)};
  case 'lookAtObject':{const at=world.objectPosition?.(task.object);return at&&{kind:'lookAtPoint',...at,seconds:lookSeconds(task.time,0x7fffffff)};}
  // CTaskComplexFleeShooting uses the smart flee movement and a separate gun task.
  // Resolve the live threat again when a queued order actually starts.
  case 'fleePoint':return {kind:'smartFlee',from:{x:task.x,y:task.y},safe:task.radius,seconds:seconds(task.time)};
  case 'fleePed':case 'fleePedAnyMeans':{
   const threat=world.ped(task.threat);if(!threat)return undefined;
   // WanderFlee receives a movement state and direction only. The
   // distance and timer belong to FleeShooting's SmartFlee child.
   if(task.kind==='fleePedAnyMeans'&&!task.shootWhileFleeing)
    return {kind:'smartFlee',threat:task.threat,from:{x:threat.x,y:threat.y},safe:Infinity,seconds:Infinity,sprintWander:true};
   const shooting=task.kind==='fleePedAnyMeans'?
    {burstSeconds:seconds(task.shootTime),recoverSeconds:seconds(task.shootRecoverTime),stealCarDistance:task.stealCarDistance}:undefined;
   return {kind:'smartFlee',threat:task.threat,from:{x:threat.x,y:threat.y},safe:task.radius,seconds:seconds(task.time),shooting};
  }
  // TASK_DEAD (unreversed; CTaskSimpleDead's ProcessPed is not reversed either) kills the ped as TASK_DIE does. MAIN
  // uses it for the bodies it lays out at scenes.
  case 'dead':return {kind:'die'};
  case 'goStraightToCoord':return {kind:'goToPoint',x:task.x,y:task.y,z:task.z,moveState:task.speed,radius:GO_STRAIGHT_TARGET_RADIUS,
   moveStateRadius:GO_STRAIGHT_MOVE_STATE_RADIUS,seconds:seconds(task.time)};
  // The armed subtask uses the script's flags, delay and chance after the
  // actor is on foot. Each new execution gets its own attempt clock.
  case 'killPedOnFoot':
  case 'killPedOnFootTimed':{
   if(!world.ped(task.target))return;
   const order:ScriptedPedOrder={kind:'killPed',target:task.target,seconds:task.time>0?task.time/1000:Infinity};
   // 0634 supplies all three parameters. 05e2 and 07a5 construct the same task with zeroes.
   if(task.kind==='killPedOnFoot'&&(task.flags||task.actionDelay||task.actionChance)){
    order.armedAction={flags:task.flags>>>0,actionDelay:task.actionDelay>>>0,actionChance:task.actionChance>>>0};
   }
   return order;
  }
  case 'arrestPed':return {...task};
  // Keep both extraction flags for the association. Blend-in still takes effect at once.
  case 'playAnim':return {kind:'playAnim',file:task.animationFile,name:task.animationName,loop:task.loop,keepLastFrame:task.keepLastFrame,
   ...(task.lockX&&{lockX:true}),...(task.lockY&&{lockY:true}),
   // A one-shot NON_INTERRUPTABLE with no deadline finishes on the clip.
   // Keep the association visible through its fade so the next script tick
   // can read the end even when two physics slices crossed it (DANCE +5529).
   ...(!task.interruptable&&!task.loop&&!task.keepLastFrame&&task.time<=0&&{finishFade:true}),
   seconds:task.time>0?task.time/1000:Number.POSITIVE_INFINITY,...task.interruptable?{}:{uninterruptable:true}};
  case 'lookAtPed':return world.ped(task.target)?{kind:'lookAt',target:task.target,seconds:lookSeconds(task.time,Infinity)}:undefined;
  case 'clearLookAt':return {kind:'clearLookAt'};
  case 'warpIntoCar':return task;
  case 'enterCarAsDriver':return world.vehicle?.(task.vehicle)?{kind:'enterCar',vehicle:task.vehicle,seat:'driver',seconds:seconds(task.time),...moveStateOf(task)}:undefined;
  case 'enterCarAsPassenger':return world.vehicle?.(task.vehicle)?{kind:'enterCar',vehicle:task.vehicle,seat:task.seat,seconds:seconds(task.time),...moveStateOf(task)}:undefined;
  case 'followPointRoute':return task.route&&task.route.length?{kind:'followRoute',points:task.route.map(p=>({...p})),moveState:task.speed,mode:task.mode}:undefined;
  // CTaskComplexFollowPatrolRoute (iOS 0x10040c49c): an empty route's first subtask is one that ends at once.
  case 'followPatrolRoute':return task.route&&task.route.length?{kind:'followRoute',points:task.route.map(p=>({x:p.x,y:p.y,z:p.z})),moveState:task.speed,mode:task.mode,
   anims:task.route.map(p=>p.animationName?{name:p.animationName,file:p.animationFile}:undefined),patrol:true}:{kind:'standStill',seconds:0};
  // CTaskComplexGoToPointAnyMeans on foot: the vehicle it would take for a long way is not modelled.
  // TASK_CHAT_WITH_CHAR (unreversed) builds CTaskComplexChat from the lead-speaker flag and its last operand (1 in
  // every mission), taken here as the task's stage, with no speech context: nothing is said.
  case 'chatWithPed':return world.ped(task.other)?{kind:'chat',partner:task.other,chatter:task.leadSpeaker,updateDirectionCount:task.unknown===0?4:-1}:undefined;
  case 'carTempAction':return {kind:'carTempAction',vehicle:task.vehicle,action:task.actionId,seconds:task.time/1000};
  case 'carDriveToCoord':return {kind:'carDriveToCoord',vehicle:task.vehicle,x:task.x,y:task.y,z:task.z,cruise:task.speed,style:task.drivingStyle,mode:task.driveStyle};
  case 'leaveCar':return {kind:'leaveCar',vehicle:task.vehicle,immediately:false,...(task.delay?{delayMs:task.delay}:{})};
  case 'leaveAnyCar':return {kind:'leaveCar',immediately:false};
  case 'leaveCarImmediately':return {kind:'leaveCar',vehicle:task.vehicle,immediately:true};
  // Android 0x42b5c8, 0x63b48c: the scripted flee uses the immediate
  // leave path. The NPC runner calls this only once the actor is on foot.
  case 'leaveCarAndFlee':{
   const point={x:task.x,y:task.y,z:task.z};
   return world.isPlayer?{kind:'leaveCar',vehicle:task.vehicle,immediately:true,fleeFrom:point}:
    {kind:'smartFlee',from:point,safe:60,seconds:1000};
  }
  case 'swimToCoord':return {kind:'swim',x:task.x,y:task.y,z:task.z};
  case 'followPathNodesToCoord':return {kind:'followNodeRoute',x:task.x,y:task.y,z:task.z,moveState:task.speed,seconds:followRouteSeconds(task.time),tolerance:task.radius};
  case 'goToCoordAnyMeans':return world.isPlayer?task:anyMeansWalk(task,task.speed);
  case 'goToObject':return world.objectPosition?.(task.object)?{kind:'gotoObject',point:()=>world.objectPosition?.(task.object),radius:task.radius,seconds:followRouteSeconds(task.time)}:undefined;
  case 'gotoPed':return world.ped(task.target)?{kind:'gotoPed',target:task.target,radius:task.radius,seconds:followRouteSeconds(task.time)}:undefined;
  case 'followFootsteps':return world.ped(task.target)?{kind:'gotoPed',target:task.target,radius:FOLLOW_FOOTSTEPS_RADIUS,seconds:Number.POSITIVE_INFINITY,follow:true,footsteps:true}:undefined;
  // 0x68744c loads the half-metre arrival radius. The later 3 m setting switches between routes and direct travel.
  case 'walkAlongsidePed':return world.ped(task.target)?{kind:'gotoPed',target:task.target,radius:.5,seconds:Number.POSITIVE_INFINITY,alongside:true}:undefined;
  // CTaskComplexSeekEntity with CEntitySeekPosCalculatorRadiusAngleOffset, arrived within half a unit of that point.
  case 'gotoPedOffset':return world.ped(task.target)?{kind:'gotoPed',target:task.target,radius:.5,seconds:seconds(task.time),offset:{radius:task.offsetX,angle:task.offsetY*Math.PI/180}}:undefined;
  // CTaskSimpleScratchHead: the ped.ifp XPRESSscratch clip once.
  case 'scratchHead':return {kind:'playAnim',file:'PED',name:'XPRESSscratch',loop:false,keepLastFrame:false,seconds:Number.POSITIVE_INFINITY};
  // 05C4 (Android 0x42ab08–50): RunTimedAnim holds HANDSUP for a signed millisecond duration.
  case 'handsUp':return {kind:'playAnim',file:'PED',name:'handsup',loop:false,keepLastFrame:true,
   seconds:(task.time===-2?999999:task.time===-1?20000:task.time)/1000,release:true};
  case 'toggleDuck':return {kind:'duck',crouch:task.state};
  // Stopping it inside a sequence (ped -1) reads a ped that is not there on iOS; no script does.
  case 'useMobilePhone':return task.start?{kind:'mobilePhone'}:undefined;
  case 'gotoPedAiming':return world.ped(task.target)?{kind:'seekAiming',target:task.target,seekRadius:task.seekRadius,aimRadius:task.aimRadius}:undefined;
  // CTaskComplexGoToPointAiming (unreversed in gta-reversed; iOS handler 0x1001f1140, CreateFirstSubTask 0x1004042d0,
  // ControlSubTask 0x10040442c). A negative or stale aim ped aims at the point instead. The walk
  // (CTaskComplexGoToPointAndStandStill) has its radii reset on the first pass to stop at 0.5 and slow at 2, unless the
  // slow-down distance is exactly 2, when the script's radius stands. The ped's weapon picks the rest as the order starts.
  case 'goToCoordWhileAiming':{
   const atPed=task.aimPed>=0&&world.ped(task.aimPed);
   return {kind:'goToPointShooting',x:task.x,y:task.y,z:task.z,moveState:task.speed,radius:Math.fround(task.slowDownDistance)===2?task.targetRadius:GO_STRAIGHT_TARGET_RADIUS,
    target:atPed?task.aimPed:-1,aimOnly:true,aimPoint:atPed?undefined:{x:task.aimX,y:task.aimY,z:task.aimZ},gunControlRadius:task.targetRadius};
  }
  // CTaskSimpleCower: CTaskSimpleRunAnim of HANDSCOWER (not looped, removed once over), and then the task is.
  case 'cower':return {kind:'playAnim',file:'PED',name:'handscower',loop:false,keepLastFrame:false,seconds:Number.POSITIVE_INFINITY};
  // CTaskComplexGoToPointShooting (iOS handler 0x1001e83cc) runs CTaskComplexGoToPointAiming's own subtask functions:
  // operand 5 is the target radius and 6 the slow-down distance, with the same 0.5 stop radius and weapon branches,
  // firing bursts where the aiming walk only aims.
  case 'goToCoordWhileShooting':return world.ped(task.target)?{kind:'goToPointShooting',x:task.x,y:task.y,z:task.z,moveState:task.speed,
   radius:Math.fround(task.stopRadius)===2?task.turnRadius:GO_STRAIGHT_TARGET_RADIUS,target:task.target,gunControlRadius:task.turnRadius}:undefined;
  case 'destroyCar':return world.vehicle?.(task.vehicle)?{kind:'destroyCar',vehicle:task.vehicle}:undefined;
  // TASK_GOTO_CAR: CTaskComplexSeekEntity after the car, at a run, to within the radius, for the time; the car's place
  // is taken as the task starts.
  case 'gotoCar':{const at=world.vehiclePosition?.(task.vehicle);return at&&{kind:'goToPoint',x:at.x,y:at.y,z:at.z,moveState:6,radius:task.radius,
   moveStateRadius:GO_STRAIGHT_MOVE_STATE_RADIUS,seconds:seconds(task.time)};}
  case 'shootAtCoord':return {kind:'gunAt',point:{x:task.x,y:task.y,z:task.z},fire:true,
   ...(task.throwing?{throwing:true as const,seconds:Infinity}:{seconds:seconds(task.time)})};
  case 'aimGunAtCoord':return {kind:'gunAt',point:{x:task.x,y:task.y,z:task.z},fire:false,seconds:seconds(task.time)};
  case 'shootAtPed':return world.ped(task.target)?{kind:'gunAt',target:task.target,fire:true,seconds:seconds(task.time)}:undefined;
  case 'aimGunAtPed':return world.ped(task.target)?{kind:'gunAt',target:task.target,fire:false,seconds:seconds(task.time)}:undefined;
  case 'lookAtCoord':return {kind:'lookAtPoint',x:task.x,y:task.y,z:task.z,seconds:lookSeconds(task.time,999999)};
  case 'togglePedThreatScanner':return {kind:'threatScanner',onFoot:task.onFoot,inCar:task.inCar,duringScriptTask:task.duringScriptTask};
  case 'setDecisionMaker':{const index=world.decisionMaker?.(task.decisionMaker);return index===undefined?undefined:{kind:'decisionMaker',index};}
  case 'kindaStayInSamePlace':return {kind:'kindaStayInSamePlace',state:task.state};
  case 'setIgnoreWeaponRangeFlag':return {kind:'ignoreWeaponRange',state:task.state};
  // iOS: TASK_CLIMB is CTaskComplexJump(FORCE) under CTaskComplexClimb's vtable (0x1001f8458), TASK_JUMP
  // CTaskComplexJump(0) (0x1001e6cec); each stores its flag as m_UsePlayerLaunchForce.
  case 'climb':return {kind:'jump',forceClimb:true,highJump:task.flag};
  case 'jump':return {kind:'jump',forceClimb:false,highJump:task.state};
  // iOS 0x1001e6c04: new CTaskComplexFallAndGetUp(direction, time) (ctor 0x100414850): 0 KO_SKID_FRONT, 1 KO_SPIN_R,
  // 2 KO_SKID_BACK, 3 KO_SPIN_L; another direction leaves the clip unset, which the port does not guess at.
  // iOS 0x1001f1f90: new CTaskSimpleRunAnim(ANIM_GROUP_DEFAULT, flag ? 59 CROUCH_ROLL_R : 57 CROUCH_ROLL_L, 4.0).
  case 'weaponRoll':return {kind:'roll',clip:task.state?'crouch_roll_r':'crouch_roll_l'};
  // iOS 0x1001f168c: new CTaskComplexSitDownThenIdleThenStandUp(time, false, false), a time of -1 being 20000 ms
  // ([0x100595a94]); any other time below nothing runs out at once.
  case 'sitDown':return {kind:'sitDown',idleMs:task.time===-1?20000:Math.max(0,task.time)};
  case 'fallAndGetUp':{const clip=FALL_DIRECTION_CLIPS[task.direction];return clip?{kind:'fallAndGetUp',clip,lieMs:Math.max(0,task.time)}:undefined;}
  case 'duck':{
   // 05C5 (0x42a254, 0x42b988): CTaskSimpleDuck stores a uint16 timer. Zero disables its deadline.
   const ms=task.time===-2?0:task.time===-1?20000:task.time&0xffff;
   return {kind:'duck',crouch:true,seconds:ms?ms/1000:Infinity};
  }
  case 'smartFleePoint':return {kind:'smartFlee',from:{x:task.x,y:task.y},safe:task.radius,seconds:seconds(task.time)};
  case 'smartFleePed':{
   const threat=world.ped(task.threat);if(!threat)return undefined;
   return {kind:'smartFlee',threat:task.threat,from:{x:threat.x,y:threat.y},safe:task.radius,seconds:seconds(task.time)};
  }
  default:return undefined;
 }
}
/** CTaskSimpleAchieveHeading's default tolerance and heading-rate multiplier. */
export const ACHIEVE_HEADING_TOLERANCE=.2,ACHIEVE_HEADING_RATE=.5;
/** One frame of CTaskSimpleAchieveHeading: the ped turns towards the heading it was given at half its own
 * pedstats heading-change rate, and the task is done once what it has reached is within the tolerance. Angles
 * are the browser's yaw in radians; `headingChange` is the ped's rate in degrees a frame at fifty frames. */
/** CTaskComplexGoToPointAndStandStill::SelectMoveState (0x668250) over the task's eMoveState: a runner walks inside
 * the move-state radius, and a sprinter walks inside it, runs inside 10 units and sprints beyond. */
export function goToPointMoveState(moveState:number,distance:number,moveStateRadius:number){
 if(moveState===6)return distance>=moveStateRadius?6:4;
 if(moveState===7)return distance>=moveStateRadius?distance>=10?7:6:4;
 return moveState;
}
/** CTaskSimpleGoToPoint::ProcessPed's arrival: inside the radius with the height within 2 units,
 * or when the step the ped is about to take would carry it past the point, whatever the height. */
export function goToPointArrived(distance:number,heightGap:number|undefined,radius:number,step:number){
 return distance<radius&&(heightGap===undefined||Math.abs(heightGap)<2)||distance<=step;
}
/** CTaskComplexGoToCarDoorAndStandStill uses a half-unit go-to. Its WasTaskSuccessful check rejects a completed
 * approach three or more units off vertically, including one ended by the predicted step crossing the target. */
export function carDoorApproach(distance:number,heightGap:number,step:number){
 if(!goToPointArrived(distance,heightGap,.5,step))return 'moving';
 return Math.abs(heightGap)<3?'reached':'missed';
}
export const CAR_DOOR_SEEK_SECONDS=30;
/** CTaskComplexGoToCarDoorAndStandStill::IsVehicleInRange uses both entity origins in 3D. */
export function carDoorInRange(feet:{x:number;y:number;z:number},centre:{x:number;y:number;z:number}){
 const dx=centre.x-feet.x,dy=centre.y-feet.y-PED_ORIGIN_HEIGHT,dz=centre.z-feet.z;
 return dx*dx+dy*dy+dz*dz<=50*50;
}
/** CTaskSimpleGoTo::HasCircledTarget (0x667A10). The task remembers which sides of both horizontal axes the ped
 * has reached at the target's height. Detouring can complete the walk outside the regular arrival radius. */
export function goToPointCircled(task:{targetSides:number;carRoute?:unknown},xGap:number,zGap:number,heightGap:number|undefined){
 if(heightGap!==undefined&&Math.abs(heightGap)>=2)return false;
 let sides=task.targetSides;
 if(xGap>0)sides|=1;
 else if(xGap<0)sides|=2;
 if(zGap>0)sides|=4;
 else if(zGap<0)sides|=8;
 // WalkRoundCar temporarily follows its own points. Compare the current position with
 // the original approach, without accumulating crossings at unrelated corners.
 if(!task.carRoute)task.targetSides=sides;
 return sides===15;
}
/** CTaskComplexFollowPointRoute::GetSubTaskType once a point is reached: the next index, or the route's turn at its
 * end by mode (reversing the points for RETURN's first pass and BACK_AND_FORTH), or nothing when it is over. */
export function nextRoutePoint(route:{points:{x:number;y:number;z:number}[];at:number;mode:number;traversals:number;anims?:unknown[]}){
 route.at++;
 if(route.at<route.points.length)return true;
 route.traversals++;
 // A patrol route turns its clips round with its points (iOS 0x10040c7f8 swaps whole records).
 switch(route.mode){
  case 1:if(route.traversals!==1)return false;route.points.reverse();route.anims?.reverse();route.at=0;return true;
  case 2:route.points.reverse();route.anims?.reverse();route.at=0;return true;
  case 3:route.at=0;return true;
  default:return false;
 }
}
/** CTaskComplexFollowPatrolRoute::CreateFirstSubTask (iOS 0x10040cd5c): the patrol starts at the far end of the leg
 * (the last wrapping round to the first point) whose line the ped stands nearest to, measured where it is beside the
 * leg; beside none of them, at the nearest point. Native points and position. */
export function patrolRouteStart(points:readonly {x:number;y:number;z:number}[],at:{x:number;y:number;z:number}){
 let best=-1,bestD2=Number.MAX_VALUE;
 for(let i=0;i<points.length;i++){
  const next=i+1===points.length?0:i+1,a=points[i],b=points[next];
  const lx=b.x-a.x,ly=b.y-a.y,lz=b.z-a.z,length=Math.hypot(lx,ly,lz);if(!length)continue;
  const along=((at.x-a.x)*lx+(at.y-a.y)*ly+(at.z-a.z)*lz)/length;
  if(!(along>0&&along<length))continue;
  const k=along/length,d2=(at.x-a.x-lx*k)**2+(at.y-a.y-ly*k)**2+(at.z-a.z-lz*k)**2;
  if(d2<bestD2){bestD2=d2;best=next;}
 }
 if(best>=0)return best;
 for(let i=0;i<points.length;i++){const p=points[i],d2=(at.x-p.x)**2+(at.y-p.y)**2+(at.z-p.z)**2;if(d2<bestD2){bestD2=d2;best=i;}}
 return Math.max(0,best);
}
/** CTaskSimpleSlideToCoord's reach, 0.05 squared ([0x100592d64]), and the heading it must be turned to within, 0.1 rad
 * ([0x10058cb80]). */
export const SLIDE_REACHED_SQ=.0025,SLIDE_HEADING_TOLERANCE=.1,SLIDE_DURATION=2;
/** One step of CTaskSimpleSlideToCoord::ProcessPed (iOS 0x10040d958): until within 0.05 of the point the ped's moving
 * shift is the way left times the task's speed, once a game frame (30 fps here), so it closes that share of the gap
 * each frame; within it, none. The caller ends the task within reach and turned, or after its two seconds. */
export function slideToCoordStep(at:{x:number;z:number},goal:{x:number;z:number},speed:number,seconds:number){
 const gx=goal.x-at.x,gz=goal.z-at.z;
 if(gx*gx+gz*gz<SLIDE_REACHED_SQ)return {shift:{x:0,z:0},reached:true};
 const share=1-Math.pow(1-Math.min(1,Math.max(0,speed)),seconds*30);
 return {shift:{x:gx*share,z:gz*share},reached:false};
}
export function achieveHeadingStep(current:number,desired:number,headingChangeDegrees:number,seconds:number,rate=ACHIEVE_HEADING_RATE){
 let delta=desired-current;delta=Math.atan2(Math.sin(delta),Math.cos(delta));
 const turn=headingChangeDegrees*Math.PI/180*rate*50*seconds;
 const step=Math.max(-turn,Math.min(turn,delta));
 return {heading:current+step,done:Math.abs(delta-step)<=ACHIEVE_HEADING_TOLERANCE};
}

/** CTaskComplexUseSwatRope::ControlSubTask (Android 0x659fd0–0x659ff8) advances .003 per native time step. */
export const SWAT_ROPE_SHARE_PER_SECOND=.003*50;
