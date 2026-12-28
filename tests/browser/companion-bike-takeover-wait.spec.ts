import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const time of [-1,150])test(`Smoke waits for a normal pillion exit before 05CA seat 0 (${time<0?'untimed':'150 ms timeout'})`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({time,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const rear=m.peds.createInCar(4,'WMYBU',id,0);
  const key='script:'+bike.body.handle+':pillion',view=()=>g.occupants().views.get(key)?.view;
  await mount.clips.load(bike.assets.animGroup);
  const ready=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!m.peds.entity(driver)||!view()?.inVehiclePose){
   if(g.gameTimeMs()>ready)throw Error('Both NRG-500 riders must settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  const door=mount.exitPoint(bike,'left',true,1,true);
  const smoke=m.peds.create(24,'SMOKE',{x:door.x,y:-door.z,z:-100});
  while(!m.peds.entity(smoke)?.actor.player.grounded){
   if(g.gameTimeMs()>ready)throw Error('Smoke did not settle at the rear door');
   await frame();
  }
  const original=m.peds.entity(driver),rider=m.peds.entity(rear),walker=m.peds.entity(smoke);
  w.setPedHealth(driver,83);w.setPedHealth(rear,71);
  w.givePedScriptedTask(rear,{kind:'leaveCar',vehicle:id},leave);
  if(rider.bikeExit?.phase!=='getOff')throw Error('Expected an active 704 get-off');
  const status=()=>w.scriptTaskStatus(smoke,0x05ca),seat=()=>w.pedInPassengerSeat(id,0);
  const begin=g.gameTimeMs(),step=mount.step;
  let waitAt=-1,releasedAt=-1,jumpAt=-1,jumpMs=0,seatedAt=-1,waitedPastDeadline=false;
  let held=true,driverKept=true,elbow=false,exitClip='',jumpClip='';
  // Sample every fixed step to distinguish a deadline during 810 from
  // a warp on the first tick after the exiting passenger frees the seat.
  mount.step=function(...args:any[]){
   const motion=step.apply(this,args),now=g.gameTimeMs()-begin;
   const entry=walker.order?.bikeEntry;
   driverKept&&=w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original&&!original.bikeExit&&w.pedHealth(driver)===83;
   elbow||=entry?.phase==='pullout'||rider.bikeExit?.phase==='jacked';
   if(seat()===rear){
    held&&=!entry&&w.pedVehicle(smoke)==null&&w.vehiclePassengerCount(id)===1;
    if(walker.order?.waitingSeat===0&&status()===1&&rider.bikeExit?.phase==='getOff'){
     if(waitAt<0)waitAt=now;
     if(time>0&&now>time)waitedPastDeadline=true;
    }
   }else if(releasedAt<0)releasedAt=now;
   if(jumpAt<0&&entry?.phase==='mount'){jumpAt=now;jumpMs=entry.clip.clip.duration*1000;}
   if(seatedAt<0&&w.pedVehicle(smoke)===id)seatedAt=now;
   return motion;
  };
  try{
   w.givePedScriptedTask(smoke,{kind:'enterCarAsPassenger',vehicle:id,seat:0,time},0x05ca);
   while(g.gameTimeMs()-begin<6500){
    await frame();
    const leaving=view()?.snapshot().vehicleClip,entering=walker.view.snapshot().vehicleClip;
    if(/^bikes_getoff/.test(leaving))exitClip=leaving;
    if(/^bikes_jumpon/.test(entering))jumpClip=entering;
    if(status()===7&&seatedAt>=0&&m.peds.entity(rear)?.actor&&view()?.inVehiclePose)break;
   }
  }finally{mount.step=step;}
  const former=m.peds.entity(rear);
  return {held,driverKept,elbow,exitClip,jumpClip,waitAt,releasedAt,jumpAt,jumpMs,seatedAt,waitedPastDeadline,
   onFoot:w.pedVehicle(rear)==null&&!!former?.collider?.isEnabled()&&!former.down&&w.pedHealth(rear)===71,
   passenger:seat()===smoke&&w.vehiclePassengerCount(id)===1&&w.pedIsSittingInCar(smoke,id),
   free:!g.pedestrians().bikeEntryInUse(bike,0)&&!m.world.scriptVehicleExitDoor(bike,0).busy,
   status:status(),clip:view()?.snapshot().vehicleClip,faults:g.state().subsystemFaults};
 },{time,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log(time,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({held:true,driverKept:true,elbow:false,exitClip:'bikes_getoffrhs',jumpClip:'bikes_jumponr',
  onFoot:true,passenger:true,clip:'bikes_passenger',free:true,status:7,waitedPastDeadline:time>0,faults:[]});
 expect(result.waitAt).toBeGreaterThanOrEqual(0);
 if(time>0)expect(result.waitAt).toBeLessThan(time);
 expect(result.releasedAt).toBeGreaterThan(result.waitAt);
 expect(result.jumpAt).toBeGreaterThanOrEqual(result.releasedAt);
 expect(result.seatedAt-result.jumpAt).toBeGreaterThanOrEqual(result.jumpMs-1);
});
