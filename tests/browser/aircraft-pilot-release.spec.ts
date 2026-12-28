import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const model of [487,476])test('01C3 then 01C2 releases pilots according to SET_CHAR_KEEP_TASK on model '+model,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  // Parallel flights with the same order and separate drivers. Only the
  // pilot on the eastern side is told to keep his task after release.
  const flights=await Promise.all([false,true].map(async keep=>{
   const id:number=m.vehicles.create(model,{x:keep?2530:2490,y:-1690,z:90},0);
   await m.vehicles.whenSettled(id);
   const plane=m.vehicles.entity(id),driver:number=w.createCharInsideCar(id,4,7,'driver');
   w.setPedKeepTask(driver,keep);
   w.setVehicleStatus(id,3);
   if(model===487)w.heliFollowEntity(id,1,-1,60);
   else{w.planeFlyInDirection(id,90,60,120);w.planeStartsInAir(id);w.setVehicleForwardSpeed(id,40);}
   while(!m.peds.entity(driver))await frame();
   const rider=m.peds.entity(driver);
   const state=()=>{
    const pilot=plane.heliPilot??plane.planePilot;
    return {driver:w.vehicleDriver(id),same:m.peds.entity(driver)===rider,owned:m.vehicles.scriptOwned(id),
     pilotOwned:m.peds.isMissionRider(driver),released:!!rider.released,status:plane.scriptStatus,
     mission:pilot.mission,destination:[...pilot.destination],min:pilot.ai.minAltitude,max:pilot.ai.maxAltitude};
   };
   const before=state();
   w.markVehicleNoLongerNeeded(id);
   const vehicleOnly=state();
   w.markPedNoLongerNeeded(driver);
   return {keep,driver,before,vehicleOnly,released:state(),state};
  }));
  const at=g.gameTimeMs();
  while(g.gameTimeMs()-at<500)await frame();
  return {flights:flights.map(({state,...samples})=>({...samples,later:state()})),
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },model);
 console.log('Pilot release',model,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 for(const {keep,driver,before,vehicleOnly,released,later} of result.flights){
  const start={driver,same:true,status:3,mission:model===487?39:36,min:60,pilotOwned:true,released:false};
  expect(before).toMatchObject({...start,owned:true});
  expect(vehicleOnly).toEqual({...before,owned:false});
  const flight=keep?{}:{mission:model===487?20:22,destination:[10000,model===487?-10000:10000,1000],min:1000,max:1000};
  expect(released).toEqual({...vehicleOnly,...flight,released:true,pilotOwned:false});
  // A retained follow order updates its destination as CJ moves.
  if(keep&&model===487)expect(later).toMatchObject({...start,owned:false,pilotOwned:false,released:true});
  else expect(later).toEqual(released);
 }
});
