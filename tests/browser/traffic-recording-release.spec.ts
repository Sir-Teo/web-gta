import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

test('01C3 stops the borrowed car’s AI recording without losing its street driver',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await stageTraffic(page,400);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.vehicleRecordings.requestRecordingFile(706));
 await page.waitForFunction(()=>(window as any).__game.carRecordings().framesOf(706)?.length>1);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const car=g.scanVehicle,id=m.vehicles.handleFor(car,car.modelId),driver=w.vehicleDriver(id);
  const run=(commands:number[],mission=true)=>{
   const {thread}=r.start(0,[],{space:Uint8Array.from([...commands,0x4e,0])});
   thread.locals.setInt32(0,id,true);
   thread.usesMissionCleanup=mission;
   try{
    if(thread.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Vehicle commands did not complete');
   }finally{thread.usesMissionCleanup=false;}
  };
  const read=()=>({
   driver:w.vehicleDriver(id),same:m.peds.entity(driver)===g.scanDriver.body,
   targets:g.weapons().seatedPeds(false,car.body.handle).filter((p:any)=>p.car===car&&p.seat===0&&p.kind==='traffic').length,
   mission:car.missionCar,slot:car.recordingSlot,playing:r.game.vehicleRecordings.isPlaybackGoingOn(id),
   order:g.scriptCars().mission(car)??null,frozen:car.frozen,control:!!car.autopilot,
  });
  const before=read();
  run([0x63,7,3,0,0],false);
  const ignored=read();
  // 0763 claims the car. 0705 attaches recording 706 as a driving order.
  run([0x63,7,3,0,0,0x05,7,3,0,0,5,0xc2,2]);
  const borrowed=read();
  run([0xc3,1,3,0,0]);
  const released=read(),controls=car.autopilot,start=g.gameFrame();
  while(g.gameFrame()-start<8)await new Promise(requestAnimationFrame);
  return {driver,before,ignored,borrowed,released,later:read(),resumed:!!car.autopilot&&car.autopilot!==controls,
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 });
 console.log('Traffic playback release',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 expect(result.driver).toBeGreaterThan(1);
 const seat={driver:result.driver,same:true,targets:1,control:true};
 expect(result.before).toMatchObject({...seat,mission:false,frozen:true,playing:false});
 expect(result.ignored).toEqual(result.before);
 expect(result.borrowed).toMatchObject({...seat,mission:true,playing:true,order:'recordedPath'});
 for(const state of [result.released,result.later])
  expect(state).toMatchObject({...seat,mission:false,frozen:false,slot:-1,playing:false,order:null});
 expect(result.resumed).toBe(true);
});

for(const model of [400,461] as const)test(`0763 mission retention until 01C3 on a stopped street vehicle (${model})`,async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,model);
 await page.waitForFunction(()=>!(window as any).__game.traffic().busy);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,v=g.scanVehicle;
  const traffic=g.traffic(),fleet=g.fleet(),id=m.vehicles.handleFor(v,v.modelId);
  const row=[...traffic.drivers,...traffic.motorcycleDrivers].find(d=>(d.car??d.bike)===v);
  const run=(op:number,mission:boolean)=>{
   const {thread}=r.start(0,[],{space:Uint8Array.of(op&255,op>>8,3,0,0,0x4e,0)});
   thread.locals.setInt32(0,id,true);
   thread.usesMissionCleanup=mission;
   try{
    if(thread.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Vehicle command did not complete');
   }finally{thread.usesMissionCleanup=false;}
  };
  const state=()=>({mission:v.missionCar,owned:m.vehicles.scriptOwned(id),disposed:v.disposed});
  const before=state();
  run(0x763,false);
  const ignored=state();
  run(0x763,true);
  const claimed=state();
  // Allow population changes regardless of the camera. Age the route's dead
  // end beyond its eight-second recovery deadline without waiting in real time.
  const visibility=fleet.canChangePopulation;
  fleet.canChangePopulation=()=>true;
  try{
   if(row.parking)traffic.cancelParking(row);
   row.next=undefined;row.temp=undefined;
   row.stalledReason='end of route';row.stalledAt=-10000;
   traffic.beforeStep(1/60,g.gameTimeMs(),g.gameFrame());
   const stalled={...state(),reason:row.stopped,timerReset:row.stalledReason===undefined};
   if(v.disposed)return {before,ignored,claimed,stalled};
   // The same ambient actor now exceeds the ordinary 120 m population radius.
   const focus=g.sim.worldFocus,far={...focus,x:focus.x+140};
   v.car.body.setTranslation(far,true);
   const now=traffic.nextCheck+10000;
   traffic.update(now);
   const distant=state();
   if(v.disposed)return {before,ignored,claimed,stalled,distant};
   while(traffic.busy)await new Promise(requestAnimationFrame);
   run(0x1c3,false);
   const released=state();
   traffic.update(now+2500);
   return {before,ignored,claimed,stalled,distant,released,removed:v.disposed,faults:g.state().subsystemFaults};
  }finally{fleet.canChangePopulation=visibility;}
 });
 console.log('Mission vehicle retention',model,JSON.stringify(result));
 const street={mission:false,owned:false,disposed:false},claimed={mission:true,owned:true,disposed:false};
 expect(result).toEqual({before:street,ignored:street,claimed,stalled:{...claimed,reason:'end of route',timerReset:true},distant:claimed,released:street,removed:true,faults:[]});
});
