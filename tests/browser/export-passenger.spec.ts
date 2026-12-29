import {expect,test} from '@playwright/test';
import {startExports,confirmExport} from './easterBasin';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('the ship waits until a mission passenger leaves before accepting an unattended export',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await startExports(page);
 const car=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const id=w.createCar(402,-1577.94,52.63,16.328);
  await m.vehicles.whenSettled(id);w.setVehicleHeading(id,315);
  const passenger=w.createCharInsideCar(id,4,7,0);
  // Releasing the vehicle does not release the actor in the first passenger seat.
  w.markVehicleNoLongerNeeded(id);
  return {id,passenger,guard:m.peds.protectedOccupant(id),
   nearest:w.getRandomCarInSphereNoSave(-1577.94,52.63,16.328,4,-1),
   box:w.getRandomCarOfTypeInAreaNoSave(-1581,49,-1574,56,402),
   angled:w.getRandomCarOfTypeInAngledAreaNoSave(-1581,49,-1574,49,7,402),
   claim:w.getRandomCarOfTypeInArea(-1581,49,-1574,56,402)};
 });
 expect(car).toMatchObject({guard:true,nearest:-1,box:-1,angled:-1,claim:-1});
 const read=()=>page.evaluate(({passenger,id})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {now:g.gameTimeMs(),exists:m.vehicles.exists(id),passenger:m.peds.exists(passenger),seat:m.peds.rideOf(passenger)?.vehicle,
   candidate:r.globals.getInt32(192,true),control:m.playerControl,money:g.sim.money,count:r.game.stats.get(213),
   failed:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 },car);
 const start=(await read()).now;
 await expect.poll(async()=>(await read()).now-start).toBeGreaterThan(2100);
 expect(await read()).toMatchObject({exists:true,passenger:true,seat:car.id,control:true,count:0,money:1000,candidate:-1});
 const released=await page.evaluate(p=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.removePedFromCarMaintainPosition(p);w.setPedCoordinates(p,-1578.163,65,16.328);
  return [w.getRandomCarInSphereNoSave(-1577.94,52.63,16.328,4,-1),
   w.getRandomCarOfTypeInAreaNoSave(-1581,49,-1574,56,402),
   w.getRandomCarOfTypeInAngledAreaNoSave(-1581,49,-1574,49,7,402)];
 },car.passenger);
 expect(released).toEqual([car.id,car.id,car.id]);
 await confirmExport(page,info,402);
 await expect.poll(read,{timeout:16000}).toMatchObject({count:1,money:36000,control:true,passenger:true,exists:false,failed:[],skips:[],faults:[]});
 expect(errors).toEqual([]);
});
