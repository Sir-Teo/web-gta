import {MAP_Z_LOW_LIMIT,pointRoute,nodeRoute,nodeTarget,nodeLeg,reachedWaypoint,installRoutePlan,type PointRoute,type NodeRoute,type RoutePlan} from './scriptRoute';
import type {NodeRouteOptions} from './nativeFollowNodeRoute';
import type {PathNode} from '../assets/pathNodes';
import {pedReactionMotion} from '../animation/pedReactionMotion';
import type {NativeAnimation} from '../assets/ifp';
import type {BikeSide,OccupiedBikeSeat,BikePassengerEntry} from './BikeMount';
import {steeringQuitsEntry} from '../vehicle/entry';
import type {CarDoorRoute,V2} from '../ped/nativeWalkRoundCar';
import {wanderDirVector,wanderSector} from '../ped/nativeWander';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import {achieveHeadingStep,carDoorApproach,goToPointArrived,goToPointCircled,goToPointMoveState,nextRoutePoint,slideToCoordStep,SLIDE_DURATION,SLIDE_HEADING_TOLERANCE,type ScriptedPedOrder} from './nativeScriptedPedTasks';
import {NATIVE_PLAYER_HEADING_CHANGE_RATE} from './nativePlayerLocomotion';
import {PlayerAnyMeans,type PlayerTripWorld} from './playerAnyMeans';
import type {NodeCarRoute} from './WorldPedestrians';
import {movingGoTo,NativeWalkAlongside} from './nativeWalkAlongside';
import {npcBurstLength,npcBurstPause} from './npcGun';
import {createPartnerChat,stepPartnerChat,type PartnerChatState,type ChatPoint} from './nativePartnerChat';
/** The seek task's walk inside 2 units of its target, as a script ped's (WorldPedestrians). */
const GO_TO_PED_WALK_DISTANCE=2;
// CTaskComplexSmartFleePoint defaults (Android 0x26bfac, 0x26bfb0).
const EXIT_FLEE_SAFE=60,EXIT_FLEE_SECONDS=1_000_000/1000;
type Position={x:number;y:number;z:number};

/* The tasks a script gives the player's own ped (scplayer): CPedIntelligence's primary task, run instead of
 * CTaskSimplePlayerOnFoot while it lasts. The missions mostly do this with SET_PLAYER_CONTROL off, walking CJ to a
 * mark, turning him, or playing a clip on him before a cut. The browser's player moves by the pad, so a running task
 * speaks for the pad: it names where the stick points and how hard, and the player's own movement does the rest. */

interface PlayerFall {
 active():boolean;
 abort():void;
}
type Running=
 |{kind:'chat';partner:number;task:PartnerChatState}
 |{kind:'jetpack'}
 |{kind:'standStill';remaining:number}
 |{kind:'duckFor';remaining:number}
 |{kind:'dive';phase:'loading'|'turning'|'done';yaw:number;lie:number}
 |{kind:'fall';task:PlayerFall}
 |{kind:'jump';forceClimb:boolean;started:boolean}
 |{kind:'achieveHeading';heading:number}
 |{kind:'slideToCoord';x:number;z:number;heading:number;speed:number;remaining:number}
 |{kind:'goToPoint';x:number;z:number;y?:number;moveState:number;radius:number;moveStateRadius:number;remaining:number;targetSides:number;carRoute?:NodeCarRoute}
 |{kind:'playAnim';resume?:PointRoute;startedOnFoot:boolean;lockX?:boolean;lockY?:boolean;clip:string;loop:boolean;hold:boolean;release:boolean;remaining:number;phase:'loading'|'ready'|'playing';elapsed:number;uninterruptable:boolean}
 |PointRoute
 |Extract<ScriptedPedOrder,{kind:'warpIntoCar'}>
 |{kind:'enterCar';vehicle:number;remaining:number;elapsed:number;started:boolean;leaving?:boolean}
 |{kind:'leaveCar';vehicle?:number;immediately:boolean;started:boolean;delayMs:number;elapsedMs?:number;fleeFrom?:Position}
 |{kind:'fleeAfterExit';from:Position;start:Position;target:Position;remaining:number;route?:NodeRoute<PathNode>}
 |{kind:'carTask';order:Extract<ScriptedPedOrder,{kind:'carTempAction'|'carDriveToCoord'}>;started:boolean}
 /** CTaskSimpleUseGun aiming at a point (renderer coordinates), or at a script ped where it stands each frame, for
  * the seconds left. */
 |{kind:'gunAt';point:{x:number;y:number;z:number};target?:number;remaining:number;fire:boolean;burstLeft:number;pause:number;thrown:boolean;started:boolean}
 /** CTaskComplexFollowNodeRoute: the planned points (renderer coordinates) one after another to the target. */
 |(NodeRoute<PathNode>&{carRoute?:NodeCarRoute})
 /** CTaskComplexSeekEntity on a script ped (TASK_GOTO_CHAR and its kin), as a script ped's gotoPed runs. */
 |{kind:'gotoPed';target:number;radius:number;remaining:number;offset?:{radius:number;angle:number};follow?:boolean;alongside?:NativeWalkAlongside;route?:NodeRoute<PathNode>}
 /** CTaskComplexEnterCarAsPassenger: to the seat's door, then set in. */
 |{kind:'enterPassenger';vehicle:number;seat:number;remaining:number;elapsed:number;leaving?:boolean;doorRoute?:CarDoorRoute;side?:BikeSide;mounting?:boolean;waitingSeat?:boolean}
 /** CTaskComplexUseMobilePhone as his primary task: on the call until TASK_USE_MOBILE_PHONE stops it. */
 |{kind:'mobilePhone'};

/** What the player's ped is and can do, in renderer terms (y up, the script's y is -z). */
export interface PlayerTaskBody{
 position:{x:number;y:number;z:number};
 heading:number;
 /** Ground speed, units a second. */
 speed:number;
 onFoot:boolean;
 view?:{
  hasReaction(name:string):boolean;
  installReactions(clips:Record<string,NativeAnimation>):void;
  playReaction(name:string,duration?:number,fitDuration?:boolean,startSeconds?:number,loop?:boolean,rate?:number,script?:{lockX?:boolean;lockY?:boolean;holdFirstFrame?:boolean}):void;
  scriptedReactionMotion?(dt:number):{x:number;y:number}|undefined;
  clearReaction():void;
  readonly reactionName:string|undefined;
  reactionDuration(name:string):number|undefined;
  /** The clip's time over its length, which SET_CHAR_ANIM_SPEED and SET_CHAR_ANIM_CURRENT_TIME move. */
  readonly reactionProgress:number|undefined;
 };
}
export interface PlayerTaskWorld extends PlayerTripWorld{
 /** A clip from the script's animation block (PED is ped.ifp). */
 loadedAnimation?(file:string,name:string):NativeAnimation|undefined;
 animation(file:string,name:string):Promise<NativeAnimation|undefined>;
 /** CTaskComplexEnterCarAsDriver on the player: his own walk to the door and get-in (CarEntry) for the car a script
  * handle names; false when it cannot begin. */
 enterCar?(vehicle:number,elapsed:number):boolean;
 /** Begin an ordinary leave only when a different, live vehicle was requested. */
 needsTransfer?(vehicle:number,seat:'driver'|number):boolean;
 /** The path to a usable driver seat stalled after the approach began. */
 driverApproachBlocked?(vehicle:number):boolean;
 /** The timer keeps the approach while CVehicle still has a driver. */
 driverSeatOccupied?(vehicle:number):boolean;
 entryFire?(vehicle:number):boolean;
 processSeatWarp?(order:Extract<ScriptedPedOrder,{kind:'warpIntoCar'}>):boolean;
 warpIntoCar?(vehicle:number):void;
 /** GetPositionToOpenCarDoor for a passenger seat of a script car (renderer coordinates), or none. */
 passengerSeat?(vehicle:number,requested:number,from?:PlayerTaskBody['position']):number|BikePassengerEntry|undefined;
 passengerDoor?(vehicle:number,seat:number,from:PlayerTaskBody['position'],requested:number,side?:BikeSide):{x:number;y:number;z:number;side?:BikeSide}|'loading'|undefined;
 /** A bike's rear doors share one saddle. Loading clips and waiting for
  * a reserved door keep the actor on foot. */
 mountPassenger?(vehicle:number,side:BikeSide,occupant?:OccupiedBikeSeat):'started'|'missingClip'|'wait'|'failed';
 entryAnimationActive?(vehicle:number):boolean;
 cancelVehicleEntry?(vehicle:number,immediately:boolean):void;
 /** CPedGeometryAnalyser's route to the door when the car blocks the direct approach (renderer coordinates). */
 carDoorRoute?(vehicle:number,from:PlayerTaskBody['position'],door:V2,route?:CarDoorRoute):CarDoorRoute|undefined;
 /** CTaskSimpleCarSetPedInAsPassenger: he is set in the seat (0 the front right, 1 and 2 the rear); whether he is. */
 warpIntoCarAsPassenger?(vehicle:number,seat:number):boolean;
 /** CTaskComplexLeaveCar on the player: 'started' once he is getting out, 'wait' while the car is not yet still
  * enough to step out of (CTaskSimpleCarWaitToSlowDown; the immediate form does not wait), 'none' when he is in no
  * car or not the one named. */
 leaveCar?(vehicle:number|undefined,immediately:boolean,skipClose?:boolean):'started'|'wait'|'none';
 /** A driving task on the car he is in (the one named): its autopilot takes the wheel; false when he is in no such car. */
 startCarTask?(order:Extract<ScriptedPedOrder,{kind:'carTempAction'|'carDriveToCoord'}>,allowPassenger?:boolean):boolean;
 /** Another occupant can replace a route before the car arrives. */
 carTaskRunning?():boolean|'superseded';
 /** The pad has the car back. */
 endCarTask?():void;
 /** CTaskComplexUseMobilePhone on the player: the phone comes out (PlayerPhone), as TASK_USE_MOBILE_PHONE's own does. */
 mobilePhone?(start:boolean):void;
 /** CTaskComplexFollowNodeRoute's ComputePathNodes and ComputeRoute from his feet to the target (renderer
  * coordinates), as a script ped's route is planned; `currentNode` resumes past the last one reached. */
 planNodeRoute?(feet:{x:number;y:number;z:number},target:{x:number;y:number;z:number},options:NodeRouteOptions):RoutePlan<PathNode>|undefined;
 /** The ground's height under a point (renderer coordinates), looked for down from `top`. */
 groundUnder?(x:number,z:number,top:number):number|undefined;
 /** CTaskComplexWalkRoundCar's direction around a vehicle in the path to a scripted point. */
 roundCars?(feet:{x:number;y:number;z:number},target:{x:number;z:number},order?:Extract<Running,{kind:'goToPoint'|'followNodeRoute'}>):{x:number;z:number}|undefined;
 /** The way a script ped's handle faces (the renderer's yaw); none once he is gone. */
 pedYaw?(handle:number):number|undefined;
 /** Where a script ped's handle stands (renderer coordinates), for a task aimed at him; none once he is gone. */
 pedPoint?(handle:number):{x:number;y:number;z:number}|undefined;
 /** TASK_AIM_GUN_AT_COORD on the player: his weapon aims at the point (renderer coordinates) until undefined. */
 aimAt?(point:{x:number;y:number;z:number}|undefined):void;
 /** The current weapon's native controller inputs. CPed's default shooting rate is 40. */
 gunInfo?():{clip:number;projectile:boolean;thrown:boolean;rate:number};
 /** Request an actual shot through the player's weapon system; false while it cannot fire. */
 fireAt?(point:{x:number;y:number;z:number}):boolean;
 throwing?():boolean;
 /** Only a reciprocal partner task is returned; a ped without one can still exist. Native axes. */
 chatPartner?(handle:number):{position:ChatPoint;task?:PartnerChatState}|undefined;
 /** Where the player is with cars: on foot, on his way into one, or in one. */
 carState?():'none'|'entering'|'seated';
 /** CTaskSimpleDuckToggle on the player: he crouches or stands. */
 duck?(crouch:boolean):void;
 /** CTaskSimpleTriggerLookAt at a point in the script's coordinates. */
 lookAtPoint?(x:number,y:number,z:number,seconds:number):void;
 /** CTaskComplexEvasiveDiveAndGetUp owns the same fall and get-up as a scripted knockdown. */
 dive?(yaw:number,lieSeconds:number):PlayerFall|undefined;
 /** CTaskComplexFallAndGetUp: the clip and floor time supplied by the script. */
 fallAndGetUp?(clip:string,lieSeconds:number):PlayerFall|undefined;
 /** A fall already running outside this controller, e.g. from a vehicle strike. */
 currentFall?():PlayerFall|undefined;
 jumpState?():'ready'|'jumping'|'waiting'|'unavailable';
 cancelJump?():void;
 /** CTaskComplexDie: he dies. */
 die?():void;
 /** CTaskSimpleJetPack owns the task while its existing controller continues reading the player's pad. */
 startJetpack?():boolean;
 jetpackRunning?():boolean;
 endJetpack?():void;
 /** CTaskSimpleTriggerLookAt: the head looks at the ped a script handle names. */
 lookAt?(target:number,seconds:number):void;
 /** CTaskSimpleClearLookAt: the head lets go of what it looks at. */
 clearLookAt?():void;
 /** CPedPlacement::FindZCoorForPed and SetPosn: the feet on the ground under the point. */
 placeOnGround(x:number,z:number,originY?:number):void;
}
/** A running task can steer the pad, hold the player, or supply a world-space animation shift. */
export type PlayerTaskControl=
 |{kind:'move';yaw:number;walk:boolean;sprint:boolean}
 |{kind:'hold';facing?:number}
 |{kind:'jump';launch:boolean;forceClimb:boolean}
 |{kind:'slide';facing:number;shift:{x:number;z:number}};

export class PlayerScriptTasks{
 stayInSamePlace=false;
 private sequence?:{orders:ScriptedPedOrder[];at:number;repeat:boolean;sequence:boolean};
 private running?:Running;
 private trip?:PlayerAnyMeans;
 /** A clip left on its last frame until the next task takes over. */
 private held?:string;
 /** A clip ending during physics stays visible through the next SCM step. */
 private finishedAnimation?:string;
 private generation=0;
 constructor(private world:PlayerTaskWorld){}
 /** The kinds the player can carry out; anything else the thread gives up on. */
 static runs(order:ScriptedPedOrder){return order.kind==='say'||order.kind==='pickUpObject'||order.kind==='jetpack'||order.kind==='standStill'||order.kind==='achieveHeading'||order.kind==='slideToCoord'||order.kind==='goToPoint'||order.kind==='playAnim'||order.kind==='lookAt'||order.kind==='clearLookAt'||order.kind==='followRoute'||order.kind==='duck'||
  order.kind==='goToCoordAnyMeans'||order.kind==='warpIntoCar'||order.kind==='enterCar'||order.kind==='leaveCar'||order.kind==='carTempAction'||order.kind==='carDriveToCoord'||
  order.kind==='lookAtPoint'||order.kind==='die'||order.kind==='diveAndGetUp'||order.kind==='fallAndGetUp'||order.kind==='jump'||order.kind==='mobilePhone'||order.kind==='followNodeRoute'||order.kind==='gotoPed'||order.kind==='chat'||order.kind==='stayInSamePlace'||order.kind==='gunAt'&&(!!order.point||order.target!==undefined);}
 /** Only the task being executed, never a later step of the sequence. */
 get entryVehicle(){
  const order=this.running;
  return order?.kind==='enterPassenger'||order?.kind==='enterCar'?order.vehicle:undefined;
 }
 get leavingCar(){return this.running?.kind==='leaveCar';}
 get exitVehicle(){return this.running?.kind==='leaveCar'?this.running.vehicle:undefined;}
 get chat(){return this.running?.kind==='chat'?this.running:undefined;}
 /** Whether a task of the script's runs on the player (GET_SCRIPT_TASK_STATUS). */
 get active(){return !!(this.running||this.sequence);}
 /** A walking partner only anticipates scripted movement, never raw pad input. */
 get onGoTo(){return movingGoTo(this.running);}
 /** CanPlayerStartMission permits the simple driving task while a scripted primary task would block it. */
 get nonDrivePrimary(){return this.active&&this.running?.kind!=='carTask';}
 /** The named association the script owns, including a pose held after its task ends. */
 get animation(){return this.running?.kind==='playAnim'?this.running.clip:this.held??this.finishedAnimation;}
 /** A warp and a seated TASK_PLAY_ANIM can precede the same physics step (FINALEC). */
 beginRide(view:PlayerTaskBody['view']){
  const task=this.running;
  if(task?.kind==='playAnim'&&!task.startedOnFoot&&task.phase==='playing'&&task.clip===view?.reactionName)return;
  view?.clearReaction();
 }
 releaseFinishedAnimation(view:PlayerTaskBody['view']){
  const clip=this.finishedAnimation;
  if(clip===undefined)return;
  this.finishedAnimation=undefined;
  if(view?.reactionName===clip)view.clearReaction();
 }
 private releaseHeld(view:PlayerTaskBody['view']){
  if(this.held!==undefined&&view?.reactionName===this.held)view.clearReaction();
  this.held=undefined;
 }
 /** A TASK_PLAY_ANIM_NON_INTERRUPTABLE clip runs on him: the in-air event's fall and landing do not take over. */
 get uninterruptable(){return this.running?.kind==='playAnim'&&this.running.uninterruptable;}
 give(order:ScriptedPedOrder,body:PlayerTaskBody){return this.giveSequence([order],false,body,false);}
 /** CTaskComplexSequence on the player: the tasks one after another, from `start` on the first pass (nested
  * sequences arrive run inline, so there can be more than the eight one sequence holds). */
 giveSequence(orders:readonly ScriptedPedOrder[],repeat:boolean,body:PlayerTaskBody,sequence=true,start=0){
  // CTaskSimpleJetPack::MakeAbortable refuses events below priority 63. A script command is 53, except a direct
  // looped named animation, die, swim or phone task (71). A complex sequence itself still has priority 53.
  const first=orders[start],highPriority=!sequence&&(first?.kind==='die'||first?.kind==='mobilePhone'||first?.kind==='playAnim'&&first.loop);
  if(this.world.jetpackRunning?.()&&!highPriority)return false;
  this.releaseFinishedAnimation(body.view);
  // Consecutive TASK_PLAY_ANIM commands can arrive while the current
  // hold-last clip is still playing. Keep it through the loading tick,
  // just like two steps in a sequence. A dropped grip here makes CJ
  // stand up for a frame at each reversal of the bench press.
  const incoming=first?.kind==='playAnim';
  if(!incoming)this.releaseHeld(body.view);
  const old=this.running;
  if(old?.kind==='playAnim'&&body.view?.reactionName===old.clip){
   if(incoming&&old.hold&&!old.release)this.held=old.clip;
   else body.view.clearReaction();
  }
  this.trip=undefined;
  this.sequence={orders:[...orders],at:Math.min(Math.max(0,start),orders.length),repeat,sequence};
  // A replacement waits behind a held fall, a reserved door (810),
  // pickup (804) or jump-on (807). Keep the new command at index zero.
  if(this.running?.kind==='fall'&&this.running.task.active()||this.entryResistsAbort())return true;
  this.next(body);
  return true;
 }
 /** TASK_USE_MOBILE_PHONE with 0 (iOS 0x1001f7e34): the phone task found in his primary task, a sequence's step
  * too, is told to stop, and the sequence goes on to its next task. */
 stopPhone(body:PlayerTaskBody){if(this.running?.kind==='mobilePhone')this.next(body);}
 /** The scripts use two placement holds across a control handoff. INTRO2
  * stops the player on foot with a zero-time standstill. HOODS5 and other
  * car scenes use a 2,000,000 ms straight handbrake while passengers board.
  * Preserve real timed stops (including 600 ms) and sequence steps. */
 resumeControl(body:PlayerTaskBody){
  const s=this.sequence;
  if(!s||s.sequence)return;
  const order=s.orders[s.at-1];
  if(this.running?.kind==='standStill'&&order?.kind==='standStill'&&order.untilControl)this.next(body);
  else if(this.running?.kind==='carTask'&&order?.kind==='carTempAction'&&order.action===6&&order.seconds===2000){
   this.endCarTask();
   this.next(body);
  }
 }
 /** GET_SEQUENCE_PROGRESS on the player: the index of the task his sequence is on, -1 without one. */
 get progress(){const s=this.sequence;return s?.sequence?s.at-1:-1;}
 private entryResistsAbort(){
  const order=this.running;
  if(order?.kind!=='enterPassenger'&&order?.kind!=='enterCar')return false;
  return order.leaving||order.kind==='enterPassenger'&&order.waitingSeat||this.world.entryAnimationActive?.(order.vehicle);
 }
 /** CLEAR_CHAR_TASKS drops pending commands. A held get-up requires
  * the immediate abort priority (CTaskSimpleGetUp 0x67949c, 0x679504). */
 clear(body:PlayerTaskBody,immediately=true){
  this.trip=undefined;
  if(!immediately&&this.entryResistsAbort()){this.sequence=undefined;return;}
  if(this.entryVehicle!==undefined)this.world.cancelVehicleEntry?.(this.entryVehicle,immediately);
  if(this.running?.kind==='fall'&&this.running.task.active()){
   if(!immediately){this.sequence=undefined;return;}
   this.running.task.abort();
  }
  if(this.running?.kind==='duckFor')this.world.duck?.(false);
  if(this.running?.kind==='chat'&&body.view?.reactionName==='idle_chat')body.view.clearReaction();
  if(this.running?.kind==='gunAt')this.world.aimAt?.(undefined);
  this.releaseFinishedAnimation(body.view);
  this.releaseHeld(body.view);
  const clip=this.animation;
  if(clip!==undefined&&body.view?.reactionName===clip)body.view.clearReaction();
  this.endCarTask();
  this.endJetpackTask(true);
  if(this.running?.kind==='jump'&&this.running.started)this.world.cancelJump?.();
  this.running=undefined;this.sequence=undefined;this.generation++;
 }
 private next(body:PlayerTaskBody){
  // The parent keeps the sequence cursor until its last subtask finishes.
  if(this.trip){
   const leg=this.trip.next();
   if(leg){this.apply(leg,body);if(this.running)return;}
   this.trip=undefined;
  }
  for(let step=0,steps=this.sequence?.orders.length??0;step<=steps;step++){
   const sequence=this.sequence;
   if(!sequence){this.running=undefined;return;}
   if(sequence.at>=sequence.orders.length){
    if(!sequence.repeat){this.endJetpackTask();this.sequence=undefined;this.running=undefined;return;}
    sequence.at=0;
   }
   // Damage can start a physical fall before a command arrives, or
   // replace the fall a pending order was waiting on. Do not advance
   // the sequence or start the next animation until that fall ends.
   const fall=this.world.currentFall?.();
   if(fall?.active()){
    if(this.running&&this.running.kind!=='fall'){
     this.clear(body,false);
     this.sequence=sequence;
    }
    this.running={kind:'fall',task:fall};
    return;
   }
   this.apply(sequence.orders[sequence.at++],body);
   if(this.running)return;
   this.trip=undefined;
  }
  this.sequence=undefined;this.running=undefined;
 }
 /** A driving task that had the car gives it back. */
 private endCarTask(){
  if(this.running?.kind==='carTask'&&this.running.started){
   this.running.started=false;
   this.world.endCarTask?.();
  }
 }
 private endJetpackTask(all=false){if(this.running?.kind==='jetpack'||all&&this.world.jetpackRunning?.())this.world.endJetpack?.();}
 private apply(order:ScriptedPedOrder,body:PlayerTaskBody){
  if(this.entryVehicle!==undefined)this.world.cancelVehicleEntry?.(this.entryVehicle,false);
  if(this.running?.kind==='duckFor')this.world.duck?.(false);
  if(this.running?.kind==='chat'&&body.view?.reactionName==='idle_chat')body.view.clearReaction();
  this.endCarTask();
  this.endJetpackTask(true);
  if(this.running?.kind==='jump'&&this.running.started)this.world.cancelJump?.();
  if(this.running?.kind==='gunAt')this.world.aimAt?.(undefined);
  this.running=undefined;this.generation++;
  // Keep the last frame across the load and first tick of consecutive
  // clips. BASKETB +10498 takes the landing branch if it sees neither
  // the launch nor the glide during this handoff.
  if(order.kind!=='playAnim')this.releaseHeld(body.view);
  if(order.kind==='goToCoordAnyMeans'){
   this.trip=new PlayerAnyMeans(order,this.world);
   order=this.trip.start();
  }
  switch(order.kind){
   case 'chat':{
    if(!this.world.chatPartner?.(order.partner))break;
    this.running={kind:'chat',partner:order.partner,task:createPartnerChat(order.chatter)};
    const generation=this.generation;
    if(!body.view?.hasReaction('idle_chat'))void this.world.animation('PED','IDLE_chat').then(animation=>{if(animation&&this.generation===generation)body.view?.installReactions({idle_chat:animation});});
    break;
   }
   case 'jetpack':if(this.world.startJetpack?.())this.running={kind:'jetpack'};break;
   case 'jump':if(body.onFoot)this.running={kind:'jump',forceClimb:order.forceClimb,started:false};break;
   case 'standStill':this.running={kind:'standStill',remaining:order.seconds};break;
   case 'say':order.speak();break;
   case 'pickUpObject':order.take();break;
   case 'stayInSamePlace':this.stayInSamePlace=order.state;break;
   // The script's degrees clockwise from north are the renderer's yaw plus half a turn.
   case 'achieveHeading':this.running={kind:'achieveHeading',heading:order.degrees*Math.PI/180+Math.PI};break;
   case 'slideToCoord':this.running={kind:'slideToCoord',x:order.x,z:-order.y,heading:order.degrees*Math.PI/180+Math.PI,speed:order.speed,remaining:SLIDE_DURATION};break;
   case 'goToPoint':this.running={kind:'goToPoint',x:order.x,z:-order.y,y:order.z>MAP_Z_LOW_LIMIT?order.z:undefined,moveState:order.moveState,
    radius:order.radius,moveStateRadius:order.moveStateRadius,remaining:order.seconds,targetSides:0};break;
   case 'playAnim':{
    const clip=order.name.toLowerCase(),own:Running={kind:'playAnim',startedOnFoot:body.onFoot,clip,loop:order.loop,lockX:order.lockX,lockY:order.lockY,hold:order.keepLastFrame,release:!!order.release,remaining:order.seconds,phase:'loading',elapsed:0,uninterruptable:!!order.uninterruptable};
    this.running=own;
    const generation=this.generation;
    if(order.file.toLowerCase()==='ped'&&body.view?.hasReaction(clip)){own.phase='ready';break;}
    // A second SCM pass can inspect this task before the next microtask.
    const ready=this.world.loadedAnimation?.(order.file,order.name);
    if(ready&&body.view){body.view.installReactions({[clip]:ready});own.phase='ready';break;}
    void this.world.animation(order.file,order.name).then(animation=>{
     if(this.generation!==generation||this.running!==own)return;
     if(!animation||!body.view){own.phase='playing';own.remaining=0;return;}
     body.view.installReactions({[clip]:animation});own.phase='ready';
    });
    break;
   }
   // TASK_GOTO_CHAR_OFFSET and its kin (TORENO2's opening walks CJ up to Toreno): a script ped's seek, followed each frame.
   case 'gotoPed':if(this.world.pedPoint?.(order.target))this.running={kind:'gotoPed',target:order.target,radius:order.radius,remaining:order.seconds,offset:order.offset,follow:order.follow,
    alongside:order.alongside?new NativeWalkAlongside(order.radius):undefined};break;
   // TASK_FOLLOW_PATH_NODES_TO_COORD (CAT3 walks CJ to the tanker): the target a unit over the ground under it (a
   // point on the map's floor looked for from above him), the route planned as a script ped's.
   case 'followNodeRoute':{
    const q=body.position,target=nodeTarget(order,q,(x,z,top)=>this.world.groundUnder?.(x,z,top));
    const plan=this.world.planNodeRoute?.(q,target,{keepNodesHeadingAway:order.keepNodesHeadingAway??true});
    if(plan?.points[plan.resumeAt])this.running=nodeRoute(order,target,plan);
    break;
   }
   case 'followRoute':if(order.points.length)this.running=pointRoute(order,body.position);break;
   case 'duck':
    this.world.duck?.(order.crouch);
    if(order.seconds!==undefined)this.running={kind:'duckFor',remaining:order.seconds};
    break;
   case 'warpIntoCar':this.running=order;break;
   case 'enterCar':
    // TASK_ENTER_CAR_AS_PASSENGER (WUZI5 walks CJ round to Woozie's passenger door): the walk to the seat's door and
    // the set-in, as a script ped boards. Resolve a free passenger seat before starting the approach.
    if(order.seat!=='driver'){this.running={kind:'enterPassenger',vehicle:order.vehicle,seat:order.seat,remaining:order.seconds,elapsed:0};break;}
    this.running={kind:'enterCar',vehicle:order.vehicle,remaining:order.seconds,elapsed:0,started:false};break;
   case 'leaveCar':
    if(order.fleeFrom&&body.onFoot)this.startExitFlee(order.fleeFrom,body);
    else this.running={kind:'leaveCar',vehicle:order.vehicle,immediately:order.immediately,started:false,delayMs:order.delayMs??0,fleeFrom:order.fleeFrom};
    break;
   case 'carTempAction':case 'carDriveToCoord':this.running={kind:'carTask',order,started:false};break;
   // The trigger task starts the look and is over.
   case 'lookAt':this.world.lookAt?.(order.target,order.seconds);break;
   case 'clearLookAt':this.world.clearLookAt?.();break;
   case 'lookAtPoint':this.world.lookAtPoint?.(order.x,order.y,order.z,order.seconds);break;
   case 'die':this.world.die?.();break;
   // A sequence's TASK_USE_MOBILE_PHONE (LA1FIN2's: CJ walks to Sweet's door, waits, and takes the call): the phone
   // comes out and he stays on the call until the script's TASK_USE_MOBILE_PHONE with 0 stops it (stopPhone).
   case 'mobilePhone':this.world.mobilePhone?.(true);this.running={kind:'mobilePhone'};break;
   // TASK_AIM_GUN_AT_COORD (CAT2: CJ, frozen at the counter, holds the shotgun on the clerk for ten seconds), and
   // TASK_AIM_GUN_AT_CHAR, which follows the ped.
   case 'gunAt':{
    const point=order.point?{x:order.point.x,y:order.point.z,z:-order.point.y}:order.target!==undefined?this.world.pedPoint?.(order.target):undefined;
    if(point){this.running={kind:'gunAt',point,target:order.point?undefined:order.target,remaining:order.seconds,fire:order.fire,burstLeft:0,pause:0,thrown:!!order.fire&&!!this.world.gunInfo?.().thrown,started:false};this.world.aimAt?.(point);}
    break;
   }
   // The script's (x, y) way is the renderer's (x, -y); its yaw is atan2(x, z) there.
   case 'diveAndGetUp':{
    const own:Running={kind:'dive',phase:'loading',yaw:Math.atan2(order.x,-order.y),lie:order.seconds};this.running=own;
    const start=()=>{own.phase='turning';};
    if(body.view?.hasReaction('ev_dive')){start();break;}
    const generation=this.generation;
    void this.world.animation('ped','EV_dive').then(animation=>{
     if(this.generation!==generation||this.running!==own)return;
     if(animation&&body.view){body.view.installReactions({ev_dive:animation});start();}else own.phase='done';
    });
    break;
   }
   case 'fallAndGetUp':{
    const task=body.onFoot?this.world.fallAndGetUp?.(order.clip,order.lieMs/1000):undefined;
    if(task)this.running={kind:'fall',task};
    break;
   }
   default:break;
  }
 }
 /** SmartFleePoint records the dismount origin and gives WanderFlee a
  * sprint heading in eighths of a turn (0x65c18c–0x65c230). Use the
  * player's node planner to follow that heading past the safe distance. */
 private startExitFlee(point:Position,body:PlayerTaskBody){
  const q=body.position,from={x:point.x,y:point.z,z:-point.y};
  // GetNodeHeadingFromVector (0x496e70) substitutes .0001 for a zero negated Y.
  const direction=wanderDirVector(wanderSector(q.x-from.x,from.z-q.z||-.0001));
  const start={...q,y:q.y+PED_ORIGIN_HEIGHT};
  const x=q.x+direction.x*(EXIT_FLEE_SAFE+1),z=q.z-direction.y*(EXIT_FLEE_SAFE+1);
  const target={x,z,y:(this.world.groundUnder?.(x,z,q.y+50)??q.y)+PED_ORIGIN_HEIGHT};
  const plan=this.world.planNodeRoute?.(q,target,{keepNodesHeadingAway:false});
  const route=plan?.points[plan.resumeAt]?nodeRoute({kind:'followNodeRoute',x,y:-z,z:target.y,moveState:7,
   seconds:EXIT_FLEE_SECONDS,keepNodesHeadingAway:false},target,plan):undefined;
  this.running={kind:'fleeAfterExit',from,start,target,remaining:EXIT_FLEE_SECONDS,route};
 }
 /** One frame of the running task, and what it asks of the pad. Nothing when no task of the script's runs, or while
  * one runs that CarEntry moves him for (getting into or out of a car). */
 step(dt:number,body:PlayerTaskBody,steer?:{x:number;y:number;cameraYaw:number}):PlayerTaskControl|undefined{
  const o=this.running;if(!o)return undefined;
  // EnterCar (0x634c4c) runs LeaveCar (704) before approaching a
  // different vehicle. Its deadline includes the exit, but cannot cut
  // that exit short. A request for the current ride keeps the seat.
  let entering=false;
  if(o.kind==='enterCar'||o.kind==='enterPassenger'){
   o.elapsed+=dt;
   const state=this.world.carState?.()??'none';
   entering=state==='entering';
   if(o.leaving&&state!=='none'){o.remaining-=dt;return undefined;}
   o.leaving=false;
   // 634b20 and 64e5a4. Check before a transfer or timed warp.
   // The animation task handles fire itself once it owns the door.
   if(!this.world.entryAnimationActive?.(o.vehicle)&&this.world.entryFire?.(o.vehicle)){
    if(entering)this.world.cancelVehicleEntry?.(o.vehicle,false);
    this.next(body);return undefined;
   }
   if(state==='seated'){
    const seat=o.kind==='enterCar'?'driver':o.seat;
    if(!this.world.needsTransfer?.(o.vehicle,seat)){this.next(body);return undefined;}
    const exit=this.world.leaveCar?.(undefined,false)??'none';
    o.leaving=exit==='started';
    o.remaining-=dt;
    if(exit==='none'&&this.world.carState?.()==='seated')this.next(body);
    return undefined;
   }
  }
  switch(o.kind){
   case 'jetpack':if(!this.world.jetpackRunning?.())this.next(body);return undefined;
   case 'jump':{
    const state=body.onFoot?this.world.jumpState?.():undefined;
    if(o.started&&state==='jumping')return {kind:'jump',launch:false,forceClimb:o.forceClimb};
    if(!o.started&&state==='ready'){o.started=true;return {kind:'jump',launch:true,forceClimb:o.forceClimb};}
    if(!o.started&&(state==='waiting'||state==='jumping'))return {kind:'hold'};
    this.running=undefined;this.next(body);return {kind:'hold'};
   }
   case 'warpIntoCar':
    if(this.world.processSeatWarp?.(o)!==false)this.next(body);
    return {kind:'hold'};
   case 'enterCar':{
    // Only the approach accepts the timed wrapper's urgent abort.
    // In particular neither pickup nor jump-on does (0x634a3c).
    if(entering&&this.world.entryAnimationActive?.(o.vehicle))return undefined;
    // The first approach frame starts the clock. A completed transfer
    // already charged its exit frames, and zero expires immediately.
    if(o.started)o.remaining-=dt;
    // 0x637b94–a0 returns the existing 701 while the seat is occupied.
    // Keep the elapsed clock so the next vacant frame can still warp.
    if(o.remaining<=0&&!this.world.driverSeatOccupied?.(o.vehicle)){
     this.world.warpIntoCar?.(o.vehicle);this.next(body);return undefined;
    }
    if(!o.started){
     o.started=!!this.world.enterCar?.(o.vehicle,o.elapsed-dt);
     if(!o.started)this.next(body);
     return undefined;
    }
    // The short pathfinding stall limit can expire before the scripted
    // entry deadline. Retry the approach without restarting that clock.
    if(!entering){
     if(Number.isFinite(o.remaining)&&this.world.driverApproachBlocked?.(o.vehicle))this.world.enterCar?.(o.vehicle,o.elapsed);
     else this.next(body);
    }
    return undefined;
   }
   case 'carTask':{
    // A knock-off can land between the seat transfer and the first drive
    // tick. Give up the wheel immediately. Only 0603's retry waits for CJ.
    if(this.trip&&!this.world.currentRide?.()){
     this.endCarTask();
     const fall=this.world.currentFall?.();
     if(fall?.active()){this.running={kind:'fall',task:fall};return {kind:'hold'};}
     this.next(body);return undefined;
    }
    if(!o.started){
     o.started=!!(this.trip?this.world.startCarTask?.(o.order,true):this.world.startCarTask?.(o.order));
     if(!o.started)this.next(body);
     return undefined;
    }
    const state=this.world.carTaskRunning?.();
    if(state!==true){
     // A handoff is not an arrival. Keep the player in the seat.
     if(state==='superseded')this.trip=undefined;
     this.endCarTask();this.next(body);
    }
    return undefined;
   }
   case 'leaveCar':{
    if(!o.started){
     // CarDriveTimed (0x430314–0x430378) starts its clock on first process.
     if(o.delayMs>0&&!body.onFoot){
      o.elapsedMs=o.elapsedMs===undefined?0:o.elapsedMs+dt*1000;
      if(o.elapsedMs+1e-7<o.delayMs)return undefined;
     }
     const began=(o.fleeFrom?this.world.leaveCar?.(o.vehicle,true,true):this.world.leaveCar?.(o.vehicle,o.immediately))??'none';
     if(began==='started')o.started=true;else if(began==='none')this.next(body);
     return undefined;
    }
    if((this.world.carState?.()??'none')==='none'){
     if(o.fleeFrom)this.startExitFlee(o.fleeFrom,body);
     else this.next(body);
    }
    return undefined;
   }
   case 'fleeAfterExit':{
    const q=body.position;
    const safe=(p:Position)=>(q.x-p.x)**2+(q.y+PED_ORIGIN_HEIGHT-p.y)**2+(q.z-p.z)**2>EXIT_FLEE_SAFE**2;
    // ControlSubTask (0x65c3c0–0x65c444) tests both 3D distances.
    o.remaining-=dt;
    if(!body.onFoot||o.remaining<=0||safe(o.from)&&safe(o.start)){this.next(body);return {kind:'hold'};}
    const route=o.route;
    if(route){
     const leg=nodeLeg(route,q,body.speed*dt);
     if(leg==='arrived'||leg==='replan'&&!installRoutePlan(route,this.world.planNodeRoute?.(q,o.target,
      {keepNodesHeadingAway:false,currentNode:route.nodes[route.at-1]})))o.route=undefined;
    }
    const point=o.route?.points[o.route.at]??o.target;
    const direction=this.world.roundCars?.(q,point)??{x:point.x-q.x,z:point.z-q.z};
    return {kind:'move',yaw:Math.atan2(direction.x,direction.z),walk:false,sprint:true};
   }
   case 'duckFor':
    o.remaining-=dt;
    if(o.remaining<=0){
     this.world.duck?.(false);this.running=undefined;this.next(body);
    }
    return {kind:'hold'};
   case 'standStill':
    o.remaining-=dt;if(o.remaining<=0)this.next(body);
    return {kind:'hold'};
   case 'gunAt':{
    // A ped aimed at is followed; once he is gone the task is over.
    const point=o.target!==undefined?this.world.pedPoint?.(o.target):o.point;
    // TASK_SHOOT_AT_COORD selects ThrowControl for a thrown weapon, without passing its duration.
    if(!o.thrown)o.remaining-=dt;
    if(o.remaining<=0&&!o.thrown||!point||o.thrown&&o.started&&!this.world.throwing?.()){this.world.aimAt?.(undefined);this.next(body);return {kind:'hold'};}
    if(point!==o.point){o.point=point;this.world.aimAt?.(point);}
    if(o.fire){
     if(o.thrown){if(!o.started)o.started=!!this.world.fireAt?.(point);}
     else if(o.pause>0)o.pause=Math.max(0,o.pause-dt);
     else{
      const gun=this.world.gunInfo?.()??{clip:1,projectile:false,thrown:false,rate:40};
      if(o.burstLeft<=0)o.burstLeft=npcBurstLength(gun.clip,gun.rate);
      if(this.world.fireAt?.(point)&&--o.burstLeft<=0)o.pause=npcBurstPause(gun.projectile,gun.rate);
     }
    }
    return {kind:'hold',facing:Math.atan2(point.x-body.position.x,point.z-body.position.z)};
   }
   case 'chat':{
    const partner=this.world.chatPartner?.(o.partner),p=body.position,control=stepPartnerChat(o.task,partner?.task,{x:p.x,y:-p.z,z:p.y+PED_ORIGIN_HEIGHT},partner?.position,body.heading,body.speed,dt);
    if(control.kind==='chat'){
     if(body.view?.hasReaction('idle_chat')&&body.view.reactionName!=='idle_chat')body.view.playReaction('idle_chat',Infinity,false,0,true);
    }else if(body.view?.reactionName==='idle_chat')body.view.clearReaction();
    if(control.kind==='done'){this.next(body);return{kind:'hold'};}
    const point=control.point,facing=point&&Math.atan2(point.x-p.x,-point.y-p.z);
    return control.kind==='move'?{kind:'move',yaw:facing!,walk:true,sprint:false}:{kind:'hold',facing};
   }
   case 'mobilePhone':return {kind:'hold'};
   case 'enterPassenger':{
    if(o.mounting){
     if(!this.world.entryAnimationActive?.(o.vehicle))this.next(body);
     return {kind:'hold'};
    }
    const q=body.position,timedOut=!o.waitingSeat&&o.remaining<=dt;
    const slot=this.world.passengerSeat?this.world.passengerSeat(o.vehicle,o.seat,timedOut?undefined:q):Math.max(0,o.seat);
    if(slot===undefined){this.next(body);return {kind:'hold'};}
    const occupant=typeof slot==='object'?slot:undefined,seat=typeof slot==='number'?slot:0;
    if(!o.waitingSeat)o.remaining-=dt;
    // A deadline cannot warp into an occupied named seat (0x637f38).
    if(timedOut&&typeof slot==='number'){
     if(!this.world.warpIntoCarAsPassenger?.(o.vehicle,seat))this.next(body);
     return {kind:'hold'};
    }
    const door=this.world.passengerDoor?.(o.vehicle,seat,q,o.seat,o.side);
    if(!door){this.next(body);return {kind:'hold'};}
    if((door==='loading'||door.side)&&steer&&steeringQuitsEntry(steer.x,steer.y,steer.cameraYaw,body.heading,o.elapsed)){
     this.next(body);return undefined;
    }
    if(door==='loading')return {kind:'hold'};
    if(door.side)o.side=door.side;
    const gx=door.x-q.x,gz=door.z-q.z,distance=Math.hypot(gx,gz);
    const approach=carDoorApproach(distance,q.y+PED_ORIGIN_HEIGHT-door.y,body.speed*dt);
    if(o.waitingSeat||approach==='reached'){
     if(slot==='busy'){o.waitingSeat=true;return {kind:'hold'};}
     if(o.side&&this.world.mountPassenger){
      const result=this.world.mountPassenger(o.vehicle,o.side,occupant);
      if(result==='wait'){o.waitingSeat=true;return {kind:'hold'};}
      if(result==='started'){o.mounting=true;return {kind:'hold'};}
      if(result==='failed'){this.next(body);return {kind:'hold'};}
     }
     if(!this.world.warpIntoCarAsPassenger?.(o.vehicle,seat))this.next(body);
     return {kind:'hold'};
    }
    if(approach==='missed'){this.next(body);return {kind:'hold'};}
    // Round the car first when it stands between him and the door, as a script ped goes.
    const route=o.doorRoute=this.world.carDoorRoute?.(o.vehicle,q,door,o.doorRoute);
    const via=route?.points[route.at]??door;
    return {kind:'move',yaw:Math.atan2(via.x-q.x,via.z-q.z),walk:distance<4,sprint:false};
   }
   case 'dive':{
    if(o.phase==='loading')return {kind:'hold'};
    // CTaskComplexEvasiveDiveAndGetUp starts AchieveHeading with rate 2.0 before the dive animation.
    if(o.phase==='turning'){
     const turned=achieveHeadingStep(body.heading,o.yaw,NATIVE_PLAYER_HEADING_CHANGE_RATE,dt,2);
     if(turned.done){
      const task=this.world.dive?.(turned.heading,o.lie);
      if(task)this.running={kind:'fall',task};
      else o.phase='done';
     }
     return {kind:'hold',facing:turned.heading};
    }
    this.next(body);
    return undefined;
   }
   case 'fall':{
    if(o.task.active())return {kind:'hold'};
    this.next(body);
    return undefined;
   }
   case 'achieveHeading':{
    const turned=achieveHeadingStep(body.heading,o.heading,NATIVE_PLAYER_HEADING_CHANGE_RATE,dt);
    if(turned.done)this.next(body);
    return {kind:'hold',facing:turned.heading};
   }
   case 'slideToCoord':{
    const slide=slideToCoordStep(body.position,o,o.speed,dt);
    const {heading}=achieveHeadingStep(body.heading,o.heading,NATIVE_PLAYER_HEADING_CHANGE_RATE,dt);
    const difference=o.heading-heading,off=Math.abs(Math.atan2(Math.sin(difference),Math.cos(difference)));
    o.remaining-=dt;
    if(o.remaining<=0||slide.reached&&off<SLIDE_HEADING_TOLERANCE)this.next(body);
    return {kind:'slide',facing:heading,shift:slide.shift};
   }
   case 'goToPoint':{
    // The timed task starts its clock with the first subtask, including a vehicle exit.
    if(o.remaining!==Number.POSITIVE_INFINITY){o.remaining-=dt;if(o.remaining<=0){o.remaining=Number.POSITIVE_INFINITY;this.world.placeOnGround(o.x,o.z,o.y);return {kind:'hold'};}}
    // CTaskComplexGoToPointAndStandStill starts with LeaveCar while the ped is seated.
    const carState=this.world.carState?.()??'none';
    if(carState==='seated'){
     const exit=this.world.leaveCar?.(undefined,false)??'none';
     if(exit==='none'&&this.world.carState?.()==='seated')this.next(body);
     return {kind:'hold'};
    }
    if(carState==='entering')return {kind:'hold'};
    const q=body.position,gx=o.x-q.x,gz=o.z-q.z,distance=Math.hypot(gx,gz);
    const height=o.y===undefined?undefined:q.y+PED_ORIGIN_HEIGHT-o.y;
    if(goToPointArrived(distance,height,o.radius,body.speed*dt)||goToPointCircled(o,gx,gz,height)){
     this.next(body);return {kind:'hold'};
    }
    const moveState=goToPointMoveState(o.moveState,distance,o.moveStateRadius);
    const direction=this.world.roundCars?.(q,o,o)??{x:gx,z:gz};
    return {kind:'move',yaw:Math.atan2(direction.x,direction.z),walk:moveState<=5,sprint:moveState>=7};
   }
   case 'gotoPed':{
    const holder=this.world.pedPoint?.(o.target),yaw=this.world.pedYaw?.(o.target);
    if(o.remaining!==Number.POSITIVE_INFINITY)o.remaining-=dt;
    if(!holder||o.remaining<=0){this.next(body);return {kind:'hold'};}
    // The offset point (CEntitySeekPosCalculatorRadiusAngleOffset): out from the target at the angle from its facing.
    const a=(yaw??0)-Math.PI+(o.offset?.angle??0),target=o.offset?{x:holder.x-Math.sin(a)*o.offset.radius,z:holder.z-Math.cos(a)*o.offset.radius}:holder;
    const q=body.position,gx=target.x-q.x,gz=target.z-q.z,distance=Math.hypot(gx,gz);
    if(o.alongside){
     const leg=o.alongside.update(dt,q,holder,yaw??0);
     if(!leg?.nodes)o.route=undefined;
     if(leg===undefined)this.next(body);
     if(!leg)return {kind:'hold'};
     if(leg.nodes&&o.route?.target!==leg.point){
      const plan=this.world.planNodeRoute?.(q,leg.point,{keepNodesHeadingAway:true,currentNode:o.route?.nodes[o.route.at]});
      const {x,y,z}=leg.point;
      o.route=plan?.points[plan.resumeAt]?nodeRoute({kind:'followNodeRoute',x,y:-z,z:y,moveState:7,
       seconds:Infinity,tolerance:o.radius},leg.point,plan):undefined;
     }
     const r=o.route;
     if(r)while(r.at<r.points.length-1&&Math.hypot(r.points[r.at].x-q.x,r.points[r.at].z-q.z)<r.pointRadius)r.at++;
     const point=r?.points[r.at]??leg.point;
     const dir=this.world.roundCars?.(q,point)??{x:point.x-q.x,z:point.z-q.z};
     return {kind:'move',yaw:Math.atan2(dir.x,dir.z),walk:leg.moveState===4,sprint:leg.moveState===7};
    }
    // Following, he waits where he is until the target moves off again.
    if(distance<=o.radius&&o.follow)return {kind:'hold'};
    // There: CTaskComplexTurnToFaceEntityOrCoord (bFaceEntityWhenDone), then the task is over.
    if(distance<=o.radius){this.running={kind:'achieveHeading',heading:o.offset?Math.atan2(holder.x-q.x,holder.z-q.z):Math.atan2(gx,gz)};return {kind:'hold'};}
    return {kind:'move',yaw:Math.atan2(gx,gz),walk:!!o.follow||goToPointMoveState(6,distance,GO_TO_PED_WALK_DISTANCE)<6,sprint:false};
   }
   case 'followNodeRoute':{
    const entry=body.onFoot&&this.trip?.scan(body.position);
    if(entry){this.apply(entry,body);return {kind:'hold'};}
    // Out of time, the stand-still sub-task puts him on the target and the task is over.
    if(o.remaining!==Number.POSITIVE_INFINITY){o.remaining-=dt;if(o.remaining<=0){this.world.placeOnGround(o.target.x,o.target.z,o.target.y);this.next(body);return {kind:'hold'};}}
    const q=body.position;
    // The legs between nodes are CTaskSimpleGoToPoint at the task's move state; the last, to the target,
    // CTaskComplexGoToPointAndStandStill with the task's tolerance and slow-down distance. A plan run out is planned
    // again on from its last node.
    for(let legs=0;;legs++){
     // Several points reached at once: on to the next frame.
     if(legs===4)return {kind:'hold'};
     const point=o.points[o.at],leg=nodeLeg(o,q,body.speed*dt);
     if(typeof leg==='number'){
      // Keep the original node while walking the temporary corners of a
      // blocking vehicle, including a car that just refused entry.
      const direction=this.world.roundCars?.(q,point,o)??{x:point.x-q.x,z:point.z-q.z};
      return {kind:'move',yaw:Math.atan2(direction.x,direction.z),walk:leg<=5,sprint:leg>=7};
     }
     if(leg==='arrived')break;
     if(leg==='replan'){
      const plan=this.world.planNodeRoute?.(q,o.target,{keepNodesHeadingAway:o.keepNodesHeadingAway,currentNode:o.nodes[o.at-1]});
      if(!installRoutePlan(o,plan))break;
     }
    }
    this.next(body);return {kind:'hold'};
   }
   case 'followRoute':{
    const q=body.position,point=o.points[o.at];
    if(!reachedWaypoint(o,q,body.speed*dt))
     return {kind:'move',yaw:Math.atan2(point.x-q.x,point.z-q.z),walk:o.moveState<=5,sprint:o.moveState>=7};
    const anim=o.anims?.[o.at];
    if(anim){
     this.apply({kind:'playAnim',file:anim.file,name:anim.name,loop:false,keepLastFrame:false,seconds:Infinity},body);
     const clip=this.running as Running|undefined;
     if(clip?.kind==='playAnim'){clip.resume=o;return {kind:'hold'};}
    }
    if(!nextRoutePoint(o))this.next(body);
    return {kind:'hold'};
   }
   case 'playAnim':{
    // A looping seat pose belongs to the ride. A cutscene can put the
    // player outside without sending another task to replace the loop.
    const view=body.view;
    if(body.onFoot&&!o.startedOnFoot&&o.loop&&!o.uninterruptable){
     this.releaseHeld(view);
     if(o.phase==='playing'&&view?.reactionName===o.clip)view.clearReaction();
     this.next(body);
     return undefined;
    }
    if(o.phase==='loading')return {kind:'hold'};
    this.releaseHeld(view);
    const starting=o.phase==='ready'&&view;
    if(starting){
     this.releaseFinishedAnimation(view);
     // Let the task observe the last frame, even when several physics slices run before SCM.
     view.playReaction(o.clip,Number.POSITIVE_INFINITY,false,0,o.loop,1,o.startedOnFoot?{lockX:o.lockX,lockY:o.lockY,holdFirstFrame:o.loop&&!o.lockX}:undefined);
     o.phase='playing';o.elapsed=0;
    }else{
     o.elapsed+=dt;o.remaining-=dt;
    }
    // The clip ends when its own time does, which a script can stop or move; the task's time is the clock's.
    const replaced=view?.reactionName!==o.clip,ended=!o.loop&&!(o.hold&&o.release)&&(view?.reactionProgress??1)>=1;
    if(!starting&&(o.remaining<=0||replaced||ended)){
     if(!replaced&&view){
      if(o.hold&&!o.release)this.held=o.clip;
      else if(ended)this.finishedAnimation=o.clip;
      else view.clearReaction();
     }
     if(o.resume&&nextRoutePoint(o.resume))this.running=o.resume;
     else this.next(body);
    }else if(body.onFoot&&o.startedOnFoot&&o.lockX){
     const motion=view?.scriptedReactionMotion?.(dt);
     if(motion)return {kind:'slide',facing:body.heading,shift:pedReactionMotion(motion,body.heading)};
    }
    return {kind:'hold'};
   }
  }
 }
}
