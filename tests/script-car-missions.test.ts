import {expect,test} from 'vitest';
import {ScriptCarMissions,scriptTempActionPedals,TEMPACT} from '../src/simulation/ScriptCarMissions';
import type {WorldCar} from '../src/simulation/WorldCar';
import type {NavigationNode,PathArea,PathNode} from '../src/assets/pathNodes';
import type {WeaveVehicle} from '../src/vehicle/nativeCarCtrl';

/** A car at a renderer point facing native north (-z), at rest. */
function car(x:number,z:number){
 const at={x,y:0,z};
 const c={disposed:false,wrecked:false,occupied:false,collisionAge:Infinity,autopilot:undefined as unknown,
  nativeBody:{boundsMax:{x:1,y:2.4,z:1}},honkAtPed:false,stoppedForLight:false,
  car:{body:{translation:()=>at,rotation:()=>({x:0,y:0,z:0,w:1}),linvel:()=>({x:0,y:0,z:-5})}}};
 return {car:c as unknown as WorldCar,at,raw:c};
}

test('with no road route the car drives straight at the point and stops inside 3 units',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,at,raw}=car(0,0);
 missions.gotoCoords(c,{x:0,y:0,z:-50},{cruise:20,style:0});
 expect(missions.mission(c)).toBe('gotoCoordsStraight');expect(missions.driving(c)).toBe(true);
 missions.step(1/50);
 const drive=raw.autopilot as {native:{gas:number;steerAngle:number}};
 expect(drive.native.gas).toBeGreaterThan(0);expect(Math.abs(drive.native.steerAngle)).toBeLessThan(.01);
 at.z=-47.5;missions.step(1/50);
 expect(missions.mission(c)).toBe('none');expect(missions.driving(c)).toBe(false);
 expect(raw.autopilot).toEqual({steering:0,throttle:0,brake:0,handbrake:false,native:{steerAngle:0,gas:0,brake:.5,handbrake:true}});
});

test('the accurate mission only clears inside 1 unit',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,at}=car(0,0);
 missions.gotoCoords(c,{x:0,y:0,z:-50},{cruise:20,style:0,accurate:true});
 expect(missions.mission(c)).toBe('gotoCoordsStraightAccurate');
 at.z=-47.5;missions.step(1/50);expect(missions.mission(c)).toBe('gotoCoordsStraightAccurate');
 at.z=-49.5;missions.step(1/50);expect(missions.mission(c)).toBe('none');
});

function coordinateMissions(setup?:(area:PathArea)=>void){
 const nodes:PathNode[]=[12,-4,-19,-60].map((y,id)=>({address:{area:0,node:id},position:[0,y,0],kind:'vehicle',
  baseLink:id===0?0:2*id-1,linkCount:id===0||id===3?1:2,width:5,floodFill:0,flags:0,deadEnd:false,
  switchedOff:false,switchedOffOriginal:false,water:false,dontWander:false,spawnProbability:15,behaviour:0}));
 const area:PathArea={area:0,nodes,vehicleCount:4,pedestrianCount:0,linkCount:6,
  navigation:[{position:[0,0],attachedTo:nodes[1].address,direction:[0,1],width:5,sameLanes:1,oppositeLanes:1,
   trafficLightDirection:false,trafficLightState:0,bridgeLights:false,flags:0}],
  links:[1,0,2,1,3,2].map(n=>nodes[n].address),navigationLinks:Array.from({length:6},()=>({area:0,node:0})),
  lengths:new Uint8Array([16,16,15,15,41,41]),intersections:new Uint8Array(6),bytesRead:0};
 setup?.(area);
 const paths={areas:new Map([[0,area]]),loadAround:async()=>{}};
 return new ScriptCarMissions(()=>paths);
}

function signalMissions(links:Partial<NavigationNode>[]){
 return coordinateMissions(area=>{
  const template=area.navigation[0];
  area.navigation=[-8,-18,-40].map((y,i)=>({...template,position:[0,y],width:0,attachedTo:area.nodes[i+1].address,trafficLightDirection:true,...links[i]}));
  area.navigationLinks=[0,0,1,1,2,2].map(node=>({area:0,node}));
 });
}
function signalDriver(){
 const driver=car(-2.7,0);
 driver.raw.car.body.rotation=()=>({x:0,y:1,z:0,w:0});
 driver.raw.car.body.linvel=()=>({x:0,y:0,z:5});
 return driver;
}

test.each([[0,true],[1,true],[2,false],[3,false],[4,false],[5,true],[6,true]] as const)(
 'road style %i obeys the shared signal clock: %s',(style,obeys)=>{
  const missions=signalMissions([{trafficLightState:1}]),{car:c}=signalDriver();
  missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style});
  missions.step(1/50,undefined,12000);
  expect(c.autopilot?.native?.brake).toBe(obeys?1:0);
  if(obeys)expect(c.autopilot?.native?.gas).toBe(0);
  else expect(c.autopilot?.native?.gas).toBeGreaterThan(0);
  missions.step(1/50,undefined,32768);
  expect(c.autopilot?.native?.brake).toBe(0);
  expect(c.autopilot?.native?.gas).toBeGreaterThan(0);
 });

test('a routed car checks the next signal unless an applicable current light is green',()=>{
 for(const trafficLightState of [0,2]){
  const missions=signalMissions([{trafficLightState},{position:[0,-10],trafficLightState:1}]),{car:c}=signalDriver();
  missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:0});
  missions.step(1/50,undefined,12000);
  expect(c.autopilot?.native?.brake).toBe(trafficLightState===0?1:0);
 }
});

test('the previous signal still brakes a physics driver after the route advances',()=>{
 const missions=signalMissions([{trafficLightState:1}]),{car:c,at}=signalDriver();
 const drive=missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:0});
 missions.step(1/50,undefined,0);
 const first=drive.link;
 at.z=4;
 missions.step(1/50,undefined,12000);
 expect(drive.link).not.toBe(first);
 expect(drive.previousLink).toBe(first);
 expect(c.autopilot?.native?.brake).toBe(1);
 missions.rejoinRoads(c);
 expect(drive.previousLink).toBeUndefined();
});

test.each([false,true])('a bridge blocks an ignore-lights driver only on entry (current flagged: %s)',current=>{
 const missions=signalMissions([{trafficLightState:1,bridgeLights:current},{bridgeLights:true}]),{car:c}=signalDriver();
 missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:4});
 missions.step(1/50,undefined,12000);
 expect(c.autopilot?.native?.brake).toBe(current?0:1);
});

test('racing ignores red lights but still follows the bridge stop',()=>{
 const missions=signalMissions([{trafficLightState:1},{bridgeLights:true}]),{car:c}=signalDriver();
 missions.roadHazards=()=>{throw new Error('Racing should not scan road hazards');};
 const drive=missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:0,racing:'always'});
 missions.step(1/50,undefined,12000);
 expect(c.autopilot?.native?.brake).toBe(1);
 drive.route[0].navigation.bridgeLights=false;
 missions.step(1/50,undefined,12000);
 expect(c.autopilot?.native?.gas).toBeGreaterThan(0);
 expect(c.autopilot?.native?.brake).toBe(0);
});

test('direct steering does not scan for signals or traffic hazards on an earlier road route',()=>{
 const missions=signalMissions([{trafficLightState:1},{bridgeLights:true}]),{car:c}=signalDriver(),goal={x:0,y:0,z:60};
 missions.roadHazards=()=>{throw new Error('Direct steering should not scan road hazards');};
 missions.gotoCoords(c,goal,{cruise:20,style:0});
 missions.gotoCoords(c,goal,{cruise:20,style:0,straight:true});
 missions.step(1/50,undefined,12000);
 expect(c.autopilot?.native?.brake).toBe(0);
 expect(c.autopilot?.native?.gas).toBeGreaterThan(0);
});

test.each([
 {name:'joins its destination route even when pointed away',y:0,goalY:-60,kind:'gotoCoordsAccurate',link:[0,1]},
 {name:'skips the first node when the car has passed it',y:-6,goalY:-60,kind:'gotoCoordsAccurate',link:[1,2]},
 {name:'drives straight when pruning leaves only the target node',y:-6,goalY:-19,kind:'gotoCoordsStraightAccurate',link:[2,1]},
])('a coordinate drive $name',({y,goalY,kind,link})=>{
 const missions=coordinateMissions(),{car:c}=car(0,-y);
 missions.gotoCoords(c,{x:0,y:0,z:-goalY},{cruise:20,style:0,accurate:true});
 expect(missions.mission(c)).toBe(kind);
 const route=missions.routeNodes(c);
 expect([route?.starting.address.node,route?.current.address.node]).toEqual(link);
});

test.each([
 {accurate:false,road:'gotoCoords',straight:'gotoCoordsStraight',stop:3},
 {accurate:true,road:'gotoCoordsAccurate',straight:'gotoCoordsStraightAccurate',stop:1},
])('a $road mission switches and arrives strictly inside the respective distances',({accurate,road,straight,stop})=>{
 const missions=coordinateMissions(),{car:c,at,raw}=car(0,0);
 missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:0,accurate,straightLineDistance:60});
 missions.step(1/50);
 expect(missions.mission(c)).toBe(road);
 at.z=.125;missions.step(1/50);
 expect(missions.mission(c)).toBe(straight);
 missions.tempAction(c,9,10);
 at.z=60-stop;missions.step(1/50);
 expect(missions.mission(c)).toBe(straight);
 expect(missions.inTempAction(c)).toBe(true);
 at.z+=.125;missions.step(1/50);
 expect(missions.mission(c)).toBe('none');
 expect(missions.inTempAction(c)).toBe(false);
 expect(raw.autopilot).toMatchObject({native:{gas:0,brake:.5,handbrake:true}});
});

test('a straight drive rejoins strictly past the far distance on the eighth frame and cancels its temp action',()=>{
 const missions=coordinateMissions(),{car:c,at}=car(0,0);
 missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:0,straight:true,straightLineDistance:55});
 missions.tempAction(c,9,10);
 for(let i=0;i<8;i++)missions.step(1/50);
 expect(missions.mission(c)).toBe('gotoCoordsStraight');
 expect(missions.inTempAction(c)).toBe(true);
 at.z=-.125;
 for(let i=0;i<7;i++)missions.step(1/50);
 expect(missions.mission(c)).toBe('gotoCoordsStraight');
 expect(missions.inTempAction(c)).toBe(true);
 missions.step(1/50);
 expect(missions.mission(c)).toBe('gotoCoords');
 expect(missions.inTempAction(c)).toBe(false);
});

test('a seated coordinate task only finishes inside 3 units in 3D after the autopilot clears',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,at}=car(0,0);
 missions.startCoordinateTask(c,{x:0,y:3,z:-12},{mode:0,cruise:10,style:2});
 missions.step(1/50);
 at.z=-12;missions.step(1/50);
 expect(missions.mission(c)).toBe('none');
 expect(missions.carTaskRunning(c)).toBe(true);
 missions.step(1/50);
 expect(missions.carTaskRunning(c)).toBe(true);
 at.y=.125;missions.step(1/50);
 expect(missions.carTaskRunning(c)).toBe(false);
});

test.each([
 {requested:266.75,setup:10,refill:10},
 {requested:256.75,setup:0,refill:0},
 {requested:0,setup:31,refill:0},
 {requested:-2.75,setup:31,refill:254},
])('a seated drive with speed $requested writes only its cruise byte without clamping or overriding live speed',({requested,setup,refill})=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c}=car(0,0),goal={x:0,y:0,z:-50};
 const autopilot=missions.gotoCoords(c,goal,{straight:true,cruise:31,style:2});
 missions.startCoordinateTask(c,goal,{mode:2,cruise:requested,style:2});
 expect(autopilot.cruise).toBe(setup);
 missions.step(1/50);
 expect(autopilot.cruise).toBe(setup);
 missions.setAutopilotField(c,'cruise',21);
 missions.step(1/50);
 expect(autopilot.cruise).toBe(21);
 missions.setAutopilotField(c,'cruise',0);
 missions.step(1/50);
 expect(autopilot.cruise).toBe(refill);
});

test('a finished coordinate order restores the original mission, speed and style without restoring its old destination',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,at}=car(0,0);
 missions.gotoCoords(c,{x:10,y:0,z:-50},{straight:true,accurate:true,cruise:31,style:4});
 const task=missions.startCoordinateTask(c,{x:0,y:0,z:-12},{mode:2,cruise:10,style:2});
 missions.step(1/50);
 at.z=-10;missions.step(1/50);missions.step(1/50);
 expect(task.running()).toBe(false);
 expect(missions.mission(c)).toBe('gotoCoordsStraightAccurate');
 expect(missions.autopilotSettings(c)).toEqual({cruiseSpeed:31,drivingStyle:4});
 at.z=-12;missions.step(1/50);
 expect(missions.mission(c)).toBe('none');
});

test('the blocker is checked after refill and ends the seat task without dispatching the blocked destination',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,at}=car(0,-20),goal={x:0,y:0,z:-25},prior={x:10,y:0,z:-50};
 const autopilot=missions.gotoCoords(c,prior,{straight:true,accurate:true,cruise:31,style:4});
 const task=missions.startCoordinateTask(c,goal,{mode:2,cruise:10,style:2,targetBlocked:point=>{
  expect(point).toEqual(goal);
  expect(autopilot.cruise).toBe(10);
  return true;
 }});
 missions.setAutopilotField(c,'cruise',0);
 missions.step(1/50);
 expect(task.running()).toBe(false);
 expect(missions.mission(c)).toBe('gotoCoordsStraightAccurate');
 expect(missions.autopilotSettings(c)).toEqual({cruiseSpeed:31,drivingStyle:4});
 Object.assign(at,prior);missions.step(1/50);
 expect(missions.mission(c)).toBe('none');
});

test('the normal seated arrival finishes before looking at blockers',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c}=car(0,0);
 const task=missions.startCoordinateTask(c,{x:0,y:0,z:-2},{mode:2,cruise:10,style:2,targetBlocked:()=>{
  throw new Error('an arrived task should not query blockers');
 }});
 missions.step(1/50);expect(task.running()).toBe(false);
});

test('a superseded driver cannot restore over the next order, and handing the car to CJ keeps its autopilot inactive',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,raw}=car(0,0);
 missions.carMission(c,{mission:11,cruise:31,style:4});
 raw.occupied=true;c.scriptDriven=true;
 const first=missions.startCoordinateTask(c,{x:0,y:0,z:-50},{mode:2,cruise:10,style:2});
 missions.step(1/50);
 const second=missions.startCoordinateTask(c,{x:0,y:0,z:-60},{mode:2,cruise:20,style:1});
 missions.step(1/50);first.cancel();
 expect(first.running()).toBe(false);
 expect(second.running()).toBe(true);
 expect(missions.autopilotSettings(c)).toEqual({cruiseSpeed:20,drivingStyle:1});
 second.cancel();missions.releasePlayerCar(c);
 missions.step(1/50);
 expect(second.running()).toBe(false);
 expect(missions.mission(c)).toBe('stopForever');
 expect(missions.autopilotSettings(c)).toEqual({cruiseSpeed:31,drivingStyle:4});
 expect(raw.autopilot).toBeUndefined();
 raw.occupied=false;missions.step(1/50);
 expect(raw.autopilot).toBeUndefined();
 missions.gotoCoords(c,{x:0,y:0,z:-50},{straight:true,cruise:20,style:2});
 missions.step(1/50);
 expect(raw.autopilot).toMatchObject({native:{gas:expect.any(Number)}});
});

test('a seated straight task reasserts its mode after the car rejoins the roads',()=>{
 const missions=coordinateMissions(),{car:c}=car(0,0);
 missions.setStraightLineDistance(c,55);
 missions.startCoordinateTask(c,{x:0,y:0,z:60.125},{mode:2,cruise:10,style:2});
 for(let i=0;i<8;i++)missions.step(1/50);
 expect(missions.mission(c)).toBe('gotoCoords');
 missions.step(1/50);
 expect(missions.mission(c)).toBe('gotoCoordsStraight');
 missions.clear(c); // CAR_SET_IDLE does not remove the ped's task.
 expect(missions.carTaskRunning(c)).toBe(true);
 missions.step(1/50);
 expect(missions.mission(c)).toBe('gotoCoordsStraight');
 missions.cancelCarTask(c);
 missions.step(1/50);
 expect(missions.mission(c)).toBe('none');
 expect(missions.carTaskRunning(c)).toBe(false);
});

test.each([
 {mode:0,offset:5,retasked:false},
 {mode:0,offset:5.125,retasked:true},
 {mode:1,offset:2,retasked:false},
 {mode:1,offset:2.125,retasked:true},
])('seated mode $mode compares each horizontal axis against its strict retask threshold ($offset)',({mode,offset,retasked})=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,at}=car(0,0);
 missions.gotoCoords(c,{x:0,y:0,z:-12},{accurate:mode===1,cruise:8,style:2});
 missions.tempAction(c,9,10);
 missions.startCoordinateTask(c,{x:offset,y:0,z:-12-offset},{mode,cruise:10,style:2});
 missions.step(1/50);
 // A large ordinary retask joins roads and clears the temporary action. An accurate retask changes only the goal.
 expect(missions.inTempAction(c)).toBe(mode===1||!retasked);
 at.x=retasked?offset:0;at.z=retasked?-12-offset:-12;missions.step(1/50);
 expect(missions.mission(c)).toBe('none');
});

test('an unsupported drive mode leaves the autopilot mission alone',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c}=car(0,0);
 missions.startCoordinateTask(c,{x:0,y:0,z:-30},{mode:4,cruise:10,style:2});
 missions.step(1/50);
 expect(missions.mission(c)).toBe('none');
 expect(missions.carTaskRunning(c)).toBe(true);
});

test('a seated racing task joins in racing mode and leaves an existing compatible straight mission alone',()=>{
 const missions=coordinateMissions(),{car:c,at}=car(0,0),goal={x:0,y:0,z:60};
 missions.startCoordinateTask(c,goal,{mode:3,cruise:10,style:2});
 missions.step(1/50);
 expect(missions.mission(c)).toBe('gotoCoordsRacing');
 at.z=50;
 missions.gotoCoords(c,goal,{straight:true,cruise:10,style:2});
 missions.tempAction(c,9,10);
 missions.step(1/50);
 expect(missions.mission(c)).toBe('gotoCoordsStraight');
 expect(missions.inTempAction(c)).toBe(true);
});

test('a wrecked, taken or removed car drops its mission',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,raw}=car(0,0);
 missions.gotoCoords(c,{x:0,y:0,z:-50},{cruise:20,style:0});
 raw.occupied=true;missions.step(1/50);expect(missions.driving(c)).toBe(false);
 missions.gotoCoords(c,{x:0,y:0,z:-50},{cruise:20,style:0});raw.occupied=false;raw.disposed=true;missions.step(1/50);
 expect(missions.mission(c)).toBeUndefined();
});

test.each(['occupied','wrecked','released'] as const)('road telemetry does not survive a car becoming %s',state=>{
 const missions=signalMissions([{trafficLightState:1}]),{car:c,raw}=signalDriver();
 const drive=missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:0});
 missions.step(1/50,undefined,12000);
 expect(drive.roadControl).toMatchObject({light:true,signalMs:12000});
 if(state==='released')missions.releasePlayerCar(c);
 else{raw[state]=true;missions.step(1/50,undefined,12020);}
 expect(drive.roadControl).toBeUndefined();
});

test('a temporary action runs for its time over the mission, then the mission (or the brakes) comes back',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,raw}=car(0,0);
 missions.tempAction(c,6,.1);
 expect(missions.inTempAction(c)).toBe(true);
 missions.step(.05);
 expect(raw.autopilot).toMatchObject({native:{steerAngle:0,gas:0,brake:0,handbrake:true}});
 missions.step(.06);expect(missions.inTempAction(c)).toBe(false);
 missions.step(.02);expect(raw.autopilot).toEqual({steering:0,throttle:0,brake:0,handbrake:false,native:{steerAngle:0,gas:0,brake:.5,handbrake:true}});
});

test('a swerve to a stop waits 4 s as it runs out',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,raw}=car(0,0);
 missions.tempAction(c,20,2);missions.step(.05);
 expect(raw.autopilot).toMatchObject({native:{steerAngle:-.25,brake:.001}});
 missions.step(1);expect(raw.autopilot).toMatchObject({native:{steerAngle:.25,brake:.001}});
 missions.step(1);expect(missions.inTempAction(c)).toBe(true);
 missions.step(.05);expect(raw.autopilot).toMatchObject({native:{steerAngle:0,gas:0,brake:.2}});
 missions.step(4);expect(missions.inTempAction(c)).toBe(false);
});

test('the temporary actions the scripts use',()=>{
 expect(scriptTempActionPedals(9,0,{forwardSpeed:0})).toEqual({swerve:0,accel:.5,brake:0,handbrake:false});
 // The swerves: TEMPACT_SWIRVELEFT(_STOP) −0.25, _RIGHT +0.25, turned back over the last 1250 ms.
 expect(scriptTempActionPedals(10,2000,{forwardSpeed:0})).toEqual({swerve:-.25,accel:0,brake:.001,handbrake:false});
 expect(scriptTempActionPedals(21,1000,{forwardSpeed:0})).toEqual({swerve:-.25,accel:0,brake:.001,handbrake:false});
 expect(scriptTempActionPedals(7,0,{forwardSpeed:0})).toEqual({swerve:1,accel:1,brake:0,handbrake:false});
 expect(scriptTempActionPedals(4,0,{forwardSpeed:0})).toEqual({swerve:1,accel:0,brake:0,handbrake:true});
 // Reversing brakes first while the car still rolls forward.
 expect(scriptTempActionPedals(22,0,{forwardSpeed:.1})).toEqual({swerve:0,accel:0,brake:.5,handbrake:false});
 expect(scriptTempActionPedals(14,0,{forwardSpeed:0})).toEqual({swerve:-1,accel:-.5,brake:0,handbrake:false});
 expect(scriptTempActionPedals(99,0,{forwardSpeed:0})).toBeUndefined();
});

/** A car with a body's bounds, for the missions that read its size. */
function sized(x:number,z:number,velocity={x:0,y:0,z:0}){
 const made=car(x,z),contacts=new Set<WorldCar>();
 Object.assign(made.raw,{nativeBody:{boundsMax:{x:1,y:2.5,z:1},boundsMin:{x:-1,y:-2.5,z:-1}},hasBodyContact:(other:WorldCar)=>contacts.has(other)});
 made.raw.car.body.linvel=()=>velocity;
 return {...made,contacts};
}

test('scripted avoid-cars styles weave around peds and objects, with their own ped exclusions',()=>{
 const missions=new ScriptCarMissions(()=>undefined),rider=sized(0,0),at={x:0,y:0,z:-5};
 const steer=()=>{
  missions.step(.02);return (rider.raw.autopilot as NonNullable<WorldCar['autopilot']>).native?.steerAngle;
 };
 let player=true,lamp=false;
 const position={x:at.x,y:-at.z,z:at.y};
 missions.weaveTraffic=()=>({peds:[{position,player}],objects:lamp?[{position,point:position,upZ:1}]:[]});
 missions.gotoCoords(rider.car,{x:0,y:0,z:-30},{straight:true,cruise:20,style:2});
 expect(steer()).toBeCloseTo(.32);
 missions.setAutopilotField(rider.car,'style',5);
 expect(steer()).toBeCloseTo(.32);
 missions.setAutopilotField(rider.car,'style',6);
 expect(steer()).toBe(0);
 lamp=true;expect(steer()).toBeCloseTo(.27);
 missions.setAutopilotField(rider.car,'style',0);
 expect(steer()).toBe(0);
 lamp=false;
 missions.player=()=>({position:at,velocity:{x:0,y:0,z:0}});
 missions.carMission(rider.car,{mission:3,cruise:20,style:2});
 expect(steer()).toBe(0);
 player=false;expect(steer()).toBeCloseTo(.32);
});

test('close ram and follow missions weave around other cars but not their own target',()=>{
 const missions=new ScriptCarMissions(()=>undefined),rider=sized(0,0,{x:0,y:0,z:-10}),target=sized(1,-10),other=sized(1,-10);
 const sample=(x:number,y:number,speed=0):WeaveVehicle=>({
  position:{x,y,z:0},centre:{x,y},forward:{x:0,y:1},right:{x:1,y:0},
  moveSpeed:{x:0,y:speed},boundsMin:{x:-1,y:-2},boundsMax:{x:1,y:2},collision:true,
 });
 const vehicles=new Map([[rider.car,sample(0,0,.2)],[target.car,sample(1,10)]]);
 missions.weaveTraffic=()=>({vehicles});
 for(const mission of [16,53]){
  missions.carMission(rider.car,{mission,target:target.car,cruise:20,style:6});
  missions.step(.02);expect(missions.mission(rider.car)).toBe(mission===16?'ramCarClose':'followCarClose');
  const pedals=()=>(rider.raw.autopilot as NonNullable<WorldCar['autopilot']>).native;
  const direct=pedals();
  expect(direct?.steerAngle).toBeCloseTo(-Math.atan(.1),6);
  vehicles.set(other.car,sample(1,10));
  missions.step(.02);
  expect(Math.abs(pedals()!.steerAngle-direct!.steerAngle)).toBeGreaterThan(.1);
  expect(pedals()).toMatchObject({gas:direct?.gas,brake:direct?.brake});
  vehicles.delete(other.car);
 }
});

test('TASK_CAR_MISSION’s numbers name the eCarMission kinds, and the escorts their sides',async()=>{
 const {CAR_MISSION,escortSide}=await import('../src/simulation/ScriptCarMissions');
 expect([CAR_MISSION[2],CAR_MISSION[4],CAR_MISSION[17],CAR_MISSION[29],CAR_MISSION[11]]).toEqual(['ramPlayerFar','blockPlayerFar','blockCarFar','escort','stopForever']);
 expect([29,30,31,32].map(escortSide)).toEqual(['left','right','rear','front']);
 expect(CAR_MISSION[20]).toBeUndefined();
 // The FARAWAY escorts are 65-68 (eCarMission, and iOS's chase strategy table); 57-59 are no escort, 60 the close drive-by.
 expect([65,66,67,68].map(n=>CAR_MISSION[n])).toEqual(['escortFar','escortFar','escortFar','escortFar']);
 expect([65,66,67,68].map(escortSide)).toEqual(['left','right','rear','front']);
 expect([57,58,59,60,61].map(n=>CAR_MISSION[n])).toEqual([undefined,undefined,undefined,'driveByClose','driveByFar']);
});

test('the block aims where the target will be, its speed counted up to 0.13 a frame',async()=>{
 const {blockTargetPoint}=await import('../src/simulation/ScriptCarMissions');
 expect(blockTargetPoint({x:0,y:0},{x:.1,y:0})).toEqual({x:6,y:0});
 const fast=blockTargetPoint({x:0,y:0},{x:.26,y:0});expect(fast.x).toBeCloseTo(7.8,6);
});

test('the escort stations beside, behind or ahead of the car it escorts',async()=>{
 const {escortStation}=await import('../src/simulation/ScriptCarMissions');
 const target={position:{x:0,y:0},forward:{x:0,y:1},halfWidth:1,halfLength:2.5},own={halfWidth:1,halfLength:2.5};
 const at=(side:'left'|'right'|'rear'|'front')=>{const p=escortStation(side,target,own);return {x:p.x+0,y:p.y+0};};
 expect(at('left')).toEqual({x:-4,y:0});expect(at('right')).toEqual({x:4,y:0});
 expect(at('rear')).toEqual({x:0,y:-9});expect(at('front')).toEqual({x:0,y:9});
});

test('a ram on the player closes in within the straight-line distance, and a block stops in front of a target car',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c}=sized(0,0);
 missions.player=()=>({position:{x:0,y:0,z:-100},velocity:{x:0,y:0,z:0}});
 expect(missions.carMission(c,{mission:2,cruise:30,style:2})).toBe(true);
 missions.step(1/50);expect(missions.mission(c)).toBe('ramPlayerFar');
 missions.player=()=>({position:{x:0,y:0,z:-15},velocity:{x:0,y:0,z:0}});
 missions.step(1/50);expect(missions.mission(c)).toBe('ramPlayerClose');
 // A car mission needs its target car.
 const other=sized(0,-8),blocker=sized(0,0);
 expect(missions.carMission(blocker.car,{mission:17,cruise:30,style:2})).toBe(false);
 expect(missions.carMission(blocker.car,{mission:17,target:other.car,cruise:30,style:2})).toBe(true);
 missions.step(1/50);expect(missions.mission(blocker.car)).toBe('blockCarClose');
 // Inside 5 units of where the target will be it holds the handbrake; past 10 it blocks again.
 other.at.z=-4;missions.step(1/50);expect(missions.mission(blocker.car)).toBe('blockCarStop');
 other.at.z=-12;missions.step(1/50);expect(missions.mission(blocker.car)).toBe('blockCarClose');
 // The target gone, the mission ends.
 other.raw.disposed=true;missions.step(1/50);expect(missions.mission(blocker.car)).toBe('none');
});

test('a close RAMCAR reverses only after hitting its own target below the 3D speed limit',()=>{
 const missions=new ScriptCarMissions(()=>undefined),velocity={x:0,y:0,z:0},rammer=sized(0,0,velocity),target=sized(0,-20);
 const pedals=()=>((rammer.raw.autopilot as NonNullable<WorldCar['autopilot']>).native!);
 missions.carMission(rammer.car,{mission:15,target:target.car,cruise:20,style:2});
 rammer.contacts.add(target.car);
 missions.step(.02);expect(missions.mission(rammer.car)).toBe('ramCarFar');
 target.at.x=3;target.at.z=-6;missions.step(.02);
 expect(missions.mission(rammer.car)).toBe('ramCarClose');
 expect(missions.inTempAction(rammer.car)).toBe(false);
 rammer.contacts.clear();rammer.contacts.add(sized(0,-4).car);
 missions.step(.02);expect(missions.inTempAction(rammer.car)).toBe(false);
 const steer=pedals().steerAngle;
 rammer.contacts.add(target.car);
 velocity.y=2;missions.step(.02);expect(missions.inTempAction(rammer.car)).toBe(false);
 velocity.y=0;missions.tempAction(rammer.car,7,1);missions.step(.02);
 expect(pedals()).toMatchObject({gas:-.5,brake:0,handbrake:false});
 expect(pedals().steerAngle).toBeCloseTo(-steer,5);
 missions.step(.4);rammer.contacts.clear();
 missions.step(.79);expect(missions.inTempAction(rammer.car)).toBe(true);
 missions.step(.02);expect(missions.inTempAction(rammer.car)).toBe(false);
 missions.step(.02);expect(pedals().gas).toBeGreaterThan(0);
 expect(missions.mission(rammer.car)).toBe('ramCarClose');
 target.at.x=0;target.at.z=-25;missions.step(.02);expect(missions.mission(rammer.car)).toBe('ramCarClose');
 target.at.z=-25.01;missions.step(.02);expect(missions.mission(rammer.car)).toBe('ramCarFar');
});

test('a scripted player ram lets the side turn finish, then reverses briefly only if the player vehicle is moving',()=>{
 const missions=new ScriptCarMissions(()=>undefined,()=>3/32768),velocity={x:0,y:0,z:0},own={x:0,y:0,z:0},player=sized(0,-1,velocity),rammer=sized(1.8,0,own);
 const pedals=()=>((rammer.raw.autopilot as NonNullable<WorldCar['autopilot']>).native!);
 missions.player=()=>({position:player.at,vehicle:player.car,velocity});
 missions.carMission(rammer.car,{mission:3,cruise:20,style:2});
 missions.step(.02);expect(missions.inTempAction(rammer.car)).toBe(true);
 expect(pedals().steerAngle).not.toBe(1);
 rammer.contacts.add(player.car);missions.step(.02);
 expect(pedals()).toMatchObject({steerAngle:1,gas:1});
 missions.step(.24);expect(pedals().gas).toBe(1);
 velocity.y=2.5;own.z=-3;missions.step(.02);expect(pedals()).toMatchObject({gas:0,brake:.5,handbrake:false});
 rammer.contacts.clear();own.z=0;
 missions.step(.04);expect(missions.inTempAction(rammer.car)).toBe(true);
 missions.step(.02);expect(missions.inTempAction(rammer.car)).toBe(false);
 rammer.contacts.add(player.car);velocity.y=0;missions.step(.02);expect(pedals().gas).toBe(-.5);
 rammer.contacts.clear();missions.step(.79);expect(missions.inTempAction(rammer.car)).toBe(true);
 missions.step(.02);expect(missions.inTempAction(rammer.car)).toBe(false);
});

test('a close rammer backs out of a recent collision after a one-second jam and keeps its mission',()=>{
 const missions=new ScriptCarMissions(()=>undefined),rammer=sized(0,0);
 const pedals=()=>((rammer.raw.autopilot as NonNullable<WorldCar['autopilot']>).native!);
 missions.player=()=>({position:{x:4,y:0,z:-8},velocity:{x:0,y:0,z:0}});
 missions.carMission(rammer.car,{mission:3,cruise:20,style:2});
 missions.step(2);missions.step(2);
 expect(missions.inTempAction(rammer.car)).toBe(false);
 const steer=pedals().steerAngle;
 rammer.raw.collisionAge=.5;
 missions.step(1);
 expect(missions.inTempAction(rammer.car)).toBe(false);
 missions.step(.25);
 expect(missions.inTempAction(rammer.car)).toBe(true);
 expect(pedals()).toMatchObject({steerAngle:-steer,gas:-.5,brake:0});
 expect(missions.mission(rammer.car)).toBe('ramPlayerClose');
 missions.step(1.5);
 expect(missions.inTempAction(rammer.car)).toBe(true);
 rammer.raw.collisionAge=.51;
 missions.step(.25);missions.step(.25);
 expect(missions.inTempAction(rammer.car)).toBe(false);
 expect(pedals().gas).toBeGreaterThan(0);
});

test('close following and stop-for-cars rams do not use the one-second jam recovery',()=>{
 const missions=new ScriptCarMissions(()=>undefined,()=>3/32768),follower=sized(0,0),rammer=sized(0,0),target=sized(0,-6);
 follower.raw.collisionAge=rammer.raw.collisionAge=0;
 missions.player=()=>({position:target.at,velocity:{x:0,y:0,z:0}});
 missions.carMission(follower.car,{mission:53,target:target.car,cruise:20,style:2});
 missions.carMission(rammer.car,{mission:3,cruise:20,style:0});
 missions.step(.25);missions.step(1.25);
 expect(missions.inTempAction(follower.car)).toBe(false);
 expect(missions.inTempAction(rammer.car)).toBe(false);
 missions.step(20.25);
 expect(missions.inTempAction(rammer.car)).toBe(false);
 missions.step(.25);
 expect(missions.inTempAction(rammer.car)).toBe(true);
 expect(missions.inTempAction(follower.car)).toBe(false);
});

test('an escort holds the escorted car’s speed and closes the gap to its station',()=>{
 const missions=new ScriptCarMissions(()=>undefined);
 const leader=sized(0,-20,{x:0,y:0,z:-10}),escort=sized(0,0);
 missions.player=()=>({position:{x:0,y:0,z:-20},velocity:{x:0,y:0,z:0}});
 expect(missions.carMission(escort.car,{mission:31,target:leader.car,cruise:40,style:2})).toBe(true);
 missions.step(1/50);
 expect(missions.mission(escort.car)).toBe('escort');
 // Behind its station (9 units behind the leader, at z=-11), it drives on.
 const drive=escort.raw.autopilot as {native:{gas:number;brake:number}};
 expect(drive.native.gas).toBeGreaterThan(0);
 // Eight units past the station (the leader's 12 less twice the gap) it lets the leader draw ahead.
 escort.at.z=-19;missions.step(1/50);
 expect((escort.raw.autopilot as {native:{gas:number;brake:number}}).native.gas).toBe(0);
});

test('a car that makes no headway through every recovery is set down on its route, out of the player\'s sight',()=>{
 const player={position:{x:0,y:0,z:200},velocity:{x:0,y:0,z:0}};
 const missions=new ScriptCarMissions(()=>undefined),{car:c,raw}=car(0,0);missions.player=()=>player as never;
 let at={x:0,y:0,z:0},rotation={x:0,y:0,z:0,w:1};
 raw.car.body={translation:()=>at,rotation:()=>rotation,linvel:()=>({x:0,y:0,z:0}),setTranslation:(p:any)=>{at={...p};},setRotation:(q:any)=>{rotation={...q};},setLinvel(){},setAngvel(){}} as never;
 missions.gotoCoords(c,{x:0,y:0,z:-500},{cruise:20,style:0});
 const m=(missions as any).missions.get(c);
 // A route link running native north from (0,20) to (0,40).
 const link={from:{position:[0,20,5]},to:{position:[0,40,5]},navigation:{position:[0,30],direction:[0,1],sameLanes:1,oppositeLanes:1},start:{x:0,z:-20},end:{x:0,z:-40},length:20,dx:0,dz:-20};
 m.kind='gotoCoords';m.link=link;m.route=[];
 for(let i=0;i<50*7;i++)missions.step(1/50);
 expect(at).toEqual({x:0,y:0,z:0});
 for(let i=0;i<50*2;i++)missions.step(1/50);
 // On the link's lane point, a unit over the road, facing along it.
 expect(at.y).toBe(6);expect(Math.abs(at.z+30)).toBeLessThan(.01);
 expect((missions as any).unstuck).toBe(1);
 // Within sight of the player it waits.
 player.position={x:0,y:0,z:-5};at={x:0,y:0,z:0};
 for(let i=0;i<50*10;i++)missions.step(1/50);
 expect((missions as any).unstuck).toBe(1);
 // Out of sight but with no collision streamed in under the lane point, it waits too; with some, it is set on it.
 player.position={x:0,y:0,z:200};at={x:0,y:0,z:0};m.link=link;m.route=[];
 const asked:number[]=[];missions.ground=(_x,_z,from)=>{asked.push(from);return undefined;};
 for(let i=0;i<50*10;i++)missions.step(1/50);
 expect((missions as any).unstuck).toBe(1);expect(asked[0]).toBe(9);
 missions.ground=()=>7.5;
 for(let i=0;i<50*10;i++)missions.step(1/50);
 expect((missions as any).unstuck).toBe(2);expect(at.y).toBe(8.5);
});

test.each([[0,0,0],[1,10,10],[2,20,20],[3,20,20],[4,0,0],[5,20,20],[6,10,20]])(
 'road style %i applies the pedestrian and barrier cap (%i) independently of a parked car (%i)',(style,withBarrier,withVehicle)=>{
  const missions=signalMissions([]),{car:c}=signalDriver(),point=(y:number)=>({x:-2.7,y:-y,z:0});
  const rect=(y:number)=>({position:point(y),centre:point(y),front:2.4,back:2.4,halfWidth:1,forward:{x:0,y:-1,z:0},moveSpeed:{x:0,y:0}});
  const drive=missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style});
  const driveLimit=()=>{missions.step(1/50);return drive.roadControl?.trafficSpeed;};
  missions.traffic=()=>[{vehicle:c,...rect(0)},{vehicle:{},...rect(5)}];
  expect(driveLimit()).toBe(withVehicle);
  missions.traffic=undefined;
  missions.roadHazards=()=>({peds:[point(8)],barriers:[]});
  const cap=20*4.6/13;
  expect(driveLimit()).toBeCloseTo(withBarrier===0?cap:withBarrier===10?(20+cap)/2:20);
  expect(c.honkAtPed).toBe(withBarrier<20);
  missions.roadHazards=()=>({peds:[point(8)],barriers:[{position:point(6),centre:point(6),radius:1}]});
  expect(driveLimit()).toBe(withBarrier);
 });

test.each([[6,0.2],[4.5,1]])('a pedestrian %f ahead queues brake %f for four seconds after the road scan',(distance,brake)=>{
 const missions=signalMissions([]),{car:c}=signalDriver();
 const drive=missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:6});
 missions.roadHazards=()=>({peds:[{x:-2.7,y:-distance,z:0}],barriers:[]});
 missions.step(.5);
 expect(drive.roadControl?.trafficSpeed).toBeLessThan(20);
 expect(c.honkAtPed).toBe(true);
 expect(missions.inTempAction(c)).toBe(true);
 missions.roadHazards=undefined;
 missions.step(4); // At expiration the action is still selected.
 expect(c.autopilot?.native).toEqual({steerAngle:0,gas:0,brake,handbrake:false});
 expect(drive.roadControl).toBeUndefined();
 expect(c.honkAtPed).toBe(false);
 expect(missions.inTempAction(c)).toBe(true);
 missions.step(.5);
 expect(c.autopilot?.native?.brake).toBe(brake);
 expect(missions.inTempAction(c)).toBe(false);
 missions.step(.5);
 expect(drive.roadControl?.trafficSpeed).toBe(20);
 expect(c.autopilot?.native?.gas).toBeGreaterThan(0);
});

test('only a reverse action that invokes road following can queue a pedestrian stop, applied next frame',()=>{
 const missions=signalMissions([]),{car:c}=signalDriver();
 missions.gotoCoords(c,{x:0,y:0,z:60},{cruise:20,style:0});
 missions.roadHazards=()=>({peds:[{x:-2.7,y:-4.5,z:0}],barriers:[]});
 missions.tempAction(c,TEMPACT.reverse,2);
 missions.step(1/50);
 expect(c.autopilot?.native?.brake).toBe(.5);
 missions.step(1/50);
 expect(c.autopilot?.native?.brake).toBe(1);
});

test('the traffic scan keeps its last accepted vehicle reference and the next physics frame clears it',()=>{
 const missions=signalMissions([]),{car:c}=signalDriver(),rect={front:2.4,back:2.4,halfWidth:1,forward:{x:0,y:-1,z:0},moveSpeed:{x:0,y:0}},at=(y:number)=>({position:{x:-2.7,y:-y,z:0},centre:{x:-2.7,y:-y,z:0},...rect}),near={},last={},goal={x:0,y:0,z:60};
 missions.traffic=()=>[{vehicle:c,...at(0)},{vehicle:near,...at(5)},{vehicle:last,...at(10)}];
 missions.gotoCoords(c,goal,{cruise:20,style:0});missions.step(1/50);expect(c.obstructingEntity).toBe(last);
 // Reading the reference does not redo the scan: moving a target takes effect at the next controller frame.
 missions.traffic=()=>[{vehicle:c,...at(0)},{vehicle:last,...at(-10)}];expect(c.obstructingEntity).toBe(last);missions.step(1/50);expect(c.obstructingEntity).toBeUndefined();
 missions.traffic=()=>[{vehicle:c,...at(0)},{vehicle:near,...at(5)}];missions.step(1/50);expect(c.obstructingEntity).toBe(near);
 missions.gotoCoords(c,goal,{cruise:20,style:2});missions.step(1/50);expect(c.obstructingEntity).toBeUndefined();
 missions.gotoCoords(c,goal,{cruise:20,style:0,straight:true});missions.step(1/50);expect(c.obstructingEntity).toBeUndefined();
});

test('the racing mission never turns straight near the point; the racing command does without a road route',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,at}=car(0,0);
 // CCarAI::GetCarToGoToCoorsRacing: MISSION_GOTOCOORDINATES_RACING whatever JoinCarWithRoadSystemGotoCoors answers.
 missions.gotoCoords(c,{x:0,y:0,z:-50},{cruise:20,style:0,racing:'always'});
 expect(missions.mission(c)).toBe('gotoCoordsRacing');
 // UpdateCarAI has no case for it: inside the straight-line distance, and inside 3 units, it is still racing.
 at.z=-45;missions.step(1/50);expect(missions.mission(c)).toBe('gotoCoordsRacing');
 at.z=-49;missions.step(1/50);expect(missions.mission(c)).toBe('gotoCoordsRacing');
 // CAR_GOTO_COORDINATES_RACING: STRAIGHTLINE when the join finds no road route.
 const other=car(0,0);
 missions.gotoCoords(other.car,{x:0,y:0,z:-50},{cruise:20,style:0,racing:'orStraight'});
 expect(missions.mission(other.car)).toBe('gotoCoordsStraight');
});

test('the drive-by missions close in at the switch distance and drive 10 units off the target (iOS 0x100199968)',()=>{
 const missions=new ScriptCarMissions(()=>undefined),{car:c,at}=car(0,0);
 const player={position:{x:0,y:0,z:-60},velocity:{x:0,y:0,z:0}};
 missions.player=()=>player as never;
 // DO_DRIVEBY_FARAWAY with no target car or player clears; at the player it drives.
 expect(missions.carMission(c,{mission:61,cruise:20,style:2})).toBe(false);
 expect(missions.carMission(c,{mission:61,cruise:20,style:2,targetPlayer:true})).toBe(true);
 expect(missions.mission(c)).toBe('driveByFar');
 at.z=-45;missions.step(1/50);expect(missions.mission(c)).toBe('driveByClose');
 // Back past the far distance (the straight-line distance and 5) it is FARAWAY again.
 at.z=40;missions.step(1/50);expect(missions.mission(c)).toBe('driveByFar');
});
