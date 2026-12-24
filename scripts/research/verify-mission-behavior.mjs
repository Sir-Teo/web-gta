// Exercise individual task instructions in isolation. The actor and ped target are fixtures. Other
// variables start at zero, and the mission's control flow is deliberately absent.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {dirname} from 'node:path';
import {withSources} from '../port/ts.mjs';

const output=process.argv[2]??'artifacts/port/behavior/probes.json';
const bytes=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
// These existing integration tests execute the original bytes with specialized
// fixtures. Match exact sites so a new use of the opcode cannot inherit credit.
const scenarios={
 TASK_GREET_PARTNER:['script-partner-greet',1671665],
 TASK_COMPLEX_PICKUP_OBJECT:['script-complex-object-pickup',1987144,2104683,2109688],
 TASK_JETPACK:['script-jetpack',2029496,2035634],
 TASK_DIVE_FROM_ATTACHMENT_AND_GET_UP:['attached-dive',2089844],
 TASK_USE_ATTRACTOR:['script-attractor-query',2203304,2205644],
};
const tests=['mission-behavior','mission-arrival','mission-vehicles','scm-ped-pool','script-driveby-native-collision','android-mission-orders',...Object.values(scenarios).map(([test])=>test)];
const suite=spawnSync(process.execPath,['node_modules/vitest/vitest.mjs','run',...tests.map(test=>'tests/'+test+'.test.ts')],{stdio:'inherit'});
if(suite.error)throw suite.error;

const targets=new Set(['TASK_GOTO_CHAR','TASK_GOTO_CHAR_OFFSET','TASK_FOLLOW_FOOTSTEPS','TASK_FLEE_CHAR','TASK_FLEE_CHAR_ANY_MEANS','TASK_CHAR_ARREST_CHAR','TASK_KILL_CHAR_ON_FOOT','TASK_KILL_CHAR_ON_FOOT_TIMED','TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING',
 'TASK_TURN_CHAR_TO_FACE_CHAR','TASK_CHAT_WITH_CHAR','TASK_LOOK_AT_CHAR','TASK_SMART_FLEE_CHAR','TASK_AIM_GUN_AT_CHAR','TASK_SHOOT_AT_CHAR']);
const variable=p=>[2,3,7,8].includes(p?.type);
const boarding=new Set(['TASK_ENTER_CAR_AS_DRIVER','TASK_ENTER_CAR_AS_PASSENGER']);
const warps=new Set(['TASK_WARP_CHAR_INTO_CAR_AS_DRIVER','TASK_WARP_CHAR_INTO_CAR_AS_PASSENGER']);
const vehicles=new Set(['TASK_LEAVE_CAR_AND_FLEE','TASK_LEAVE_CAR','TASK_LEAVE_CAR_IMMEDIATELY','TASK_CAR_DRIVE_TO_COORD','TASK_CAR_TEMP_ACTION',
 'TASK_CAR_MISSION','TASK_CAR_DRIVE_WANDER','TASK_DRIVE_POINT_ROUTE','TASK_DRIVE_POINT_ROUTE_ADVANCED','TASK_SHUFFLE_TO_NEXT_CAR_SEAT']);
const driving=new Set([...vehicles,'TASK_LEAVE_ANY_CAR','TASK_DRIVE_BY','TASK_EVERYONE_LEAVE_CAR']);
const vehicleTargets=new Set([...vehicles,...boarding,'TASK_DESTROY_CAR','TASK_LOOK_AT_VEHICLE','TASK_GOTO_CAR']);
const objects=new Set(['TASK_PICK_UP_OBJECT','TASK_LOOK_AT_OBJECT','TASK_GO_TO_OBJECT']);
const settings=new Set(['decisionMaker','threatScanner','ignoreWeaponRange','kindaStayInSamePlace']);
const walkingRoutes=new Set(['TASK_FOLLOW_POINT_ROUTE','TASK_FOLLOW_PATROL_ROUTE']);
const drivingRoutes=new Set(['TASK_DRIVE_POINT_ROUTE','TASK_DRIVE_POINT_ROUTE_ADVANCED']);
const secondary=new Set(['TASK_PLAY_ANIM_SECONDARY','TASK_STAY_IN_SAME_PLACE','TASK_USE_MOBILE_PHONE',
 'TASK_LOOK_AT_CHAR','TASK_LOOK_AT_COORD','TASK_LOOK_AT_VEHICLE','TASK_LOOK_AT_OBJECT']);
const supported=new Map(Object.entries({
 TASK_SAY:'say',TASK_PLAY_ANIM_SECONDARY:'secondaryAnim',TASK_LEAVE_CAR_AND_FLEE:'leaveCar',
 TASK_FOLLOW_POINT_ROUTE:'followRoute',TASK_FOLLOW_PATROL_ROUTE:'followRoute',TASK_DRIVE_POINT_ROUTE:'carDriveToCoord',
 TASK_DRIVE_POINT_ROUTE_ADVANCED:'carDriveToCoord',TASK_CAR_MISSION:'carMission',TASK_CAR_DRIVE_WANDER:'carDriveWander',
 TASK_SHUFFLE_TO_NEXT_CAR_SEAT:'shuffle',TASK_LEAVE_CAR_IMMEDIATELY:'leaveCar',TASK_EVERYONE_LEAVE_CAR:'leaveCar',
 TASK_PICK_UP_OBJECT:'pickUpObject',TASK_GO_TO_OBJECT:'gotoObject',TASK_LOOK_AT_OBJECT:'lookAtPoint',
 TASK_SET_CHAR_DECISION_MAKER:'decisionMaker',TASK_TOGGLE_PED_THREAT_SCANNER:'threatScanner',TASK_SET_IGNORE_WEAPON_RANGE_FLAG:'ignoreWeaponRange',
 TASK_GO_TO_COORD_WHILE_SHOOTING:'goToPointShooting',TASK_GO_TO_COORD_WHILE_AIMING:'goToPointShooting',
 TASK_GOTO_CHAR:'gotoPed',TASK_GOTO_CHAR_OFFSET:'gotoPed',TASK_FOLLOW_FOOTSTEPS:'gotoPed',
 TASK_DESTROY_CAR:'destroyCar',TASK_LOOK_AT_VEHICLE:'lookAtPoint',TASK_GOTO_CAR:'goToPoint',
 TASK_FLEE_CHAR:'smartFlee',TASK_FLEE_CHAR_ANY_MEANS:'smartFlee',TASK_DEAD:'die',TASK_CHAR_ARREST_CHAR:'arrestPed',
 TASK_CLIMB:'jump',TASK_JUMP:'jump',TASK_DUCK:'duck',TASK_SIT_DOWN:'sitDown',TASK_SWIM_TO_COORD:'swim',
 TASK_CHAR_SLIDE_TO_COORD:'goToPoint',TASK_CHAR_SLIDE_TO_COORD_AND_PLAY_ANIM:'goToPoint',
 TASK_WEAPON_ROLL:'roll',TASK_FALL_AND_GET_UP:'fallAndGetUp',TASK_DIVE_AND_GET_UP:'diveAndGetUp',
 TASK_SCRATCH_HEAD:'playAnim',TASK_LOOK_ABOUT:'playAnim',TASK_HANDS_UP:'playAnim',TASK_TIRED:'playAnim',
 TASK_SHAKE_FIST:'playAnim',TASK_COWER:'playAnim',TASK_USE_ATM:'playAnim',TASK_FOLLOW_PATH_NODES_TO_COORD_WITH_RADIUS:'followNodeRoute',
 TASK_LEAVE_ANY_CAR:'leaveCar',TASK_ENTER_CAR_AS_DRIVER:'enterCar',TASK_ENTER_CAR_AS_PASSENGER:'enterCar',
 TASK_CAR_TEMP_ACTION:'carTempAction',TASK_GO_TO_COORD_ANY_MEANS:'goToPoint',TASK_KINDA_STAY_IN_SAME_PLACE:'kindaStayInSamePlace',
 TASK_GO_STRAIGHT_TO_COORD:'goToPoint',TASK_FOLLOW_PATH_NODES_TO_COORD:'followNodeRoute',
 TASK_PLAY_ANIM:'playAnim',TASK_PLAY_ANIM_NON_INTERRUPTABLE:'playAnim',TASK_PLAY_ANIM_WITH_FLAGS:'playAnim',
 TASK_ACHIEVE_HEADING:'achieveHeading',TASK_PAUSE:'standStill',TASK_STAND_STILL:'standStill',
 TASK_TOGGLE_DUCK:'duck',TASK_WANDER_STANDARD:'wander',TASK_DRIVE_BY:'driveBy',TASK_LEAVE_CAR:'leaveCar',TASK_CAR_DRIVE_TO_COORD:'carDriveToCoord',
 TASK_KILL_CHAR_ON_FOOT:'killPed',TASK_KILL_CHAR_ON_FOOT_TIMED:'killPed',TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING:'killPed',
 TASK_TURN_CHAR_TO_FACE_CHAR:'achieveHeading',TASK_TURN_CHAR_TO_FACE_COORD:'achieveHeading',
 TASK_CHAT_WITH_CHAR:'chat',TASK_LOOK_AT_CHAR:'lookAt',TASK_LOOK_AT_COORD:'lookAtPoint',
 TASK_AIM_GUN_AT_CHAR:'gunAt',TASK_SHOOT_AT_CHAR:'gunAt',TASK_AIM_GUN_AT_COORD:'gunAt',TASK_SHOOT_AT_COORD:'gunAt',
 TASK_SMART_FLEE_CHAR:'smartFlee',TASK_SMART_FLEE_POINT:'smartFlee',TASK_FLEE_POINT:'smartFlee',
 TASK_DIE:'die',TASK_DIE_NAMED_ANIM:'die',TASK_STAY_IN_SAME_PLACE:'stayInSamePlace',TASK_USE_MOBILE_PHONE:'mobilePhone'
}));

await withSources(async load=>{
 const {readScmHeader,decodeScmInstructions}=await load('/src/assets/scm.ts');
 const {ScmMission}=await load('/src/simulation/ScmMission.ts');
 const {ScmThread}=await load('/src/engine/ScmThread.ts');
 const {actorStates,inspectActors}=await load('/tests/missionBehavior.ts');
 const {scmOpcode}=await load('/src/engine/scmOpcodes.ts');
 const header=readScmHeader(bytes),position={x:0,y:0,z:1};
 const {WorldPedestrians}=await load('/src/simulation/WorldPedestrians.ts');
 // Exercise the live order interpreter for instant settings and route construction.
 const crowd=Object.create(WorldPedestrians.prototype);
 crowd.clock=0;
 crowd.resolveScriptPed=handle=>m.pedByHandle(handle);
 const foot={health:100,mission:true,actor:{player:{position}}},rider={health:100};
 const points=[{x:12,y:6,z:3},{x:20,y:7,z:3}];
 const patrol=points.map((p,i)=>({...p,animationFile:'PED',animationName:i?'IDLE_HBHB':''}));
 const car={},targetCar={};
 const legs=[],speech=[];
 function receive(p,orders){
  p.orders=orders;p.order=orders[0];
  if(settings.has(p.order.kind)||p.order.kind==='followRoute'||p.order.kind==='say')crowd.giveSequence(p,orders,false);
  else if(p.order.kind==='pickUpObject')p.order.take();
 }
 function vehicleTask(kind){
  rider.order={kind};rider.active=true;
  return {running:()=>rider.active,cancel:()=>rider.active=false};
 }
 const host={
  scriptPedArea:()=>0,setScriptPedArea(){},removeScriptPed(){},setScriptPedHealth:(p,h)=>p.health=h,
  spawnScriptPedInCar:async(_type,_model,car,seat)=>({car,seat}),
  sayPedContext:(phrase,_at,ped)=>{speech.push({phrase,ped});return -1;},
  playSecondaryAnimation:(p,clip)=>{p.effect='secondaryAnim';p.gesture=clip;},
  triggerScriptLook:(p,look)=>{
   const previous=p.look;
   crowd.triggerScriptLook(p,look);
   if(p.look&&p.look!==previous)p.effect=look.kind;
  },
  playerPed:()=>({position}),reseatScriptOccupant:()=>true,scriptVehicleMaximumPassengers:()=>3,
  animateScriptOccupantShuffle:()=>vehicleTask('shuffle'),
  startScriptVehicleMissionTask:(c,options)=>{
   // TASK_CAR_MISSION can also request cruise, including with no target car.
   const {kind}=options;
   if(kind==='carDriveWander'&&options.mission!==1)throw Error('wander must use cruise');
   const task=vehicleTask(kind);
   Object.assign(rider.order,{car:c,...options});
   return task;
  },
  stopScriptVehicle:()=>{rider.active=false;},
  setScriptPedDecisionMaker:(p,index)=>p.decisionMaker=index,
  scriptVehiclePosition:()=>position,scriptVehicleHeading:()=>0,scriptVehicleAlive:()=>true,groundLevel:()=>0,
  setScriptVehicleAutopilot(){},startScriptVehicleCoordinateTask:(c,goal,o)=>{legs.push({goal,through:o.throughPoint});return vehicleTask('carDriveToCoord');},
  scriptVehicleTempAction:()=>vehicleTask('carTempAction'),animateScriptOccupantExit:()=>vehicleTask('leaveCar'),
  scriptPedAlive:()=>true,scriptPedHealth:p=>p.health,scriptPedHeading:()=>0,scriptPedPosition:()=>position,
  giveScriptPedSequence:receive,
  usePedMobilePhone:p=>p.effect='mobilePhone',setScriptPedFlag:(p,name,value)=>{p.effect=name;crowd.setFlag(p,name,value);},
  giveScriptPedOrder:(p,order)=>receive(p,[order]),clearScriptPedTasks:p=>{p.order=p.sequence=p.orders=undefined;},
  scriptPedHasOrder:p=>p===rider&&p.order?.kind!=='smartFlee'?p.active:p.health>0&&!!p.order&&!p.order.isDefault&&p.order.kind!=='wander',
  clearScriptPedDriveBy:p=>p.active=false,
  setScriptPedDriveBy:(p,task)=>{
   p.active=true;p.order=task;
   return {running:()=>p.active,cancel:()=>p.active=false};
  }
 };
 const m=new ScmMission(bytes,{infoLabels:['TEST'],population:[]},host),world=m.runtime.world;
 const vehicle=m.vehicles.handleFor(car,400),targetVehicle=m.vehicles.handleFor(targetCar,401);
 const object=m.runtime.game.objects.create(123,position,{external:false,missionCleanup:false});
 const onFoot=m.peds.adopt(foot,4,7,position,0),inCar=m.peds.borrowDriver(rider,4,7,vehicle);
 const locals=new DataView(new ArrayBuffer(header.missionLocals*4)),globals=new Uint8Array(header.globalBytes+8);
 function instruction(site){
  const code=new Uint8Array(site.end-site.offset+2);
  code.set(bytes.subarray(site.offset,site.end));code[code.length-2]=0x4e;
  const thread=new ScmThread(code,0,0,locals,{game:m.runtime.game,world,objectNames:header.objectNames,startScript(){}},globals);
  globals.fill(0);new Uint8Array(locals.buffer).fill(0);
  return thread;
 }
 async function probeWarp(site){
  const actor=m.peds.adopt({health:100},4,7,position,0);
  const thread=instruction(site),wander=scmOpcode('TASK_WANDER_STANDARD');
  thread.writeInt(site.parameters[0],actor);thread.writeInt(site.parameters[1],targetVehicle);
  const requested=site.name.endsWith('DRIVER')?'driver':thread.readInt(site.parameters[2]);
  // An empty target car with no previous boarding order has seat 0 free.
  const seat=requested===-1?0:requested;
  try{
   world.givePedScriptedTask(actor,{kind:'wanderStandard'},wander);
   m.processTaskRecords();
   if(world.scriptTaskStatus(actor,wander)!==1)return 'wander setup failed';
   thread.run(0,2);
   const body=await m.peds.pool.whenSettled(actor);
   m.processTaskRecords();
   const ride=m.peds.rideOf(actor);
   if(body?.car!==targetCar||body.seat!==seat||ride?.vehicle!==targetVehicle||ride.seat!==seat)return 'warp lost seat';
   if(world.scriptTaskStatus(actor,-1)!==7)return 'previous task survived warp';
  }finally{m.peds.delete(actor);}
 }
 function probe(site,seated=false){
  const riding=driving.has(site.name)||seated;
  const actor=riding?inCar:onFoot,p=riding?rider:foot;
  p.flags={};p.decisionMaker=p.threatScanner=undefined;p.active=false;
  m.peds.seatPopulationPed(inCar,vehicle,'driver');
  if(riding&&(m.peds.entity(actor)!==rider||m.peds.driverOf(vehicle)!==actor))throw Error('Missing driver fixture for '+site.name);
  speech.length=legs.length=0;
  const {game}=m.runtime;
  game.route=points.map(p=>({...p}));game.patrolRoute=patrol.map(p=>({...p}));
  const recorded=!variable(site.parameters[0]),opcode=recorded?scmOpcode('PERFORM_SEQUENCE_TASK'):site.opcode;
  const status=()=>world.scriptTaskStatus(actor,opcode);
  const tick=()=>{m.processRunners(1/30);m.processTaskRecords();};
  const thread=instruction(site);
  if(!recorded)thread.writeInt(site.parameters[0],site.name==='TASK_EVERYONE_LEAVE_CAR'?vehicle:actor);
  if(targets.has(site.name)&&variable(site.parameters[1]))thread.writeInt(site.parameters[1],inCar);
  if(site.name==='TASK_GO_TO_COORD_WHILE_SHOOTING'||site.name==='TASK_GO_TO_COORD_WHILE_AIMING')thread.writeInt(site.parameters[7],inCar);
  if(site.name==='TASK_SET_CHAR_DECISION_MAKER')thread.writeInt(site.parameters[1],65539);
  if(objects.has(site.name))thread.writeInt(site.parameters[1],object.handle);
  if(site.name==='TASK_CAR_MISSION'&&variable(site.parameters[2]))thread.writeInt(site.parameters[2],targetVehicle);
  if(vehicleTargets.has(site.name)&&variable(site.parameters[1]))thread.writeInt(site.parameters[1],vehicle);
  const sequences=m.runtime.game.sequences,slot=recorded?sequences.open():undefined;
  const effect=!recorded&&secondary.has(site.name);
  p.health=100;
  try{
   if(effect){
    p.effect=undefined;
    world.givePedScriptedTask(actor,{kind:'standStill',time:1000},scmOpcode('TASK_STAND_STILL'));
    tick();
   }
   thread.run(0,2);
   // Changing the scratch route after dispatch must not mutate a recorded order.
   game.route.length=0;game.patrolRoute.length=0;
   if(recorded){
    sequences.close(slot);
    const {sequence}=sequences.sequenceFor(slot);
    if(speech.length)return 'speech during recording';
    if(sequence.tasks.length!==1)return 'missing sequence step';
    world.givePedSequence(actor,sequence.tasks,false,opcode);
   }
   if(effect){
    tick();
    if(p.effect!==supported.get(site.name))return 'missing side effect';
    if(site.name.startsWith('TASK_LOOK_AT_')&&(status()!==7||p.order?.kind!=='standStill'))return 'look took primary task';
    if(p.effect==='secondaryAnim'){
     const clip=p.gesture,args=site.parameters;
     if(clip.name!==thread.text(args[1])||clip.file!==thread.text(args[2])||clip.hold!==!!thread.readInt(args[7])||
      clip.seconds!==(thread.readInt(args[8])<0?Infinity:thread.readInt(args[8])/1000))return 'secondary animation parameters';
    }
    if(world.scriptTaskStatus(actor,scmOpcode('TASK_STAND_STILL'))!==1)return 'secondary replaced primary';
    return;
   }
   const expected=site.name==='TASK_GO_TO_COORD_ANY_MEANS'&&thread.readInt(site.parameters[5])===-1?'followNodeRoute':supported.get(site.name);
   const arg=n=>thread.readInt(site.parameters[n]);
   if(expected==='say'){
    tick();tick();
    if(speech.length!==1||speech[0].ped!==p||speech[0].phrase!==arg(1))return 'speech context missing or repeated';
    if(status()!==7)return 'unavailable speech blocked sequence';
    return;
   }
   if(settings.has(expected)){
    tick();
    if(status()!==7)return 'instant setting still active';
    if(expected==='decisionMaker'&&p.decisionMaker!==3)return 'decision maker lost';
    if(expected==='threatScanner'&&(!p.threatScanner||['onFoot','inCar','duringScriptTask'].some((k,i)=>p.threatScanner[k]!==!!arg(i+1))))return 'threat scanner lost';
    if(expected==='kindaStayInSamePlace'||expected==='ignoreWeaponRange'){
     if(p.flags[expected]!==!!arg(1))return 'ped flag lost';
    }
    if(seated&&m.peds.rideOf(actor)?.seat!=='driver')return 'setting displaced driver';
    return;
   }
   if(expected==='pickUpObject'){
    if(object.heldBy?.ped!==actor||object.heldBy.node!==arg(5)||object.heldBy.flags!==arg(6)||object.usesCollision)return 'pickup attachment';
    if(!recorded&&status()!==7)return 'pickup replaced primary task';
    return;
   }
   if(p.order?.kind!==expected)return 'wrong order: '+p.order?.kind;
   if(walkingRoutes.has(site.name)){
    const route=p.orders[0];
    if(route.mode!==arg(2)||route.moveState!==arg(1)||route.points.length!==2||route.points.some((pt,i)=>pt.x!==points[i].x||pt.y!==points[i].y||pt.z!==points[i].z))return 'route changed';
    if(site.name==='TASK_FOLLOW_PATROL_ROUTE'&&route.anims?.[1]?.name!==patrol[1].animationName)return 'patrol animation lost';
   }
   if(expected==='carMission'){
    // Multiple operands may reference one local (including element zero of
    // an array). Compare with the final bound value of the target operand.
    const target=arg(2)===-1?undefined:m.vehicles.entity(arg(2));
    if(p.order.car!==car||p.order.target!==target||p.order.mission!==arg(3)||p.order.style!==arg(5))return 'wrong vehicle mission';
   }
   if(expected==='carDriveWander'&&(p.order.car!==car||p.order.style!==arg(3)))return 'wrong driving style';
   if(expected==='goToPointShooting'&&(p.order.target!==inCar||!!p.order.aimOnly!==(site.name==='TASK_GO_TO_COORD_WHILE_AIMING')))return 'moving aim target';
   if(site.name==='TASK_CHAR_SLIDE_TO_COORD_AND_PLAY_ANIM'&&p.orders.map(o=>o.kind).join()!=='goToPoint,achieveHeading,playAnim')return 'slide animation sequence';
   if(site.name==='TASK_CHAR_SLIDE_TO_COORD'&&p.orders[1]?.kind!=='slideToCoord')return 'slide sequence';
   if(boarding.has(site.name)){
    const seat=site.name==='TASK_ENTER_CAR_AS_DRIVER'?'driver':thread.readInt(site.parameters[3]);
    if(p.order.vehicle!==vehicle||p.order.seat!==seat)return 'wrong boarding target';
   }
   if(targets.has(site.name)&&'target' in p.order&&p.order.target!==arg(1))return 'wrong target';
   if(status()!==0)return 'missing assignment';
   tick();
   // WorldPedestrians.applyOrder hands a sequence back to ambient AI on wander.
   if(recorded&&site.name==='TASK_WANDER_STANDARD')return status()===7?undefined:'wander sequence did not release';
   if(status()!==1)return 'task missing while running';
   if(riding){
    if(site.name==='TASK_LEAVE_CAR_AND_FLEE'){
     m.peds.beginPopulationExit(actor);p.active=false;tick();tick();
     const flee=p.order;
     if(status()!==1||flee?.kind!=='smartFlee'||flee.from.x!==thread.readFloat(site.parameters[2])||
      flee.from.y!==thread.readFloat(site.parameters[3])||flee.safe!==60||flee.seconds!==1000)return 'flee handoff';
     p.order=undefined;
    }
    if(drivingRoutes.has(site.name)){
     p.active=false;tick();
     if(status()!==1||legs.length!==2||!legs[0].through||legs[1].through||legs.some((leg,i)=>leg.goal.x!==points[i].x||leg.goal.y!==points[i].y))return 'route handoff';
    }
    p.active=false;tick();
    if(status()!==7)return 'completed vehicle task still active';
    if(expected==='shuffle'&&m.peds.rideOf(actor)?.seat!==0)return 'shuffle lost seat';
   }else{
    p.health=0;p.order=undefined;tick();
    const issue=inspectActors(actorStates(m),33).find(i=>i.actor===actor);
    if(issue)return issue.reason;
    if(status()!==7)return 'unfinished after death';
   }
  }finally{
   if(recorded){sequences.close(slot);sequences.clear(slot);}
   if(object.heldBy)m.dropHeldObject(actor,true);
   // The next probe reuses this body. An immediate clear removes the
   // occupant and starts constructing a different body on foot.
   p.health=100;world.clearPedTasks(actor);
  }
 }
 const missions=[];
 for(const [id,{start,end}] of header.missions.entries()){
  const ops=decodeScmInstructions(bytes,start,end);
  const name=ops.find(i=>i.name==='SCRIPT_NAME')?.parameters[0].value;
  const result={id,name,sites:0,tested:0,sequenceSteps:0,scenarios:[],untested:{},issues:[]};
  for(const site of ops){
   if(!site.name.startsWith('TASK_'))continue;
   result.sites++;
   const scenario=scenarios[site.name];
   if(scenario?.includes(site.offset)){
    result.scenarios.push({command:site.name,offset:site.offset,file:'tests/'+scenario[0]+'.test.ts'});
    continue;
   }
   const recorded=site.parameters[0]?.value===-1;
   if((!supported.has(site.name)&&!warps.has(site.name))||(!variable(site.parameters[0])&&!recorded)||
    (targets.has(site.name)&&!variable(site.parameters[1])&&site.parameters[1].value!==1)){
    result.untested[site.name]=(result.untested[site.name]??0)+1;continue;
   }
   result.tested++;if(recorded)result.sequenceSteps++;
   let reason;
   try{
    reason=warps.has(site.name)?await probeWarp(site):probe(site);
    if(!reason&&settings.has(supported.get(site.name))){
     const seated=probe(site,true);if(seated)reason='seated '+seated;
    }
   }catch(error){reason=String(error);}
   if(reason)result.issues.push({offset:site.offset,command:site.name,reason});
  }
  missions.push(result);
 }
 const sum=fn=>missions.reduce((n,m)=>n+fn(m),0);
 const totals={blocks:missions.length,withTasks:sum(m=>+(m.sites>0)),exercised:sum(m=>+(m.tested>0)),sites:sum(m=>m.sites),
  tested:sum(m=>m.tested),scenarioSites:sum(m=>m.scenarios.length),suitePassed:suite.status===0,
  untested:sum(m=>m.sites-m.tested-m.scenarios.length),sequenceSteps:sum(m=>m.sequenceSteps),issues:sum(m=>m.issues.length),affected:sum(m=>+(m.issues.length>0))};
 mkdirSync(dirname(output),{recursive:true});
 writeFileSync(output,JSON.stringify({totals,missions},null,2)+'\n');
 console.log(totals,output);
 if(totals.issues||!totals.tested||!totals.suitePassed||totals.untested)process.exitCode=1;
});
