import {test,expect} from '@playwright/test';
import {startAtPine,saveAtDisc,play} from './angelPine';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('Angel Pine saves parked script vehicles without reusing released or occupied handles',async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await startAtPine(page,13);
 const fixture=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const ids=[405,402,461,411,400,445].map((model,i)=>{
   const x=-2020+i*5,y=-2525;
   return w.createCar(model,x,y,g.groundAt(x,-y,31.5)??30.3);
  });
  await Promise.all(ids.map(id=>m.vehicles.whenSettled(id)));
  const [released,car,bike,occupied,claimed,driven]=ids;
  w.markVehicleNoLongerNeeded(released);
  w.setVehicleHeading(car,47);w.changeVehicleColour(car,11,3);w.setVehicleHealth(car,714);
  const buffalo=m.vehicles.entity(car);
  buffalo.damageDoor(0);buffalo.popDoor(3,false);buffalo.popPanel(5,false);
  buffalo.damageState.lights[0]=true;buffalo.burstTyre(2,false);
  w.setVehicleDoorLock(car,2);
  w.setVehicleHeading(bike,133);w.setVehicleHealth(bike,840);
  w.createCharInsideCar(occupied,4,7,0);
  w.createCharInsideCar(driven,4,7,'driver');
  w.markVehicleNoLongerNeeded(claimed);
  w.setCarAsMissionCar(claimed);
  return {ids,disc:r.game.pickups.at(r.globals.getInt32(3512,true)).position};
 });
 const read=()=>page.evaluate(ids=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return ids.map(id=>{
   const car=m.vehicles.entity(id);
   return car&&{id,slot:g.fleet().vehicleSlot(car),model:w.vehicleModel(id),owned:m.vehicles.scriptOwned(id),mission:car.missionCar,
    position:w.vehiclePosition(id),heading:w.vehicleHeading(id),health:w.vehicleHealth(id),paint:w.vehicleColours(id),
    damage:car.damageState,visible:car.visiblyDamaged,flat:car.tyreBurst?.(2),
    bonnet:car.car.root.getObjectByName('bonnet_dam')?.visible,door:car.car.root.getObjectByName('door_rf_ok')?.visible,
    lock:w.vehicleDoorLockStatus(id),driver:w.vehicleHasDriver(id),passengers:w.vehiclePassengerCount(id)};
  });
 },fixture.ids);
 const [released,car,bike,occupied,claimed,driven]=fixture.ids;
 await expect.poll(read).toMatchObject([
  {id:released,owned:false},{id:car,owned:true},{id:bike,owned:true},
  {id:occupied,passengers:1},{id:claimed,owned:true,mission:true},{id:driven,driver:true}
 ]);
 const damaged={damage:{panels:[0,0,0,0,0,3,0],doors:[2,0,0,4,0,0],lights:[true,false,false,false],wheels:[0,0,1,0]},
  visible:true,flat:true,bonnet:true,door:false};
 const staged=await read();
 console.log('staged',JSON.stringify(staged[1]));
 expect(staged[1]).toMatchObject(damaged);
 const table=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.campaign.vehicles);
 await saveAtDisc(page,fixture.disc);
 const first=await table();
 expect(first.rows.map((row:any)=>row.handle)).toEqual([car,bike,claimed]);
 expect(first.rows.map((row:any)=>row.slot)).toEqual([staged[1]!.slot,staged[2]!.slot,staged[4]!.slot]);
 expect(new Set(first.rows.map((row:any)=>row.slot)).size).toBe(3);
 expect(first.next).toBeGreaterThan(driven);
 expect(first.rows[0].damage).toEqual({...damaged.damage,visible:true});
 expect(first.rows[1].damage).toBeUndefined();
 console.log('first save',JSON.stringify(first));
 await page.reload();await play(page);
 const buffalo={...damaged,id:car,model:402,health:714,lock:2,paint:{primary:11,secondary:3}};
 await expect.poll(read,{timeout:15000}).toMatchObject([
  undefined,buffalo,{id:bike,model:461,health:840},undefined,{id:claimed,model:400},undefined
 ]);
 const restored=await read();
 console.log('first reload',JSON.stringify(restored));
 for(const row of first.rows){
  const found=restored.find(v=>v?.id===row.handle)!;
  expect(found.slot).toBe(row.slot);
  expect(found.paint).toEqual(row.colours);
  expect(Math.hypot(...(['x','y','z'] as const).map(k=>found.position[k]-row.position[k]))).toBeLessThan(2);
 }
 // Even the last missing vehicle must leave a gap in the address space.
 const fresh=await page.evaluate(async({claimed,bike})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.markVehicleNoLongerNeeded(claimed);w.deleteVehicle(bike);
  const id=w.createCar(589,-2032,-2525,30.3);
  await m.vehicles.whenSettled(id);
  return id;
 },{claimed,bike});
 expect(fresh).toBeGreaterThan(driven);
 await saveAtDisc(page,fixture.disc);
 const again=await table();
 expect(again.rows.map((row:any)=>row.handle)).toEqual([car,fresh]);
 expect(again.rows[0].damage).toEqual(first.rows[0].damage);
 await page.reload();await play(page);
 await expect.poll(read,{timeout:15000}).toMatchObject([undefined,buffalo,undefined,undefined,undefined,undefined]);
 await expect.poll(()=>page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return {model:m.vehicles.entity(id)?.modelId,faults:g.state().subsystemFaults,failed:m.gaveUp,skips:[...m.skipped.values()]};
 },fresh)).toEqual({model:589,faults:[],failed:[],skips:[]});
 console.log('second save',JSON.stringify(again));
 expect(errors).toEqual([]);
});
