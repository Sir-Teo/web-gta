import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('bus seats hide passengers and the Coach driver while keeping bones, hits and exits live',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const buses=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const spawn=async(model:number,x:number)=>{
   const vehicle=m.vehicles.create(model,{x,y:-1680,z:g.groundAt(x,1680,30)},0);
   await m.vehicles.whenSettled(vehicle);
   w.freezeVehiclePosition(vehicle,true);
   const driver=m.peds.createInCar(4,'MALE01',vehicle,'driver');
   const seats=Array.from({length:8},()=>w.createCharInsideCar(vehicle,4,7,-1));
   const attached=m.peds.createOnCar(4,'MALE01',vehicle,{x:0,y:0,z:2});
   while(![driver,...seats,attached].every(h=>m.peds.settledFor(h)))await new Promise(requestAnimationFrame);
   const car=m.vehicles.entity(vehicle),prefix='script:'+car.car.body.handle+':';
   return {vehicle,driver,seats,attached,keys:['driver',...seats.map((_,i)=>i),'on:'+m.peds.entity(attached).attachmentId].map(s=>prefix+s)};
  };
  return [await spawn(431,2501),await spawn(437,2519)];
 });
 await page.waitForFunction(rows=>{
  const o=(window as any).__game.occupants();
  return rows.every(r=>r.keys.every(key=>!!o.boneOf(key,3)));
 },buses);
 const seated=await page.evaluate(rows=>{
  const g=(window as any).__game,m=g.missionForProfiling(),o=g.occupants();
  return rows.map(({vehicle,keys})=>({
   flags:m.vehicles.entity(vehicle).modelFlags,
   count:m.runtime.world.vehiclePassengerCount(vehicle),
   visible:keys.map(key=>o.views.get(key).view.root.visible),
   geometry:keys.every(key=>o.hitBoundsOf(key)&&o.hitSpheresOf(key)?.length===12),
   shared:keys.slice(4,9).every(key=>o.positionOf(key).distanceTo(o.positionOf(keys[1]))<.001),
  }));
 },buses);
 // Slots 3–7 use the same dummy as slot 0. An attachment still draws independently.
 expect(seated).toEqual([0x4002,0x2].map((flags,i)=>({
  flags,count:8,visible:[i===0,...Array(8).fill(false),true],geometry:true,shared:true,
 })));
 await page.evaluate(({row,leave})=>{
  (window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(row.seats[0],{kind:'leaveCar',vehicle:row.vehicle},leave);
 },{row:buses[0],leave:scmOpcode('TASK_LEAVE_CAR')});
 await page.waitForFunction(({vehicle})=>{
  const g=(window as any).__game,car=g.missionForProfiling().vehicles.entity(vehicle);
  return g.occupants().views.get('leaving:'+car.car.body.handle+':1')?.view.root.visible;
 },buses[0],{timeout:10000});
});

test('CJ uses the bus driver exception and becomes visible again on foot',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 for(const model of [431,437]){
  const handle=await page.evaluate(async model=>{
   const m=(window as any).__game.missionForProfiling(),h=m.vehicles.create(model,{x:2501,y:-1680,z:-100},0);
   await m.vehicles.whenSettled(h);
   m.runtime.world.freezeVehiclePosition(h,true);
   return h;
  },model);
  for(const driver of [false,true]){
   await page.evaluate(({handle,driver})=>{
    const w=(window as any).__game.missionForProfiling().runtime.world;
    if(driver)w.warpPedIntoCar(1,handle);else w.warpPedIntoCarAsPassenger(1,handle,0);
   },{handle,driver});
   await page.waitForFunction(h=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=g.render();
    return m.runtime.world.pedVehicle(1)===h&&r.vehiclePose?.frame.vehicle===m.vehicles.entity(h).car.root&&r.nativeCharacter.inVehiclePose;
   },handle);
   expect(await page.evaluate(()=>(window as any).__game.render().nativeCharacter.root.visible)).toBe(driver&&model===431);
   await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.warpPedFromCarToCoord(1,2510,-1680,13.5));
   await page.waitForFunction(()=>{
    const g=(window as any).__game,r=g.render();
    return !g.missionForProfiling().runtime.world.pedVehicle(1)&&!r.vehiclePose&&r.nativeCharacter.root.visible;
   });
  }
  await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.deleteVehicle(h),handle);
 }
});
