import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,seat,scenario] of [
 [522,0,'protected driver'],[471,2,'ordinary'],[461,0,'no driver'],
 [522,0,'protected passenger'],[522,-1,'automatic'],[522,0,'short deadline'],
] as const)test(`05CA occupied pillion on ${model} with ${scenario}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,seat,scenario})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame),cj=g.render().nativeCharacter,sim=g.sim;
  const id=m.vehicles.create(model,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=scenario==='no driver'?-1:m.peds.createInCar(4,'MALE01',id,'driver');
  const passenger=m.peds.createInCar(4,'WMYBU',id,0);
  const view=(seat:string)=>g.occupants().views.get(`script:${bike.body.handle}:${seat}`)?.view;
  const x=seat===2?2505:2497,z=1680.5;
  g.placePlayer(x,g.groundAt(x,z,25)+.025,z);
  const ready=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!view('pillion')?.root.visible||driver!==-1&&!view('driver')?.root.visible||!sim.player.grounded){
   if(g.gameTimeMs()>ready)throw Error('Missing pillion, driver or grounded player');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,false);
  if(scenario==='protected driver')w.setPedCantBeDraggedOut(driver,true);
  if(scenario==='protected passenger')w.setPedCantBeDraggedOut(passenger,true);
  w.setPedHealth(passenger,83);
  const rider=m.peds.entity(passenger),original=driver===-1?undefined:m.peds.entity(driver);
  const status=()=>w.scriptTaskStatus(1,0x05ca),rear=()=>w.pedInPassengerSeat(id,0);
  const stillSeated=()=>rear()===passenger&&w.pedVehicle(passenger)===id&&m.peds.entity(passenger)===rider;
  if(!stillSeated()||w.vehicleDriver(id)!==driver)throw Error('Unexpected initial occupants');
  const time=scenario==='short deadline'?200:-1;
  let elapsed=0,walk=0,doneAt:number|undefined,elbow:string|undefined,hit:string|undefined;
  let held=false,released=false,fall:string|undefined,side:string|undefined,clip:string|undefined;
  let early=false,sameDriver=true,maxCount=0,elbowVisible=false;
  let waiting=false,pinned=true,elbowAt:number|undefined,hitAt:number|undefined,mountAt:number|undefined;
  const step=mount.step;
  // The seated reaction spans only two ticks. Sample after the victim's
  // BikeMount.step even when both ticks fall within one rendered frame.
  mount.step=function(dt:number,...args:any[]){
   elapsed+=dt;
   const out=step.call(this,dt,...args);
   // The expired 200 ms timer cannot warp CJ through an occupied seat.
   if(elapsed>.25&&elapsed<.3)waiting=stillSeated()&&status()!==7&&w.pedVehicle(1)!==id;
   if(mount.phase==='pullout'){
    elbowAt??=elapsed;
    elbow=mount.pose()?.clip;
   }
   if(mount.phase==='mount')mountAt??=elapsed;
   if(elbowAt!==undefined&&w.pedVehicle(1)!==id){
    pinned&&=mount.pinned&&!sim.playerCollider.isEnabled()&&mount.reservesEntry(bike,0)&&!mount.reservesEntry(bike,'driver');
   }
   const exit=rider.bikeExit;
   if(exit?.phase==='jacked'&&exit.pose()){
    hitAt??=elapsed;
    hit=exit.pose().clip;
    held=stillSeated()&&w.pedVehicle(1)!==id;
   }
   sameDriver&&=!bike.occupied&&w.vehicleDriver(id)===driver&&(driver===-1||m.peds.entity(driver)===original);
   maxCount=Math.max(maxCount,w.vehiclePassengerCount(id));
   released||=!stillSeated();
   if(mount.phase==='mount'||w.pedVehicle(1)===id)early||=!released;
   return out;
  };
  try{
   w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,seat,time},0x05ca);
   while(elapsed<10){
    await frame();
    if(status()===7)doneAt??=elapsed;
    if(!mount.active&&w.pedVehicle(1)!==id)walk=Math.max(walk,Math.abs(x-sim.player.position.x));
    const victim=m.peds.entity(passenger),visual=cj.snapshot().vehicleClip;
    if(victim?.down>0)fall=victim.fallClip;
    if(visual?.startsWith('bike_elbow')&&visual===elbow&&cj.root.visible)elbowVisible=true;
    if(mount.phase==='mount'&&mount.bike===bike){side=mount.side;clip=visual??clip;}
    if(doneAt!==undefined&&elapsed>doneAt+.5)break;
   }
  }finally{mount.step=step;}
  const at=bike.backSeat(),local=bike.root.worldToLocal(cj.root.position.clone());
  return {walk,doneAt,elbow,hit,held,released,fall,side,clip,sameDriver,maxCount,early,
   waiting,pinned,elbowVisible,elbowAt,hitAt,mountAt,
   original:stillSeated(),seated:w.pedVehicle(1)===id&&rear()===1&&bike.playerPassengerSeat===1,
   victim:m.peds.exists(passenger)&&m.peds.healthOf(passenger)===83,
   off:Math.hypot(local.x-at.x,local.y-at.z,local.z+at.y),riding:cj.snapshot().vehicleClip,
   visible:cj.root.visible&&(driver===-1||view('driver')?.root.visible),
   count:w.vehiclePassengerCount(id),complete:status()===7&&!mount.active,
   collider:sim.playerCollider.isEnabled(),faults:g.state().subsystemFaults};
 },{model,seat,scenario});
 console.log('Pillion',model,scenario,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({sameDriver:true,early:false,maxCount:1,count:1,complete:true,victim:true,visible:true,faults:[]});
 if(scenario==='protected passenger'||scenario==='automatic'){
  expect(result).toMatchObject({original:true,released:false,seated:false,collider:true,riding:null});
  expect(result.elbow).toBeUndefined();
  expect(result.hit).toBeUndefined();
  expect(result.side).toBeUndefined();
  return;
 }
 if(scenario==='short deadline')expect(result.waiting).toBe(true);
 const side=seat===2?'right':'left';
 expect(result).toMatchObject({side,elbow:side==='left'?'bike_elbowl':'bike_elbowr',hit:model===471?'quad_ride':'bikes_hit',
  held:true,released:true,fall:'bike_fall_off',original:false,seated:true,collider:false,pinned:true,elbowVisible:true,
  clip:model===471?'quad_geton_rhs':'bikes_jumponr',riding:model===471?'quad_passenger':'bikes_passenger'});
 expect(result.hitAt!-result.elbowAt!).toBeCloseTo(.3,1);
 expect(result.mountAt!-result.elbowAt!).toBeCloseTo(58/60,1);
 expect(result.walk).toBeGreaterThan(1);
 expect(result.off).toBeLessThan(.01);
});
