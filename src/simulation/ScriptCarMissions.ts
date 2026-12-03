import {Quaternion,Vector3} from 'three';
import type {PathArea} from '../assets/pathNodes';
import {pathDirection} from '../assets/pathDirection';
import {nativeShouldStopForBridge,nativeShouldStopForLight} from '../world/nativeSignalStop';
import {SWIRVE_STOP_WAIT_MS,TRY_NOT_TO_TURN_MODELS,initialLaneChangeCountdown,swirvePedals,laneChangeCountdown,lanePoint,nextLaneOnLink,pickNextNodeRandomly,type NextCandidate,ramPlayerCloseTarget,shouldPickNextNode,steerFollowPath,steerHeadingForTarget,tempActionPedals,turnPedals,type Pedals} from '../vehicle/nativeCarCtrl';
import {slowCarDownForBarriers,slowCarDownForCars,slowCarDownForPeds,weaveForTraffic,type DangerView,type FollowPathCar,type RoadTrafficHazards,type SteeringHeading,type WeaveTraffic} from '../vehicle/nativeCarCtrl';
import {findCoordinateTrafficJoin,findTrafficRoute,joinCarWithRoadSystem,trafficLinks,trafficSignalApproach,travelLink as travel,type TrafficLink} from './trafficRoute';
import type {WorldCar} from './WorldCar';
import {LAW_ENFORCEMENT_MODELS} from './nativeWanted';
/** What CAutoPilot drives: a car, or a bike, whose rider takes the same pedals (CBike::ProcessControlInputs). */
export interface ScriptDrivable {
 readonly car:{body:import('@dimforge/rapier3d-compat').RigidBody};
 readonly wrecked:boolean;readonly disposed:boolean;readonly occupied:boolean;readonly missionCar?:boolean;scriptDriven?:boolean;
 readonly nativeBody:{boundsMin:{x:number;y:number;z:number};boundsMax:{x:number;y:number;z:number}};
 readonly modelId?:number;readonly collisionAge:number;
 readonly motorbike?:boolean;readonly quad?:boolean;
 hasBodyContact(other:WorldCar):boolean;
 playCarHorn?():void;
 autopilot?:WorldCar['autopilot'];
 obstructingEntity?:object;
 honkAtPed?:boolean;stoppedForLight?:boolean;
 autopilotFields?:{cruiseSpeed?:number;drivingStyle?:number;stayInSlowLane?:number;stayInFastLane?:number};
}

/* CCarAI's coordinate missions for the cars a script drives (TASK_CAR_DRIVE_TO_COORD's CTaskComplexDriveToPoint).
 *
 * CCarAI::GetCarToGoToCoors(Accurate/StraightLine) and UpdateCarAI's switching are reversed (CarAI.cpp):
 * - GOTOCOORDINATES follows the road toward the target and turns to STRAIGHTLINE inside FindSwitchDistanceClose, the
 *   autopilot's m_nStraightLineDistance (20 unless SET_CAR_STRAIGHT_LINE_DISTANCE says otherwise).
 * - STRAIGHTLINE heads for the target and clears the mission inside 3 units (1 for the accurate pair). Past the
 *   straight-line distance + 5 it rejoins the road, checked every eighth frame. Both clear the temporary action.
 * - JoinCarWithRoadSystemGotoCoors searches from the coordinate endpoints and answers "go straight" when fewer
 *   than two route nodes remain after RemoveBadStartNode.
 * The path following and the stuck recovery use the police units' steering and recovery (see WorldPolice). */

/** eCarMission, the ones a script's drive asks for. */
export type ScriptCarMissionKind='gotoCoords'|'gotoCoordsStraight'|'gotoCoordsAccurate'|'gotoCoordsStraightAccurate'|'gotoCoordsRacing'|'cruise'|'none'
 |'ramPlayerFar'|'ramPlayerClose'|'blockPlayerFar'|'blockPlayerClose'|'blockPlayerStop'
 |'ramCarFar'|'ramCarClose'|'blockCarFar'|'blockCarClose'|'blockCarStop'
 |'emergencyStop'|'stopForever'|'escort'|'escortFar'|'driveByFar'|'driveByClose'|'followCarFar'|'followCarClose';
/** eCarMission's numbers for TASK_CAR_MISSION, and the kind each starts as. */
export const CAR_MISSION:Readonly<Record<number,ScriptCarMissionKind>>={0:'none',1:'cruise',2:'ramPlayerFar',3:'ramPlayerClose',4:'blockPlayerFar',
 5:'blockPlayerClose',6:'blockPlayerStop',10:'emergencyStop',11:'stopForever',15:'ramCarFar',16:'ramCarClose',17:'blockCarFar',18:'blockCarClose',
 19:'blockCarStop',29:'escort',30:'escort',31:'escort',32:'escort',52:'followCarFar',53:'followCarClose',60:'driveByClose',61:'driveByFar',65:'escortFar',66:'escortFar',67:'escortFar',68:'escortFar'};
/** MISSION_ESCORT_LEFT, _RIGHT, _REAR and _FRONT (29-32) and their FARAWAY forms (65-68; 57-60 are the plane and heli
 * crash-and-burn missions, the police plane's attack and DO_DRIVEBY_CLOSE). */
export type EscortSide='left'|'right'|'rear'|'front';
export const escortSide=(mission:number):EscortSide|undefined=>(['left','right','rear','front'] as const)[mission>=65?mission-65:mission-29];
/** The kinds that follow the road toward a goal (SteerAICarWithPhysicsFollowPath), a moving one for the FARAWAY missions. */
const ROAD_KINDS:ReadonlySet<ScriptCarMissionKind>=new Set(['gotoCoords','gotoCoordsAccurate','gotoCoordsRacing','ramPlayerFar','blockPlayerFar','ramCarFar','blockCarFar','escortFar','driveByFar','followCarFar']);
const CLOSE_JAM_KINDS:ReadonlySet<ScriptCarMissionKind>=new Set(['ramPlayerClose','ramCarClose','blockPlayerClose','blockCarClose','driveByClose']);
/** MISSION_FOLLOWCAR_CLOSE (iOS 0x1001997d0): headed for the car it follows as any close mission is, and inside the
 * follow distance + 10 its own pedals from the gap and the two speeds (60 x the move speed in 2-D): the gap past the
 * follow distance doubled (five times when short of it), plus the leader's speed less its own; under 0 no gas and a
 * brake of a tenth of it, at most 1, else a twentieth of it as gas, at most 1, and no brake. `distance` is 3-D. */
export function followCarClosePedals(base:Pedals,distance:number,followDistance:number,leaderSpeed:number,ownSpeed:number):Pedals{
 if(distance>=followDistance+10)return base;
 const gap=distance-followDistance,s=gap*(gap<0?5:2)+leaderSpeed*60-ownSpeed*60;
 return s<0?{...base,accel:0,brake:Math.min(-s/10,1)}:{...base,accel:Math.min(s/20,1),brake:0};
}
/** VC's SteerAICarWithPhysicsTryingToBlockTarget: the target's speed counted up to 0.13 a frame, and the handbrake stop
 * inside 5 units, back to blocking past 10. */
export const MAX_SPEED_TO_ACCOUNT_IN_INTERCEPTING=.13,DISTANCE_TO_SWITCH_FROM_BLOCK_TO_STOP=5,DISTANCE_TO_SWITCH_FROM_STOP_TO_BLOCK=10;
/** Where a blocking car heads: the target's position plus its speed (capped) times GAME_SPEED_TO_CARAI_SPEED, native 2-D. */
export function blockTargetPoint(target:{x:number;y:number},speed:{x:number;y:number}){
 const length=Math.hypot(speed.x,speed.y),k=length>MAX_SPEED_TO_ACCOUNT_IN_INTERCEPTING?MAX_SPEED_TO_ACCOUNT_IN_INTERCEPTING/length:1;
 return {x:target.x+speed.x*k*60,y:target.y+speed.y*k*60};
}
/** The escort's station beside, behind or ahead of the car it escorts (CCarCtrl::SteerAICarTowardsPointInEscort is
 * unreversed, so the spacing is authored): a lane-width gap beside the pair's widths, or four units past their
 * lengths, native 2-D. */
export function escortStation(side:EscortSide,target:{position:{x:number;y:number};forward:{x:number;y:number};halfWidth:number;halfLength:number},own:{halfWidth:number;halfLength:number}){
 const right={x:target.forward.y,y:-target.forward.x};
 const across=target.halfWidth+own.halfWidth+2,along=target.halfLength+own.halfLength+4;
 switch(side){
  case 'left':return {x:target.position.x-right.x*across,y:target.position.y-right.y*across};
  case 'right':return {x:target.position.x+right.x*across,y:target.position.y+right.y*across};
  case 'rear':return {x:target.position.x-target.forward.x*along,y:target.position.y-target.forward.y*along};
  case 'front':return {x:target.position.x+target.forward.x*along,y:target.position.y+target.forward.y*along};
 }
}
/** Where the player is, for the missions against him: his position, the car he drives (if any) and his speed, renderer
 * space, units a second. */
export interface ScriptCarPlayer{position:{x:number;y:number;z:number};vehicle?:WorldCar;velocity:{x:number;y:number;z:number}}
/** SteerAICarWithPhysics_OnlyMission's MISSION_NONE (VC): no swerve or gas, half brake, the handbrake on. */
/** The last-resort unstick: seconds without headway, and how near the player it never happens. */
export const UNSTICK_SECONDS=8,UNSTICK_NEAR=15;
export const HOLD:Pedals={swerve:0,accel:0,brake:.5,handbrake:true};
/** eCarDrivingStyle. */
export const DRIVINGSTYLE={stopForCars:0,slowDownForCars:1,avoidCars:2,ploughThrough:3,stopForCarsIgnoreLights:4,avoidCarsObeyLights:5,avoidCarsStopForPedsObeyLights:6} as const;
/** CCarCtrl::CreateCarForScript's cruise speed. */
export const CREATED_CRUISE_SPEED=13;

interface Mission{
 kind:ScriptCarMissionKind;
 /** m_vecDestinationCoors, renderer space. */
 goal:{x:number;y:number;z:number};
 cruise:number;style:number;straightLineDistance:number;
 link?:TrafficLink;previousLink?:TrafficLink;lane:number;nextLane:number;route:TrafficLink[];cruiseNext?:TrafficLink;joinedAt:number;
 roadControl?:{signalMs:number;light:boolean;bridge:boolean;trafficSpeed:number};
 /** CAutoPilot's lane-change countdown (field_50), which PickNextNodeRandomly runs down. */
 laneCountdown?:number;
 stuck:number;recoveryMode:number;lastRecovery:number;recovery?:{kind:number;remaining:number};
 lastCloseProgress?:number;
 /** Seconds without headway, for the last-resort unstick. */
 jammed?:number;
 /** m_nTempAction and its deadline in simulation seconds (m_nTempActionTime). */
 temp?:{action:number;until:number};
 /** m_TargetEntity for the car missions; nothing for the player's. */
 target?:WorldCar;
 escort?:EscortSide;
 /** When the moving goal's route was last worked out, and for where. */
 routeAt?:number;routeGoal?:{x:number;y:number;z:number};
 /** m_nCarFollowDist (+0x50e), SET_CAR_FOLLOW_CAR's distance in its byte. */
 followDistance?:number;
 /** m_nRandomSeed's low byte, for the ram's side. */
 seed:number;
}
export interface CoordinateDriveTaskOptions{mode:number;cruise:number;style:number;driverSeated?:()=>boolean;targetBlocked?:(goal:Mission['goal'])=>boolean}
export interface ScriptCarTaskHandle{running():boolean;cancel():void}
type CoordinateDriveTask=Omit<CoordinateDriveTaskOptions,'cruise'>&{
 goal:Mission['goal'];cruiseByte:number;original:Pick<Mission,'kind'|'cruise'|'style'>;
};
/** eAutoPilotTempAction, the ones the scripts use. */
export const TEMPACT={wait:1,reverse:3,handbrakeTurnLeft:4,handbrakeTurnRight:5,handbrakeStraight:6,turnLeft:7,turnRight:8,goForward:9,
 swirveLeft:10,swirveRight:11,reverseLeft:13,reverseRight:14,swirveLeftStop:20,swirveRightStop:21,reverseStraight:22,brake:24} as const;
/** CCarCtrl::SteerAICarWithPhysics for a temporary action. */
export function scriptTempActionPedals(action:number,remainingMs:number,o:{follow?:Pedals;forwardSpeed:number}):Pedals|undefined{
 const rolling=o.forwardSpeed>.04,back=(swerve:number):Pedals=>({swerve,accel:rolling?0:-.5,brake:rolling?.5:0,handbrake:false});
 switch(action){
  case TEMPACT.wait:return tempActionPedals('wait',remainingMs);
  case TEMPACT.reverse:return tempActionPedals('reverse',remainingMs,o);
  case TEMPACT.handbrakeTurnLeft:return {swerve:1,accel:0,brake:0,handbrake:true};
  case TEMPACT.handbrakeTurnRight:return {swerve:-1,accel:0,brake:0,handbrake:true};
  case TEMPACT.handbrakeStraight:return tempActionPedals('handbrakeStraight',remainingMs);
  case TEMPACT.turnLeft:return turnPedals('left');
  case TEMPACT.turnRight:return turnPedals('right');
  case TEMPACT.goForward:return {swerve:0,accel:.5,brake:0,handbrake:false};
  case TEMPACT.swirveLeft:case TEMPACT.swirveLeftStop:return swirvePedals(false,remainingMs);
  case TEMPACT.swirveRight:case TEMPACT.swirveRightStop:return swirvePedals(true,remainingMs);
  case TEMPACT.reverseLeft:return back(1);
  case TEMPACT.reverseRight:return back(-1);
  case TEMPACT.reverseStraight:return back(0);
  case TEMPACT.brake:return {swerve:0,accel:0,brake:1,handbrake:false};
  default:return undefined;
 }
}
export type ScriptCarPaths={areas:ReadonlyMap<number,PathArea>;loadAround(x:number,z:number):Promise<void>};
type Paths=ScriptCarPaths;

const toNative=(v:{x:number;y:number;z:number})=>({x:v.x,y:-v.z,z:v.y});
const moveSpeedMagnitude=(car:ScriptDrivable)=>{const v=car.car.body.linvel();return Math.hypot(v.x,v.y,v.z)/50;};

export class ScriptCarMissions{
 private missions=new Map<ScriptDrivable,Mission>();
 private coordinateTasks=new WeakMap<ScriptDrivable,CoordinateDriveTask>();
 private playerHandoffs=new WeakSet<ScriptDrivable>();
 private seconds=0;private frame=0;private lastLoad=-Infinity;
 /** The player, for the missions against him; with none, those missions hold the car still. */
 player?:()=>ScriptCarPlayer;
 /** The loaded collision under a renderer (x, z), looking down from height `from`, or undefined where none is
  * streamed in. */
 ground?:(x:number,z:number,from:number)=>number|undefined;
 /** The vehicles on the road as CCarCtrl's danger scans read them (WorldCar.dangerView), each with the vehicle itself
  * so a car finds its own. */
 traffic?:()=>Iterable<DangerView&{vehicle:object}>;
 roadHazards?:()=>RoadTrafficHazards;
 weaveTraffic?:()=>WeaveTraffic;
 constructor(private paths:()=>Paths|undefined,private random:()=>number=Math.random){}
 /** TASK_CAR_MISSION: CTaskComplexCarDriveMission sets the autopilot's mission, target, cruise speed and style.
  * Missions the browser does not drive give nothing back. */
 carMission(car:ScriptDrivable,o:{mission:number;target?:WorldCar;cruise:number;style:number;
  /** m_TargetEntity is the player (CGangWars::CreateAttackWave's drive-by car); a drive-by with neither clears. */
  targetPlayer?:boolean}){
  const kind=CAR_MISSION[o.mission];if(kind===undefined)return false;
  if(kind.startsWith('driveBy')&&!o.target&&!o.targetPlayer)return false;
  if(kind==='cruise'){this.wander(car,o);return true;}
  const needsCar=kind.startsWith('ramCar')||kind.startsWith('blockCar')||kind.startsWith('escort')||kind.startsWith('followCar');
  if(needsCar&&!o.target)return false;
  const existing=this.missions.get(car),m:Mission={...this.idle(car,existing?.straightLineDistance),kind,cruise:o.cruise,style:o.style,target:needsCar||kind.startsWith('driveBy')?o.target:undefined,
   escort:kind.startsWith('escort')?escortSide(o.mission):undefined,seed:Math.floor(this.random()*32768)};
  this.activate(car,m);
  if(ROAD_KINDS.has(kind)){const goal=this.targetPosition(m);if(goal){m.goal=goal;this.route(car,m);m.routeAt=this.seconds;m.routeGoal={...goal};}}
  return true;
 }
 /** SET_CAR_FOLLOW_CAR (iOS 0x1001fbf90): CCarAI::TellCarToFollowOtherCar (0x10018c710) makes the leader the target,
  * joins the road system, sets MISSION_FOLLOWCAR_FARAWAY, the engine (the host's), a cruise speed of at least 6 and the
  * follow distance truncated into its byte. */
 followCar(car:ScriptDrivable,leader:WorldCar,o:{distance:number;cruise:number;style:number}){
  const existing=this.missions.get(car),m:Mission={...this.idle(car,existing?.straightLineDistance),kind:'followCarFar',cruise:Math.max(o.cruise,6),style:o.style,
   target:leader,followDistance:Math.trunc(o.distance)&255,seed:Math.floor(this.random()*32768)};
  this.activate(car,m);
  const goal=this.targetPosition(m);if(goal){m.goal=goal;this.route(car,m);m.routeAt=this.seconds;m.routeGoal={...goal};}
 }
 /** SET_CAR_CRUISE_SPEED and SET_CAR_DRIVING_STYLE write CAutoPilot's own fields, which its steering reads each frame:
  * a mission already under way takes the new value. */
 setAutopilotField(car:ScriptDrivable,field:'cruise'|'style',value:number){const m=this.missions.get(car);if(m)m[field]=value;}
 autopilotSettings(car:ScriptDrivable){
  const m=this.missions.get(car);
  return m?{cruiseSpeed:m.cruise,drivingStyle:m.style}:car.autopilotFields;
 }
 /** Where the mission's target is: the target car, or the player (FindPlayerCoors). */
 private targetPosition(m:Mission){
  if(m.target)return m.target.disposed?undefined:{...m.target.car.body.translation()};
  const player=this.player?.();return player?{...(player.vehicle?player.vehicle.car.body.translation():player.position)}:undefined;
 }
 /** Whether the car's autopilot has a mission, independent of the driver task. */
 driving(car:ScriptDrivable){const m=this.missions.get(car);return !!m&&m.kind!=='none';}
 carTaskRunning(car:ScriptDrivable){return this.coordinateTasks.has(car)||this.driving(car)||this.inTempAction(car);}
 /** Whether a temporary action still runs on the car (TASK_CAR_TEMP_ACTION's CTaskSimpleCarDrive). */
 inTempAction(car:ScriptDrivable){return !!this.missions.get(car)?.temp;}
 /** TASK_CAR_TEMP_ACTION: CAutoPilot::SetTempAction for the task's time, over whatever mission the car has. */
 tempAction(car:ScriptDrivable,action:number,seconds:number):ScriptCarTaskHandle{
  const m=this.missions.get(car)??this.idle(car);
  m.temp={action,until:this.seconds+seconds};
  this.activate(car,m);
  return {running:()=>this.inTempAction(car),cancel:()=>{const live=this.missions.get(car);if(live)live.temp=undefined;}};
 }
 /** TASK_CAR_DRIVE_WANDER's MISSION_CRUISE: along the roads, picking where to go at each junction. */
 wander(car:ScriptDrivable,o:{cruise:number;style:number}){
  const existing=this.missions.get(car),m:Mission={...this.idle(car,existing?.straightLineDistance),kind:'cruise',cruise:o.cruise,style:o.style};
  this.activate(car,m);
  const paths=this.paths();if(!paths)return;
  const p=car.car.body.translation();m.link=joinCarWithRoadSystem(paths.areas,{x:p.x,y:-p.z,z:p.y},this.forward(car));
 }
 mission(car:ScriptDrivable){return this.missions.get(car)?.kind;}
 weaveEscortTarget(car:ScriptDrivable){const m=this.missions.get(car);return m?.kind==='escort'?m.target:undefined;}
 /** One-shot assignment to the car's autopilot, not the driver's CTaskComplexDriveToPoint. */
 /** `racing`: MISSION_GOTOCOORDINATES_RACING, which UpdateCarAI never turns straight however near the point. CCarAI::
  * GetCarToGoToCoorsRacing (TASK_CAR_DRIVE_TO_COORD's mode 3) sets it 'always'; CAR_GOTO_COORDINATES_RACING (iOS
  * 0x1001f23f0) goes STRAIGHTLINE when JoinCarWithRoadSystemGotoCoors finds no road route ('orStraight'). */
 gotoCoords(car:ScriptDrivable,goal:{x:number;y:number;z:number},o:{accurate?:boolean;straight?:boolean;racing?:'always'|'orStraight';cruise:number;style:number;straightLineDistance?:number}){
  const existing=this.missions.get(car),road=!o.straight||o.racing?this.coordinateRoad(car,goal):undefined;
  const kind:ScriptCarMissionKind=o.racing?(o.racing==='orStraight'&&!road?.found?'gotoCoordsStraight':'gotoCoordsRacing')
   :road?.found?(o.accurate?'gotoCoordsAccurate':'gotoCoords'):(o.accurate?'gotoCoordsStraightAccurate':'gotoCoordsStraight');
  const m:Mission={kind,goal:{...goal},cruise:o.cruise,style:o.style,straightLineDistance:o.straightLineDistance??existing?.straightLineDistance??20,
   lane:0,nextLane:0,route:road?.route??existing?.route??[],link:road?road.link:existing?.link,joinedAt:-Infinity,
   stuck:0,recoveryMode:0,lastRecovery:-Infinity,seed:existing?.seed??0,
   target:existing?.target,escort:existing?.escort,followDistance:existing?.followDistance};
  this.activate(car,m);
  return m;
 }
 startCoordinateTask(car:ScriptDrivable,goal:Mission['goal'],o:CoordinateDriveTaskOptions):ScriptCarTaskHandle{
  this.finishCoordinateTask(car);
  const m=this.missions.get(car)??this.idle(car),cruiseByte=o.cruise&255;
  const task:CoordinateDriveTask={mode:o.mode,style:o.style,driverSeated:o.driverSeated,targetBlocked:o.targetBlocked,goal:{...goal},cruiseByte,
   original:{kind:m.kind,cruise:m.cruise,style:m.style}};
  if(o.cruise>0)m.cruise=cruiseByte;
  m.style=o.style;
  this.activate(car,m);
  this.coordinateTasks.set(car,task);
  const running=()=>this.coordinateTasks.get(car)===task;
  return {running,cancel:()=>{if(running())this.finishCoordinateTask(car);}};
 }
 /** CTaskComplexCarDrive restores the three saved fields, not the current destination or route. */
 private finishCoordinateTask(car:ScriptDrivable){
  const task=this.coordinateTasks.get(car);if(!task)return false;
  this.coordinateTasks.delete(car);
  const m=this.missions.get(car);
  if(m&&!car.disposed)Object.assign(m,task.original);
  return true;
 }
 /** CTaskComplexDriveToPoint::Drive, and the per-mode CCarAI helpers it calls with setCruiseSpeed=false. */
 private updateCoordinateTask(car:ScriptDrivable,m:Mission,p:Mission['goal']){
  const task=this.coordinateTasks.get(car);if(!task)return m;
  if(task.driverSeated?.()===false){this.finishCoordinateTask(car);return m;}
  const {goal,mode,style}=task;
  // Both SCM drive-to-point forms use radius -1. Their arrival gate uses 3D distance, not UpdateCarAI's XY stop.
  if(m.kind==='none'&&Math.hypot(goal.x-p.x,goal.y-p.y,goal.z-p.z)<3){this.finishCoordinateTask(car);return m;}
  // The recurring Drive refills a zero byte even when the supplied speed was nonpositive at setup.
  m.cruise=(m.cruise&255)||task.cruiseByte;
  if(task.targetBlocked?.(goal)){this.finishCoordinateTask(car);return m;}
  const ordinary=m.kind==='gotoCoords'||m.kind==='gotoCoordsStraight';
  const accurate=m.kind==='gotoCoordsAccurate'||m.kind==='gotoCoordsStraightAccurate';
  const straight=m.kind==='gotoCoordsStraight';
  const far=(threshold:number)=>Math.abs(goal.x-m.goal.x)>threshold||Math.abs(goal.z-m.goal.z)>threshold;
  if(mode===0&&ordinary&&!far(5))return m;
  if(mode===1&&accurate||mode===2&&straight||mode===3&&(straight||m.kind==='gotoCoordsRacing')){
   if(far(2))m.goal={...goal};
   return m;
  }
  if(mode!==0&&mode!==1&&mode!==2&&mode!==3)return m;
  return this.gotoCoords(car,goal,{cruise:m.cruise,style,accurate:mode===1,straight:mode===2,racing:mode===3?'always':undefined});
 }
 /** SET_CAR_STRAIGHT_LINE_DISTANCE: m_nStraightLineDistance (a byte). */
 setStraightLineDistance(car:ScriptDrivable,distance:number){const m=this.missions.get(car);if(m)m.straightLineDistance=distance&255;else this.missions.set(car,this.idle(car,distance&255));}
 /** Only the autopilot mission clears here. A seated coordinate task can dispatch it again. */
 clear(car:ScriptDrivable){const m=this.missions.get(car);if(m)m.kind='none';}
 cancelCarTask(car:ScriptDrivable){if(!this.finishCoordinateTask(car))this.clear(car);}
 /** The restored autopilot can keep its fields without driving while CJ has the controls. */
 releasePlayerCar(car:ScriptDrivable){
  car.scriptDriven=false;
  car.autopilot=undefined;
  if(car.honkAtPed!==undefined)car.honkAtPed=false;
  if(car.stoppedForLight!==undefined)car.stoppedForLight=false;
  if(car.disposed){this.forget(car);return;}
  const m=this.missions.get(car);if(m)m.roadControl=undefined;
  this.playerHandoffs.add(car);
 }
 forget(car:ScriptDrivable){this.coordinateTasks.delete(car);this.playerHandoffs.delete(car);this.missions.delete(car);}
 private activate(car:ScriptDrivable,m:Mission){this.playerHandoffs.delete(car);this.missions.set(car,m);}
 private idle(car:ScriptDrivable,straightLineDistance=20):Mission{
  const cruise=(car.autopilotFields?.cruiseSpeed??(car.missionCar?CREATED_CRUISE_SPEED:10))&255;
  return {kind:'none',goal:{x:0,y:0,z:0},cruise,style:car.autopilotFields?.drivingStyle??0,straightLineDistance,lane:0,nextLane:0,route:[],joinedAt:-Infinity,stuck:0,recoveryMode:0,lastRecovery:-Infinity,seed:0};
 }
 /** Whether a moving target has no route from the heading-biased road entry used by chase tasks. */
 private join(car:ScriptDrivable,goal:{x:number;y:number;z:number}){
  const paths=this.paths();if(!paths)return true;
  const p=car.car.body.translation(),f=this.forward(car);
  const link=joinCarWithRoadSystem(paths.areas,{x:p.x,y:-p.z,z:p.y},f);if(!link)return true;
  const route=findTrafficRoute(paths.areas,link.to,goal);
  return !route||route.length<1;
 }
 private coordinateRoad(car:ScriptDrivable,goal:Mission['goal']):{found:boolean;link?:TrafficLink;route:TrafficLink[]}{
  const paths=this.paths();if(!paths)return {found:false,route:[]};
  const position=toNative(car.car.body.translation()),entry=findCoordinateTrafficJoin(paths.areas,position,toNative(goal));
  if(entry)return {found:true,...entry};
  return {found:false,link:joinCarWithRoadSystem(paths.areas,position,this.forward(car)),route:[]};
 }
 private route(car:ScriptDrivable,m:Mission){
  const paths=this.paths();if(!paths)return;
  m.lane=m.nextLane=0;m.cruiseNext=m.previousLink=undefined;
  if(m.kind.startsWith('gotoCoords')){
   const {link,route}=this.coordinateRoad(car,m.goal);
   m.link=link;m.route=route;return;
  }
  const p=car.car.body.translation();
  m.link=joinCarWithRoadSystem(paths.areas,{x:p.x,y:-p.z,z:p.y},this.forward(car));
  m.route=m.link?findTrafficRoute(paths.areas,m.link.to,m.goal)??[]:[];
 }
 /** SteerAICarWithPhysics_OnlyMission's close missions, or nothing for the others. */
 private closePedals(car:ScriptDrivable,m:Mission,state:FollowPathCar,weave?:SteeringHeading):Pedals|undefined{
  const player=this.player?.();
  const speedOf=(c:ScriptDrivable)=>{const v=c.car.body.linvel();return {x:v.x/50,y:-v.z/50};};
  const targetNative=()=>{
   if(m.target){const t=m.target.car.body.translation();return {at:{x:t.x,y:-t.z},speed:speedOf(m.target)};}
   if(!player)return undefined;
   if(player.vehicle){const t=player.vehicle.car.body.translation();return {at:{x:t.x,y:-t.z},speed:speedOf(player.vehicle)};}
   return {at:{x:player.position.x,y:-player.position.z},speed:{x:player.velocity.x/50,y:-player.velocity.z/50}};
  };
  switch(m.kind){
   case 'ramPlayerClose':{
    const t=targetNative();if(!t)return {swerve:0,accel:0,brake:1,handbrake:false};
    const v=player?.vehicle,vr=v?.car.body.rotation(),vq=vr&&new Quaternion(vr.x,vr.y,vr.z,vr.w),speed=v?.car.body.linvel();
    const vf=vq&&toNative(new Vector3(0,0,-1).applyQuaternion(vq)),vright=vq&&toNative(new Vector3(1,0,0).applyQuaternion(vq));
    const ram=ramPlayerCloseTarget({seed:m.seed,player:t.at,car:{position:state.position,forward:state.forward3,halfWidth:car.nativeBody.boundsMax.x,moveSpeed:state.moveSpeed},
     playerVehicle:v&&vf&&vright&&speed?{forward:vf,right:vright,halfWidth:v.nativeBody.boundsMax.x,moveSpeed:{x:speed.x/50,y:-speed.z/50,z:speed.y/50}}:undefined});
    if(ram.turn&&!m.temp)m.temp={action:ram.turn==='left'?TEMPACT.turnLeft:TEMPACT.turnRight,until:this.seconds+.25};
    return steerHeadingForTarget(state,ram.target,m.cruise,weave);
   }
   case 'ramCarClose':{const t=targetNative();return t?steerHeadingForTarget(state,t.at,m.cruise,weave):undefined;}
   case 'followCarClose':{
    const t=targetNative();if(!t||!m.target)return undefined;
    const a=car.car.body.translation(),b=m.target.car.body.translation();
    return followCarClosePedals(steerHeadingForTarget(state,t.at,m.cruise,weave),Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),m.followDistance??0,Math.hypot(t.speed.x,t.speed.y),Math.hypot(state.moveSpeed.x,state.moveSpeed.y));
   }
   // MISSION_DO_DRIVEBY_CLOSE (iOS 0x100199968): heading for the point 10 units off the target square to the line from
   // the car (CVector::Normalise, x 1 when there is no line), on the side the low bit of the car's seed picks.
   case 'driveByClose':{
    const t=targetNative();if(!t)return {swerve:0,accel:0,brake:1,handbrake:false};
    let sx=t.at.y-state.position.y,sy=state.position.x-t.at.x;const l=Math.hypot(sx,sy);
    if(l>0){sx/=l;sy/=l;}else{sx=1;sy=0;}
    const side=m.seed&1?-10:10;
    return steerHeadingForTarget(state,{x:t.at.x+sx*side,y:t.at.y+sy*side},m.cruise,weave);
   }
   case 'blockPlayerClose':case 'blockCarClose':{
    const t=targetNative();if(!t)return {swerve:0,accel:0,brake:1,handbrake:false};
    // DRIVINGSTYLE_AVOID_CARS for the block, and the handbrake stop once it is in front.
    m.style=DRIVINGSTYLE.avoidCars;
    const aim=blockTargetPoint(t.at,t.speed);
    const pedals=steerHeadingForTarget(state,aim,m.cruise,weave);
    if((aim.x-state.position.x)**2+(aim.y-state.position.y)**2<DISTANCE_TO_SWITCH_FROM_BLOCK_TO_STOP**2)m.kind=m.kind==='blockCarClose'?'blockCarStop':'blockPlayerStop';
    return pedals;
   }
   case 'blockPlayerStop':case 'blockCarStop':{
    const t=targetNative();
    if(t&&(t.at.x-state.position.x)**2+(t.at.y-state.position.y)**2>DISTANCE_TO_SWITCH_FROM_STOP_TO_BLOCK**2)m.kind=m.kind==='blockCarStop'?'blockCarClose':'blockPlayerClose';
    return {swerve:0,accel:0,brake:1,handbrake:true};
   }
   case 'escort':{
    const target=m.target;if(!target)return undefined;
    const tp=target.car.body.translation(),tr=target.car.body.rotation(),tf=toNative(new Vector3(0,0,-1).applyQuaternion(new Quaternion(tr.x,tr.y,tr.z,tr.w)));
    const fl=Math.hypot(tf.x,tf.y)||1,forward={x:tf.x/fl,y:tf.y/fl},b=target.nativeBody,o=car.nativeBody;
    const station=escortStation(m.escort??'rear',{position:{x:tp.x,y:-tp.z},forward,halfWidth:b.boundsMax.x,halfLength:b.boundsMax.y},{halfWidth:o.boundsMax.x,halfLength:o.boundsMax.y});
    // Aim a few units down the escorted car's line from the station, and hold its speed, closing the gap along it.
    const ts=speedOf(target),targetSpeed=(ts.x*forward.x+ts.y*forward.y)*60;
    const behind=(station.x-state.position.x)*forward.x+(station.y-state.position.y)*forward.y;
    const aim={x:station.x+forward.x*5,y:station.y+forward.y*5};
    return steerHeadingForTarget(state,aim,Math.max(0,Math.min(m.cruise,targetSpeed+behind*2)));
   }
  }
  return undefined;
 }
 private forward3(car:ScriptDrivable){const q=car.car.body.rotation();return toNative(new Vector3(0,0,-1).applyQuaternion(new Quaternion(q.x,q.y,q.z,q.w)));}
 private forward(car:ScriptDrivable){const f=this.forward3(car),l=Math.hypot(f.x,f.y)||1;return {x:f.x/l,y:f.y/l};}
 /** A car SET_CAR_COORDINATES moved: JoinCarWithRoadSystem for a cruise from where it now stands, and the road route
  * worked out again for the missions that drive to a point or at the player. */
 rejoinRoads(car:ScriptDrivable){
  const m=this.missions.get(car);if(!m)return;
  m.link=m.previousLink=undefined;m.cruiseNext=undefined;m.route=[];
  if(m.kind!=='cruise'&&ROAD_KINDS.has(m.kind))this.route(car,m);
 }
 /** CAutoPilot's m_startingRouteNode and m_currentAddress for a car on a mission: the ends of the link it drives. */
 routeNodes(car:ScriptDrivable){const link=this.missions.get(car)?.link;return link&&{starting:link.from,current:link.to};}
 /** The loaded car path areas the script's node questions search (CPathFind searches only the areas it has loaded),
  * kept streaming round `around` as the missions keep them. Nothing until the first load has finished. */
 pathAreas(around?:{x:number;z:number}){
  const paths=this.paths();
  if(paths&&around&&this.seconds-this.lastLoad>2){this.lastLoad=this.seconds;void paths.loadAround(around.x,around.z).catch(()=>{});}
  return paths?.areas;
 }
 /** One frame for every car a script is driving: UpdateCarAI's mission switching, then the steering. */
 step(dt:number,around?:{x:number;z:number},gameTimeMs?:number){
  this.seconds+=dt;this.frame++;
  if(!this.missions.size)return;
  const signalMs=(gameTimeMs??Math.floor(this.seconds*1000))>>>0;
  const paths=this.paths();
  if(paths&&around&&this.missions.size&&this.seconds-this.lastLoad>2){this.lastLoad=this.seconds;void paths.loadAround(around.x,around.z).catch(()=>{});}
  for(const [car,current] of this.missions){
   if(car.disposed){this.forget(car);continue;}
   current.roadControl=undefined;
   if(!car.wrecked&&this.playerHandoffs.has(car))continue;
   // The player's own car drives on its mission only while a script's driving task has it (scriptDriven).
   if(car.wrecked||car.occupied&&!car.scriptDriven){
    this.finishCoordinateTask(car);
    current.kind='none';current.temp=undefined;
    continue;
   }
   const p=car.car.body.translation();
   const m=this.updateCoordinateTask(car,current,p);
   this.switchTargetMission(car,m,p);
   const gx=m.goal.x-p.x,gz=m.goal.z-p.z,distSq=gx*gx+gz*gz;
   switch(m.kind){
    case 'gotoCoords':if(distSq<m.straightLineDistance**2)m.kind='gotoCoordsStraight';break;
    case 'gotoCoordsAccurate':if(distSq<m.straightLineDistance**2)m.kind='gotoCoordsStraightAccurate';break;
    case 'gotoCoordsStraight':case 'gotoCoordsStraightAccurate':{
     const accurate=m.kind==='gotoCoordsStraightAccurate';
     if(distSq<(accurate?1:9)){m.kind='none';m.temp=undefined;break;}
     if(distSq>(m.straightLineDistance+5)**2&&this.frame%8===0){
      m.temp=undefined;
      const {found,link,route}=this.coordinateRoad(car,m.goal);
      m.link=link;m.previousLink=m.cruiseNext=undefined;m.route=route;m.lane=m.nextLane=0;
      if(found)m.kind=accurate?'gotoCoordsAccurate':'gotoCoords';
     }
     break;
    }
   }
   car.autopilot=this.drive(car,m,dt,signalMs);
  }
 }
 /** CCarAI::UpdateCarAI for the missions against a target (CarAI.cpp, reversed), with the moving goal kept up for the
  * FARAWAY ones: their route is worked out again every 3 s, or once the target has moved 20 units. */
 private switchTargetMission(car:ScriptDrivable,m:Mission,p:{x:number;y:number;z:number}){
  if(m.kind==='none'||m.kind==='cruise'||m.kind.startsWith('gotoCoords')||m.kind==='emergencyStop'||m.kind==='stopForever')return;
  // A target car that is gone ends the mission (RAMCAR_CLOSE's ends in cruising instead).
  if(m.target?.disposed){
   if(m.kind==='ramCarClose'){const cruise=m.cruise,style=m.style;this.wander(car,{cruise,style});}else m.kind='none';
   return;
  }
  const target=this.targetPosition(m);if(!target){m.kind='none';return;}
  const player=this.player?.(),playerAt=player?(player.vehicle?player.vehicle.car.body.translation():player.position):target;
  const d2=(target.x-p.x)**2+(target.z-p.z)**2,close=m.straightLineDistance,far=close+5;
  switch(m.kind){
   // EntitiesGoHeadOn: the two face each other within 40 units.
   case 'ramPlayerFar':if(d2<close**2||d2<40**2&&this.headOn(car,player))m.kind='ramPlayerClose';break;
   case 'ramPlayerClose':{
    const vehicle=player?.vehicle,action=m.temp?.action;
    if(d2>far**2){if(!this.join(car,target))m.kind='ramPlayerFar';}
    else if(vehicle&&action!==TEMPACT.turnLeft&&action!==TEMPACT.turnRight&&car.hasBodyContact(vehicle)){
     m.temp={action:TEMPACT.reverse,until:this.seconds+(moveSpeedMagnitude(vehicle)<.05?.8:.05)};
    }
    break;
   }
   case 'blockPlayerClose':if(d2>far**2&&!this.join(car,target))m.kind='ramPlayerFar';break;
   case 'ramCarFar':if(d2<close**2)m.kind='ramCarClose';break;
   case 'ramCarClose':
    if(d2>far**2){m.kind='ramCarFar';this.route(car,m);}
    else if(m.target&&car.hasBodyContact(m.target)&&moveSpeedMagnitude(car)<.04)m.temp={action:TEMPACT.reverse,until:this.seconds+.8};
    break;
   case 'blockCarFar':if(d2<=close**2)m.kind='blockCarClose';break;
   // BLOCKCAR_CLOSE only rejoins the road when the target gets away; the mission stays.
   case 'blockCarClose':if(d2>=close**2){const q=car.car.body.translation(),paths=this.paths();if(paths){m.link=joinCarWithRoadSystem(paths.areas,{x:q.x,y:-q.z,z:q.y},this.forward(car));m.previousLink=undefined;}}break;
   // The escort's switching measures the player, not the car it escorts; a straight-line distance of 240 or more
   // holds it close.
   case 'escort':{const e2=(playerAt.x-p.x)**2+(playerAt.z-p.z)**2;if(m.straightLineDistance<240&&e2>=far**2&&!this.join(car,playerAt)){m.kind='escortFar';this.route(car,m);}break;}
   case 'escortFar':{const e2=(playerAt.x-p.x)**2+(playerAt.z-p.z)**2;if(e2<=close**2)m.kind='escort';break;}
   // DO_DRIVEBY_FARAWAY and _CLOSE (UpdateCarAI 0x41F4D7, 0x41F5B1): close in at the close distance, and back to the
   // road system at the far one.
   case 'driveByFar':if(d2<=close**2)m.kind='driveByClose';break;
   // FOLLOWCAR_FARAWAY and _CLOSE (UpdateCarAI, iOS 0x1001895ac and 0x100188fa4): close in short of the straight-line
   // distance; back to the road past it + 5, or past 50 for a police car (bIsLawEnforcer).
   case 'followCarFar':if(d2<close**2)m.kind='followCarClose';break;
   case 'followCarClose':{const limit=car.modelId!==undefined&&LAW_ENFORCEMENT_MODELS.has(car.modelId)?50:far;if(d2>limit**2){m.kind='followCarFar';this.route(car,m);}break;}
   case 'driveByClose':if(d2>=far**2){m.kind='driveByFar';this.route(car,m);}break;
  }
  if(ROAD_KINDS.has(m.kind)){
   m.goal={...target};
   if(this.seconds-(m.routeAt??-Infinity)>3||!m.routeGoal||Math.hypot(m.routeGoal.x-target.x,m.routeGoal.z-target.z)>20){m.routeAt=this.seconds;m.routeGoal={...target};this.route(car,m);}
  }
 }
 /** AUTHORED last resort: a car or bike a script drives that has made no headway for UNSTICK_SECONDS, through every
  * recovery mode, is set down on its route a few units on, facing along it. The recovery above backs and turns out
  * of most jams, but a bike wedged on a kerb or against another rider stays put, and a homie who never arrives leaves
  * the mission waiting for good (INTRO1's ride to Grove Street: Smoke on the slope at 1345,-1227, Sweet and Ryder
  * against each other). The original never shows this happen; it is kept out of sight of the player, beyond
  * UNSTICK_NEAR units of him. */
 private unstick(car:ScriptDrivable,m:Mission,dt:number,speed:number){
  const moving=ROAD_KINDS.has(m.kind)||m.kind.startsWith('gotoCoords')||m.kind==='cruise';
  if(!moving||speed>.5){m.jammed=0;return false;}
  m.jammed=(m.jammed??0)+dt;if(m.jammed<UNSTICK_SECONDS)return false;
  const p=car.car.body.translation(),player=this.player?.();
  if(player&&Math.hypot(player.position.x-p.x,player.position.z-p.z)<UNSTICK_NEAR)return false;
  const next=m.route[0]??m.link;if(!next)return false;
  const t=travel(next),at=lanePoint(t,m.lane);
  // Only onto collision that is there: a car set down past the streamed window fell through the world.
  const road=Math.max(next.from.position[2],next.to.position[2]),ground=this.ground?this.ground(at.x,-at.y,road+4):road;
  if(ground===undefined){m.jammed=0;return false;}
  const z=ground+1;
  const yaw=Math.atan2(-t.forward.x,t.forward.y);
  car.car.body.setTranslation({x:at.x,y:z,z:-at.y},true);car.car.body.setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},true);
  car.car.body.setLinvel({x:0,y:0,z:0},true);car.car.body.setAngvel({x:0,y:0,z:0},true);
  m.jammed=0;m.stuck=0;m.recovery=undefined;m.recoveryMode=0;
  if(m.route[0]===next){m.route.shift();m.link=next;}
  m.previousLink=undefined;
  this.unstuck++;
  return true;
 }
 /** How many times unstick has set a car down (a dev count). */
 unstuck=0;
 /** CCarAI::EntitiesGoHeadOn(player, car). */
 private headOn(car:ScriptDrivable,player?:ScriptCarPlayer){
  if(!player)return false;
  const p=car.car.body.translation(),a=player.vehicle?player.vehicle.car.body.translation():player.position;
  const dx=a.x-p.x,dz=a.z-p.z,l=Math.hypot(dx,dz)||1,d={x:dx/l,y:-dz/l};
  const own=this.forward(car),theirs=player.vehicle?this.forward(player.vehicle):undefined;
  if(!theirs)return false;
  return theirs.x*d.x+theirs.y*d.y<=-.8&&own.x*d.x+own.y*d.y>=.8;
 }
 private vehicleSpeedLimit(car:ScriptDrivable,cruise:number){
  const others=[...this.traffic?.()??[]],own=others.find(o=>o.vehicle===car);if(!own)return cruise;
  return slowCarDownForCars(own,others,cruise,cruise,(other,_proximity,speed)=>{car.obstructingEntity=other.vehicle;return speed;}).speed;
 }
 /** PC UpdateCarAI (0x41FADB): a close attacker can back out of a jam without changing missions or routes. */
 private recoverCloseJam(car:ScriptDrivable,m:Mission,speedSq:number){
  if(speedSq>.002500000176951289)m.lastCloseProgress=this.seconds;
  if(!CLOSE_JAM_KINDS.has(m.kind)||m.temp||m.cruise===0)return;
  if(car.collisionAge>.5)m.lastCloseProgress=this.seconds;
  const start=m.lastCloseProgress??=this.seconds;
  const wait=m.style===DRIVINGSTYLE.stopForCars||m.style===DRIVINGSTYLE.stopForCarsIgnoreLights?(40+(m.seed&15))*.5:1;
  if(speedSq>=Math.fround(.000144)||this.seconds-start<=wait)return;
  m.recoveryMode=this.seconds-m.lastRecovery>=10?0:(m.recoveryMode+1)%4;
  const action=m.recoveryMode===2?TEMPACT.reverseLeft:m.recoveryMode===3?TEMPACT.reverseRight:TEMPACT.reverse;
  m.temp={action,until:this.seconds+[1.5,4,2.5,2.5][m.recoveryMode]};
  m.lastCloseProgress=m.lastRecovery=this.seconds;
  car.playCarHorn?.();
 }
 private drive(car:ScriptDrivable,m:Mission,dt:number,signalMs:number):WorldCar['autopilot']{
  // SteerAICarWithPhysics clears the old reference before dispatching the mission (iOS 0x100198534).
  car.obstructingEntity=undefined;
  if(car.honkAtPed!==undefined)car.honkAtPed=false;
  if(car.stoppedForLight!==undefined)car.stoppedForLight=false;
  const p=car.car.body.translation(),v=car.car.body.linvel(),forward3=this.forward3(car),l=Math.hypot(forward3.x,forward3.y)||1;
  const f={x:forward3.x/l,y:forward3.y/l};
  const state={position:toNative(p),forward:f,moveSpeed:{x:v.x/50,y:-v.z/50,z:v.y/50},forward3};
  this.recoverCloseJam(car,m,state.moveSpeed.x**2+state.moveSpeed.y**2);
  const temp=m.temp,reversing=temp?.action===TEMPACT.reverse,remaining=(temp?.until??this.seconds)-this.seconds;
  const forwardSpeed=state.moveSpeed.x*forward3.x+state.moveSpeed.y*forward3.y+state.moveSpeed.z*forward3.z;
  const native=(pedals:Pedals):WorldCar['autopilot']=>{
   if(reversing){
    if(remaining<0&&m.temp===temp)m.temp=undefined;
    m.roadControl=undefined;
    pedals=tempActionPedals('reverse',0,{follow:pedals,forwardSpeed});
   }
   return {steering:0,throttle:0,brake:0,handbrake:false,native:{steerAngle:pedals.swerve,gas:pedals.accel,brake:pedals.brake,handbrake:pedals.handbrake}};
  };
  if(temp&&!reversing){
   // The swerves to a stop wait 4 s as they run out.
   const waiting=temp.action===TEMPACT.wait||temp.action===TEMPACT.brake;
   if(waiting?remaining<0:remaining<=0)m.temp=temp.action===TEMPACT.swirveLeftStop||temp.action===TEMPACT.swirveRightStop?{action:TEMPACT.wait,until:this.seconds+SWIRVE_STOP_WAIT_MS/1000}:undefined;
   const pedals=scriptTempActionPedals(temp.action,Math.max(0,remaining)*1000,{forwardSpeed});
   if(pedals){if(waiting)m.jammed=m.stuck=0;return native(pedals);}
  }
  // MISSION_NONE: no gas, half brake and the handbrake, as the car's own pedals (the pad's brake at a standstill
  // would put it in reverse).
  if(m.kind==='none')return native(HOLD);
  // EMERGENCYVEHICLE_STOP and STOP_FOREVER: half brake with the handbrake on.
  if(m.kind==='emergencyStop'||m.kind==='stopForever')return native({swerve:0,accel:0,brake:.5,handbrake:true});
  const weaveTraffic=this.weaveTraffic,ramPlayer=m.kind==='ramPlayerClose';
  const style=m.kind==='blockPlayerClose'||m.kind==='blockCarClose'?DRIVINGSTYLE.avoidCars:m.style;
  const ignorePeds=style===DRIVINGSTYLE.avoidCarsStopForPedsObeyLights;
  const weaves=style===DRIVINGSTYLE.avoidCars||style===DRIVINGSTYLE.avoidCarsObeyLights||ignorePeds;
  const ignoreVehicle=m.kind==='ramCarClose'||m.kind==='followCarClose'?m.target:undefined;
  const weave=weaveTraffic&&weaves&&m.kind!=='gotoCoordsRacing'?(target:number,forward:number)=>
   weaveForTraffic(target,forward,{position:state.position,moveSpeed:state.moveSpeed,halfWidth:car.nativeBody.boundsMax.x},weaveTraffic(),{vehicle:car,ignoreVehicle,ignorePlayer:ramPlayer,ignorePeds}):undefined;
  const close=this.closePedals(car,m,state,weave);
  if(close)return native(close);
  const goal={x:m.goal.x,y:-m.goal.z};
  const paths=this.paths(),areas=paths?.areas;
  let roadStop=false,barrierStop=false;
  const follow=(link:TrafficLink,next:TrafficLink)=>{
   const racing=m.kind==='gotoCoordsRacing';
   const scanCars=!racing&&(style===DRIVINGSTYLE.stopForCars||style===DRIVINGSTYLE.slowDownForCars||style===DRIVINGSTYLE.stopForCarsIgnoreLights);
   let trafficSpeed=scanCars?this.vehicleSpeedLimit(car,m.cruise):m.cruise;
   const hazards=!racing&&(scanCars||ignorePeds)&&this.roadHazards?.();
   if(hazards){
    const b=car.nativeBody.boundsMax,q=car.car.body.rotation(),right=toNative(new Vector3(1,0,0).applyQuaternion(new Quaternion(q.x,q.y,q.z,q.w)));
    const scan={position:state.position,forward:forward3,right,moveSpeed:state.moveSpeed,front:b.y,halfWidth:b.x,bike:car.motorbike&&!car.quad};
    const peds=slowCarDownForPeds(scan,hazards.peds,trafficSpeed,m.cruise);
    if(car.honkAtPed!==undefined)car.honkAtPed=peds.honk;
    // Physics dispatch has already selected this frame's action, even when reverse calls back into road following.
    if(peds.action)m.temp={action:peds.action==='brake'?TEMPACT.brake:TEMPACT.wait,until:this.seconds+4};
    trafficSpeed=slowCarDownForBarriers(scan,hazards.barriers,peds.speed,m.cruise);
    barrierStop=!ignorePeds&&style!==DRIVINGSTYLE.slowDownForCars&&trafficSpeed===0&&peds.speed>0;
   }
   if(!racing&&(style===DRIVINGSTYLE.slowDownForCars||ignorePeds))trafficSpeed=(m.cruise+trafficSpeed)*.5;
   const obeyLights=!racing&&(style===DRIVINGSTYLE.stopForCars||style===DRIVINGSTYLE.slowDownForCars||style===DRIVINGSTYLE.avoidCarsObeyLights||ignorePeds);
   const current=trafficSignalApproach(areas,link),ahead=trafficSignalApproach(areas,next);
   const light=obeyLights&&nativeShouldStopForLight({position:[state.position.x,state.position.y],appearance:'car',physicsStatus:true,
    current,next:ahead,previous:trafficSignalApproach(areas,m.previousLink)},signalMs);
   const bridge=nativeShouldStopForBridge(current?.navigation,ahead?.navigation);
   m.roadControl={signalMs,light,bridge,trafficSpeed};
   roadStop=light||bridge;
   if(car.stoppedForLight!==undefined)car.stoppedForLight=roadStop;
   return steerFollowPath(state,travel(link),m.lane,travel(next),{cruiseSpeed:m.cruise,trafficSpeed,stop:roadStop,weave});
  };
  let pedals:Pedals|undefined;
  if(m.kind==='cruise'){
   if(!paths)return native(HOLD);
   if(!m.link){m.previousLink=undefined;m.link=joinCarWithRoadSystem(paths.areas,state.position,f);}
   const link=m.link;if(!link)return native(HOLD);
   // CCarCtrl::PickNextNodeRandomly, one continuation per node change, as the traffic controller runs it, for a
   // mission car cruising (kept off don't-wander roads it is not on). Switched-off and don't-wander roads are among
   // the candidates: a car that joined the road system on one (Grove Street's) found no link at all from its end.
   // (Filtering the way back out and drawing from the rest left a car at a dead end with nothing, circling the end
   // of its last link: an ambulance wandering off from Grove Street's turning circle ran down the people there.)
   const pick=(from:TrafficLink)=>{
    const onFrom=pathDirection(from.from.address,from.to.address,from.navigation);
    const candidates:NextCandidate<TrafficLink>[]=trafficLinks(paths.areas,from.to,true).map(link=>{const l=pathDirection(link.from.address,link.to.address,link.navigation);
     return {value:link,node:{x:link.to.position[0],y:link.to.position[1]},uTurn:link.to.address.area===from.from.address.area&&link.to.address.node===from.from.address.node,
      deadEnd:link.to.deadEnd,switchedOff:link.to.switchedOff,water:link.to.water,dontWander:link.to.dontWander,behaviour:link.to.behaviour,lanes:l.lanes,oppositeLanes:l.reverseLanes};});
    const chosen=pickNextNodeRandomly({previous:{x:from.from.position[0],y:from.from.position[1]},current:{x:from.to.position[0],y:from.to.position[1]},candidates,
     lanesOnCurrent:onFrom.lanes,onOneWayRoad:onFrom.reverseLanes===0,nextLane:m.nextLane,junction:from.to,previousSwitchedOff:from.from.switchedOff,
     vehicle:{tryNotToTurn:car.modelId!==undefined&&TRY_NOT_TO_TURN_MODELS.has(car.modelId),missionCruiser:true,boundsMax:car.nativeBody.boundsMax},random:count=>Math.floor(this.random()*count)}).choice?.value;
    // A type-10 node ahead holds any car 10 s (TEMPACT_WAIT); a type-9 junction's 4.5 s is for random cars only.
    if(chosen?.to.behaviour===10)m.temp={action:TEMPACT.wait,until:this.seconds+10};
    return chosen;
   };
   if(!m.cruiseNext||m.cruiseNext.from!==link.to)m.cruiseNext=pick(link);
   let next=m.cruiseNext;
   if(next&&shouldPickNextNode(state,travel(link),m.lane,travel(next),m.nextLane)){
    m.previousLink=link;m.link=next;m.lane=m.nextLane;m.cruiseNext=pick(next);next=m.cruiseNext;
    if(next){
     const change=laneChangeCountdown(m.laneCountdown??=initialLaneChangeCountdown(()=>Math.floor(this.random()*0x80000000)),next.length,()=>Math.floor(this.random()*0x80000000));m.laneCountdown=change.countdown;
     m.nextLane=nextLaneOnLink(m.lane,pathDirection(next.from.address,next.to.address,next.navigation).lanes,change.change,change.right,car.autopilotFields?.stayInSlowLane===1,car.autopilotFields?.stayInFastLane===1);
    }
   }
   const at=m.link;
   if(next&&at)pedals=follow(at,next);
   else if(at){const end=travel(at).position;pedals=steerHeadingForTarget(state,end,m.cruise,weave);}
  }
  if(ROAD_KINDS.has(m.kind)&&paths&&m.link){
   let link=m.link,next=m.route.length?m.route[0]:undefined;
   if(next&&next.from===link.to&&shouldPickNextNode(state,travel(link),m.lane,travel(next),m.nextLane)){
    m.route.shift();m.previousLink=link;m.link=link=next;m.lane=m.nextLane;next=m.route[0];
    // Along a route Vice City's lane change stands: a lane over one time in four on a segment of 14 or more.
    if(next){const change=this.random()<.25,right=this.random()<.5;m.nextLane=nextLaneOnLink(m.lane,pathDirection(next.from.address,next.to.address,next.navigation).lanes,change&&next.length>=14,right,car.autopilotFields?.stayInSlowLane===1,car.autopilotFields?.stayInFastLane===1);}
   }
   const here=lanePoint(travel(link),m.lane),t=travel(link),roadZ=(link.from.position[2]+link.to.position[2])/2;
   const offRoute=Math.abs((state.position.x-here.x)*t.forward.y-(state.position.y-here.y)*t.forward.x)>12||Math.abs(p.y-roadZ)>3||m.recoveryMode>=2&&!!m.recovery;
   if(offRoute&&this.seconds-m.joinedAt>2){m.joinedAt=this.seconds;this.route(car,m);link=m.link??link;next=m.route[0];}
   if(next&&next.from===link.to)pedals=follow(link,next);
   else if(!next&&(m.kind==='gotoCoords'||m.kind==='gotoCoordsAccurate'||m.kind==='gotoCoordsRacing')){
    // SteerAICarWithPhysicsFollowPath (VC): with the path search spent (PickNextNodeToFollowPath finds under two
    // nodes), the go-to missions turn straight for the point, the accurate one staying accurate.
    // AUTHORED: the racing mission steers by SteerAICarWithPhysicsFollowPath_Racing (iOS 0x10019b300, its own path
    // search and racing line, not ported); here it follows the route as the plain one does and ends as it does.
    m.kind=m.kind==='gotoCoordsAccurate'?'gotoCoordsStraightAccurate':'gotoCoordsStraight';
    pedals=steerHeadingForTarget(state,goal,m.cruise,weave);
   }else if(!next){
    // The route is spent before the switch distance: carry on along the road's continuation.
    if(m.cruiseNext?.from!==link.to){
     const options=trafficLinks(paths.areas,link.to,true).filter(n=>n.to!==link.from);
     m.cruiseNext=options.length?options[Math.floor(this.random()*options.length)]:undefined;
    }
    if(m.cruiseNext)pedals=follow(link,m.cruiseNext);
   }
  }
  pedals??=steerHeadingForTarget(state,goal,m.cruise,weave);
  if(reversing)return native(pedals);
  if(roadStop||barrierStop||m.temp?.action===TEMPACT.wait||m.temp?.action===TEMPACT.brake)m.jammed=0;
  else if(this.unstick(car,m,dt,Math.hypot(v.x,v.z))){m.roadControl=undefined;return native(HOLD);}
  // CCarAI's stuck recovery, as the police units run it: under 0.012 units a frame for a second.
  if(m.recovery){
   m.roadControl=undefined;
   m.recovery.remaining-=dt;const r=m.recovery;if(r.remaining<=0)m.recovery=undefined;
   return {throttle:0,brake:1,steering:r.kind===2?-1:r.kind===3?1:0,handbrake:false};
  }
  // Only a car that is trying to go can be stuck: one held at a red light or behind the car ahead (its pedals the brake,
  // no gas) is waiting, and the recovery's reverse took it back up the road from the lights.
  const trying=pedals.accel>.05&&pedals.brake<.05;
  if(trying&&Math.hypot(v.x,v.z)/50<=.012){m.stuck+=dt;if(m.stuck>1){m.stuck=0;m.recoveryMode=this.seconds-m.lastRecovery>=10?0:(m.recoveryMode+1)%4;m.lastRecovery=this.seconds;m.recovery={kind:m.recoveryMode,remaining:[1.5,4,2.5,2.5][m.recoveryMode]};}}
  else m.stuck=0;
  return native(pedals);
 }
}
