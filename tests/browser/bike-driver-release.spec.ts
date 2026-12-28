import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.beforeEach(async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
});

for(const driverFirst of [false,true])test('a released motorcycle rider cruises unless told to keep his task – '+(driverFirst?'driver':'bike')+' first',async({page})=>{
 const result=await page.evaluate(async driverFirst=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  const bikes=await Promise.all([false,true].map(async keep=>{
   const id:number=m.vehicles.create(461,{x:keep?2497:2480,y:-1664,z:-100},90);
   await m.vehicles.whenSettled(id);
   const bike=m.vehicles.entity(id);
   w.setVehicleEngineOn(id,false);
   const driver:number=w.createCharInsideCar(id,4,7,'driver'),started=bike.engineOn;
   // A later script write wins over seat publication and both releases.
   if(keep)w.setVehicleEngineOn(id,false);
   while(!m.peds.entity(driver)||!bike.body.isEnabled()||bike.settleSpawnGround)await frame();
   const rider=m.peds.entity(driver);
   const sample=()=>{
    const p=bike.body.translation();
    return {x:p.x,z:p.z,same:m.peds.entity(driver)===rider,driver:w.vehicleDriver(id),
     vehicleOwned:m.vehicles.scriptOwned(id),driverOwned:m.peds.isMissionRider(driver),
     mission:g.scriptCars().mission(bike)??null,engine:bike.engineOn,enabled:bike.body.isEnabled()};
   };
   const before=sample();
   // 0961 SET_CHAR_KEEP_TASK followed by both release commands in one frame.
   const releaseDriver=[0xc2,1,3,45,0],releaseBike=[0xc3,1,3,46,0];
   const order=driverFirst?[...releaseDriver,...releaseBike]:[...releaseBike,...releaseDriver];
   const space=Uint8Array.from([0x61,9,3,45,0,4,+keep,...order,0x4e,0]);
   const t=r.start(0,[],{mission:true,space}).thread;
   t.usesMissionCleanup=false;
   t.locals.setInt32(45*4,driver,true);t.locals.setInt32(46*4,id,true);
   t.run(g.gameTimeMs(),20,1);
   return {keep,driver,started,before,released:sample(),sample};
  }));
  const at=g.gameTimeMs();
  while(g.gameTimeMs()-at<2000)await frame();
  return {bikes:bikes.map(({sample,...data})=>({...data,later:sample()})),
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },driverFirst);
 console.log('Bike release',driverFirst,JSON.stringify(result));
 expect(result.faults).toEqual([]);
 for(const {keep,driver,started,before,released,later} of result.bikes){
  expect(started).toBe(true);
  expect(before).toMatchObject({same:true,driver,driverOwned:true,vehicleOwned:true,engine:!keep,mission:null});
  for(const s of [released,later])expect(s).toMatchObject({same:true,driver,driverOwned:false,vehicleOwned:false,engine:!keep,mission:keep?null:'cruise'});
  const travel=Math.hypot(later.x-released.x,later.z-released.z);
  if(keep)expect(travel).toBeLessThan(.25);
  else{
   expect(later.enabled).toBe(true);
   expect(travel).toBeGreaterThan(1);
  }
 }
});

test('an immediate driver warp leaves the motor running and deleting the driver stops it',async({page})=>{
 const results=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const bikes=await Promise.all([461,471].map(async model=>{
   const warp=model===461,id=m.vehicles.create(model,{x:warp?2480:2497,y:-1664,z:-100},90);
   await m.vehicles.whenSettled(id);
   const bike=m.vehicles.entity(id),driver=w.createCharInsideCar(id,4,7,'driver');
   while(!m.peds.entity(driver))await new Promise(requestAnimationFrame);
   const before=bike.engineOn;
   if(warp)w.warpPedFromCarToCoord(driver,2476,-1661,-100);
   else w.deletePed(driver);
   return {model,before,after:bike.engineOn,driver:w.vehicleDriver(id)};
  }));
  return {bikes,faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 });
 expect(results).toEqual({bikes:[
  {model:461,before:true,after:true,driver:-1},
  {model:471,before:true,after:false,driver:-1},
 ],faults:[]});
});
