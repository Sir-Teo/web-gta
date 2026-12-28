import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [victim,seat,protectedSeat,interrupt] of [
 ['CJ',0,false],['NPC',2,false],['CJ',0,true],['NPC',2,true],['NPC',-1,false],
 ['NPC',2,false,'delete'],['NPC',2,false,'replace'],
] as const)test(`Smoke requests seat ${seat} of ${seat===-1?'a driverless':'a driven'} NRG-500 with ${protectedSeat?'protected ':''}${victim} behind${interrupt?' then '+interrupt+' rider during elbow':''}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({victim,seat,protectedSeat,interrupt})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount(),crowd=g.pedestrians();
  const frame=()=>new Promise(requestAnimationFrame),cj=victim==='CJ';
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),key='script:'+bike.body.handle+':pillion';
  await mount.clips.load(bike.assets.animGroup);
  const driver=seat===-1?-1:m.peds.createInCar(4,'MALE01',id,'driver');
  const rear=cj?1:m.peds.createInCar(4,'WMYBU',id,0);
  const other=interrupt==='replace'?m.peds.create(4,'MALE01',{x:2506,y:-1681,z:-100}):undefined;
  const smoke=m.peds.create(24,'SMOKE',{x:seat===2?2504:2498,y:-1680.5,z:-100});
  const occupant=()=>w.pedInPassengerSeat(id,0);
  const ready=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!m.peds.entity(smoke)?.actor.player.grounded||
    driver!==-1&&!m.peds.entity(driver)||!cj&&!m.peds.entity(rear)||other!==undefined&&!m.peds.entity(other)){
   if(g.gameTimeMs()>ready)throw Error('Missing actor or bike');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  if(cj)w.warpPedIntoCarAsPassenger(1,id,0);
  const driverActor=driver===-1?undefined:m.peds.entity(driver),walker=m.peds.entity(smoke);
  if(driver!==-1){w.setPedHealth(driver,83);w.addArmourToPed(driver,19);}
  w.setPedCantBeDraggedOut(rear,protectedSeat);
  if(other!==undefined){w.setPedHealth(other,71);w.setPedCantBeDraggedOut(other,true);}
  const driverSafe=()=>w.vehicleDriver(id)===driver&&(driver===-1?!bike.hasDriver:
   m.peds.entity(driver)===driverActor&&!driverActor.bikeExit&&w.pedHealth(driver)===83&&m.peds.armourOf(driver)===19);
  const seated=()=>w.pedVehicle(rear)===id&&occupant()===rear;
  while(!seated()||!driverSafe()||!(cj?g.render().nativeCharacter:g.occupants().views.get(key)?.view)?.inVehiclePose){
   if(g.gameTimeMs()>ready)throw Error('Rider setup failed');
   await frame();
  }
  const status=()=>w.scriptTaskStatus(smoke,0x05ca);
  const begin=g.gameTimeMs();
  let driverKept=true,hitHeld=true,seatKept=true,early=false,fall='',elbow='',hit='',jump='';
  let elbowAt=-1,releasedAt=-1,mountAt=-1,seatedAt=-1,jumpMs=0,down=false,recovered=false;
  let removedAt=-1,swapAt=-1,swapOutAt=-1,elbowMs=0,elbowEnd=-1,replacementHeld=true,unhurt=true;
  let oldExit:typeof mount;
  // The rider's BIKE_HIT lasts just two physics ticks. Sample after both
  // the NPC and player BikeJacked tasks have advanced (0x64a260).
  const step=mount.step;
  mount.step=function(...args:any[]){
   const motion=step.apply(this,args),now=g.gameTimeMs()-begin;
   const entry=walker.order?.bikeEntry;
   // The retired walker holds the last key while the rider takes over.
   const jumping=entry?.phase==='mount'&&Math.fround(entry.time)<Math.fround(entry.clip.clip.duration);
   if(entry?.phase==='pullout'&&elbowAt===-1){elbowAt=now;elbowMs=entry.clip.clip.duration*1000;}
   if(elbowAt!==-1&&entry?.phase!=='pullout'&&elbowEnd===-1)elbowEnd=now;
   const task=cj?mount:m.peds.entity(rear)?.bikeExit;
   const pose=task?.phase==='jacked'&&task.pose();
   if(pose){hit=pose.clip;hitHeld&&=seated()&&(!cj||!g.sim.playerCollider.isEnabled());}
   // Replace the victim inside the opener's 300 ms delay, before BIKE_HIT.
   if(interrupt&&removedAt===-1&&entry?.phase==='pullout'&&entry.time>=.05&&task?.phase==='jacked'&&seated()){
    oldExit=task;removedAt=now;
    w.deletePed(rear);
    if(other!==undefined)w.warpPedIntoCarAsPassenger(other,id,0);
   }
   if(other!==undefined&&removedAt!==-1){
    const replacement=m.peds.entity(other);
    if(swapAt===-1&&occupant()===other&&replacement?.cantBeDraggedOut)swapAt=now;
    if(swapAt!==-1){
     if(swapOutAt===-1&&occupant()!==other)swapOutAt=now;
     // 811 checks the current passenger only after 807 finishes (0x646430).
     if(entry?.phase==='pullout'||jumping)
      replacementHeld&&=occupant()===other&&w.pedIsSittingInCar(other,id);
     if(replacement)unhurt&&=!replacement.bikeExit&&!replacement.exitingSeat&&!replacement.down&&replacement.health===71;
    }
   }
   if(!seated()&&releasedAt===-1)releasedAt=now;
   driverKept&&=driverSafe();
   seatKept&&=seated();
   if(entry?.phase==='mount'&&mountAt===-1){mountAt=now;jumpMs=entry.clip.clip.duration*1000;}
   if(jumping)early||=w.pedVehicle(smoke)===id||w.vehiclePassengerCount(id)!==(other===undefined?0:1);
   if(seatedAt===-1&&w.pedVehicle(smoke)===id)seatedAt=now;
   return motion;
  };
  try{
   w.givePedScriptedTask(smoke,{kind:'enterCarAsPassenger',vehicle:id,seat,time:-1},0x05ca);
   while(g.gameTimeMs()-begin<11000){
    await frame();
    const name=walker.view.snapshot().vehicleClip;
    if(/^bike_elbow/.test(name))elbow=name;
    if(/^bikes_jumpon/.test(name))jump=name;
    if(!interrupt&&!seated()){
     const victim=cj?g.sim:m.peds.entity(rear);
     const clip=cj?g.render().nativeCharacter.reactionName:victim?.fallClip;
     if(/^bike_fall/.test(clip))fall=clip;
     down||=cj?victim.knockdown>0:victim?.down>0;
     recovered=down&&(cj?victim.knockdown===0&&victim.player.grounded:
      !!victim?.actor&&victim.down===0&&victim.actor.player.grounded);
    }
    if(other!==undefined&&(!m.peds.entity(other)?.actor||seatedAt===-1))continue;
    if(status()===7&&g.gameTimeMs()-begin>1200&&(seatKept||(interrupt||recovered)&&g.occupants().views.get(key)?.view?.inVehiclePose))break;
   }
  }finally{mount.step=step;}
  const rider=cj?undefined:m.peds.entity(rear);
  const collider=cj?g.sim.playerCollider.isEnabled():!!rider?.collider?.isEnabled();
  return {driverKept,hitHeld,seatKept,early,elbow,hit,fall,jump,elbowAt,releasedAt,mountAt,seatedAt,jumpMs,down,recovered,collider,
   removedAt,swapAt,elbowMs,elbowEnd,deleted:!m.peds.entity(rear)&&oldExit?.active===false,
   swapOutAt,replacementHeld,unhurt,replacementOut:other!==undefined&&w.pedVehicle(other)==null&&
    !!m.peds.entity(other)?.collider?.isEnabled()&&w.pedHealth(other)===71,
   winner:occupant()===smoke&&w.pedVehicle(smoke)===id,winnerClip:g.occupants().views.get(key)?.view?.snapshot().vehicleClip,
   victimOnFoot:w.pedVehicle(rear)==null,smokeOnFoot:m.peds.entity(smoke)===walker&&walker.collider.isEnabled(),
   count:w.vehiclePassengerCount(id),free:!mount.active&&!crowd.bikeEntryInUse(bike,0),status:status(),faults:g.state().subsystemFaults};
 },{victim,seat,protectedSeat,interrupt});
 console.log(victim,seat,protectedSeat,interrupt??'',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({driverKept:true,free:true,status:7,count:1,faults:[]});
 if(protectedSeat||seat===-1){
  expect(result).toMatchObject({seatKept:true,winner:false,smokeOnFoot:true,victimOnFoot:false,
   elbow:'',hit:'',fall:'',jump:'',elbowAt:-1,releasedAt:-1,mountAt:-1,down:false,collider:false});
  return;
 }
 expect(result.elbow).toBe(seat===0?'bike_elbowl':'bike_elbowr');
 expect(result.elbowAt).toBeGreaterThanOrEqual(0);
 expect(result.elbowEnd-result.elbowAt).toBeGreaterThanOrEqual(result.elbowMs-1);
 if(interrupt){
  expect(result).toMatchObject({deleted:true,hit:''});
  expect(result.removedAt).toBeGreaterThan(result.elbowAt);
  expect(result.removedAt-result.elbowAt).toBeLessThan(300);
  if(interrupt==='replace'){
   expect(result.swapAt).toBeGreaterThanOrEqual(result.removedAt);
   expect(result.swapAt-result.elbowAt).toBeLessThan(300);
   expect(result).toMatchObject({replacementHeld:true,unhurt:true,replacementOut:true});
   expect(result.swapOutAt-result.mountAt).toBeGreaterThanOrEqual(result.jumpMs-1);
   expect(result.swapOutAt).toBeLessThanOrEqual(result.seatedAt);
  }
 }else{
  expect(result).toMatchObject({hit:'bikes_hit',hitHeld:true,fall:'bike_fall_off',victimOnFoot:true,down:true,recovered:true,collider:true});
  expect(result.releasedAt-result.elbowAt).toBeGreaterThan(290);
 }
 expect(result).toMatchObject({jump:seat===0?'bikes_jumponr':'bikes_jumponl',early:false,winner:true,winnerClip:'bikes_passenger'});
 expect(result.mountAt-result.elbowAt).toBeGreaterThan(900);
 expect(result.seatedAt-result.mountAt).toBeGreaterThanOrEqual(result.jumpMs-1);
});
