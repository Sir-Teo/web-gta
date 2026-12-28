import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('TRUTH2 hands the moving Camper from The Truth to CJ through the two 03A2 commands',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,cars=g.scriptCars();
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(check:()=>boolean,label:string)=>{
   const end=g.gameTimeMs()+7000;
   while(!check()){
    if(g.gameTimeMs()>end)throw Error('Timed out waiting for '+label);
    await frame();
   }
  };
  // Stage the 05D1 drive on a streamed street. The mission's Camper
  // is 483 with traction 2 and lock 3. Special character 1 is TRUTH.
  g.placePlayer(2486,g.groundAt(2486,1732.25,20)+.025,1732.25);
  const id=m.vehicles.create(483,{x:2480,y:-1732.25,z:-100},90);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),truth=m.peds.createInCar(24,'truth',id,'driver');
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const path='/src/assets/scm.ts',{readScmHeader,decodeScmInstruction}=await import(/* @vite-ignore */ path);
  const base=readScmHeader(bytes).missions[47].start;
  if(base!==1335419||decodeScmInstruction(bytes,base).parameters[0].value!=='TRUTH2')throw Error('Unexpected mission 47');
  // Keep the original mission-relative labels, including both conditional
  // jumps. Terminate the isolated slices before the next HUD operation.
  const run=(begin:number,end:number)=>{
   const space=new Uint8Array(9548);
   space.set(bytes.subarray(base+begin,base+end),begin);
   space[end]=space[9546]=0x4e;
   const t=r.start(begin,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(34*4,id,true);
   t.run(g.gameTimeMs(),100,1);
   return t;
  };
  await wait(()=>car.wheelsOnGround===4&&w.vehicleDriver(id)===truth&&m.peds.entity(truth)?.rider,'Camper and driver');
  w.setVehicleTraction(id,2);w.setVehicleDoorLock(id,3);w.setPedCantBeDraggedOut(truth,true);
  w.givePedScriptedTask(truth,{kind:'carDriveToCoord',vehicle:id,x:2450,y:-1732.25,z:13,speed:10,driveStyle:0,model:-1,drivingStyle:2},0x05d1);
  await wait(()=>50*car.speed2D()>2,'The Truth to drive');
  const state=()=>({status:car.scriptStatus,engine:car.engineRunning,driver:w.vehicleDriver(id),temp:cars.inTempAction(car),
   action:cars.missions.get(car)?.temp?.action,cruise:car.autopilotFields?.cruiseSpeed,abandoned:car.abandoned,
   speed:50*car.speed2D(),handbrake:car.audio.handbrake,brake:car.audio.brakePedal,gas:car.gasPedal,
   scripted:car.scriptDriven,physics:car.input.tires.vehicleGrip.physicsStatus});
  const previous=r.globals.getInt32(584,true),warp=w.warpPedFromCarToCoord;
  const before=state(),start=g.gameTimeMs(),origin=car.body.translation();
  let requested:ReturnType<typeof state>|undefined;
  try{
   r.globals.setInt32(584,truth,true);
   w.warpPedFromCarToCoord=(...args:any[])=>{
    requested=state();
    return warp(...args);
   };
   // 1344674 status 3, cruise 0, 0477 action 6 for 1000 ms,
   // 0362 out, 0430 into the first passenger seat, lock 1.
   const transfer=run(9255,9335);
   const immediate=state();
   await wait(()=>transfer.terminated&&w.pedInPassengerSeat(id,0)===truth&&m.peds.entity(truth)?.rider,'passenger warp');
   const slot=w.pedInPassengerSeat(id,0);
   while(g.gameTimeMs()-start<400)await frame();
   const coast=state(),p=car.body.translation(),moved=Math.hypot(p.x-origin.x,p.z-origin.z);
   while(g.gameTimeMs()-start<1150)await frame();
   const expired=state();
   w.warpPedIntoCar(1,id);
   // 1344842 IS_CHAR_IN_CAR gates the second 03A2 at 1344857.
   const restore=run(9419,9445);
   await wait(()=>restore.terminated,'status 0');
   if(restore.currentInstruction.offset!==9445)throw Error('CJ did not pass the mission seating check');
   const seated=g.gameFrame();
   await wait(()=>g.gameFrame()>seated+1,'player pedals');
   return {id,truth,before,requested,immediate,slot,coast,moved,expired,restored:state(),
    count:w.vehiclePassengerCount(id),passenger:w.pedInPassengerSeat(id,0),locked:car.locked,
    faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
  }finally{r.globals.setInt32(584,previous,true);w.warpPedFromCarToCoord=warp;}
 });
 console.log('TRUTH2 status',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.before).toMatchObject({driver:result.truth,temp:false,abandoned:false});
 expect(result.before.speed).toBeGreaterThan(2);
 expect(result.requested).toMatchObject({driver:result.truth,status:3,cruise:0,action:6,temp:true});
 expect(result.immediate).toMatchObject({driver:-1,status:4,abandoned:true,engine:true});
 expect(result.immediate.speed).toBeCloseTo(result.before.speed,4);
 expect(result.slot).toBe(result.truth);
 // 0362 removes the driver before the next control step. The abandoned
 // Camper coasts with the light low-speed brake, bypassing 0477 even
 // during the first second when the requested action would still run.
 for(const sample of [result.coast,result.expired]){
  expect(sample).toMatchObject({driver:-1,status:4,abandoned:true,engine:true,physics:false,handbrake:false,gas:0});
  expect(sample.brake).toBeCloseTo(.2,4);
 }
 expect(result.moved).toBeGreaterThan(.2);
 expect(result.restored).toMatchObject({driver:1,status:0,abandoned:false,scripted:false,physics:false,temp:false});
 expect(result).toMatchObject({count:1,passenger:result.truth,locked:false,faults:[]});
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(()=>page.evaluate(id=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(id);
   return {gas:car.gasPedal,brake:car.audio.brakePedal,handbrake:car.audio.handbrake,driver:w.vehicleDriver(id),passenger:w.pedInPassengerSeat(id,0)};
  },result.id)).toEqual({gas:1,brake:0,handbrake:false,driver:1,passenger:result.truth});
 }finally{await page.keyboard.up('KeyW');}
});
