import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const protectedDriver of [false,true])test('05CB side entry '+(protectedDriver?'stops at the protected driver':'displaces both the driver and protected pillion'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async protectedDriver=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount(),crowd=g.pedestrians();
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),frame=()=>new Promise(requestAnimationFrame);
  await mount.clips.load(bike.assets.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',id,'driver'),rear=m.peds.createInCar(4,'WMYBU',id,0);
  const smoke=m.peds.create(24,'SMOKE',{x:2498,y:-1680,z:-100});
  const pose=(seat:string)=>g.occupants().views.get('script:'+bike.body.handle+':'+seat)?.view;
  const ready=g.gameTimeMs()+8000;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!m.peds.entity(smoke)?.actor.player.grounded||
    !pose('driver')?.inVehiclePose||!pose('pillion')?.inVehiclePose){
   if(g.gameTimeMs()>ready)throw Error('NRG-500 and both riders did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  const walker=m.peds.entity(smoke);
  w.setPedCantBeDraggedOut(driver,protectedDriver);
  w.setPedCantBeDraggedOut(rear,true);
  const riders=[driver,rear].map((handle,index)=>{
   w.setPedHealth(handle,81+index);w.addArmourToPed(handle,17+index);
   const original=m.peds.entity(handle);
   if(!m.peds.isMissionRider(handle)||original.cantBeDraggedOut!==(index===1||protectedDriver))throw Error('Missing mission rider flags');
   return {handle,original,hit:'',hitAt:-1,outAt:-1,kept:true,fall:'',lieMs:-1};
  });
  const held=(seat:number)=>seat===0?w.vehicleDriver(id)===driver:w.pedInPassengerSeat(id,0)===rear;
  let seconds=0,elbowAt=-1,mountAt=-1,seatedAt=-1,elbowDuration=0,mountDuration=0,early=false;
  const step=mount.step,knockOffBike=crowd.knockOffBike,clips=new Set<string>();
  // Sample the two-tick hit in the fixed loop. Rider detachment can install the
  // new walker asynchronously, so measure its down timer before the next step.
  mount.step=function(dt:number,...args:any[]){
   const motion=step.call(this,dt,...args);
   seconds+=dt;
   const entry=walker.order?.bikeEntry;
   if(entry?.phase==='pullout'&&elbowAt<0){elbowAt=seconds;elbowDuration=entry.clip.clip.duration;}
   if(entry?.phase==='mount'&&mountAt<0){mountAt=seconds;mountDuration=entry.clip.clip.duration;}
   if(w.pedVehicle(smoke)===id&&seatedAt<0)seatedAt=seconds;
   if(entry?.phase==='mount'&&Math.fround(entry.time)<Math.fround(mountDuration))early||=w.vehicleDriver(id)===smoke;
   for(const [i,r] of riders.entries()){
    const task=r.original.bikeExit,hit=task?.phase==='jacked'&&task.pose();
    if(hit){r.hit=hit.clip;r.hitAt=seconds;r.kept&&=held(i)&&m.peds.entity(r.handle)===r.original;}
    if(r.outAt<0&&!held(i))r.outAt=seconds;
   }
   return motion;
  };
  crowd.knockOffBike=function(p:any,...args:any[]){
   const value=knockOffBike.call(this,p,...args);
   const r=riders.find(r=>m.peds.entity(r.handle)===p);
   if(r){
    r.fall=p.view.reactionName;
    r.lieMs=Math.round(1000*(p.down-p.view.reactionDuration(r.fall)-p.view.reactionDuration('getup')));
   }
   return value;
  };
  try{
   w.givePedScriptedTask(smoke,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
   while(seconds<10){
    await frame();
    const clip=walker.view.snapshot().vehicleClip;
    if(clip)clips.add(clip);
    if(seconds>1&&w.scriptTaskStatus(smoke,0x05cb)===7&&
       (protectedDriver||seatedAt>0&&pose('driver')?.inVehiclePose&&riders.every(r=>m.peds.entity(r.handle)?.down===0)))break;
   }
  }finally{mount.step=step;crowd.knockOffBike=knockOffBike;}
  const winner=m.peds.entity(smoke),status=w.scriptTaskStatus(smoke,0x05cb);
  return {elbowAt,elbowDuration,mountAt,mountDuration,seatedAt,early,clips:[...clips],
   winner:w.vehicleDriver(id)===smoke&&w.pedVehicle(smoke)===id&&!!pose('driver')?.inVehiclePose,
   onFoot:walker===winner&&walker.collider.isEnabled(),passengers:w.vehiclePassengerCount(id),status,
   riders:riders.map(({handle,original,...r},i)=>{
    const p=m.peds.entity(handle);
    return {...r,health:w.pedHealth(handle),armour:m.peds.armourOf(handle),seated:held(i)&&p===original,
     recovered:crowd.hasPed(p)&&p.down===0&&p.collider.isEnabled()&&w.pedVehicle(handle)==null&&m.peds.handleOf(p)===handle};
   }),errors:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },protectedDriver);
 console.log('05CB pair',protectedDriver,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({status:7,winner:!protectedDriver,onFoot:protectedDriver,passengers:protectedDriver?1:0,early:false,errors:[]});
 for(const [i,r] of result.riders.entries()){
  expect(r).toMatchObject({health:81+i,armour:17+i,kept:true,seated:protectedDriver,recovered:!protectedDriver});
  if(protectedDriver)expect(r).toMatchObject({hit:'',outAt:-1,fall:''});
  else{
   expect(r).toMatchObject({hit:'bikes_hit',fall:i?'bike_fallr':'bike_fall_off',lieMs:i*200});
   // 0x64a260 waits for the first fixed tick strictly past 0.30 seconds.
   expect(r.hitAt-result.elbowAt).toBeCloseTo(19/60,3);
   expect(r.outAt-r.hitAt).toBeCloseTo(1/60,3);
  }
 }
 if(protectedDriver)expect(result).toMatchObject({elbowAt:-1,mountAt:-1,seatedAt:-1,clips:[]});
 else{
  expect(result.clips).toEqual(['bike_elbowl','bikes_jumponr']);
  expect(result.elbowAt).toBeGreaterThan(0);
  expect(result.mountAt-result.elbowAt).toBeGreaterThanOrEqual(result.elbowDuration-.001);
  expect(result.seatedAt-result.mountAt).toBeGreaterThanOrEqual(result.mountDuration-.001);
 }
});
