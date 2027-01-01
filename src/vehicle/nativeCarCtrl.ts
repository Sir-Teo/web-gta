import {nativeAtanOfXY,nativePlanarHeading,nativeRadianDelta} from '../core/nativeAtan';
import {WindowsCrtRandom} from '../core/WindowsCrtRandom';

/* Ambient traffic driving: CCarCtrl's path following for cars the game drives with physics.
 *
 * In the pinned gta-reversed (0076f9017b4aeef7433957ac2bd8b6988e9df166) SteerAICarWithPhysics,
 * SteerAICarWithPhysicsFollowPath, PickNextNodeRandomly, FindMaximumSpeedForThisCarInTraffic,
 * SlowCarDownForOtherCar and TestCollisionBetween2MovingRects are all retail stubs. This follows their Vice City
 * ancestors (reVC CarCtrl.cpp) where SA details are missing. Use the matching PC source
 * and iOS instructions for the behaviors identified below:
 * - CCarCtrl::FindMaxSteerAngle is reversed: clamp(0.9 − |move speed|, 0.2, 0.7).
 * - LANE_WIDTH is 5.4 in SA: CCarPathLink::OneWayLaneOffset divides the path width by 16 × 5.4
 *   (0.011574074). VC's lane width is 5. The two-way offset of half a lane is VC's; SA's function (0x44DB00)
 *   is not reversed.
 * - SA navigation links replace VC's car path links: a link's direction points at its attached node, and the
 *   lanes a car may use in its direction of travel follow DoPathSearch (pathDirection.ts).
 * Positions are native (x, y) on the ground plane; speeds are units per 1/50 s frame, and cruise speeds are CarAI
 * speeds (units per frame × 60). */

export const LANE_WIDTH=5.4,GAME_SPEED_TO_CARAI_SPEED=60;
export const DISTANCE_TO_NEXT_NODE_TO_CONSIDER_SLOWING_DOWN=40,
 DISTANCE_TO_NEXT_NODE_TO_SELECT_NEW=5,DISTANCE_TO_FACING_NEXT_NODE_TO_SELECT_NEW=8,MIN_LOWERING_SPEED_COEFFICIENT=.4,MAX_ANGLE_FOR_SPEED_LIMITING=1.2,
 MIN_ANGLE_FOR_SPEED_LIMITING=.4,MIN_ANGLE_FOR_SPEED_LIMITING_BETWEEN_NODES=.1;
export const PATH_DIRECTION={NONE:0,STRAIGHT:1,RIGHT:2,LEFT:4} as const;

type V2={x:number;y:number};
const dot=(a:V2,b:V2)=>a.x*b.x+a.y*b.y;
/** CGeneral::LimitRadianAngle. */
export function limitRadianAngle(angle:number){while(angle>Math.PI)angle-=2*Math.PI;while(angle<=-Math.PI)angle+=2*Math.PI;return angle;}
/** A navigation link as a car travels it: its point, its direction of travel (the link direction times the
 * travel sign), CCarPathLink::OneWayLaneOffset and the packed CCarPathLinkAddress. */
export interface TravelLink {position:V2;forward:V2;laneOffset:number;navigationId:number}
/** CCarPathLink::OneWayLaneOffset (iOS 0x1001bdb54): lanes of a one-way road are spread about its line, and a
 * two-way road's first lane starts half a lane plus the link's width (its unsigned byte, sixteenths of a unit, over
 * 86.4, so the width over one 5.4 lane) to the right. Vice City's, which the port first took, had no width. */
export function oneWayLaneOffset(link:{sameLanes:number;oppositeLanes:number;width?:number}){
 const f=Math.fround;
 if(link.oppositeLanes===0)return f(.5-f(link.sameLanes*.5));
 if(link.sameLanes===0)return f(.5-f(link.oppositeLanes*.5));
 // The port reads the width byte signed, in sixteenths; the executable reads it unsigned.
 const raw=Math.round((link.width??0)*16)&0xff;
 return f(f(raw/f(86.4))+.5);
}
/** The lane's point on a link, LANE_WIDTH per lane to the right of the direction of travel. */
export function lanePoint(link:TravelLink,lane:number):V2{
 const d=(lane+link.laneOffset)*LANE_WIDTH;
 return {x:link.position.x+d*link.forward.y,y:link.position.y-d*link.forward.x};
}
const PHYSICS_LANE_WIDTH=Math.fround(LANE_WIDTH),NODE_ADVANCE_COSINE=Math.fround(.7);
const BMX_LANE_BIAS=1.4580000638961792; // Float constant read at iOS 0x10019a758.
/** The float32 lane point used by physics steering and the timed road curves. */
export function physicsLanePoint(link:TravelLink,lane:number,bias=0):V2{
 const f=Math.fround,offset=f(f(f(lane+f(link.laneOffset))*PHYSICS_LANE_WIDTH)+bias);
 return {x:f(f(link.position.x)+f(offset*f(link.forward.y))),y:f(f(link.position.y)-f(offset*f(link.forward.x)))};
}
export function physicsPlanarLength(x:number,y:number){
 const f=Math.fround;
 return f(Math.sqrt(f(f(x*x)+f(y*y))));
}
/** CCarCtrl::FindPathDirection as the iOS executable has it (0x100197f74): straight while the turn's cosine is over
 * 0.4 (up to 66.4 degrees), else left or right by the cross product (a dead reverse counts as right). `out.sharp` is
 * set for a turn sharper than 107.5 degrees (cosine under −0.3). Vice City's had split at a sine of ±0.77. */
export function findPathDirection(prev:V2,cur:V2,next:V2,out?:{sharp:boolean}){
 if(out)out.sharp=false;
 const a={x:cur.x-prev.x,y:cur.y-prev.y},b={x:next.x-cur.x,y:next.y-cur.y},la=Math.hypot(a.x,a.y),lb=Math.hypot(b.x,b.y);
 if(la===0||lb===0)return PATH_DIRECTION.NONE;
 const cos=(a.x*b.x+a.y*b.y)/(la*lb);
 if(cos>.4)return PATH_DIRECTION.STRAIGHT;
 if(out&&cos<-.3)out.sharp=true;
 return a.x*b.y-a.y*b.x>0?PATH_DIRECTION.LEFT:PATH_DIRECTION.RIGHT;
}

export interface FollowPathCar {position:V2;forward:V2;moveSpeed:{x:number;y:number;z:number};forward3:{x:number;y:number;z:number};bicycle?:boolean}
/** The float32 node-change test in SteerAICarWithPhysicsFollowPath (iOS 0x10019a750–0x10019a8c8).
 * Test distance to the current lane point and alignment with the next segment. After a U-turn the two packed
 * navigation addresses match and the car picks again at once. BMX models shift both points to the right. */
export function shouldPickNextNode(car:FollowPathCar,current:TravelLink,currentLane:number,next:TravelLink,nextLane:number){
 if(next.navigationId===current.navigationId)return true;
 const f=Math.fround,bias=car.bicycle?BMX_LANE_BIAS:0,here=physicsLanePoint(current,currentLane,bias);
 const carX=f(f(car.position.x)-here.x),carY=f(f(car.position.y)-here.y),distance=physicsPlanarLength(carX,carY);
 if(distance<DISTANCE_TO_NEXT_NODE_TO_SELECT_NEW)return true;
 const there=physicsLanePoint(next,nextLane,bias),dx=f(there.x-here.x),dy=f(there.y-here.y);
 const projection=f(f(dx*carX)+f(dy*carY));
 return projection>0&&(distance<DISTANCE_TO_FACING_NEXT_NODE_TO_SELECT_NEW||
  f(projection/f(distance*physicsPlanarLength(dx,dy)))>NODE_ADVANCE_COSINE);
}
export interface Pedals {swerve:number;accel:number;brake:number;handbrake:boolean;bmxPedalBurst?:10|15}
export type SteeringHeading=(target:number,forward:number)=>number;
export interface WeavePed{position:V3;player?:boolean}
export interface WeaveObject{position:V3;point:V2;upZ:number}
export interface WeaveVehicle{
 position:V3;centre:V2;forward:V2;right:V2;moveSpeed:V2;boundsMin:V2;boundsMax:V2;
 collision:boolean;player?:boolean;escortTarget?:object;
}
export interface WeaveTraffic{vehicles?:ReadonlyMap<object,WeaveVehicle>;peds?:readonly WeavePed[];objects?:readonly WeaveObject[]}
const WEAVE_CAR_STEP=Math.fround(Math.PI/30),WEAVE_CAR_MARGIN=Math.fround(.2);
type WeaveEdge=readonly [start:V2,end:V2];
const offset2=(p:V2,d:V2,scale=1):V2=>({x:p.x+d.x*scale,y:p.y+d.y*scale});
function facingEdges(car:WeaveVehicle,delta:V2):readonly [WeaveEdge,WeaveEdge]{
 const {position,forward,right,boundsMin:min,boundsMax:max}=car,m=WEAVE_CAR_MARGIN;
 const leftRear=offset2(offset2(position,right,min.x-m),forward,min.y-m);
 const bumper=dot(delta,forward)>0?offset2(leftRear,forward,max.y-min.y+2*m):leftRear;
 const side=dot(delta,right)>0?offset2(leftRear,right,max.x-min.x+2*m):leftRear;
 return [[bumper,offset2(bumper,right,max.x-min.x)],[side,offset2(side,forward,max.y-min.y)]];
}
function weaveEdgesIntersect(a:V2,b:V2,c:V2,d:V2){
 const side=(p:V2,q:V2,r:V2)=>(r.x-p.x)*(q.y-p.y)-(r.y-p.y)*(q.x-p.x);
 return side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0;
}
/** WeaveForOtherCar sweeps two facing edges along the vehicles' relative motion, not along the cruise speed. */
function weaveVehicle(car:WeaveVehicle,other:WeaveVehicle,lower:number,upper:number):[number,number]{
 const delta={x:other.position.x-car.position.x,y:other.position.y-car.position.y};
 if(dot(delta,car.forward)<0)return [lower,upper];
 const own=facingEdges(car,delta),theirs=facingEdges(other,{x:-delta.x,y:-delta.y});
 const wider=other.boundsMax.x>car.boundsMax.x,fixed=wider?theirs:own,moving=wider?own:theirs;
 const speed=Math.hypot(car.moveSpeed.x,car.moveSpeed.y);
 const intersects=(angle:number)=>{
  const scale=wider?-100:100;
  const drift={x:Math.fround((other.moveSpeed.x-Math.cos(angle)*speed)*scale),y:Math.fround((other.moveSpeed.y-Math.sin(angle)*speed)*scale)};
  for(const [start,end] of moving){
   // The native test connects the far end of the edge to the swept start, not the swept end.
   const nextStart=offset2(start,drift),nextEnd=offset2(end,drift);
   for(const [a,b] of fixed){
    if(weaveEdgesIntersect(a,b,start,end)||weaveEdgesIntersect(a,b,end,nextStart)||
       weaveEdgesIntersect(a,b,nextStart,nextEnd)||weaveEdgesIntersect(a,b,nextEnd,start))return true;
   }
  }
  return false;
 };
 for(let i=0;i<8&&intersects(lower);i++)lower=limitRadianAngle(lower-WEAVE_CAR_STEP);
 for(let i=0;i<8&&intersects(upper);i++)upper=limitRadianAngle(upper+WEAVE_CAR_STEP);
 return [lower,upper];
}
const WEAVE_LAMP_OFFSETS=new Map<string,readonly [right:number,forward:number]>([
 ['trafficlight1',[Math.fround(2.957),Math.fround(.147)]],
 ['lamppost1',[Math.fround(.744),0]],['lamppost2',[Math.fround(.043),0]],
 ['lamppost3',[Math.fround(1.143),Math.fround(.145)]],['doublestreetlght1',[0,Math.fround(-.048)]],
]);
const WEAVE_TREE_OFFSET=[0,0] as const;
/** WeaveForObject: the lamp's base, or the origin of a model whose IDE flags give it the tree or palm special type. */
export function weaveObjectOffsets(model:string,ideFlags=0){
 return WEAVE_LAMP_OFFSETS.get(model.toLowerCase())??(ideFlags&0x6000&&!(ideFlags&0x580000)?WEAVE_TREE_OFFSET:undefined);
}
/** The vehicle, pedestrian and object passes of FindAngleToWeaveThroughTraffic share the two heading bounds. */
export function weaveForTraffic(target:number,forward:number,car:{position:V3;moveSpeed:V2;halfWidth:number},traffic:WeaveTraffic,
 o:{vehicle?:object;ignoreVehicle?:object;ignorePlayer?:boolean;ignorePeds?:boolean;rangeScale?:number}={}){
 const {position,moveSpeed,halfWidth}=car;
 const range=12*Math.min(2,1+2.5*Math.hypot(moveSpeed.x,moveSpeed.y))*(o.rangeScale??1);
 let lower=target,upper=target;
 const inSquare=(p:V2)=>Math.abs(p.x-position.x)<range&&Math.abs(p.y-position.y)<range;
 const inRange=(p:V3,z:number)=>inSquare(p)&&Math.abs(p.z-position.z)<z;
 const clip=(dx:number,dy:number,distance:number,padding:number)=>{
  const angle=Math.atan2(dy,dx),margin=(2.4*halfWidth+padding)/(2*distance);
  if(Math.abs(limitRadianAngle(angle-lower))<margin)lower=limitRadianAngle(angle-margin);
  if(Math.abs(limitRadianAngle(angle-upper))<margin)upper=limitRadianAngle(angle+margin);
 };
 const vehicles=traffic.vehicles,own=o.vehicle&&vehicles?.get(o.vehicle);
 if(vehicles&&own)for(const [vehicle,other] of vehicles){
  if(vehicle===o.vehicle||vehicle===o.ignoreVehicle||other.escortTarget===o.vehicle||other.player&&o.ignorePlayer||
     !other.collision||!inSquare(other.centre)||Math.abs(other.position.z-position.z)>=8)continue;
  [lower,upper]=weaveVehicle(own,other,lower,upper);
 }
 if(!o.ignorePeds)for(const ped of traffic.peds??[]){
  if(ped.player&&o.ignorePlayer||!inRange(ped.position,4))continue;
  const dx=ped.position.x-position.x,dy=ped.position.y-position.y,distance=Math.hypot(dx,dy);
  if(distance>=1)clip(dx,dy,distance,.8);
 }
 for(const object of traffic.objects??[]){
  if(object.upZ<=Math.fround(.9)||!inRange(object.position,8))continue;
  const dx=object.point.x-position.x,dy=object.point.y-position.y,distance=Math.hypot(dx,dy);
  if(distance>0)clip(dx,dy,distance,Math.fround(.3));
 }
 const middle=target+.5*limitRadianAngle(forward-target);
 const a=Math.abs(limitRadianAngle(lower-middle)),b=Math.abs(limitRadianAngle(upper-middle));
 if(a>Math.PI/2&&b>Math.PI/2)return limitRadianAngle(middle);
 return a<b&&b-a>=.08?lower:upper;
}
const FOLLOW_PATH_PULL=Math.fround(.35);
const PHYSICS_MAX_STEER=Math.fround(.7),PHYSICS_MIN_STEER=Math.fround(.2),PHYSICS_STEER_BASE=Math.fround(.9);
const PHYSICS_HEADING_RANGE=Math.fround(Math.fround(MAX_ANGLE_FOR_SPEED_LIMITING)-Math.fround(MIN_ANGLE_FOR_SPEED_LIMITING));
const PHYSICS_MAX_REDUCTION=Math.fround(1-Math.fround(MIN_LOWERING_SPEED_COEFFICIENT));
/** CCarCtrl::FindMaxSteerAngle (0x427FE0 in SA, reversed). */
export function physicsSteerLimit(speed:number){
 return speed>PHYSICS_MAX_STEER?PHYSICS_MIN_STEER:Math.min(PHYSICS_MAX_STEER,Math.fround(PHYSICS_STEER_BASE-speed));
}
export function physicsMoveMagnitude(x:number,y:number,z:number){
 const f=Math.fround;
 return f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));
}
/** The reverse thresholds compare a float dot product, including the slope. */
export function physicsForwardSpeed(v:V3,forward:V3){
 const f=Math.fround;
 return f(f(f(f(v.x)*f(forward.x))+f(f(v.y)*f(forward.y)))+f(f(v.z)*f(forward.z)));
}
/** Native vector subtraction rounds the components before measuring length. */
export function physicsDistance(a:V3,b:V3){
 const f=Math.fround;
 return physicsMoveMagnitude(f(f(a.x)-f(b.x)),f(f(a.y)-f(b.y)),f(f(a.z)-f(b.z)));
}
function cruiseHeadingMultiplier(target:number,forward:number){
 const f=Math.fround,headingError=Math.max(0,f(Math.abs(nativeRadianDelta(target,forward))-f(MIN_ANGLE_FOR_SPEED_LIMITING)));
 return headingError>PHYSICS_HEADING_RANGE?f(MIN_LOWERING_SPEED_COEFFICIENT):f(1-f(f(headingError/PHYSICS_HEADING_RANGE)*PHYSICS_MAX_REDUCTION));
}
/** The rest of SteerAICarWithPhysicsFollowPath for a car cruising under STOP_FOR_CARS, as the iOS executable has it
 * (0x10019a584): steer at a point 0.35 of the way back from the lane point towards the car (Vice City's 0.4), within
 * FindMaxSteerAngle alone (no high-speed cap), and cruise at the speed allowed by the heading error, the turn onto the
 * next link and the traffic ahead; over it, brake min(0.5, −difference / 12). `trafficSpeed` is
 * FindMaximumSpeedForThisCarInTraffic. */
export function steerFollowPath(car:FollowPathCar,current:TravelLink,currentLane:number,next:TravelLink,o:{cruiseSpeed:number;trafficSpeed:number;stop:boolean;weave?:SteeringHeading;advanced?:boolean}):Pedals{
 const f=Math.fround,forwardX=f(current.forward.x),forwardY=f(current.forward.y);
 const bias=car.bicycle&&!o.advanced?BMX_LANE_BIAS:0,{x:laneX,y:laneY}=physicsLanePoint(current,currentLane,bias);
 const x=f(car.position.x),y=f(car.position.y),dx=f(laneX-x),dy=f(laneY-y);
 const distance=physicsPlanarLength(dx,dy);
 const approaching=distance<=DISTANCE_TO_NEXT_NODE_TO_CONSIDER_SLOWING_DOWN;
 const {moveSpeed,forward3}=car;
 const angleForward=nativePlanarHeading(forward3.x,forward3.y);
 const angleToPoint=approaching?nativeAtanOfXY(
  f(f(laneX-f(f(forwardX*distance)*FOLLOW_PATH_PULL))-x),
  f(f(laneY-f(f(forwardY*distance)*FOLLOW_PATH_PULL))-y),
 ):nativeAtanOfXY(dx,dy);
 const vx=f(moveSpeed.x),vy=f(moveSpeed.y),vz=f(moveSpeed.z);
 const maxAngle=physicsSteerLimit(physicsMoveMagnitude(vx,vy,vz));
 const steer=Math.min(maxAngle,Math.max(-maxAngle,nativeRadianDelta(o.weave?.(angleToPoint,angleForward)??angleToPoint,angleForward)));
 const forwardXY=f(f(vx*f(forward3.x))+f(vy*f(forward3.y)));
 const forwardSpeed=f(f(forwardXY+f(vz*f(forward3.z)))*GAME_SPEED_TO_CARAI_SPEED);
 const styleMultiplier=o.stop?0:o.cruiseSpeed?f(f(o.trafficSpeed)/f(o.cruiseSpeed)):0;
 let speedMultiplier=styleMultiplier;
 if(styleMultiplier>0){
  // The cruise cap uses the original lane center even when a BMX steers further right.
  let angleToLane=angleToPoint;
  if(bias){
   const center=physicsLanePoint(current,currentLane);
   angleToLane=nativeAtanOfXY(f(center.x-x),f(center.y-y));
  }else if(approaching)angleToLane=nativeAtanOfXY(dx,dy);
  speedMultiplier=Math.min(styleMultiplier,cruiseHeadingMultiplier(angleToLane,angleForward));
  if(approaching&&o.cruiseSpeed>=12&&(forwardX!==f(next.forward.x)||forwardY!==f(next.forward.y))){
   const bend=Math.abs(nativeRadianDelta(nativeAtanOfXY(forwardX,forwardY),nativeAtanOfXY(next.forward.x,next.forward.y)));
   const bendError=Math.max(0,f(bend-f(MIN_ANGLE_FOR_SPEED_LIMITING_BETWEEN_NODES)));
   const bendRange=f(f(MAX_ANGLE_FOR_SPEED_LIMITING)-f(MIN_ANGLE_FOR_SPEED_LIMITING_BETWEEN_NODES));
   const turnMultiplier=f(1-f(Math.min(1,f(bendError/bendRange))*PHYSICS_MAX_REDUCTION));
   const proximity=f(1-f(distance/DISTANCE_TO_NEXT_NODE_TO_CONSIDER_SLOWING_DOWN));
   speedMultiplier=Math.min(speedMultiplier,f(1-f(proximity*f(1-turnMultiplier))));
  }
 }
 const speed=f(o.cruiseSpeed*speedMultiplier),difference=f(speed-forwardSpeed);
 let accel=0,brake=0;
 if(speed<f(.05)&&difference<f(.03))brake=1;
 else if(difference<=0)brake=Math.min(.5,f(difference/-12));
 else accel=Math.min(1,f(difference*(forwardSpeed<2?.25:.125)));
 if(car.bicycle&&difference>3)return {swerve:steer,accel,brake,handbrake:false,bmxPedalBurst:10};
 return {swerve:steer,accel,brake,handbrake:false};
}

/** One outgoing connection from the node a car is approaching. */
export interface NextCandidate<T> {
 value:T;node:V2;
 /** The next node is the one the car came from. */
 uTurn:boolean;
 deadEnd:boolean;switchedOff:boolean;
 /** Node flags 0x80 (water) and 0x400 (don't wander), and the behaviour type (bits 20 to 23). */
 water?:boolean;dontWander?:boolean;behaviour?:number;
 /** The host supplies the vacancy and approach checks for a parking connection. */
 parking?:{available:boolean;approachSide:boolean};
 /** Lanes in the direction of travel along the connection, and against it. */
 lanes:number;oppositeLanes:number;
}
/** The junction node's own flags, which IsThisAnAppropriateNode judges a candidate against. */
export interface JunctionFlags {deadEnd:boolean;switchedOff:boolean;water?:boolean;dontWander?:boolean}
/** What PickNextNodeRandomly knows of the vehicle: ThisVehicleShouldTryNotToTurn, STATUS_SIMPLE, the Vortex (which may
 * cross between land and water), a mission car cruising (MISSION_CRUISE, m_nCreatedBy 2), and its collision box's
 * maxima (bbox.max). */
export interface PickingVehicle {tryNotToTurn?:boolean;onRails?:boolean;vortex?:boolean;missionCruiser?:boolean;boundsMax?:{x:number;y:number;z:number}}
/** ThisVehicleShouldTryNotToTurn (inlined in the iOS PickNextNodeRandomly): the linerunner, dumper, bus, coach,
 * packer, flatbed, tanker, roadtrain and cement truck go straight on. */
export const TRY_NOT_TO_TURN_MODELS:ReadonlySet<number>=new Set([403,406,431,437,443,455,514,515,524]);
/** PC 1.0 reseeds the Windows CRT at each route decision when the vehicle's halfword seed is nonzero. */
export function forcedCarRouteRandom(seed:number|undefined){
 if(!seed)return;
 const random=new WindowsCrtRandom(seed);
 return ()=>random.next();
}
/** PC CGeneral::GetRandomTrueFalse compares rand() with RAND_MAX / 2. */
export const carRouteTurnRight=(sample:number)=>sample<0x3fff;
/** CCarCtrl::IsThisAnAppropriateNode as the iOS executable has it (0x100197a14), for a candidate off the junction:
 * not the way back; no switch between land and water (but for the Vortex); node behaviour types 5 and 10 only for
 * vehicles 2 or more tall, 8 and 9 only for ones at most 1.5 tall, 2 wide and 4 long, and neither against a one-way
 * road; no don't-wander node for a mission car cruising, a dead end or a switched-off node from a junction that is
 * not one; and not against a one-way road. Parking spots have their own availability and approach checks. */
export function isThisAnAppropriateNode(c:NextCandidate<unknown>,junction:JunctionFlags,vehicle:PickingVehicle={}){
 const againstOneWay=c.lanes===0,size=vehicle.boundsMax;
 if(c.uTurn)return false;
 if(!!c.water!==!!junction.water&&!vehicle.vortex)return false;
 switch(c.behaviour){
  case 5:case 10:if(againstOneWay||!(size&&size.z>=2))return false;break;
  case 8:case 9:if(againstOneWay||!size||size.z>1.5||size.x>2||size.y>4)return false;break;
  case 1:case 2:return !vehicle.missionCruiser&&c.parking?.available===true&&(againstOneWay||c.parking.approachSide);
 }
 if(vehicle.missionCruiser&&c.dontWander&&!junction.dontWander)return false;
 if(c.deadEnd&&!junction.deadEnd)return false;
 return !(c.switchedOff&&!junction.switchedOff||againstOneWay);
}
/** CCarCtrl::PickNextNodeRandomly (PC 0x42DE80): one draw for where to start among all authored links and one for
 * which way to walk them, skipping unavailable slots without changing the order or the modulus:
 * - first the turns the lane allows (only straight on for ThisVehicleShouldTryNotToTurn; no turn sharper than 107.5
 *   degrees for a car on rails), never one-way onto one-way, and IsThisAnAppropriateNode;
 * - then any link with lanes the car's way that is not the way back, onto a switched-off road only from one;
 * - then any link with lanes the car's way that is not the way back;
 * - else the U-turn.
 * `random` is rand() % count (the direction is rand()'s bit 4). Vice City's drew 14 times a pass, with repeats. */
export function pickNextNodeRandomly<T>(o:{previous:V2;current:V2;candidates:readonly (NextCandidate<T>|undefined)[];
 lanesOnCurrent:number;onOneWayRoad:boolean;nextLane:number;junction:JunctionFlags;previousSwitchedOff:boolean;vehicle?:PickingVehicle;random:(count:number)=>number;seededRandom?:()=>number}):{choice:NextCandidate<T>|undefined;uTurn:boolean}{
 const {candidates}=o,n=candidates.length;if(!n)return {choice:undefined,uTurn:true};
 let allowed=0;
 if(o.nextLane===0)allowed|=PATH_DIRECTION.LEFT;
 if(o.nextLane===o.lanesOnCurrent-1)allowed|=PATH_DIRECTION.RIGHT;
 if(o.lanesOnCurrent<3||allowed===0)allowed|=PATH_DIRECTION.STRAIGHT;
 if(o.vehicle?.tryNotToTurn)allowed=PATH_DIRECTION.STRAIGHT;
 const seeded=o.seededRandom,start=seeded?seeded()%n:o.random(n),onwards=seeded?(seeded()&16)!==0:o.random(2)===1;
 const at=(k:number)=>candidates[onwards?(start+k)%n:(start+n-k)%n];
 const turn={sharp:false};
 for(let k=0;k<n;k++){
  const c=at(k);if(!c)continue;
  const direction=findPathDirection(o.previous,o.current,c.node,turn);
  if(o.vehicle?.onRails&&turn.sharp)continue;
  if((c.oppositeLanes>0||!o.onOneWayRoad)&&(direction&allowed)&&isThisAnAppropriateNode(c,o.junction,o.vehicle))return {choice:c,uTurn:false};
 }
 for(let k=0;k<n;k++){const c=at(k);if(c&&!c.uTurn&&c.lanes>0&&c.parking?.available!==false&&(!c.switchedOff||o.previousSwitchedOff))return {choice:c,uTurn:false};}
 for(let k=0;k<n;k++){const c=at(k);if(c&&!c.uTurn&&c.lanes>0&&c.parking?.available!==false)return {choice:c,uTurn:false};}
 return {choice:candidates.find(c=>c?.uTurn),uTurn:true};
}
/** CAutoPilot's lane-change countdown (field_50), 2 to 9 as the car is made. */
export const initialLaneChangeCountdown=(rand:()=>number)=>(rand()&7)+2;
/** PickNextNodeRandomly takes one off the countdown on a segment over 16 units.
 * At zero it restarts at 4 to 7 and moves a lane outwards on a low CRT draw. */
export function laneChangeCountdown(countdown:number,segmentLength:number,rand:()=>number){
 if(!(segmentLength*segmentLength>256))return {countdown,change:false,right:false};
 countdown=(countdown-1)&255;
 if(countdown!==0)return {countdown,change:false,right:false};
 countdown=(rand()&3)|4;
 return {countdown,change:true,right:carRouteTurnRight(rand())};
}
/** PickNextNodeRandomly's lane on the next link: a lane over when the countdown says so (to the right when `right`),
 * clamped to the lanes in the direction of travel (0 when there are none). `slowLane` is CAutoPilot::bStayInSlowLane
 * (SET_CAR_STAY_IN_SLOW_LANE): the outermost lane. */
export function nextLaneOnLink(lane:number,lanesOnNext:number,change:boolean,right:boolean,slowLane=false,fastLane=false){
 // CAutoPilot's bStayInFastLane (SET_CAR_STAY_IN_FAST_LANE) forces lane 0 ahead of bStayInSlowLane's outermost lane.
 if(fastLane)return 0;
 if(slowLane)return Math.max(lanesOnNext-1,0);
 return Math.max(Math.min(change?lane+(right?1:-1):lane,lanesOnNext-1),0);
}

type V3={x:number;y:number;z:number};
/** A vehicle as the moving-rect tests see it: position and its collision box's front (max.y), back (−min.y) and
 * half-width (max.x). */
export interface MovingRect {position:V2;front:number;back:number;halfWidth:number}
/** The iOS executable's first moving-rect test (0x100194f4c): the fraction of `projection` (A's motion relative to B
 * over 60 frames) at which one of A's four corners crosses B's front bumper, between its two ends, from in front of
 * it; 1 when none does. A corner already inside B, or meeting its side or back, does not count. */
export function testFrontBumperCrossing(a:MovingRect,b:MovingRect,projection:V2,forwardB:V2,forwardA:V2){
 const rb={x:forwardB.y,y:-forwardB.x},ra={x:forwardA.y,y:-forwardA.x};
 const p1={x:b.position.x+forwardB.x*b.front+rb.x*b.halfWidth,y:b.position.y+forwardB.y*b.front+rb.y*b.halfWidth};
 const p2={x:b.position.x+forwardB.x*b.front-rb.x*b.halfWidth,y:b.position.y+forwardB.y*b.front-rb.y*b.halfWidth};
 let r=1;
 for(const [along,side] of [[a.front,1],[a.front,-1],[-a.back,1],[-a.back,-1]]){
  const c={x:a.position.x+forwardA.x*along+ra.x*a.halfWidth*side,y:a.position.y+forwardA.y*along+ra.y*a.halfWidth*side};
  const d0=(c.x-p1.x)*forwardB.x+(c.y-p1.y)*forwardB.y;if(!(d0>0))continue;
  const d1=(c.x+projection.x-p1.x)*forwardB.x+(c.y+projection.y-p1.y)*forwardB.y;if(!(d1<0))continue;
  const s1=(p1.x-c.x)*projection.y-(p1.y-c.y)*projection.x,s2=(p2.x-c.x)*projection.y-(p2.y-c.y)*projection.x;
  if(!(s1*s2<0))continue;
  const t=d0/(d0-d1);r=r<t?r:t;
 }
 return r;
}
/** The second (0x100195134): Vice City's TestCollisionBetween2MovingRects slab test for A's two front corners alone,
 * without VC's front-left slip: the fraction of `projection` (A's motion relative to B) at which one enters B's box,
 * or 1. */
export function testFrontCornersEnterRect(a:MovingRect,b:MovingRect,projection:V2,forwardB:V2,forwardA:V2){
 const to={x:a.position.x-b.position.x,y:a.position.y-b.position.y},width=b.halfWidth,front=b.front,back=-b.back;
 const lateral=forwardB.y*projection.x-forwardB.x*projection.y,longitudinal=forwardB.x*projection.x+forwardB.y*projection.y;
 const fullWidth=2*width/lateral,fullLength=(front-back)/longitudinal;
 // Where along the move the corner is inside the slab [far, near] on one axis: its entry (base) and exit (whole).
 const axis=(d:number,moving:number,near:number,far:number,full:number):[number,number]=>{
  if(d>near){if(moving>=0)return [1,1];const t=-(d-near)/moving;return t>=1?[1,1]:[t,Math.min(1,t-full)];}
  if(d<far){if(moving<=0)return [1,1];const t=-(d-far)/moving;return t>=1?[1,1]:[t,Math.min(1,t+full)];}
  return moving>0?[0,(near-d)/moving]:moving<0?[0,(far-d)/moving]:[0,1];
 };
 const ra={x:forwardA.y,y:-forwardA.x};let r=1;
 for(const side of [1,-1]){
  const c={x:to.x+forwardA.x*a.front+ra.x*a.halfWidth*side,y:to.y+forwardA.y*a.front+ra.y*a.halfWidth*side};
  const [bw,ww]=axis(c.x*forwardB.y-c.y*forwardB.x,lateral,width,-width,fullWidth);
  const [bl,wl]=axis(c.x*forwardB.x+c.y*forwardB.y,longitudinal,front,back,fullLength);
  const base=Math.max(bw,bl);
  if(base<wl&&base<ww)r=Math.min(r,base);
 }
 return r;
}
/** CCarCtrl::SlowCarDownForOtherCar as the iOS executable has it (0x100194b98): `speed` (the lowest so far) lowered
 * for another vehicle not behind the car, `curSpeed` being cruise × m_SpeedMult. The two tests above give the
 * proximity, a fraction of the 60 frames ahead; projected contact within 1 unit of travel stops the car, within 3 it
 * crawls at 1, and further it may go Vice City's max(0, proximity − 0.2) / 1.3 of curSpeed (so 0.615 of it with no
 * contact projected at all). Any vehicle ahead raises bHonkAtCar. Returns the new speed and the proximity the
 * standoff reads, or undefined for a vehicle behind. */
export function slowCarDownForOtherCar(car:MovingRect&{forward:V2},other:MovingRect&{forward:V2;moveSpeed:V2},speed:number,curSpeed:number){
 const fa=normal(car.forward);
 if(dot({x:other.position.x-car.position.x,y:other.position.y-car.position.y},fa)<0)return undefined;
 const fb=normal(other.forward);
 const projection={x:GAME_SPEED_TO_CARAI_SPEED*other.moveSpeed.x-fa.x*curSpeed,y:GAME_SPEED_TO_CARAI_SPEED*other.moveSpeed.y-fa.y*curSpeed};
 const p1=testFrontBumperCrossing(other,car,projection,fa,fb),p2=testFrontCornersEnterRect(car,other,{x:-projection.x,y:-projection.y},fb,fa);
 let proximity=p1<p2?p1:p2;
 if(proximity>=0&&proximity<1.5){
  if(proximity<1/curSpeed)speed=0;
  else if(proximity<3/curSpeed)speed=Math.min(speed,1);
  else{proximity=Math.max((proximity-.2)*.7692308,0);speed=Math.min(speed,proximity*curSpeed);}
 }
 return {speed,proximity};
}
function normal(v:V2){const l=Math.hypot(v.x,v.y);return l>0?{x:v.x/l,y:v.y/l}:{x:1,y:v.y};}
/** A vehicle as CCarCtrl's danger scans read it, in native coordinates: its position, its matrix's forward, the
 * collision model's bound centre in the world (CEntity::GetBoundCentre), its box and its move speed per frame. */
export interface DangerView extends MovingRect {position:V3;forward:V3;centre:V3;moveSpeed:V2;partOfConvoy?:boolean}
export type TrafficDangerView=DangerView&{vehicle:object};
export interface RoadBarrier{position:V3;centre:V3;radius:number}
export interface RoadTrafficHazards{peds:readonly V3[];barriers:readonly RoadBarrier[]}
const ROAD_BARRIER_MODELS=new Set(['dyn_roadbarrier_6','la_fuckcar1','la_fuckcar2']);
export const isRoadBarrierModel=(model:string)=>ROAD_BARRIER_MODELS.has(model.toLowerCase());
/** FindMaximumSpeedForThisCarInTraffic's scan: half the side of the box centred on the car. */
export const DISTANCE_TO_SCAN_FOR_DANGER=14;
/** SlowCarDownForCarsSectorList's filter (iOS 0x100194058): the other vehicle's bound centre strictly inside the
 * ±14 box round the car, under 10 above or below it, and under 3 off the car's own slope (its unnormalised forward). */
export function inCarDangerZone(car:{position:V3;forward:V3},centre:V3){
 const dx=centre.x-car.position.x,dy=centre.y-car.position.y;
 if(!(Math.abs(dx)<DISTANCE_TO_SCAN_FOR_DANGER&&Math.abs(dy)<DISTANCE_TO_SCAN_FOR_DANGER&&Math.abs(centre.z-car.position.z)<10))return false;
 return Math.abs(centre.z-(car.position.z+(dx*car.forward.x+dy*car.forward.y)*car.forward.z))<3;
}
/** SlowCarDownForObjectsSectorList uses the COL centre for the scan and the object's origin for braking. */
export function slowCarDownForBarriers(car:{position:V3;forward:V3;right:V3;halfWidth:number},barriers:Iterable<RoadBarrier>,speed:number,cruise:number){
 for(const {position,centre,radius} of barriers){
  if(!inCarDangerZone(car,centre))continue;
  const d={x:position.x-car.position.x,y:position.y-car.position.y,z:position.z-car.position.z};
  const f=car.forward,r=car.right,along=d.x*f.x+d.y*f.y+d.z*f.z;
  if(!(along>0&&along<20)||!(Math.abs(d.x*r.x+d.y*r.y+d.z*r.z)<radius+car.halfWidth))continue;
  if(along<7)return 0;
  speed=Math.min(speed,(1-(along-7)*Math.fround(1/13))*cruise);
 }
 return speed;
}
/** SlowCarDownForCarsSectorList over `others`: the lowest speed they allow, starting from `speed`, and whether any
 * raised bHonkAtCar. `standoff` sees each vehicle ahead with its proximity and the speed so far, and may change it. */
export function slowCarDownForCars<T extends DangerView>(car:DangerView,others:Iterable<T>,speed:number,curSpeed:number,standoff?:(other:T,proximity:number,speed:number)=>number){
 let honk=false;
 const rect={position:car.position,front:car.front,back:car.back,halfWidth:car.halfWidth,forward:car.forward};
 const convoy=car.partOfConvoy;
 for(const other of others){
  // The native sector scan skips a pair of convoy cars before checking projected contact.
  if(other===car||convoy&&other.partOfConvoy||!inCarDangerZone(car,other.centre))continue;
  const r=slowCarDownForOtherCar(rect,other,speed,curSpeed);if(!r)continue;
  honk=true;speed=standoff?standoff(other,r.proximity,r.speed):r.speed;
 }
 return {speed,honk};
}
/** FindMaximumSpeedForThisCarInTraffic averages the cap with cruise × m_SpeedMult for styles other than 0 and 4. */
export const blendTrafficSpeedLimit=(speed:number,curSpeed:number)=>Math.fround(Math.fround(speed+curSpeed)*.5);
/** The 15-second standoff at the end of SlowCarDownForOtherCar: two cars facing each other (their forwards' dot under
 * −0.5) with a proximity under 0.5, neither having moved for 15 s. The car this is asked of keeps at least 0.2 of
 * curSpeed and turns to DRIVINGSTYLE_AVOID_CARS. */
export function standoffApplies(proximity:number,o:{now:number;stillSince:number;otherStillSince:number;forward:V3;otherForward:V3}){
 return proximity>=0&&proximity<.5&&((o.now-o.stillSince)>>>0)>=15001&&((o.now-o.otherStillSince)>>>0)>=15001&&o.forward.x*o.otherForward.x+o.forward.y*o.otherForward.y<-.5;
}
/** SlowCarDownForOtherCar (iOS 0x100194de8) compares the two autopilot clocks and lets one vehicle proceed.
 * First-seen order represents the original's vehicle pointer comparison, shared by all road drivers. */
export class RoadTrafficStandoff{
 private readonly vehicles=new WeakMap<object,{order:number;stillSince:number}>();
 private nextOrder=0;
 observe(vehicle:object,moveSpeed:V2,now:number,autopilotClock?:number){
  let clock=this.vehicles.get(vehicle);
  if(!clock){clock={order:this.nextOrder++,stillSince:now};this.vehicles.set(vehicle,clock);}
  if(moveSpeed.x**2+moveSpeed.y**2>=.002500000176951289)clock.stillSince=now;
  else if(autopilotClock!==undefined)clock.stillSince=autopilotClock;
 }
 canProceed(own:TrafficDangerView,other:TrafficDangerView,proximity:number,now:number){
  const a=this.vehicles.get(own.vehicle),b=this.vehicles.get(other.vehicle);
  return !!a&&!!b&&a.order<b.order&&standoffApplies(proximity,{
   now,stillSince:a.stillSince,otherStillSince:b.stillSince,forward:own.forward,otherForward:other.forward,
  });
 }
}
/** The vehicle half of CCarCtrl::SlowCarDownForPedsSectorList (PC 0x425440; iOS 0x1001941b8):
 * a ped inside the scan box, under 6 above or below the car and under 3 off its slope, ahead of its
 * nose, due to be reached within 4 s, within 13 of the nose and within the car's width plus 0.5 to the side keeps the
 * car to max(1, max(0, distance − 1) / 13 × curSpeed) and raises bHonkAtPed; within 4 the car waits (TEMPACT_WAIT),
 * within 2.5 it brakes (TEMPACT_BRAKE), each for 4 s, the last ped setting it. A car stopped dead never reaches the
 * test. The player is passed over by the car he fell off getting into (`ignored`). A bike's width grows by 1.6 for each
 * ped due within 4 s, compounding over the list (the executable stores it back). */
export function slowCarDownForPeds(car:{position:V3;forward:V3;right:V3;moveSpeed:V3;front:number;halfWidth:number;bike?:boolean},peds:Iterable<V3&{ignored?:boolean}>,speed:number,curSpeed:number){
 const p=car.position,f=car.forward,reach=(f.x*car.moveSpeed.x+f.y*car.moveSpeed.y+f.z*car.moveSpeed.z)*50*4;
 let width=car.halfWidth,honk=false,action:'wait'|'brake'|undefined;
 for(const ped of peds){
  const d={x:ped.x-p.x,y:ped.y-p.y,z:ped.z-p.z};
  if(!(Math.abs(d.x)<DISTANCE_TO_SCAN_FOR_DANGER&&Math.abs(d.y)<DISTANCE_TO_SCAN_FOR_DANGER&&Math.abs(d.z)<6))continue;
  if(!(Math.abs(ped.z-(p.z+(d.x*f.x+d.y*f.y)*f.z))<3))continue;
  const along=d.x*f.x+d.y*f.y+d.z*f.z;
  if(!(along>car.front)||ped.ignored)continue;
  const distance=along-car.front;if(!(distance<reach))continue;
  const side=Math.abs(d.x*car.right.x+d.y*car.right.y+d.z*car.right.z);
  if(car.bike)width*=1.6;
  if(distance<13&&side<=width+.5){
   speed=Math.min(speed,Math.max(Math.max(distance-1,0)/13*curSpeed,1));honk=true;
   if(distance<4)action='wait';
   if(distance<2.5)action='brake';
  }
 }
 return {speed,honk,action};
}

/** CAutoPilot temporary actions a cruising car can be given. */
export type CarRecoveryAction='reverse'|'reverseLeft'|'reverseRight';
export type TempAction='handbrakeTurnLeft'|'handbrakeTurnRight'|'boost'|'reverseStraight'|'headOn'|'wait'|'brake'|'swerveStop'|CarRecoveryAction|'handbrakeStraight';
/** CCarAI::MakeWayForCarWithSiren (0x41D660, reversed) for one random car against one car sounding its siren:
 * a car more than 0.8 inside the siren's line of travel that faces along it (or nearly straight against it)
 * swerves and stops for 2.5 s (TEMPACT_SWIRVELEFT_STOP; the right-hand variant, taken by cars facing the siren,
 * becomes TEMPACT_WAIT); cars heading towards the siren otherwise wait 2 s, or 4 s when in its line. Only cars
 * moving faster than √0.05 units per frame within 45 × the siren's speed + 40 units, and 5 units vertically,
 * react. Returns the action and its length in milliseconds, or undefined. */
export function makeWayForCarWithSiren(car:{position:{x:number;y:number;z:number};moveSpeed:V2;forward:V2;current?:TempAction},siren:{position:{x:number;y:number;z:number};moveSpeed:V2}):{action:TempAction;ms:number}|undefined{
 const sirenSpeed=Math.hypot(siren.moveSpeed.x,siren.moveSpeed.y),sirenDir=sirenSpeed>0?{x:siren.moveSpeed.x/sirenSpeed,y:siren.moveSpeed.y/sirenSpeed}:{x:1,y:0};
 const to={x:car.position.x-siren.position.x,y:car.position.y-siren.position.y},dz=car.position.z-siren.position.z;
 if(Math.abs(dz)>=5)return undefined;
 const distance=Math.hypot(to.x,to.y);
 if(distance>=sirenSpeed*45+40||car.moveSpeed.x**2+car.moveSpeed.y**2<=.05)return undefined;
 const towardsSiren=dot(to,car.moveSpeed)<0;
 if(dot(sirenDir,{x:to.x/distance,y:to.y/distance})<=.8)return towardsSiren&&car.current!=='wait'&&car.current!=='brake'?{action:'wait',ms:2000}:undefined;
 const sameDirection=dot(sirenDir,car.forward);
 if(sameDirection>.7||sameDirection< -.9){
  if(car.current==='swerveStop')return undefined;
  // Ahead in the siren's line the dot is always positive, so the pick is SWIRVELEFT_STOP, flipped for a car facing
  // the siren, and the flipped SWIRVERIGHT_STOP becomes a wait.
  return {action:sameDirection<0?'wait':'swerveStop',ms:2500};
 }
 return towardsSiren&&car.current!=='swerveStop'?{action:'wait',ms:4000}:undefined;
}
/** TEMPACT_SWIRVELEFT and _RIGHT and their _STOP variants as the iOS SteerAICarWithPhysics has them (0x100198610): a
 * steer of 0.25 (negative to the left, towards the kerb), turned the other way over the last 1250 ms, no gas and a
 * touch of brake (0.001). As they run out the _STOP variants wait 4 s (SWIRVE_STOP_WAIT_MS). Vice City's swerve had
 * steered 0.15, straightened over the last second and braked at 0.5. */
export function swirvePedals(right:boolean,remainingMs:number):Pedals{
 const steer=right?.25:-.25;
 return {swerve:remainingMs<1250?-steer:steer,accel:0,brake:.001,handbrake:false};
}
export const SWIRVE_STOP_WAIT_MS=4000;
/** CCarCtrl::SteerAICarWithPhysics for a temporary action. TEMPACT_WAIT holds the brake at 0.2, TEMPACT_BRAKE at 1;
 * `swerveStop` is TEMPACT_SWIRVELEFT_STOP. */
export function tempActionPedals(action:TempAction,remainingMs:number,o:{follow?:Pedals;forwardSpeed?:number;moveSpeed?:V3;angle?:number;dt?:number}={}):Pedals{
 if(action==='boost')return {swerve:o.angle??0,accel:1,brake:0,handbrake:false};
 if(action==='handbrakeTurnLeft'||action==='handbrakeTurnRight')return {swerve:action==='handbrakeTurnLeft'?1:-1,accel:0,brake:0,handbrake:true};
 if(action==='headOn')return headOnCollisionPedals(o.angle??0,o.dt??0,remainingMs<0);
 if(action==='wait')return {swerve:0,accel:0,brake:.2,handbrake:false};
 if(action==='brake')return {swerve:0,accel:0,brake:1,handbrake:false};
 // TEMPACT_HANDBRAKESTRAIGHT: wheel straight, no pedals, the handbrake on.
 if(action==='handbrakeStraight')return {swerve:0,accel:0,brake:0,handbrake:true};
 // PC carctrl.cpp:5193–5214, iOS 0x100198a24–0x100198ad4. A reversing turn
 // applies gas immediately. The wheel limit uses total speed, even in a slide.
 if(action==='reverseLeft'||action==='reverseRight'){
  const f=Math.fround,v=o.moveSpeed;
  const speed=v?physicsMoveMagnitude(f(v.x),f(v.y),f(v.z)):Math.abs(f(o.forwardSpeed??0));
  const limit=physicsSteerLimit(speed);
  return {swerve:action==='reverseLeft'?limit:-limit,accel:-.75,brake:0,handbrake:false};
 }
 // Only ordinary reverse mirrors mission steering. The straight action
 // accepts a larger forward speed before braking (iOS 0x10019887c, 0x100198bb4).
 if(action==='reverse'||action==='reverseStraight'){
  const straight=action==='reverseStraight',swerve=straight?0:-(o.follow?.swerve??0);
  const rolling=Math.fround(o.forwardSpeed??0)>Math.fround(straight?.1:.04);
  return {swerve,accel:rolling?0:-.5,brake:rolling?.5:0,handbrake:false};
 }
 return swirvePedals(false,remainingMs);
}
/** SteerAICarWithPhysics action 19, iOS 0x100198b08–0x100198b78 and 0x100198c88–0x100198cc8.
 * Continue turning in the direction of the current wheel angle (zero takes the
 * negative branch). Apply the brake only on the step that clears the action. */
function headOnCollisionPedals(angle:number,dt:number,expired:boolean):Pedals{
 const previous=Math.fround(angle),delta=.05*Math.fround(dt*50);
 const swerve=Math.fround(previous>0?Math.min(.5,previous+delta):Math.max(-.5,previous-delta));
 return {swerve,accel:0,brake:expired?1:0,handbrake:false};
}
export interface CarAIJamState{
 timeToStartMission:number;timeSwitchedToRealPhysics:number;lastRecovery:number;recoveryMode:number;
}
export const newCarAIJamState=(now:number):CarAIJamState=>({timeToStartMission:now,timeSwitchedToRealPhysics:now,lastRecovery:0,recoveryMode:0});
export interface CarAIJamAction{action:CarRecoveryAction;ms:number;horn:boolean;avoidCars:boolean}
const JAM_PROGRESS_SQ=Math.fround(Math.fround(.05)**2),JAM_STOPPED_SQ=Math.fround(Math.fround(.012)**2);
const JAM_ACTIONS:readonly CarRecoveryAction[]=['reverse','reverse','reverseLeft','reverseRight'];
const JAM_DURATIONS=[1500,4000,2500,2500] as const;
/** CCarAI::UpdateCarAI (iOS 0x10018a4f4, 0x10018b06c). The clocks belong to the autopilot across orders.
 * The short reverse requires recent contact. The 30-second cruise rule can replace that action on the same frame. */
export function carAIJam(state:CarAIJamState,o:{now:number;previousNow:number;moveSpeed:V2;collisionAgeMs:number;
 seed:number;style:number;createdBy:1|2|3|4;shortRecoveryAllowed:boolean;cruising:boolean;tempAction:boolean;bridgeStop?:boolean}):CarAIJamAction|undefined{
 const f=Math.fround,now=o.now>>>0,x=f(o.moveSpeed.x),y=f(o.moveSpeed.y),speedSq=f(f(x*x)+f(y*y));
 if(speedSq>JAM_PROGRESS_SQ)state.timeToStartMission=state.timeSwitchedToRealPhysics=now;
 let action:CarAIJamAction|undefined;
 if(o.shortRecoveryAllowed&&!o.tempAction){
  if(o.collisionAgeMs>=501)state.timeToStartMission=now;
  const interval=(o.style===0||o.style===4)?20000+500*(o.seed&15):1000;
  if(speedSq<JAM_STOPPED_SQ&&((now-state.timeToStartMission)|0)>interval){
   const mode=now<((state.lastRecovery+10000)>>>0)?(state.recoveryMode+1)&3:0;
   state.recoveryMode=mode;state.lastRecovery=state.timeToStartMission=now;
   const quick=o.cruising&&o.createdBy!==2;
   action={action:quick?'reverse':JAM_ACTIONS[mode],ms:quick?700:JAM_DURATIONS[mode],horn:true,
    avoidCars:o.createdBy===1&&(o.style===0||o.style===1||o.style===4||o.style===6)};
  }
 }
 if(o.cruising&&(o.seed&7)===0&&!o.bridgeStop&&((now-state.timeSwitchedToRealPhysics)>>>0)>30000&&
   ((o.previousNow-state.timeSwitchedToRealPhysics)>>>0)<=30000){
  state.timeToStartMission=(now+2000)>>>0;
  state.timeSwitchedToRealPhysics=now;
  action={action:'reverse',ms:400,horn:action?.horn??false,avoidCars:true};
 }
 return action;
}

export const MIN_ANGLE_TO_APPLY_HANDBRAKE=.7,MIN_SPEED_TO_APPLY_HANDBRAKE=.3;
/** CCarCtrl::SteerAICarWithPhysicsHeadingForTarget (iOS 0x100199fe4): steer towards the target within
 * FindMaxSteerAngle, pulling the handbrake for a sharp turn above 0.3 units per frame, and drive at the cruise speed
 * lowered by the unmodified heading error. Speeds as in steerFollowPath; `moveSpeed` is 3-D, per frame. */
export function steerHeadingForTarget(car:{position:V2;forward:V2;forward3?:V3;moveSpeed:V3;bicycle?:boolean},target:V2,cruiseSpeed:number,weave?:SteeringHeading):Pedals{
 const f=Math.fround,forward=car.forward3??car.forward;
 const angleForward=nativePlanarHeading(forward.x,forward.y);
 const angleToTarget=nativeAtanOfXY(f(f(target.x)-f(car.position.x)),f(f(target.y)-f(car.position.y)));
 const steer=nativeRadianDelta(weave?.(angleToTarget,angleForward)??angleToTarget,angleForward);
 const move=physicsMoveMagnitude(f(car.moveSpeed.x),f(car.moveSpeed.y),f(car.moveSpeed.z));
 const handbrake=move>f(MIN_SPEED_TO_APPLY_HANDBRAKE)&&Math.abs(steer)>f(MIN_ANGLE_TO_APPLY_HANDBRAKE);
 const maxAngle=physicsSteerLimit(move),swerve=Math.min(maxAngle,Math.max(-maxAngle,steer));
 const speed=f(cruiseSpeed*cruiseHeadingMultiplier(angleToTarget,angleForward));
 return targetPedals(move,speed,swerve,handbrake,car.bicycle);
}
/** Heading and escort orders share the speed correction once each has
 * computed its own target. Road cruise has a separate braking curve. */
function targetPedals(move:number,desired:number,swerve:number,handbrake:boolean,bicycle=false):Pedals{
 const f=Math.fround;
 const current=f(move*GAME_SPEED_TO_CARAI_SPEED),difference=f(desired-current);
 if(difference<=0)return {swerve,accel:0,brake:Math.min(.5,f(difference/-20)),handbrake};
 const pedals:Pedals={swerve,accel:current<25?Math.min(1,f(difference/10)):1,brake:0,handbrake};
 if(bicycle&&difference>3)pedals.bmxPedalBurst=10;
 return pedals;
}
/** CCarCtrl::SteerAICarTowardsPointInEscort (iOS 0x10019cdc0). Control pedals against the moving station in CarAI speed units. */
export function steerInEscort(car:FollowPathCar,station:V2,leaderForward:V2,leaderMoveSpeed:V3,weave?:SteeringHeading):Pedals{
 const f=Math.fround,x=f(car.position.x),y=f(car.position.y),sx=f(station.x),sy=f(station.y);
 const dx=f(sx-x),dy=f(sy-y),distance=physicsPlanarLength(dx,dy);
 const fx=f(car.forward3.x),fy=f(car.forward3.y),length=physicsPlanarLength(fx,fy);
 const nx=length===0?1:f(fx/length),ny=length===0?0:f(fy/length);
 const ahead=f(f(dx*nx)+f(dy*ny));
 if(ahead<=.5&&distance<15)return {swerve:0,accel:0,brake:ahead< -3?1:f(.1),handbrake:false};

 // Project the station before subtracting the car's position. The order
 // matters on city streets where a float has less than millimetre precision.
 const angleForward=nativeAtanOfXY(nx,ny);
 const angleToTarget=nativeAtanOfXY(f(f(sx+f(3*f(leaderForward.x)))-x),f(f(sy+f(3*f(leaderForward.y)))-y));
 const move=physicsMoveMagnitude(f(car.moveSpeed.x),f(car.moveSpeed.y),f(car.moveSpeed.z)),maxSteer=physicsSteerLimit(move);
 const heading=nativeRadianDelta(weave?.(angleToTarget,angleForward)??angleToTarget,angleForward);
 const swerve=Math.max(-maxSteer,Math.min(maxSteer,heading));
 let desired=8;
 if(ahead>.5){
  const leader=f(physicsMoveMagnitude(f(leaderMoveSpeed.x),f(leaderMoveSpeed.y),f(leaderMoveSpeed.z))*GAME_SPEED_TO_CARAI_SPEED);
  const gain=Math.min(f(f(ahead-.5)-f(.1)),4);
  desired=distance>=15?300:Math.max(f(distance*3.5),f(leader+gain));
  desired=Math.min(desired,f(leader+10));
 }
 return targetPedals(move,desired,swerve,false);
}
/** MISSION_APPROACHPLAYER_CLOSE (PC carctrl.cpp:5510–5548). No target means
 * full service brake. The original front test uses the X delta twice. */
export function approachPlayerTarget(position:V3,player:V3,vehicle?:{forward:V2;right:V3}):V3|undefined{
 const f=Math.fround;
 if(physicsDistance(position,player)<10)return;
 if(!vehicle)return player;
 const dx=f(f(position.x)-f(player.x)),{forward,right}=vehicle;
 if(f(f(dx*f(forward.x))+f(dx*f(forward.y)))<=0)return player;
 const side=(offset:number)=>({
  x:f(f(player.x)+offset*f(right.x)),y:f(f(player.y)+offset*f(right.y)),z:f(f(player.z)+offset*f(right.z)),
 });
 const first=side(4),second=side(-4);
 return physicsDistance(position,first)<physicsDistance(position,second)?first:second;
}
function planarProjection(v:V2,axis:V2){
 const f=Math.fround;
 return f(f(f(v.x)*f(axis.x))+f(f(v.y)*f(axis.y)));
}
/** PC carai.cpp:1122–1134, iOS 0x1001890c0. The delta points from the blocker to the player. */
export function blockerShouldPursue(position:V2,player:V2,speed:V2){
 const f=Math.fround,x=f(f(player.x)-f(position.x)),y=f(f(player.y)-f(position.y));
 const length=Math.max(f(.001),physicsPlanarLength(x,y));
 return planarProjection(speed,{x:f(x/length),y:f(y/length)})>f(.05);
}
/** PC carctrl.cpp:7111–7170. Stay on the car's line and match the player's
 * projected crossing along it. The right and forward axes can tilt independently. */
export function blockCrossingPedals(car:FollowPathCar,right:V2,player:{position:V2;moveSpeed:V2;forward:V2}):Pedals{
 const f=Math.fround;
 const unit=(v:V2)=>{
  const x=f(v.x),y=f(v.y),length=physicsPlanarLength(x,y);
  return length?{x:f(x/length),y:f(y/length)}:{x:1,y:0};
 };
 const side=unit(right),front=unit(car.forward3);
 const offset={x:f(f(player.position.x)-f(car.position.x)),y:f(f(player.position.y)-f(car.position.y))};
 const bias=(speed:number,facing:number)=>f(f(speed)+f(f(.1)*f(facing)));
 const motion={x:bias(player.moveSpeed.x,player.forward.x),y:bias(player.moveSpeed.y,player.forward.y)};
 const lateral=planarProjection(motion,side)||f(.01);
 const time=f(-planarProjection(offset,side)/lateral);
 const pedals={accel:0,brake:0,swerve:0,handbrake:false};
 if(time<0)return pedals;
 const own=planarProjection(car.moveSpeed,front);
 const crossing=f(planarProjection(offset,front)+f(time*planarProjection(motion,front)));
 const demand=f(f(crossing-f(time*own))*f(.1));
 if(demand<0&&own>0){
  pedals.brake=Math.min(1,-demand);
  pedals.handbrake=pedals.brake>f(.95);
 }else pedals.accel=Math.max(-1,Math.min(1,demand))||0;
 return pedals;
}
/** PC carctrl.cpp:7001–7055. Block the predicted point, then hold until the actual target moves away.
 * Keep the intermediate velocity, world coordinates and squared distances at the game's float precision. */
export const BLOCK_TO_STOP_DISTANCE=5,STOP_TO_BLOCK_DISTANCE=10,MAX_SPEED_TO_ACCOUNT_IN_INTERCEPTING=.13;
export function blockPlayerTarget(target:V2,speed:V2):V2{
 const f=Math.fround,vx=f(speed.x),vy=f(speed.y),length=physicsPlanarLength(vx,vy),cap=f(MAX_SPEED_TO_ACCOUNT_IN_INTERCEPTING);
 const scale=length>cap?f(cap/length):1;
 return {x:f(f(target.x)+f(f(vx*scale)*GAME_SPEED_TO_CARAI_SPEED)),y:f(f(target.y)+f(f(vy*scale)*GAME_SPEED_TO_CARAI_SPEED))};
}
export function blockDistanceSquared(position:V2,target:V2){
 const f=Math.fround,dx=f(f(target.x)-f(position.x)),dy=f(f(target.y)-f(position.y));
 return f(f(dx*dx)+f(dy*dy));
}
export function blockHandbrake(stopped:boolean,position:V2,target:V2){
 const d2=blockDistanceSquared(position,target);
 return stopped?d2<=STOP_TO_BLOCK_DISTANCE**2:d2<BLOCK_TO_STOP_DISTANCE**2;
}
/** MISSION_RAMPLAYER_CLOSE's target in PC SA's SteerAICarWithPhysics_OnlyMission: a car on an odd seed that runs with the
 * player's car (forward dot above 0.5) lines up beside it, on the side seed bit 2 picks, and turns into it
 * once within 12 × relative speed + 2. Other seeds aim slightly to the side; opposing headings also lead the target. */
export function ramPlayerCloseTarget(o:{seed:number;player:V2;car:{position:V2;forward:V3;halfWidth:number;moveSpeed:V3};
 playerVehicle?:{forward:V3;right:V2;halfWidth:number;moveSpeed:V3}}):{target:V2;turn?:'left'|'right'}{
 const v=o.playerVehicle;if(!v)return {target:{...o.player}};
 const f=Math.fround,a=v.forward,b=o.car.forward;
 const alignment=f(f(f(f(a.x)*f(b.x))+f(f(a.y)*f(b.y)))+f(f(a.z)*f(b.z)));
 if(o.seed&1&&alignment>.5){
  const width=f(f(f(v.halfWidth)+f(o.car.halfWidth))-f(.2)),side=o.seed&2?width:-width;
  const target={x:f(f(o.player.x)+f(f(v.right.x)*side)),y:f(f(o.player.y)+f(f(v.right.y)*side))};
  const relative=physicsDistance(v.moveSpeed,o.car.moveSpeed);
  const distance=f(Math.sqrt(blockDistanceSquared(o.car.position,target)));
  const close=distance<f(f(12*relative)+2);
  return {target,turn:close?o.seed&2?'left':'right':undefined};
 }
 const shift=(o.seed&0xff)-128,lead=f(alignment*f(-.02));
 const coordinate=(position:number,right:number,speed:number)=>{
  const offset=f(f(f(right)*f(.00625))*shift),at=f(f(position)+offset);
  return alignment<0?f(at+f(f(speed)*lead)):at;
 };
 return {target:{x:coordinate(o.player.x,v.right.x,v.moveSpeed.x),y:coordinate(o.player.y,v.right.y,v.moveSpeed.y)}};
}
/** MISSION_RAMPLAYER_CLOSE, PC carctrl.cpp:5453–5459. The suspect's
 * horizontal speed determines whether a passenger is asked to speak. */
export function pursuitPassengerWarning(lawEnforcer:boolean|undefined,moveSpeed:V2){
 return !!lawEnforcer&&physicsPlanarLength(Math.fround(moveSpeed.x),Math.fround(moveSpeed.y))>Math.fround(.4);
}
/** TEMPACT_TURNLEFT and TURNRIGHT: full lock at full gas. */
export const turnPedals=(turn:'left'|'right'):Pedals=>({swerve:turn==='left'?1:-1,accel:1,brake:0,handbrake:false});
