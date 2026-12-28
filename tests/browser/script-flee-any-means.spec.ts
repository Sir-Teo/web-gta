import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {scmOpcode} from '../../src/engine/scmOpcodes';

const flee=scmOpcode('TASK_FLEE_CHAR_ANY_MEANS'),sequence=scmOpcode('PERFORM_SEQUENCE_TASK');

// TASK_FLEE_CHAR_ANY_MEANS at PC 1628064 / Android 1686905.
const flight={kind:'fleePedAnyMeans',threat:1,radius:200,time:9999999,shootWhileFleeing:true,shootTime:3000,shootRecoverTime:1000,stealCarDistance:10};

async function makeDriver(page:Page,model=575){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const actors=await page.evaluate(async model=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const car=w.createCar(model,2456,-1657,13.3);
  await m.vehicles.whenSettled(car);
  w.setVehicleHeading(car,90);
  return {car,driver:w.createCharInsideCar(car,4,147,'driver')};
 },model);
 await page.waitForFunction(({car,driver})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(driver)&&m.runtime.world.pedVehicle(driver)===car;
 },actors);
 return actors;
}

test('a rider can flee from a moving Pizzaboy without being struck by the departing bike',async({page})=>{
 test.setTimeout(120000);
 const actors=await makeDriver(page,448);
 // Load the Pizzaboy group before the moving jump starts.
 await page.waitForFunction(({car})=>{
  const g=(window as any).__game;
  return g.bikeMount().ready(g.missionForProfiling().vehicles.entity(car));
 },actors);
 const before=await page.evaluate(({car,driver,sequence,task})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.setPedCoordinates(1,2460,-1664,12.35);
  w.setVehicleHeading(car,86.8);w.setVehicleForwardSpeed(car,18);
  const hp=m.peds.healthOf(driver);
  w.givePedSequence(driver,[{kind:'leaveCarImmediately',vehicle:car},task],true,sequence);
  return hp;
 },{...actors,sequence,task:flight});
 const read=()=>page.evaluate(({car,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(driver);
  const a=w.pedPosition(driver),b=w.vehiclePosition(car);
  return {ride:w.pedVehicle(driver),hp:m.peds.healthOf(driver),step:w.pedSequenceProgress(driver),
   order:p?.order?.kind,ignored:!!p?.ignoredVehicle,weapon:p?.lastWeaponDamage,
   rolling:!!p?.bikeRoll,clip:p?.view?.reactionName,
   distance:Math.hypot(a.x-b.x,a.y-b.y),faults:g.state().subsystemFaults};
 },actors);
 // The bike clears the walker well before JumpOut finishes. The
 // sequence stays on step 0 through the rest of BIKEv_getoffBACK.
 await expect.poll(read,{timeout:12000,intervals:[50]}).toMatchObject({
  ride:undefined,hp:before,step:0,rolling:true,clip:'bikev_getoffback',faults:[]});
 await expect.poll(async()=>(await read()).distance,{timeout:12000}).toBeGreaterThan(4);
 await expect.poll(read,{timeout:12000}).toMatchObject({
  ride:undefined,hp:before,step:1,order:'smartFlee',rolling:false,ignored:false,faults:[]});
});

for(const queued of [false,true])test(`a fleeing driver keeps the wheel and cruises away (${queued?'sequence':'direct command'})`,async({page})=>{
 test.setTimeout(120000);
 const actors=await makeDriver(page);
 const opcode=queued?sequence:flee;
 await page.evaluate(({driver,queued,opcode,task})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  if(queued)w.givePedSequence(driver,[task],false,opcode);
  else w.givePedScriptedTask(driver,task,opcode);
 },{...actors,opcode,queued,task:flight});
 const read=()=>page.evaluate(({car,driver,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car);
  return {ride:w.pedVehicle(driver),status:w.scriptTaskStatus(driver,opcode),speed:w.vehicleSpeed(car),
   mission:g.scriptCars().mission(v),...g.scriptCars().autopilotSettings(v),faults:g.state().subsystemFaults};
 },{...actors,opcode});
 await expect.poll(read,{timeout:5000}).toMatchObject({ride:actors.car,status:1,mission:'cruise',cruiseSpeed:40,drivingStyle:3,faults:[]});
 await expect.poll(async()=>(await read()).speed,{timeout:10000}).toBeGreaterThan(2);
 expect(await read()).toMatchObject({ride:actors.car,status:1});
});

test('SYND4 orders the driver out before the armed escape on foot',async({page})=>{
 test.setTimeout(120000);
 const actors=await makeDriver(page);
 // A new getaway car can interrupt the burst. Exercise that branch in
 // driver-selection and give this timing check a clear street.
 await stageGroveStreet(page);
 await page.evaluate(({car,driver,sequence,task})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedCoordinates(1,2460,-1664,12.35);
  w.givePedWeapon(driver,28,100);w.setPedCurrentWeapon(driver,28);
  w.givePedSequence(driver,[{kind:'leaveCarImmediately',vehicle:car},task],true,sequence);
 },{...actors,sequence,task:flight});
 const read=()=>page.evaluate(({driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(driver);
  return {step:w.pedSequenceProgress(driver),ride:w.pedVehicle(driver),
   order:p?.order?.kind,pose:w.pedPosition(driver),ammo:p?.totalAmmo,
   phase:p?.fleePlayer?.shooting?.phase,faults:g.state().subsystemFaults};
 },actors);
 await expect.poll(read,{timeout:10000}).toMatchObject({ride:undefined,step:1,order:'smartFlee',phase:'burst'});
 const start=await read();
 await expect.poll(async()=>{
  const q=await read();
  return q.ammo<100&&Math.hypot(q.pose.x-start.pose.x,q.pose.y-start.pose.y)>1;
 },{timeout:6000,intervals:[200]}).toBe(true);
 await expect.poll(read,{timeout:5000,intervals:[100]}).toMatchObject({step:1,phase:'recover',faults:[]});
});

async function addPassenger(page:Page,car:number){
 const passenger=await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.createCharInsideCar(car,4,18,0),car);
 await page.waitForFunction(({car,passenger})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(passenger)&&m.runtime.world.pedVehicle(passenger)===car;
 },{passenger,car});
 return passenger;
}

test('a passenger ordering an escape keeps their seat and the driver at the wheel',async({page})=>{
 test.setTimeout(90000);
 const {car,driver}=await makeDriver(page,400),passenger=await addPassenger(page,car);
 await page.evaluate(({passenger,task,sequence})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedSequence(passenger,[task],false,sequence);
 },{passenger,task:flight,sequence});
 const read=()=>page.evaluate(({car,passenger,sequence})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car);
  return {driver:m.peds.driverOf(car),ride:w.pedVehicle(passenger),seat:m.peds.rideOf(passenger)?.seat,
   step:w.pedSequenceProgress(passenger),status:w.scriptTaskStatus(passenger,sequence),speed:w.vehicleSpeed(car),
   mission:g.scriptCars().mission(v),...g.scriptCars().autopilotSettings(v),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{car,passenger,sequence});
 await expect.poll(read,{timeout:3500}).toMatchObject({driver,ride:car,seat:0,step:0,status:1,mission:'cruise',
  cruiseSpeed:40,drivingStyle:3,errors:[],faults:[]});
 await expect.poll(async()=>(await read()).speed,{timeout:8000}).toBeGreaterThan(2);
 expect(await read()).toMatchObject({driver,ride:car,seat:0,step:0});
});

test('a seated escape does not reclaim the wheel from a later passenger order',async({page})=>{
 test.setTimeout(90000);
 const {car,driver}=await makeDriver(page,400),passenger=await addPassenger(page,car);
 const wander=scmOpcode('TASK_CAR_DRIVE_WANDER');
 const ids={car,driver,passenger,sequence,wander};
 await page.evaluate(({driver,task,sequence})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedSequence(driver,[task,{kind:'leaveAnyCar'}],false,sequence);
 },{driver,task:flight,sequence});
 const read=()=>page.evaluate(({car,driver,passenger,sequence,wander})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car);
  return {driver:m.peds.driverOf(car),seat:m.peds.rideOf(passenger)?.seat,step:w.pedSequenceProgress(driver),
   first:w.scriptTaskStatus(driver,sequence),later:w.scriptTaskStatus(passenger,wander),
   ...g.scriptCars().autopilotSettings(v),faults:g.state().subsystemFaults};
 },ids);
 await expect.poll(read).toMatchObject({first:1,step:0,cruiseSpeed:40,drivingStyle:3});
 await page.evaluate(({car,passenger,wander})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(passenger,{kind:'carDriveWander',vehicle:car,speed:12,drivingMode:2},wander);
 },ids);
 await expect.poll(read,{timeout:3000}).toMatchObject({driver,seat:0,step:0,first:1,later:1,cruiseSpeed:12,drivingStyle:2,faults:[]});
});

async function makeRunner(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ped=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.peds.create(4,18,{x:2485,y:-1732.25,z:g.sim.player.position.y});
 });
 await page.waitForFunction(ped=>!!(window as any).__game.missionForProfiling().peds.entity(ped),ped);
 return ped;
}

test('a non-shooting escape sprints along pedestrian links until the script clears it',async({page})=>{
 test.setTimeout(90000);
 const ped=await makeRunner(page);
 await page.evaluate(({ped,task,flee})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  g.placePlayer(2500,g.groundAt(2500,1732.25,20)+.025,1732.25);
  // Short radius and timer distinguish the two native children. The
  // non-attacking WanderFlee constructor accepts neither parameter.
  w.givePedScriptedTask(ped,{...task,shootWhileFleeing:false,radius:1,time:50,stealCarDistance:50},flee);
 },{ped,task:flight,flee});
 const read=()=>page.evaluate(({ped,flee})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(ped);
  return {active:p.flee>0,sprinting:p.gait>p.runSpeed,linked:!!p.target&&!!p.previousNode,
   status:m.runtime.world.scriptTaskStatus(ped,flee),gun:!!p.fleePlayer?.shooting,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{ped,flee});
 await expect.poll(read,{timeout:4500}).toMatchObject({active:true,sprinting:true,linked:true,status:1,gun:false,errors:[],faults:[]});
 await page.evaluate(ped=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(ped),ped);
 await expect.poll(read,{timeout:2500}).toMatchObject({active:false,sprinting:false,status:7,gun:false});
});

test('removing the threat ends a seated flight and releases the sequence',async({page})=>{
 test.setTimeout(90000);
 const {car,driver}=await makeDriver(page,400);
 const threat=await addPassenger(page,car);
 await page.evaluate(({driver,threat,task,sequence})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedSequence(driver,[{...task,threat},{kind:'standStill',time:-1}],false,sequence);
 },{driver,threat,sequence,task:flight});
 const read=()=>page.evaluate(({car,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return {ride:w.pedVehicle(driver),step:w.pedSequenceProgress(driver),mission:g.scriptCars().mission(m.vehicles.entity(car)),
   errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{car,driver});
 await expect.poll(read).toMatchObject({ride:car,step:0,mission:'cruise'});
 await page.evaluate(threat=>(window as any).__game.missionForProfiling().runtime.world.deletePed(threat),threat);
 await expect.poll(read,{timeout:2500}).toMatchObject({ride:car,step:1,errors:[],faults:[]});
 expect((await read()).mission).not.toBe('cruise');
});

for(const immediate of [false,true])test('clearing an active burst stops the escape '+(immediate?'immediately':'normally'),async({page})=>{
 test.setTimeout(90000);
 const actors=await makeDriver(page);
 await stageGroveStreet(page);
 await page.evaluate(({car,driver,sequence,task})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedCoordinates(1,2460,-1664,12.35);
  w.givePedWeapon(driver,28,100);w.setPedCurrentWeapon(driver,28);
  w.givePedSequence(driver,[{kind:'leaveCarImmediately',vehicle:car},task],true,sequence);
 },{...actors,sequence,task:flight});
 await page.waitForFunction(({driver})=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(driver);
  return p?.fleePlayer?.shooting?.phase==='burst'&&p.totalAmmo<100;
 },actors,{timeout:8000});
 const at=await page.evaluate(({driver,immediate})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  if(immediate)w.clearPedTasksImmediately(driver);else w.clearPedTasks(driver);
  return g.gameTimeMs();
 },{...actors,immediate});
 const read=()=>page.evaluate(({driver,sequence})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(driver);
  return {time:g.gameTimeMs(),active:p.flee>0,gun:!!p.fleePlayer?.shooting,ammo:p.totalAmmo,
   status:w.scriptTaskStatus(driver,sequence),step:w.pedSequenceProgress(driver),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{...actors,sequence});
 await expect.poll(read).toMatchObject({active:false,gun:false,status:7,step:-1,errors:[],faults:[]});
 const stopped=await read();
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+750,at);
 expect((await read()).ammo).toBe(stopped.ammo);
});

test('finishing an armed escape on foot advances the sequence',async({page})=>{
 test.setTimeout(90000);
 const actors=await makeDriver(page);
 await stageGroveStreet(page);
 await page.evaluate(({car,driver,sequence,task})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedWeapon(driver,28,100);w.setPedCurrentWeapon(driver,28);
  w.givePedSequence(driver,[{kind:'leaveCarImmediately',vehicle:car},
   {...task,time:1200,stealCarDistance:500},{kind:'standStill',time:-1}],false,sequence);
 },{...actors,sequence,task:flight});
 const read=()=>page.evaluate(({driver,sequence})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(driver);
  return {step:w.pedSequenceProgress(driver),order:p?.order?.kind,active:p?.flee>0,
   gun:!!p?.fleePlayer?.shooting,status:w.scriptTaskStatus(driver,sequence),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{...actors,sequence});
 await expect.poll(read).toMatchObject({step:1,order:'smartFlee',active:true,gun:true,status:1});
 await expect.poll(read).toMatchObject({step:2,order:'standStill',active:false,gun:false,status:1,errors:[],faults:[]});
});

test('an armed runner starting outside the threat radius must also clear the starting point',async({page})=>{
 test.setTimeout(90000);
 const ped=await makeRunner(page);
 const start=await page.evaluate(({ped,task,sequence})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  g.placePlayer(2500,g.groundAt(2500,1732.25,20)+.025,1732.25);
  w.givePedWeapon(ped,28,100);w.setPedCurrentWeapon(ped,28);
  w.givePedSequence(ped,[{...task,radius:5,stealCarDistance:50},{kind:'standStill',time:-1}],false,sequence);
  return w.pedPosition(ped);
 },{ped,task:flight,sequence});
 const read=()=>page.evaluate(({ped,start})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,at=w.pedPosition(ped),p=m.peds.entity(ped);
  return {step:w.pedSequenceProgress(ped),gun:!!p.fleePlayer?.shooting,
   moved:Math.hypot(at.x-start.x,at.y-start.y,at.z-start.z),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{ped,start});
 await expect.poll(read).toMatchObject({step:0,gun:true});
 await expect.poll(read,{timeout:8000}).toMatchObject({step:1,gun:false,errors:[],faults:[]});
 const end=await read();
 console.log('safe distance',JSON.stringify(end));
 expect(end.moved).toBeGreaterThan(5);
});
