import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** TASK_ENTER_CAR_AS_PASSENGER and TASK_ENTER_CAR_AS_DRIVER on a car the script made: the ped runs to the seat's door
 * and gets in, and the timed form sets a ped still on its way into the seat when its time runs out. */
test('script peds get into a script car as passenger and driver',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await expect.poll(async()=>await page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),p=game.state().player.position;
  // The car faces north (a heading of nothing), so its front passenger door is on the east, the rider's side.
  return {car:m.vehicles.create(400,{x:p.x+10,y:-p.z,z:p.y},0),rider:m.peds.create(4,'MALE01',{x:p.x+14,y:-p.z,z:p.y}),
   driver:m.peds.create(4,'MALE01',{x:p.x-25,y:-p.z,z:p.y})};
 });
 await page.waitForFunction(({car,rider,driver}:{car:number;rider:number;driver:number})=>{const m=(window as any).__game.missionForProfiling();return !!(m.vehicles.entity(car)&&m.peds.entity(rider)&&m.peds.entity(driver));},made,{timeout:45000});
 const PASSENGER=0x05ca,DRIVER=0x05cb;
 const status=(handle:number,opcode:number)=>page.evaluate(({handle,opcode})=>(window as any).__game.missionForProfiling().runtime.world.scriptTaskStatus(handle,opcode),{handle,opcode});
 const ride=(handle:number)=>page.evaluate((handle:number)=>(window as any).__game.missionForProfiling().peds.rideOf(handle)??null,handle);
 await page.evaluate(({car,rider,driver,PASSENGER,DRIVER})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,time:-1,seat:0},PASSENGER);
  // 25 units off with half a second: the timed task sets it in.
  w.givePedScriptedTask(driver,{kind:'enterCarAsDriver',vehicle:car,time:500},DRIVER);
 },{...made,PASSENGER,DRIVER});
 await expect.poll(()=>ride(made.driver),{timeout:10000}).toEqual({vehicle:made.car,seat:'driver'});
 await expect.poll(()=>ride(made.rider),{timeout:30000}).toEqual({vehicle:made.car,seat:0});
 await expect.poll(()=>status(made.rider,PASSENGER),{timeout:10000}).toBe(7);
 await expect.poll(()=>status(made.driver,DRIVER),{timeout:10000}).toBe(7);
 // TASK_LEAVE_CAR and TASK_LEAVE_ANY_CAR: both are set down on foot beside the car, and the tasks end.
 const LEAVE=0x05cd,LEAVE_ANY=0x0633;
 await page.evaluate(({car,rider,driver,LEAVE,LEAVE_ANY})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(rider,{kind:'leaveCar',vehicle:car},LEAVE);w.givePedScriptedTask(driver,{kind:'leaveAnyCar'},LEAVE_ANY);
 },{...made,LEAVE,LEAVE_ANY});
 await expect.poll(()=>Promise.all([ride(made.rider),ride(made.driver)]),{timeout:10000}).toEqual([null,null]);
 await page.waitForFunction(({rider,driver}:{rider:number;driver:number})=>{const m=(window as any).__game.missionForProfiling(),a=m.peds.entity(rider),b=m.peds.entity(driver);return !!(a?.actor&&b?.actor);},made,{timeout:30000});
 const beside=await page.evaluate(({car,rider,driver})=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.positionOf(car);
  const d=(h:number)=>{const q=m.peds.positionOf(h);return Math.hypot(q.x-c.x,q.y-c.y);};
  return {rider:d(rider),driver:d(driver)};
 },made);
 expect(beside.rider).toBeLessThan(4);expect(beside.driver).toBeLessThan(4);
 expect(beside.rider).toBeGreaterThan(.8);expect(beside.driver).toBeGreaterThan(.8);
 await expect.poll(()=>status(made.rider,LEAVE),{timeout:10000}).toBe(7);
 await expect.poll(()=>status(made.driver,LEAVE_ANY),{timeout:10000}).toBe(7);
 expect(errors).toEqual([]);
});

test('a passenger can reach the door when a standing pedestrian is in the way',async({page})=>{
 test.setTimeout(95000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),p=game.state().player.position;
  const at={x:p.x+10,y:-p.z,z:p.y};
  return {car:m.vehicles.create(400,at,0),rider:m.peds.create(4,'MALE01',{...at,x:at.x+5}),
   bystander:m.peds.create(4,'MALE01',{...at,x:at.x+7})};
 });
 await page.waitForFunction(({car,rider,bystander})=>{
  const m=(window as any).__game.missionForProfiling(),vehicle=m.vehicles.entity(car);
  return vehicle&&!vehicle.waitingForCollision&&m.peds.entity(rider)?.actor&&m.peds.entity(bystander)?.actor;
 },made,{timeout:45000});
 await page.evaluate(({car,rider,bystander})=>{
  const game=(window as any).__game,m=game.missionForProfiling(),w=m.runtime.world;
  const door=game.pedestrians().resolveScriptVehicle(car).doorPoint(0);
  // Approach parallel to the passenger side, with room for the bystander to move past the door.
  const feet=(handle:number)=>m.peds.entity(handle).actor.player.position.y;
  w.setPedCoordinates(bystander,door.x+.08,-door.z-.45,feet(bystander));
  w.setPedCoordinates(rider,door.x,-door.z-2.5,feet(rider));
  w.givePedScriptedTask(bystander,{kind:'standStill',time:-1},0x05ba);
 },made);
 const position=()=>page.evaluate(bystander=>{
  const m=(window as any).__game.missionForProfiling(),ped=m.peds.entity(bystander);
  return {point:m.peds.positionOf(bystander),health:ped.health,task:ped.order?.kind};
 },made.bystander);
 await page.waitForTimeout(750);
 const before=await position();
 await page.evaluate(({car,rider})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,time:-1,seat:0},0x05ca);
 },made);
 // Observe the contact impulse toward the door while the passenger is still on foot.
 await page.waitForFunction(({rider,bystander})=>{
  const m=(window as any).__game.missionForProfiling();
  return !m.peds.rideOf(rider)&&m.peds.entity(bystander).impulse.z<-.2;
 },made,{timeout:5000});
 await expect.poll(()=>page.evaluate(rider=>(window as any).__game.missionForProfiling().peds.rideOf(rider),made.rider),
  {timeout:10000}).toEqual({vehicle:made.car,seat:0});
 const bystander=await position();
 expect(bystander.point.y).toBeGreaterThan(before.point.y+.15);
 expect(bystander).toMatchObject({health:100,task:'standStill'});
});

test('timed passenger tasks respect CJ’s seat and claim an empty seat only once',async({page})=>{
 test.setTimeout(95000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const actors=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const car=w.createCar(400,p.x+8,p.y+8,p.z);
  const riders=[0,1,2].map(i=>m.peds.create(4,'MALE01',{x:p.x-8,y:p.y+i*3,z:p.z}));
  return {car,riders};
 });
 await page.waitForFunction(({car,riders})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.vehicles.entity(car)&&riders.every(ped=>!!m.peds.entity(ped));
 },actors);
 const enter=({car,riders}:typeof actors,seat=0)=>page.evaluate(({car,riders,seat})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  for(const rider of riders)w.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,time:0,seat},0x05ca);
 },{car,riders,seat});
 const status=(riders:number[])=>page.evaluate(riders=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return riders.map(ped=>({task:w.scriptTaskStatus(ped,0x05ca),ride:m.peds.rideOf(ped)??null}));
 },riders);
 await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCarAsPassenger(1,car,0),actors.car);
 const frontPassenger=()=>page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.pedInPassengerSeat(car,0),actors.car);
 expect(await frontPassenger()).toBe(1);
 await enter({...actors,riders:actors.riders.slice(0,1)});
 await expect.poll(()=>status(actors.riders.slice(0,1))).toEqual([{task:7,ride:null}]);
 expect(await frontPassenger()).toBe(1);
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
  w.warpPedFromCarToCoord(1,p.x-5,p.y,p.z-1);
 });
 const competing=actors.riders.slice(1);
 await enter({...actors,riders:competing});
 await expect.poll(async()=>(await status(competing)).map(row=>row.task)).toEqual([7,7]);
 expect((await status(competing)).flatMap(row=>row.ride?[row.ride]:[])).toEqual([{vehicle:actors.car,seat:0}]);
 const front=await frontPassenger();
 expect(competing).toContain(front);
 const remaining=actors.riders.filter(ped=>ped!==front);
 await enter({...actors,riders:remaining},-1);
 await expect.poll(async()=>(await status(remaining)).map(row=>row.ride?.seat).sort()).toEqual([1,2]);
 expect(await frontPassenger()).toBe(front);
 expect(errors).toEqual([]);
});
