import {test,expect} from 'vitest';
import {LANE_WIDTH,PATH_DIRECTION,findMaxSteerAngle,findPathDirection,findSpeedMultiplier,initialLaneChangeCountdown,isThisAnAppropriateNode,laneChangeCountdown,lanePoint,nextLaneOnLink,oneWayLaneOffset,pickNextNodeRandomly,
 isRoadBarrierModel,ramPlayerCloseTarget,shouldPickNextNode,slowCarDownForBarriers,slowCarDownForCars,slowCarDownForOtherCar,slowCarDownForPeds,standoffApplies,steerFollowPath,steerHeadingForTarget,weaveForTraffic,weaveObjectOffsets,testFrontBumperCrossing,testFrontCornersEnterRect,carAIJam,tempActionPedals,makeWayForCarWithSiren,type NextCandidate,type TravelLink,type WeaveVehicle} from '../src/vehicle/nativeCarCtrl';

// A road running north (+y) with its link at the origin.
const north=(y=0,laneOffset=.5):TravelLink=>({position:{x:0,y},forward:{x:0,y:1},laneOffset});
const car=(x:number,y:number,speed=0,heading={x:0,y:1})=>({position:{x,y},forward:heading,moveSpeed:{x:heading.x*speed,y:heading.y*speed,z:0},forward3:{x:heading.x,y:heading.y,z:0}});

test('a rammer turns in based on relative speed, and leads an opposing car by its velocity',()=>{
 const self={position:{x:1.8,y:-3},forward:{x:0,y:1,z:0},halfWidth:1,moveSpeed:{x:0,y:.3,z:0}};
 const suspect={forward:self.forward,right:{x:1,y:0},halfWidth:1,moveSpeed:self.moveSpeed};
 const input={seed:3,car:self,player:{x:0,y:0}};
 expect(ramPlayerCloseTarget({...input,playerVehicle:suspect})).toEqual({target:{x:1.8,y:0},turn:undefined});
 expect(ramPlayerCloseTarget({...input,playerVehicle:{...suspect,moveSpeed:{x:0,y:.1,z:0}}}).turn).toBe('left');
 const headOn=ramPlayerCloseTarget({...input,seed:128,playerVehicle:{...suspect,forward:{x:0,y:-1,z:0},moveSpeed:{x:0,y:-.3,z:0}}});
 expect(headOn.target).toEqual({x:0,y:-.006});
});

test('lanes sit to the right of travel: half a lane on two-way roads, spread about the line on one-way roads',()=>{
 expect(oneWayLaneOffset({sameLanes:1,oppositeLanes:1})).toBe(.5);
 // A two-way link's width (sixteenths) pushes its first lane out by the width over a 5.4 lane, read unsigned.
 expect(oneWayLaneOffset({sameLanes:1,oppositeLanes:1,width:4})).toBeCloseTo(.5+64/86.4,5);
 expect(oneWayLaneOffset({sameLanes:1,oppositeLanes:1,width:-1})).toBeCloseTo(.5+240/86.4,5);
 expect(oneWayLaneOffset({sameLanes:2,oppositeLanes:0})).toBe(-.5);
 expect(oneWayLaneOffset({sameLanes:0,oppositeLanes:3})).toBe(-1);
 expect(lanePoint(north(),0)).toEqual({x:LANE_WIDTH/2,y:0});
 expect(lanePoint(north(),1)).toEqual({x:LANE_WIDTH*1.5,y:0});
 // Travelling south, right is west.
 expect(lanePoint({position:{x:0,y:0},forward:{x:0,y:-1},laneOffset:.5},0).x).toBeCloseTo(-LANE_WIDTH/2);
});

test('FindMaxSteerAngle, FindSpeedMultiplier and FindPathDirection',()=>{
 expect([0,.3,.8].map(findMaxSteerAngle)).toEqual([.7,.6000000000000001,.2]);
 expect(findSpeedMultiplier(.3,.4,1.2,.4)).toBe(1);
 expect(findSpeedMultiplier(.8,.4,1.2,.4)).toBeCloseTo(.7);
 expect(findSpeedMultiplier(2,.4,1.2,.4)).toBe(.4);
 const prev={x:0,y:-10},cur={x:0,y:0};
 expect(findPathDirection(prev,cur,{x:0,y:10})).toBe(PATH_DIRECTION.STRAIGHT);
 expect(findPathDirection(prev,cur,{x:-10,y:0})).toBe(PATH_DIRECTION.LEFT);
 expect(findPathDirection(prev,cur,{x:10,y:0})).toBe(PATH_DIRECTION.RIGHT);
 // iOS splits at a cosine of 0.4: a 60-degree bend is straight on, a 70-degree one a turn; past 107.5 it is sharp.
 const bend=(deg:number)=>({x:-Math.sin(deg*Math.PI/180)*10,y:Math.cos(deg*Math.PI/180)*10});
 expect(findPathDirection(prev,cur,bend(60))).toBe(PATH_DIRECTION.STRAIGHT);expect(findPathDirection(prev,cur,bend(70))).toBe(PATH_DIRECTION.LEFT);
 const out={sharp:false};expect(findPathDirection(prev,cur,bend(-110),out)).toBe(PATH_DIRECTION.RIGHT);expect(out.sharp).toBe(true);
 findPathDirection(prev,cur,bend(100),out);expect(out.sharp).toBe(false);
 // A dead reverse counts as right.
 expect(findPathDirection(prev,cur,{x:0,y:-10})).toBe(PATH_DIRECTION.RIGHT);
});

test('a car picks its next node near the lane point, or once past it',()=>{
 const current=north(0),next=north(30);
 expect(shouldPickNextNode(car(2.7,-20),current,0,next,0)).toBe(false);
 expect(shouldPickNextNode(car(2.7,-4),current,0,next,0)).toBe(true);
 expect(shouldPickNextNode(car(2.7,6),current,0,next,0)).toBe(true);
 // After a U-turn the next link is the current one, turned round: the car picks again at once.
 const back={...current,forward:{x:0,y:-1}};
 expect(shouldPickNextNode(car(2.7,-20),current,0,back,0)).toBe(true);
});

test('FollowPath steers towards the lane and cruises at the cruise speed on a straight road',()=>{
 const current=north(30),next=north(60);
 // Left of its lane: steer right (negative), capped at 0.7 while slow.
 const slow=steerFollowPath(car(-3,0),current,0,next,{cruiseSpeed:12,trafficSpeed:12,stop:false});
 expect(slow.swerve).toBeLessThan(0);expect(slow.accel).toBeCloseTo(1);expect(slow.brake).toBe(0);
 // At 0.2 units per frame (12 CarAI) in its lane: no correction and no pedal.
 const cruising=steerFollowPath(car(LANE_WIDTH/2,0,.2),current,0,next,{cruiseSpeed:12,trafficSpeed:12,stop:false});
 expect(Math.abs(cruising.swerve)).toBeLessThan(1e-9);expect(cruising.accel).toBeCloseTo(0);expect(cruising.brake).toBeCloseTo(0);
 // FindMaxSteerAngle alone limits it: 0.9 − 0.5 at 0.5 units per frame (iOS has no further 0.2 cap above 0.45).
 const fast=steerFollowPath(car(-8,0,.5),current,0,next,{cruiseSpeed:30,trafficSpeed:30,stop:false});
 expect(fast.swerve).toBeCloseTo(-.4);
 // Over speed, the brake is min(0.5, −difference / 12) (iOS 0x10019a584; Vice City's −difference × 0.05).
 const over=steerFollowPath(car(LANE_WIDTH/2,0,.3),current,0,next,{cruiseSpeed:12,trafficSpeed:6,stop:false});
 expect(over.accel).toBe(0);expect(over.brake).toBeCloseTo(Math.min(.5,(.3*60-6)/12),6);
 // A red light stops the car: a target of zero brakes fully.
 const red=steerFollowPath(car(LANE_WIDTH/2,0,.2),current,0,next,{cruiseSpeed:12,trafficSpeed:12,stop:true});
 expect(red.accel).toBe(0);expect(red.brake).toBe(1);
});

test('a turn onto the next link lowers the speed near the corner',()=>{
 const current=north(20),east:TravelLink={position:{x:20,y:30},forward:{x:1,y:0},laneOffset:.5};
 const far=steerFollowPath(car(LANE_WIDTH/2,-30,.2),current,0,east,{cruiseSpeed:12,trafficSpeed:12,stop:false});
 const near=steerFollowPath(car(LANE_WIDTH/2,15,.2),current,0,east,{cruiseSpeed:12,trafficSpeed:12,stop:false});
 expect(far.brake).toBeCloseTo(0);expect(near.brake).toBeGreaterThan(0);
});

test('pedestrian weaving chooses a clear side with strict range and height limits',()=>{
 const native={position:{x:0,y:0,z:0},moveSpeed:{x:0,y:.2},halfWidth:1},north=Math.PI/2;
 const center={position:{x:0,y:5,z:0}};
 expect(weaveForTraffic(north,north,native,{peds:[center]})).toBeCloseTo(north+.32);
 expect(weaveForTraffic(north,north-.3,native,{peds:[center]})).toBeCloseTo(north-.32);
 const outside=[{position:{x:0,y:18,z:0}},{position:{x:0,y:5,z:-4}},{position:{x:0,y:.99,z:0}}];
 expect(weaveForTraffic(north,north,native,{peds:outside})).toBe(north);
 const west={position:{x:-10,y:-.1,z:0}};
 expect(weaveForTraffic(Math.PI,Math.PI,native,{peds:[west]})).toBeCloseTo(-Math.PI+Math.atan(.01)+1.6/Math.hypot(10,.1));
 expect(weaveForTraffic(north,north,native,{peds:[{position:{x:0,y:17.9,z:3.99}}]})).toBeGreaterThan(north);
});

test('objects clip around the pole base but their origin and up vector determine eligibility',()=>{
 const native={position:{x:0,y:0,z:0},moveSpeed:{x:0,y:0},halfWidth:1},north=Math.PI/2;
 const lamp={position:{x:-2.957,y:4.853,z:7.99},point:{x:0,y:5},upZ:1};
 const weave=(object:typeof lamp)=>weaveForTraffic(north,north,native,{objects:[object]});
 expect(weave(lamp)).toBeCloseTo(north+.27);
 expect(weave({...lamp,position:{...lamp.position,z:8}})).toBe(north);
 expect(weave({...lamp,position:{...lamp.position,y:12}})).toBe(north);
 expect(weave({...lamp,upZ:Math.fround(.9)})).toBe(north);
 expect(weave({...lamp,point:{x:0,y:.9}})).not.toBe(north);
 expect(weaveForTraffic(north,north,native,{peds:[{position:{x:0,y:5,z:0}}],objects:[{...lamp,point:{x:-1,y:5}}]})).toBeCloseTo(north-.32);
});

test('the object scan recognizes only the named poles or the IDE tree and palm types',()=>{
 expect(weaveObjectOffsets('TrafficLight1')).toEqual([Math.fround(2.957),Math.fround(.147)]);
 expect(weaveObjectOffsets('veg_tree',0x2000|0x80)).toEqual([0,0]);
 expect(weaveObjectOffsets('veg_palm',0x4000|0x80)).toEqual([0,0]);
 expect(weaveObjectOffsets('mtraffic1')).toBeUndefined();
 expect(weaveObjectOffsets('garage_door',0x800)).toBeUndefined();
 expect(weaveObjectOffsets('tag',0x100000|0x2000)).toBeUndefined();
});

const weaveCar=(x:number,y:number,moveSpeed={x:0,y:0},width=1):WeaveVehicle=>({
 position:{x,y,z:0},centre:{x,y},forward:{x:0,y:1},right:{x:1,y:0},moveSpeed,
 boundsMin:{x:-width,y:-2},boundsMax:{x:width,y:2},collision:true,
});
test('weaving sweeps the facing edges at relative speed in six-degree steps',()=>{
 const driver={},obstacle={},north=Math.PI/2,own=weaveCar(0,0,{x:0,y:.2});
 const steer=(other:WeaveVehicle)=>weaveForTraffic(north,north,{...own,halfWidth:1},
  {vehicles:new Map([[driver,own],[obstacle,other]])},{vehicle:driver,ignorePeds:true})-north;
 const step=Math.PI/30;
 expect(steer(weaveCar(1,10))).toBeCloseTo(2*step,6);
 expect(steer(weaveCar(-1,10))).toBeCloseTo(-2*step,6);
 expect(steer(weaveCar(1,10,{x:0,y:.2}))).toBe(0);
 expect(steer(weaveCar(-7,10,{x:.1,y:0}))).toBeCloseTo(-2*step,6);
 expect(steer(weaveCar(-7,10,{x:-.1,y:0}))).toBe(0);
 expect(steer(weaveCar(0,10,{x:0,y:0},2))).toBeCloseTo(4*step,6);
 expect(steer(weaveCar(0,10))).toBeCloseTo(8*step,6);
 const asymmetric={...weaveCar(3,10),boundsMin:{x:-.7,y:-3},boundsMax:{x:1.2,y:1}};
 expect(steer(asymmetric)).toBe(0);
 expect(steer({...asymmetric,forward:{x:1,y:0},right:{x:0,y:-1}})).toBeCloseTo(2*step,6);
});

test('vehicle weaving gates by the world bound centre, height and mission exclusions',()=>{
 const driver={},obstacle={},north=Math.PI/2,own=weaveCar(0,0,{x:0,y:.2}),parked=weaveCar(1,10);
 const steer=(other:WeaveVehicle,o:{ignorePlayer?:boolean;ignoreVehicle?:object}={})=>
  weaveForTraffic(north,north,{...own,halfWidth:1},{vehicles:new Map([[driver,own],[obstacle,other]])},{vehicle:driver,...o});
 expect(steer(parked)).not.toBe(north);
 expect(steer({...parked,centre:{x:1,y:18}})).toBe(north);
 expect(steer({...parked,position:{...parked.position,z:8}})).toBe(north);
 expect(steer(weaveCar(0,-5))).toBe(north);
 expect(steer({...parked,collision:false})).toBe(north);
 expect(steer({...parked,escortTarget:driver})).toBe(north);
 expect(steer({...parked,player:true},{ignorePlayer:true})).toBe(north);
 expect(steer(parked,{ignoreVehicle:obstacle})).toBe(north);
});

test('the weave changes road steering and close handbrake, without reducing cruise for the detour',()=>{
 const self=car(LANE_WIDTH/2,0,.35),goal={x:self.position.x,y:30};
 const weave=(target:number,forward:number)=>weaveForTraffic(target,forward,
  {position:{...self.position,z:0},moveSpeed:self.moveSpeed,halfWidth:1},{peds:[{position:{...self.position,y:2,z:0}}]});
 expect(steerHeadingForTarget(self,goal,22,weave)).toMatchObject({swerve:.55,handbrake:true});
 const options={cruiseSpeed:22,trafficSpeed:22,stop:false};
 const direct=steerFollowPath(self,north(30),0,north(60),options),around=steerFollowPath(self,north(30),0,north(60),{...options,weave});
 expect(around).toEqual({...direct,swerve:.55});
 expect(steerHeadingForTarget(self,goal,22,weave).accel).toBeCloseTo(.1,5);
});

const candidate=(x:number,y:number,o:Partial<NextCandidate<string>>={}):NextCandidate<string>=>({value:`${x},${y}`,node:{x,y},uTurn:false,deadEnd:false,switchedOff:false,lanes:1,oppositeLanes:1,...o});
const junction={deadEnd:false,switchedOff:false};
test('PickNextNodeRandomly avoids U-turns, dead ends and wrong-way roads, and falls back to turning round',()=>{
 const base={previous:{x:0,y:-10},current:{x:0,y:0},lanesOnCurrent:1,onOneWayRoad:false,nextLane:0,junction,previousSwitchedOff:false};
 const back=candidate(0,-10,{uTurn:true}),dead=candidate(-10,0,{deadEnd:true}),wrongWay=candidate(10,0,{lanes:0}),ahead=candidate(0,10);
 expect(pickNextNodeRandomly({...base,candidates:[back,dead,wrongWay,ahead],random:()=>0}).choice).toBe(ahead);
 // Pass 2 takes a dead end; pass 3 a switched-off road; the U-turn only when no link has lanes the car's way.
 expect(pickNextNodeRandomly({...base,candidates:[back,dead],random:()=>0}).choice).toBe(dead);
 const off=candidate(10,0,{switchedOff:true});
 expect(pickNextNodeRandomly({...base,candidates:[back,off],random:()=>0})).toEqual({choice:off,uTurn:false});
 expect(pickNextNodeRandomly({...base,candidates:[back,wrongWay],random:()=>0})).toEqual({choice:back,uTurn:true});
});

test('PickNextNodeRandomly walks the links once from a drawn start in a drawn direction',()=>{
 const base={previous:{x:0,y:-10},current:{x:0,y:0},lanesOnCurrent:1,onOneWayRoad:false,nextLane:0,junction,previousSwitchedOff:false};
 const a=candidate(0,10),b=candidate(-10,0),c=candidate(10,0),d=candidate(1,10);
 // One lane: straight on and both turns are allowed, so the first link walked wins.
 const draws=(start:number,onwards:number)=>{const q=[start,onwards];return (count:number)=>q.shift()!%count;};
 expect(pickNextNodeRandomly({...base,candidates:[a,b,c,d],random:draws(2,1)}).choice).toBe(c);
 expect(pickNextNodeRandomly({...base,candidates:[a,b,c,d],random:draws(1,1)}).choice).toBe(b);
 // Walking down from the start: 1, 0, 3, 2.
 const blockedB={...b,deadEnd:true},blockedA={...a,deadEnd:true};
 expect(pickNextNodeRandomly({...base,candidates:[blockedA,blockedB,c,d],random:draws(1,0)}).choice).toBe(d);
 // A ThisVehicleShouldTryNotToTurn model takes only straight on in the first pass.
 expect(pickNextNodeRandomly({...base,candidates:[a,b,c,d],random:draws(1,1),vehicle:{tryNotToTurn:true}}).choice).toBe(d);
 // In the middle lane of three only straight on is allowed; a car on rails refuses a sharp turn.
 const three={...base,lanesOnCurrent:3,nextLane:1};
 expect(pickNextNodeRandomly({...three,candidates:[b,c,a],random:draws(0,1)}).choice).toBe(a);
 const sharp=candidate(10,-5);
 expect(pickNextNodeRandomly({...base,candidates:[sharp,c],random:draws(0,1),vehicle:{onRails:true}}).choice).toBe(c);
 expect(pickNextNodeRandomly({...base,candidates:[sharp,c],random:draws(0,1)}).choice).toBe(sharp);
});

test('IsThisAnAppropriateNode judges a candidate against the junction',()=>{
 const car={boundsMax:{x:1,y:2.4,z:1}};
 // A dead end or switched-off node is fine from a junction that is one; land to water is not (but for the Vortex).
 expect(isThisAnAppropriateNode(candidate(0,10,{deadEnd:true}),{...junction,deadEnd:true},car)).toBe(true);
 expect(isThisAnAppropriateNode(candidate(0,10,{switchedOff:true}),{...junction,switchedOff:true},car)).toBe(true);
 expect(isThisAnAppropriateNode(candidate(0,10,{water:true}),junction,car)).toBe(false);
 expect(isThisAnAppropriateNode(candidate(0,10,{water:true}),junction,{...car,vortex:true})).toBe(true);
 // Behaviour types 5 and 10 are for tall vehicles, 8 and 9 for small ones, and the parking spots are refused.
 expect(isThisAnAppropriateNode(candidate(0,10,{behaviour:10}),junction,car)).toBe(false);
 expect(isThisAnAppropriateNode(candidate(0,10,{behaviour:10}),junction,{boundsMax:{x:1.3,y:4,z:2.2}})).toBe(true);
 expect(isThisAnAppropriateNode(candidate(0,10,{behaviour:9}),junction,car)).toBe(true);
 expect(isThisAnAppropriateNode(candidate(0,10,{behaviour:9}),junction,{boundsMax:{x:1.3,y:4.5,z:1}})).toBe(false);
 expect(isThisAnAppropriateNode(candidate(0,10,{behaviour:1}),junction,car)).toBe(false);
 // Don't-wander nodes keep out only a mission car cruising.
 expect(isThisAnAppropriateNode(candidate(0,10,{dontWander:true}),junction,car)).toBe(true);
 expect(isThisAnAppropriateNode(candidate(0,10,{dontWander:true}),junction,{...car,missionCruiser:true})).toBe(false);
});

test('the lane-change countdown moves a lane every 4 to 7 long segments',()=>{
 expect(initialLaneChangeCountdown(()=>0x7fffffff)).toBe(9);expect(initialLaneChangeCountdown(()=>0)).toBe(2);
 // A segment of 16 or less leaves it; a longer one counts down, and at 0 the car moves (odd draw: to the right).
 expect(laneChangeCountdown(3,16,()=>0)).toEqual({countdown:3,change:false,right:false});
 expect(laneChangeCountdown(3,17,()=>0)).toEqual({countdown:2,change:false,right:false});
 const q=[2,1];expect(laneChangeCountdown(1,17,()=>q.shift()!)).toEqual({countdown:6,change:true,right:true});
 expect(nextLaneOnLink(0,2,true,true)).toBe(1);expect(nextLaneOnLink(0,2,true,false)).toBe(0);expect(nextLaneOnLink(1,1,false,false)).toBe(0);
 // bStayInSlowLane: the outermost lane whatever the draw; a link with no lanes gives lane 0.
 expect(nextLaneOnLink(0,3,true,false,true)).toBe(2);expect(nextLaneOnLink(2,2,false,false,true)).toBe(1);expect(nextLaneOnLink(1,0,false,false)).toBe(0);
 // bStayInFastLane forces lane 0, ahead of bStayInSlowLane (iOS PickNextNodeRandomly).
 expect(nextLaneOnLink(2,3,true,true,false,true)).toBe(0);expect(nextLaneOnLink(1,3,false,false,true,true)).toBe(0);
});

test('the iOS moving-rect tests: corners across the front bumper, and the front corners into the other box',()=>{
 const rect=(x:number,y:number)=>({position:{x,y},front:2.4,back:2.4,halfWidth:1}),north={x:0,y:1};
 // A stopped car 8 ahead, half a unit over: its rear-left corner crosses the bumper 3.2 into the 12-unit closing.
 expect(testFrontBumperCrossing(rect(.5,8),rect(0,0),{x:0,y:-12},north,north)).toBeCloseTo(3.2/12);
 // Squarely ahead its corners run along the bumper's ends, which do not count; nor does a corner beside the car.
 expect(testFrontBumperCrossing(rect(0,8),rect(0,0),{x:0,y:-12},north,north)).toBe(1);
 expect(testFrontBumperCrossing(rect(3,0),rect(0,0),{x:-3,y:0},north,north)).toBe(1);
 // The front corners' slab test: the nose reaches the stopped car's tail 3.2 into the closing.
 expect(testFrontCornersEnterRect(rect(0,0),rect(0,8),{x:0,y:12},north,north)).toBeCloseTo(3.2/12);
 // Only the front corners are tested: backing onto a car behind, they reach its box 8 into the move, where Vice
 // City's rear corners would at 3.2.
 expect(testFrontCornersEnterRect(rect(0,0),rect(0,-8),{x:0,y:-12},north,north)).toBeCloseTo(8/12);
});

test('SlowCarDownForOtherCar crawls within 3 units of contact and stops within 1',()=>{
 const rect=(x:number,y:number)=>({position:{x,y},front:2.4,back:2.4,halfWidth:1});
 const car={...rect(0,0),forward:{x:0,y:1}},stopped=(x:number,y:number)=>({...rect(x,y),forward:{x:0,y:1},moveSpeed:{x:0,y:0}});
 const at8=slowCarDownForOtherCar(car,stopped(0,8),12,12)!;
 expect(at8.speed).toBeCloseTo((3.2/12-.2)*.7692308*12);expect(at8.proximity).toBeCloseTo((3.2/12-.2)*.7692308);
 expect(slowCarDownForOtherCar(car,stopped(0,6.5),12,12)!.speed).toBe(1);
 expect(slowCarDownForOtherCar(car,stopped(0,6.5),.5,12)!.speed).toBe(.5);
 expect(slowCarDownForOtherCar(car,stopped(0,5.5),12,12)!.speed).toBe(0);
 // With no contact projected any vehicle ahead still caps the speed at (1 − 0.2) / 1.3 of curSpeed; one behind is
 // no concern.
 expect(slowCarDownForOtherCar(car,stopped(6,8),12,12)!.speed).toBeCloseTo(.8/1.3*12);
 expect(slowCarDownForOtherCar(car,stopped(0,-8),12,12)).toBeUndefined();
});

test('SlowCarDownForCarsSectorList takes vehicles by their bound centre in the box and off the slope',()=>{
 const view=(x:number,y:number,z=0,cz=z)=>({position:{x,y,z},forward:{x:0,y:1,z:0},centre:{x,y,z:cz},moveSpeed:{x:0,y:0},front:2.4,back:2.4,halfWidth:1});
 const car=view(0,0);
 expect(slowCarDownForCars(car,[car,view(6,8)],12,12)).toEqual({speed:expect.closeTo(.8/1.3*12),honk:true});
 // Strictly inside ±14, under 10 above and 3 off the road's slope.
 expect(slowCarDownForCars(car,[view(0,14)],12,12)).toEqual({speed:12,honk:false});
 expect(slowCarDownForCars(car,[view(0,8,4)],12,12)).toEqual({speed:12,honk:false});
 const climbing={...car,forward:{x:0,y:.8,z:.6}};
 expect(slowCarDownForCars(climbing,[view(6,8,4)],12,12).honk).toBe(true);
 // The standoff hook sees each vehicle ahead.
 const seen:number[]=[];slowCarDownForCars(car,[view(6,8),view(0,-8)],12,12,(other,_p,speed)=>{seen.push(other.position.y);return speed;});
 expect(seen).toEqual([8]);
 expect(standoffApplies(.3,{now:20000,stillSince:4000,otherStillSince:0,forward:{x:0,y:1,z:0},otherForward:{x:0,y:-1,z:0}})).toBe(true);
 expect(standoffApplies(.3,{now:20000,stillSince:5000,otherStillSince:0,forward:{x:0,y:1,z:0},otherForward:{x:0,y:-1,z:0}})).toBe(false);
 expect(standoffApplies(.3,{now:20000,stillSince:0,otherStillSince:0,forward:{x:0,y:1,z:0},otherForward:{x:1,y:0,z:0}})).toBe(false);
 expect(standoffApplies(.5,{now:20000,stillSince:0,otherStillSince:0,forward:{x:0,y:1,z:0},otherForward:{x:0,y:-1,z:0}})).toBe(false);
});

test('a pedestrian ahead slows the car to no less than 1, makes it wait within 4 and brake within 2.5',()=>{
 const c={position:{x:0,y:0,z:0},forward:{x:0,y:1,z:0},right:{x:1,y:0,z:0},moveSpeed:{x:0,y:.2,z:0},front:2.4,halfWidth:1};
 const ped=(x:number,y:number,z=0)=>({x,y,z});
 expect(slowCarDownForPeds(c,[ped(0,8)],12,12)).toEqual({speed:expect.closeTo((8-2.4-1)/13*12),honk:true,action:undefined});
 expect(slowCarDownForPeds(c,[ped(0,6)],12,12)).toEqual({speed:expect.closeTo(2.6/13*12),honk:true,action:'wait'});
 expect(slowCarDownForPeds(c,[ped(0,4.5)],12,12)).toEqual({speed:expect.closeTo(1.1/13*12),honk:true,action:'brake'});
 expect(slowCarDownForPeds(c,[ped(0,3)],12,12)).toEqual({speed:1,honk:true,action:'brake'});
 // The last ped in range sets the action.
 expect(slowCarDownForPeds(c,[ped(0,4.5),ped(.5,6)],12,12).action).toBe('wait');
 // Off to the side, beyond 13, off the slope, passed over, or with the car stopped dead: no concern.
 for(const p of [ped(3,8),ped(0,30),ped(0,8,5),{...ped(0,8),ignored:true}])expect(slowCarDownForPeds(c,[p],12,12)).toEqual({speed:12,honk:false,action:undefined});
 expect(slowCarDownForPeds({...c,moveSpeed:{x:0,y:0,z:0}},[ped(0,4)],12,12).honk).toBe(false);
 expect(slowCarDownForPeds(c,[ped(0,8,2)],12,12).honk).toBe(true);
 // A bike's width grows 1.6 times for each ped due within 4 s, over the list.
 const bike={...c,bike:true};
 expect(slowCarDownForPeds(bike,[ped(3,8)],12,12).honk).toBe(false);
 expect(slowCarDownForPeds(bike,[ped(3,8),ped(3,9)],12,12).honk).toBe(true);
});

test('the pedestrian scan uses strict sector bounds and signed forward reach, with an inclusive width',()=>{
 const car={position:{x:0,y:0,z:0},forward:{x:0,y:1,z:0},right:{x:1,y:0,z:0},moveSpeed:{x:0,y:.1,z:0},front:2,halfWidth:1};
 const scan=(y:number,x=0)=>slowCarDownForPeds(car,[{x,y,z:0}],20,20);
 expect(scan(13.99,1.5).honk).toBe(true);
 expect(scan(13.99,1.501).honk).toBe(false);
 expect(scan(14).honk).toBe(false);
 expect(scan(2).honk).toBe(false);
 expect(scan(4.5).action).toBe('wait');
 expect(scan(6).action).toBeUndefined();
 expect(slowCarDownForPeds({...car,moveSpeed:{x:0,y:.05,z:0}},[{x:0,y:12,z:0}],20,20).honk).toBe(false);
 expect(slowCarDownForPeds({...car,moveSpeed:{x:0,y:-1,z:0}},[{x:0,y:6,z:0}],20,20).honk).toBe(false);
});

test('the three road barrier models use the COL centre to enter the scan but the origin to cap speed',()=>{
 for(const name of ['DYN_ROADBARRIER_6','la_fuckcar1','LA_FUCKCAR2'])expect(isRoadBarrierModel(name)).toBe(true);
 for(const name of ['roadworkbarrier1','dyn_roadbarrier_5','trafficlight1'])expect(isRoadBarrierModel(name)).toBe(false);
 const car={position:{x:0,y:0,z:0},forward:{x:0,y:1,z:0},right:{x:1,y:0,z:0},halfWidth:1};
 const centre={x:0,y:9,z:0};
 const cap=(y:number,x=0,c=centre,speed=20)=>slowCarDownForBarriers(car,[{centre:c,position:{x,y,z:0},radius:1}],speed,20);
 expect(cap(17)).toBeCloseTo(60/13);
 expect(cap(17,0,centre,2)).toBe(2);
 expect(cap(6.99,1.99)).toBe(0);
 for(const [x,y] of [[0,0],[0,7],[0,20],[2,6]])expect(cap(y,x)).toBe(20);
 for(const c of [{x:-14,y:4,z:0},{x:0,y:14,z:0},{x:0,y:4,z:3}])expect(cap(6,0,c)).toBe(20);
 const uphill={...car,forward:{x:0,y:.8,z:.6},right:{x:.8,y:-.36,z:.48}};
 expect(slowCarDownForBarriers(uphill,[{centre:{x:0,y:6,z:4},position:{x:0,y:6,z:4},radius:1}],20,20)).toBeCloseTo((1-.2/13)*20);
 expect(slowCarDownForBarriers(uphill,[{centre:{x:0,y:13,z:10},position:{x:0,y:6,z:4},radius:1}],20,20)).toBe(20);
});

test('UpdateCarAI reverses a car jammed against something and turns it to AVOID_CARS',()=>{
 const base={moveSpeed2D:0,collisionAgeMs:0,seed:3,tempAction:false,timeToStartMission:0,timeSwitchedToRealPhysics:0};
 // 500 × (3 mod 16) + 40 = 1540 ms stuck while touching something.
 expect(carAIJam({...base,now:1500,previousNow:1480}).action).toBeUndefined();
 expect(carAIJam({...base,now:1600,previousNow:1580}).action).toEqual({ms:750,horn:true});
 // Waiting at a light touches nothing: the timer keeps restarting.
 expect(carAIJam({...base,now:5000,previousNow:4980,collisionAgeMs:2000}).action).toBeUndefined();
 // Moving faster than 0.05 units per frame restarts both timers.
 expect(carAIJam({...base,now:5000,previousNow:4980,moveSpeed2D:.06})).toMatchObject({timeToStartMission:5000,timeSwitchedToRealPhysics:5000,action:undefined});
 // One car in eight gives up after 30 s without moving.
 expect(carAIJam({...base,seed:8,collisionAgeMs:2000,now:30010,previousNow:29990}).action).toEqual({ms:400,horn:false});
 expect(carAIJam({...base,seed:9,collisionAgeMs:2000,now:30010,previousNow:29990}).action).toBeUndefined();
 // TEMPACT_REVERSE mirrors the steer and backs at half gas, braking first while rolling forward.
 expect(tempActionPedals('reverse',500,{follow:{swerve:.3,accel:1,brake:0,handbrake:false},forwardSpeed:0})).toEqual({swerve:-.3,accel:-.5,brake:0,handbrake:false});
 expect(tempActionPedals('reverse',500,{follow:{swerve:.3,accel:1,brake:0,handbrake:false},forwardSpeed:.1})).toMatchObject({accel:0,brake:.5});
});

test('MakeWayForCarWithSiren: fast cars ahead in its line swerve and stop, cars facing it or coming towards it wait',()=>{
 const siren={position:{x:0,y:0,z:0},moveSpeed:{x:0,y:.5}};
 const car=(x:number,y:number,forward:{x:number;y:number},speed:number)=>({position:{x,y,z:0},moveSpeed:{x:forward.x*speed,y:forward.y*speed},forward});
 expect(makeWayForCarWithSiren(car(0,20,{x:0,y:1},.3),siren)).toEqual({action:'swerveStop',ms:2500});
 // Too slow (0.2 units per frame is under √0.05), or too far (45 × 0.5 + 40 units).
 expect(makeWayForCarWithSiren(car(0,20,{x:0,y:1},.2),siren)).toBeUndefined();
 expect(makeWayForCarWithSiren(car(0,70,{x:0,y:1},.3),siren)).toBeUndefined();
 // Oncoming in its line: the flipped swerve becomes a wait.
 expect(makeWayForCarWithSiren(car(0,20,{x:0,y:-1},.3),siren)).toEqual({action:'wait',ms:2500});
 // Off its line and heading towards it.
 expect(makeWayForCarWithSiren(car(20,10,{x:-1,y:0},.3),siren)).toEqual({action:'wait',ms:2000});
 expect(makeWayForCarWithSiren({...car(0,20,{x:0,y:1},.3),current:'swerveStop'},siren)).toBeUndefined();
 // Off its line, a car already waiting or braking is left to it.
 expect(makeWayForCarWithSiren({...car(20,10,{x:-1,y:0},.3),current:'brake'},siren)).toBeUndefined();
 // TEMPACT_SWIRVELEFT_STOP (iOS): 0.25 towards the kerb, the other way over the last 1250 ms, brake 0.001.
 expect(tempActionPedals('swerveStop',2000)).toEqual({swerve:-.25,accel:0,brake:.001,handbrake:false});
 expect(tempActionPedals('swerveStop',1200)).toEqual({swerve:.25,accel:0,brake:.001,handbrake:false});
});

test('the 30 s rule\'s 400 ms reverse replaces the jam\'s 750 on the frame both fire, keeping its horn; a dying driver pulls the handbrake straight',()=>{
 const both=carAIJam({now:40000,previousNow:39990,moveSpeed2D:0,collisionAgeMs:0,seed:8,tempAction:false,timeToStartMission:0,timeSwitchedToRealPhysics:9995});
 expect(both.action).toEqual({ms:400,horn:true});
 expect(tempActionPedals('handbrakeStraight',1500)).toEqual({swerve:0,accel:0,brake:0,handbrake:true});
});
