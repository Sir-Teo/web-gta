import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('811 leaves CJ on the pillion while his delayed 704 is pending',async({page},testInfo)=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({leave,repeat})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const rider=m.peds.createInCar(4,'WMYBU',id,0);
  const smoke=m.peds.create(24,'SMOKE',{x:2504,y:-1680.5,z:-100});
  const seat=()=>w.pedInPassengerSeat(id,0);
  await mount.clips.load(bike.assets.animGroup);
  const ready=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!m.peds.entity(smoke)?.actor.player.grounded||
    !m.peds.entity(driver)||!m.peds.entity(rider)||seat()!==rider){
   if(g.gameTimeMs()>ready)throw Error('NRG-500 and script actors did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  const walker=m.peds.entity(smoke),held=()=>seat()===1&&w.pedVehicle(1)===id&&
   w.vehiclePassengerCount(id)===1&&!g.sim.playerCollider.isEnabled();
  const start=g.gameTimeMs(),give=m.world.givePlayerOrders,step=mount.step;
  let mountedAt=-1,orderedAt=-1,delay=-1,finishAt=-1,dismountAt=-1,outAt=-1;
  let elbow=false,waiting=false,retained=true,stolen=false,getOff='';
  m.world.givePlayerOrders=function(orders:any[],...args:any[]){
   if(orders[0]?.kind==='leaveCar')delay=orders[0].delayMs;
   return give.call(this,orders,...args);
  };
  mount.step=function(...args:any[]){
   const motion=step.apply(this,args),entry=walker.order?.bikeEntry,now=g.gameTimeMs()-start;
   if(entry?.phase==='pullout')elbow=true;
   if(entry?.phase==='mount'){
    if(mountedAt===-1&&seat()===-1){
     w.warpPedIntoCarAsPassenger(1,id,0);
     mountedAt=now;
    }
    // 068B draws 250–749 ms for CJ. Start it with 150 ms of 807
    // remaining so the actual 811 handoff lands inside CarDriveTimed.
    const remaining=entry.clip.clip.duration-entry.time;
    if(orderedAt===-1&&remaining<=.15&&held()){
     // Fresh pages use the same mission seed. Repeats take consecutive
     // draws from that stream while 068B still chooses the actual delay.
     for(let i=0;i<repeat;i++)m.randomSample16();
     w.givePedScriptedTask(-1,{kind:'everyoneLeaveCar',vehicle:id},leave);
     orderedAt=now;
     waiting=held()&&!mount.active&&!w.pedIsSittingInCar(1,id);
    }
    if(finishAt===-1&&Math.fround(entry.time)>=Math.fround(entry.clip.clip.duration))finishAt=now;
   }
   if(orderedAt!==-1){
    if(dismountAt===-1&&mount.phase==='getOff')dismountAt=now;
    if(outAt===-1&&w.pedVehicle(1)==null)outAt=now;
    if(outAt===-1||dismountAt===-1)retained&&=held();
   }
   stolen||=seat()===smoke||w.pedVehicle(smoke)===id||w.vehiclePassengerCount(id)>1;
   return motion;
  };
  const status=()=>w.scriptTaskStatus(smoke,0x05ca);
  try{
   w.givePedScriptedTask(smoke,{kind:'enterCarAsPassenger',vehicle:id,seat:2,time:-1},0x05ca);
   while(g.gameTimeMs()-start<7500){
    await frame();
    const clip=g.render().nativeCharacter.snapshot().vehicleClip;
    if(/^bikes_getoff/.test(clip))getOff=clip;
    if(outAt!==-1&&!mount.active&&w.pedVehicle(driver)==null&&status()===7)break;
   }
  }finally{mount.step=step;m.world.givePlayerOrders=give;}
  return {elbow,mountedAt,orderedAt,delay,finishAt,dismountAt,outAt,waiting,retained,stolen,getOff,
   onFoot:m.peds.entity(smoke)===walker&&walker.collider.isEnabled()&&g.sim.playerCollider.isEnabled(),
   empty:seat()===-1&&w.vehiclePassengerCount(id)===0&&w.vehicleDriver(id)===-1,
   free:!mount.active&&!g.pedestrians().bikeEntryInUse(bike,0),status:status(),faults:g.state().subsystemFaults};
 },{leave:scmOpcode('TASK_EVERYONE_LEAVE_CAR'),repeat:testInfo.repeatEachIndex});
 console.log('Delayed replacement',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.elbow).toBe(true);
 expect(result.mountedAt).toBeGreaterThan(0);
 expect(result.orderedAt).toBeGreaterThan(result.mountedAt);
 expect(result.delay).toBeGreaterThanOrEqual(250);
 expect(result.delay).toBeLessThan(750);
 expect(result.finishAt).toBeGreaterThan(result.orderedAt);
 expect(result.finishAt-result.orderedAt).toBeLessThan(result.delay);
 expect(result).toMatchObject({waiting:true,retained:true,stolen:false,getOff:'bikes_getoffrhs',
  onFoot:true,empty:true,free:true,status:7,faults:[]});
 expect(result.dismountAt-result.orderedAt).toBeGreaterThanOrEqual(result.delay);
 expect(result.outAt-result.dismountAt).toBeGreaterThan(1000);
});
