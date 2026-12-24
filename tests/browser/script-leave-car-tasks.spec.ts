import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';
/** TASK_EVERYONE_LEAVE_CAR (RYDER3, LA1FIN2, WUZI1), TASK_LEAVE_CAR_AND_FLEE (MUSIC3, BCRASH1, STEAL1) and
 * TASK_GOTO_CAR (CAT1, SYN2, STEAL4). */
test('everyone leaves a car, a rider leaves and flees a point, and a ped goes to a car',async({page})=>{
 test.setTimeout(300000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const w=(fn:string,...args:unknown[])=>page.evaluate(({fn,args})=>(window as any).__game.missionForProfiling().runtime.world[fn](...args),{fn,args});
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().vehicles.create(596,{x:p.x+10,y:-p.z,z:-100},0);});
 await page.waitForFunction(c=>!!(window as any).__game.missionForProfiling().vehicles.entity(c),car,{timeout:60000});
 const driver=await page.evaluate(c=>(window as any).__game.missionForProfiling().peds.createInCar(7,'MALE01',c,'driver'),car);
 const passenger=await page.evaluate(c=>(window as any).__game.missionForProfiling().peds.createInCar(7,'MALE01',c,0),car);
 await page.waitForFunction(([a,b])=>{const m=(window as any).__game.missionForProfiling();return !!m.peds.entity(a)&&!!m.peds.entity(b);},[driver,passenger],{timeout:60000});
 expect(await w('pedVehicle',driver)).toBe(car);expect(await w('pedVehicle',passenger)).toBe(car);
 await page.evaluate(handles=>{
  const g=(window as any).__game,m=g.missionForProfiling(),crowd=g.pedestrians();
  const riders=handles.map(handle=>m.peds.entity(handle)),hear=crowd.hearSoundQuiet.bind(crowd);
  g.__riderDoorSounds=[[],[]];
  crowd.hearSoundQuiet=(event:{source:unknown;level:number})=>{
   const i=riders.indexOf(event.source);
   if(i>=0)g.__riderDoorSounds[i].push(event.level);
   hear(event);
  };
 },[driver,passenger]);
 await w('givePedScriptedTask',-1,{kind:'everyoneLeaveCar',vehicle:car},0x0822);
 await expect.poll(async()=>[await w('pedVehicle',driver),await w('pedVehicle',passenger)],{timeout:30000}).toEqual([undefined,undefined]);
 expect(await page.evaluate(()=>(window as any).__game.__riderDoorSounds)).toEqual([[60],[60]]);
 // Both rebuilt bodies must abandon their on-foot tasks, including persistent wander.
 await page.waitForFunction(ids=>ids.every(id=>(window as any).__game.missionForProfiling().peds.entity(id)),[driver,passenger],{timeout:30000});
 const wander=scmOpcode('TASK_WANDER_STANDARD');
 for(const actor of [driver,passenger])await w('givePedScriptedTask',actor,{kind:'wanderStandard'},wander);
 const statuses=()=>Promise.all([driver,passenger].map(id=>w('scriptTaskStatus',id,wander)));
 await expect.poll(statuses).toEqual([1,1]);
 await w('taskWarpCharIntoCarAsDriver',driver,car);
 await w('taskWarpCharIntoCarAsPassenger',passenger,car,0);
 expect(await statuses()).toEqual([7,7]);
 await page.waitForFunction(ids=>ids.every(id=>(window as any).__game.missionForProfiling().peds.entity(id)),[driver,passenger],{timeout:30000});
 expect(await statuses()).toEqual([7,7]);
 await page.evaluate(({passenger,car,leave,look})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(passenger,{kind:'leaveCar',vehicle:car},leave);
  w.givePedScriptedTask(passenger,{kind:'lookAtPed',target:1,time:3500},look);
 },{passenger,car,leave:scmOpcode('TASK_LEAVE_CAR'),look:scmOpcode('TASK_LOOK_AT_CHAR')});
 await expect.poll(()=>w('pedVehicle',passenger),{timeout:30000}).toBeUndefined();
 // Back out and away from a point beside the car, with 60 units of safe distance.
 const at=await w('vehiclePosition',car) as {x:number;y:number;z:number};
 await w('givePedScriptedTask',driver,{kind:'leaveCarAndFlee',vehicle:car,x:at.x+2,y:at.y,z:at.z},0x0622);
 await expect.poll(()=>w('pedVehicle',driver),{timeout:30000}).toBeUndefined();
 const away=async()=>{const p=await w('pedPosition',driver) as {x:number;y:number};return Math.hypot(p.x-at.x-2,p.y-at.y);};
 await expect.poll(away,{timeout:60000}).toBeGreaterThan(12);
 // The passenger goes to the car and stops inside the radius.
 await w('givePedScriptedTask',passenger,{kind:'gotoCar',vehicle:car,time:-1,radius:3},0x0799);
 await expect.poll(async()=>{const p=await w('pedPosition',passenger) as {x:number;y:number};return Math.hypot(p.x-at.x,p.y-at.y);},{timeout:60000}).toBeLessThan(4.5);
 expect(errors).toEqual([]);
});

test('a sensible exit waits for its own car and canceling get-out releases the seat',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded,{},{timeout:60000});
 const handles=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.state().player.position;
  const at={x:p.x+8,y:-p.z+7,z:p.y};
  const car=m.vehicles.create(400,at,90),other=m.vehicles.create(400,{...at,x:at.x-8},90);
  const driver=m.peds.create(4,'MALE01',{...at,x:at.x-4});
  return {car,other,driver};
 });
 await page.waitForFunction(({car,other,driver})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.entity(car)&&m.vehicles.entity(other)&&m.peds.entity(driver);
 },handles,{timeout:45000});
 await page.evaluate(({car,driver})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(driver,car),handles);
 await page.waitForFunction(({driver})=>(window as any).__game.missionForProfiling().peds.entity(driver)?.rider,handles);
 const waiting=await page.evaluate(({car,other,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(car);
  w.setVehicleCruiseSpeed(car,15);
  c.car.body.setLinvel({x:-7,y:0,z:0},true);
  w.givePedScriptedTask(driver,{kind:'leaveAnyCar'},0x0633);
  const observed={step:m.runners.get(driver)?.step?.kind,vehicle:w.pedVehicle(driver),cruise:g.scriptCars().autopilotSettings(c).cruiseSpeed};
  w.warpPedIntoCar(driver,other);
  return observed;
 },handles);
 expect(waiting).toEqual({step:'slowing',vehicle:handles.car,cruise:0});
 await expect.poll(()=>page.evaluate(({other,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return {seated:m.peds.rideOf(driver)?.vehicle===other&&!!m.peds.entity(driver)?.rider,
   status:m.runtime.world.scriptTaskStatus(driver,0x0633)};
 },handles)).toEqual({seated:true,status:7});
 await page.evaluate(({other,driver})=>(window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(driver,{kind:'leaveCar',vehicle:other},0x05cd),handles);
 const canceled=await page.waitForFunction(({other,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(other);
  if(!c.driverLeaving||!g.carEntry().npcPoses().some(({pose}:any)=>pose.car===c&&pose.seconds>0))return;
  w.clearPedTasks(driver);
  return {seated:w.pedVehicle(driver),status:w.scriptTaskStatus(driver,0x05cd),held:c.holdForEntry,leaving:c.driverLeaving,out:c.driverOut};
 },handles,{timeout:15000});
 expect(await canceled.jsonValue()).toEqual({seated:handles.other,status:7,held:false,leaving:false,out:false});
 const immediate=await page.evaluate(({other,driver})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(other);
  c.car.body.setLinvel({x:-7,y:0,z:0},true);
  w.givePedScriptedTask(driver,{kind:'leaveCarImmediately',vehicle:other},0x0622);
  return {step:m.runners.get(driver)?.step?.kind,seated:!!m.peds.rideOf(driver)};
 },handles);
 expect(immediate).toEqual({step:'settle',seated:false});
});

test('an immediate task clear frees only the named NPC seat and preserves the occupant',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const car=m.vehicles.create(596,{x:p.x+10,y:-p.z,z:-100},0);
  await m.vehicles.whenSettled(car);
  return {car,driver:m.peds.createInCar(7,'MALE01',car,'driver'),passenger:m.peds.createInCar(7,'MALE01',car,0)};
 });
 await page.waitForFunction(({driver,passenger})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(driver)&&!!m.peds.entity(passenger);
 },ids);
 const seat=await page.evaluate(({car,driver,passenger})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.setPedHealth(passenger,78);w.addArmourToPed(passenger,23);
  w.clearPedTasks(passenger);
  const stayed=w.pedVehicle(passenger)===car;
  w.clearPedTasksImmediately(passenger);
  return {stayed,vacant:!m.peds.seatTaken(car,0)&&w.pedVehicle(passenger)===undefined,driving:w.vehicleDriver(car)===driver};
 },ids);
 expect(seat).toEqual({stayed:true,vacant:true,driving:true});
 await page.waitForFunction(({passenger})=>!!(window as any).__game.missionForProfiling().peds.entity(passenger)?.actor,ids);
 expect(await page.evaluate(({car,driver,passenger})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.clearPedTasksImmediately(driver);
  return {health:w.pedHealth(passenger),armour:w.pedArmour(passenger),free:!m.peds.seatTaken(car,'driver')};
 },ids)).toEqual({health:78,armour:23,free:true});
});
