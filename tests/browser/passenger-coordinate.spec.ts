import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const DRIVE=0x05d1,SEQ=0x0618;
type Crew={car:number;driver:number;ped:number;seat:number};

test.beforeEach(()=>test.setTimeout(90000));

async function stage(page:Page,seat:number,driver:'npc'|'empty'|'player'|'cop'='npc'):Promise<Crew>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const car=await page.evaluate(model=>(window as any).__game.missionForProfiling().vehicles.create(model,{x:2485,y:-1732.25,z:-100},90),driver==='cop'?596:400);
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.entity(h);
  return c?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(c);
 },car);
 const crew=await page.evaluate(({car,driver,seat})=>{
  const m=(window as any).__game.missionForProfiling();
  if(driver==='player')m.runtime.world.warpPedIntoCar(1,car);
  const wheel=driver==='cop'?m.peds.createInCar(6,280,car,'driver'):
   driver==='npc'?m.peds.createInCar(4,18,car,'driver'):driver==='player'?1:-1;
  return {car,driver:wheel,ped:m.peds.createInCar(4,20,car,seat),seat};
 },{car,driver,seat});
 await page.waitForFunction(({ped,driver})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.entity(ped)&&(driver<=1||m.peds.entity(driver));
 },crew);
 return crew;
}

function read(page:Page,crew:Crew,opcode=DRIVE,playerOpcode?:number){
 return page.evaluate(({crew:{car,ped},opcode,playerOpcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(car);
  const a=g.scriptCars().missions.get(c);
  return {driver:w.vehicleDriver(car),seat:m.peds.rideOf(ped)?.seat,car:w.pedVehicle(ped),x:c.car.body.translation().x,
   target:a?.goal.x,cruise:a?.cruise,style:a?.style,kind:a?.kind,scripted:!!c.scriptDriven,
   playerStatus:playerOpcode&&w.scriptTaskStatus(1,playerOpcode),phase:g.carEntry().phase,
   progress:w.pedSequenceProgress(ped),status:w.scriptTaskStatus(ped,opcode),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{crew,opcode,playerOpcode});
}

for(const driver of ['npc','empty'] as const)test('a passenger keeps their seat on an unnamed route '+(driver==='npc'?'with a driver':'with an empty driver seat'),async({page})=>{
 const crew=await stage(page,driver==='npc'?2:0,driver);
 await page.evaluate(({ped})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  const task={kind:'carDriveToCoord',vehicle:-1,x:2460,y:-1732.25,z:13,speed:13,driveStyle:2,model:-1,drivingStyle:2};
  w.givePedSequence(ped,[task,{...task,x:2430,speed:15}],false,0x0618);
 },crew);
 const seated={driver:crew.driver,seat:crew.seat,car:crew.car,errors:[],faults:[]};
 console.log('start',driver,JSON.stringify(await read(page,crew,SEQ)));
 await expect.poll(()=>read(page,crew,SEQ),{timeout:2500}).toMatchObject({...seated,progress:0,target:2460,status:1,cruise:13,style:2});
 await expect.poll(()=>read(page,crew,SEQ),{timeout:14000}).toMatchObject({...seated,progress:1,target:2430,status:1,cruise:15,style:2});
 const next=await read(page,crew,SEQ);
 console.log('next',driver,JSON.stringify(next));
 expect(next.x).toBeLessThan(2465);
 await expect.poll(()=>read(page,crew,SEQ),{timeout:14000}).toMatchObject({...seated,progress:-1,status:7});
 const done=await read(page,crew,SEQ);
 console.log('done',driver,JSON.stringify(done));
 expect(done.x).toBeLessThan(2434);
});

test('INTRO1 coordinate command on a staged passenger sets up the named car without moving seats',async({page})=>{
 const crew=await stage(page,0);
 await page.evaluate(async({car,ped})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const t=r.start(0,[],{space:new Uint8Array([...bytes.slice(472960,472995),0x4e,0]),mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(66*4,ped,true);
  t.locals.setInt32(77*4,car,true);
  while(r.active.some((a:any)=>a.thread===t))await new Promise(resolve=>requestAnimationFrame(resolve));
 },crew);
 const seated={driver:crew.driver,seat:crew.seat,car:crew.car,errors:[],faults:[]};
 console.log('INTRO1',JSON.stringify(await read(page,crew)));
 await expect.poll(()=>read(page,crew),{timeout:2500}).toMatchObject({...seated,status:1,target:expect.closeTo(2466.27,2),cruise:2,style:2});
 await page.evaluate(ped=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(ped),crew.ped);
 await expect.poll(()=>read(page,crew)).toMatchObject({...seated,status:7,kind:'none'});
});

test('a passenger route hands the wheel back to CJ after cancellation',async({page})=>{
 const crew=await stage(page,0,'player');
 await page.evaluate(({car,ped})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:car,x:2430,y:-1732.25,z:13,speed:13,driveStyle:2,model:-1,drivingStyle:2},0x05d1);
 },crew);
 const seated={driver:1,seat:0,car:crew.car,errors:[],faults:[]};
 await expect.poll(()=>read(page,crew),{timeout:3000}).toMatchObject({...seated,status:1,target:2430,scripted:true});
 await expect.poll(async()=>(await read(page,crew)).x,{timeout:6500}).toBeLessThan(2479);
 await page.evaluate(ped=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(ped),crew.ped);
 await expect.poll(()=>read(page,crew)).toMatchObject({...seated,status:7,scripted:false});
});

for(const playerOpcode of [DRIVE,0x0603])test('a passenger replaces CJ’s '+(playerOpcode===DRIVE?'05D1':'0603')+' route and keeps the autopilot until cancellation',async({page})=>{
 const crew=await stage(page,0,'player');
 const sample=()=>read(page,crew,DRIVE,playerOpcode);
 const drive=(ped:number,x:number,speed:number,opcode:number)=>page.evaluate(({car,ped,x,speed,opcode})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  if(opcode===0x0603){
   w.setVehicleCruiseSpeed(car,speed);
   w.givePedScriptedTask(ped,{kind:'goToCoordAnyMeans',vehicle:-1,x,y:-1732.25,z:13,speed:4},opcode);
  }else w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:car,x,y:-1732.25,z:13,speed,driveStyle:2,model:-1,drivingStyle:2},opcode);
 },{car:crew.car,ped,x,speed,opcode});
 // Superseding 0603 must not trigger its normal leave-car and walk leg.
 const seated={driver:1,seat:0,car:crew.car,phase:'seated',errors:[],faults:[]};
 await drive(1,2460,7,playerOpcode);
 await expect.poll(sample).toMatchObject({...seated,playerStatus:1,target:2460,cruise:7,scripted:true});
 await drive(crew.ped,2430,13,DRIVE);
 const active={...seated,status:1,playerStatus:7,target:2430,cruise:13,scripted:true};
 await expect.poll(sample,{timeout:3000}).toMatchObject(active);
 const handedOff=await sample();
 console.log('CJ to passenger',JSON.stringify(handedOff));
 await expect.poll(async()=>(await sample()).x,{timeout:6500}).toBeLessThan(handedOff.x-6);
 expect(await sample()).toMatchObject(active);
 await page.evaluate(ped=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(ped),crew.ped);
 await expect.poll(sample).toMatchObject({...seated,status:7,playerStatus:7,scripted:false});
});

test('the driver can replace a passenger cruise without the stale order cancelling the new route',async({page})=>{
 const crew=await stage(page,0);
 await page.evaluate(({car,ped})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(ped,{kind:'carDriveWander',vehicle:car,speed:11,drivingMode:2},0x05d2);
 },crew);
 await expect.poll(()=>read(page,crew,0x05d2),{timeout:2500}).toMatchObject({status:1,seat:0,kind:'cruise',cruise:11});
 await page.evaluate(({car,ped,driver})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(driver,{kind:'carDriveToCoord',vehicle:car,x:2430,y:-1732.25,z:13,speed:13,driveStyle:2,model:-1,drivingStyle:2},0x05d1);
  w.clearPedTasks(ped);
 },crew);
 await expect.poll(()=>read(page,crew,0x05d2)).toMatchObject({status:7,driver:crew.driver,seat:0,target:2430,cruise:13,errors:[],faults:[]});
 await expect.poll(async()=>(await read(page,crew)).x,{timeout:6000}).toBeLessThan(2479);
});

for(const lock of [5,2])test('deleting the driver abandons the car and respects lock mode '+lock,async({page})=>{
 const crew=await stage(page,0);
 const readCar=()=>page.evaluate(({car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(car);
  return {driver:w.vehicleDriver(car),engine:c.engineOn,lock:w.vehicleDoorLockStatus(car),locked:c.locked,
   active:g.scriptCars().carTaskRunning(c),abandoned:c.abandoned,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },crew);
 await page.evaluate(({car,driver,lock})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleDoorLock(car,lock);
  w.setVehicleMission(car,11);
  w.givePedScriptedTask(driver,{kind:'carDriveToCoord',vehicle:car,x:2430,y:-1732.25,z:13,speed:13,driveStyle:2,model:-1,drivingStyle:2},0x05d1);
 },{...crew,lock});
 await expect.poll(()=>read(page,{...crew,ped:crew.driver})).toMatchObject({status:1,target:2430});
 await page.evaluate(ped=>(window as any).__game.missionForProfiling().runtime.world.deletePed(ped),crew.ped);
 expect(await readCar()).toMatchObject({driver:crew.driver,engine:true,active:true,locked:true,lock});
 await page.evaluate(driver=>(window as any).__game.missionForProfiling().runtime.world.deletePed(driver),crew.driver);
 console.log('deleted driver',lock,JSON.stringify(await readCar()));
 await expect.poll(readCar,{timeout:2000}).toMatchObject({driver:-1,engine:false,active:false,abandoned:true,
  lock:lock===5?1:2,locked:lock===2,errors:[],faults:[]});
});

test('deleting a police driver clears law-enforcement status without removing the passenger',async({page})=>{
 const crew=await stage(page,0,'cop');
 const after=await page.evaluate(({car,ped,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(car);
  c.lawEnforcer=true;
  w.setVehicleDoorLock(car,5);
  w.deletePed(driver);
  return {law:c.lawEnforcer,engine:c.engineOn,lock:w.vehicleDoorLockStatus(car),driver:w.vehicleDriver(car),
   passenger:w.pedVehicle(ped),seat:m.peds.rideOf(ped)?.seat,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },crew);
 expect(after).toEqual({law:false,engine:false,lock:1,driver:-1,passenger:crew.car,seat:0,errors:[],faults:[]});
});
