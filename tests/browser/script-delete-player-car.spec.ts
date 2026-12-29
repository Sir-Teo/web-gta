import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** DELETE_CAR on the car the player drives: CVehicle's destructor flags its driver (FlagToDestroyWhenNextProcessed),
 * which leaves the player out of it where he sat. The car used to go with him still counted in it, and the next
 * frame's reads of its freed body broke the physics world for good. */
test('a script deletes the car the player is driving and he is left standing where he sat',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().vehicles.create(400,{x:p.x+6,y:-p.z,z:-100},0);});
 await page.waitForFunction((h:number)=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car,{timeout:60000});
 const {occupied,left,seat,aboard,at}=await page.evaluate(car=>{
  const world=(window as any).__game.missionForProfiling().runtime.world;
  world.warpPedIntoCar(1,car);
  const occupied=world.pedVehicle(1),seat=world.vehiclePosition(car),aboard=world.pedPosition(1);
  world.deleteVehicle(car);
  return {occupied,seat,aboard,left:world.pedVehicle(1),at:world.pedPosition(1)};
 },car);
 expect(occupied).toBe(car);
 expect(aboard).toEqual(seat);
 expect(left).toBeUndefined();
 expect(Math.hypot(at.x-seat.x,at.y-seat.y)).toBeLessThan(3);
 // The world goes on: he walks, and nothing faulted.
 await page.waitForTimeout(2000);
 const s=await page.evaluate(()=>{const s=(window as any).__game.state();return {faults:s.subsystemFaults,onFoot:s.nativeCar?.occupied??false};});
 expect(s.faults).toEqual([]);expect(s.onFoot).toBe(false);
 expect(errors).toEqual([]);
});

test('a mission can still turn and place its passenger after deleting the return car',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state().player.grounded);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(492,{x:p.x+6,y:-p.z,z:-100},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 const rider=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.warpPedIntoCar(1,h);
  return m.peds.createInCar(4,'MALE01',h,0);
 },car);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),rider);
 const result=await page.evaluate(({car,rider})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.vehiclePosition(car);
  m.peds.setHealth(rider,77);
  // GROVE2, PC offsets 2572226–2572375. The player leaves first.
  w.warpPedFromCarToCoord(1,p.x-6,p.y,p.z);
  w.deleteVehicle(car);
  w.givePedScriptedTask(1,{kind:'turnToFaceEntity',target:rider},0);
  w.setPedCoordinates(rider,p.x-4,p.y,p.z);
  w.setCharHeading(rider,74);
  return {x:p.x-4,seat:w.pedVehicle(rider),alive:m.peds.exists(rider),car:m.vehicles.exists(car)};
 },{car,rider});
 expect(result).toMatchObject({alive:true,car:false});
 expect(result.seat).toBeUndefined();
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),rider);
 const end=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.givePedScriptedTask(h,{kind:'turnToFaceEntity',target:1},0);
  return {x:w.pedPosition(h).x,hp:m.peds.healthOf(h),faults:g.state().subsystemFaults};
 },rider);
 expect(end.x).toBeCloseTo(result.x,1);
 expect(end.hp).toBe(77);
 expect(end.faults).toEqual([]);
});

test('High Noon can read the dead driver’s last pose after deleting the Buffalo',async({page})=>{
 test.setTimeout(120000);
 const warnings:string[]=[];
 page.on('console',msg=>{if(msg.text().includes('Removed Rapier body used'))warnings.push(msg.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state().player.grounded);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(402,{x:p.x+6,y:-p.z,z:-100},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 const driver=await page.evaluate(h=>(window as any).__game.missionForProfiling().peds.createInCar(4,'MALE01',h,'driver'),car);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),driver);
 const result=await page.evaluate(({car,driver})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.vehiclePosition(car);
  w.setCarCoordinatesNoOffset(car,p.x+7,p.y+4,p.z);
  w.setVehicleHeading(car,72);
  m.peds.kill(driver);
  const position=w.vehiclePosition(car),heading=w.pedHeading(driver);
  // VCR2 +2907 and Android VCRASH2 +2911 query the corpse in the same tick.
  w.deleteVehicle(car);
  const dead=w.deadPedCoordinates(driver),after=w.pedHeading(driver);
  w.deletePed(driver);
  return {position,heading,dead,after,held:!!m.peds.entity(driver)};
 },{car,driver});
 expect(result.dead).toEqual(result.position);
 expect(result.after).toBeCloseTo(result.heading,4);
 expect(result.held).toBe(false);
 expect(warnings).toEqual([]);
});

test('deleting a pursuit vehicle retires its unclaimed driver and passenger after the script tick',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state().player.grounded);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(492,{x:p.x+6,y:-p.z,z:-100},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 const riders=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling();
  return [m.peds.createInCar(4,'MALE01',h,'driver'),m.peds.createInCar(4,'MALE01',h,0)];
 },car);
 await page.waitForFunction(ids=>ids.every(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)),riders);
 const detached=await page.evaluate(({car,riders})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  // FARLIE4 deletes seven pursuit vehicles without placing their occupants.
  w.deleteVehicle(car);
  return riders.map(h=>w.pedExists(h)&&w.pedVehicle(h)===undefined&&Number.isFinite(w.pedPosition(h).x));
 },{car,riders});
 expect(detached).toEqual([true,true]);
 await page.waitForFunction(ids=>ids.every(h=>!(window as any).__game.missionForProfiling().peds.exists(h)),riders);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
