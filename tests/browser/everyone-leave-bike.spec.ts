import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('068B starts the driver first and delays CJ on the pillion without serializing both exits',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async opcode=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const h=m.vehicles.create(522,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(h);
  w.freezeVehiclePosition(h,true);
  const bike=m.vehicles.entity(h),driver=m.peds.createInCar(4,'MALE01',h,'driver');
  await mount.clips.load(bike.assets.animGroup);
  const deadline=g.gameTimeMs()+6000;
  while(!m.peds.entity(driver)||!bike.canStepOut()){
   if(g.gameTimeMs()>deadline)throw Error('The driver did not settle on the NRG-500');
   await frame();
  }
  w.warpPedIntoCarAsPassenger(1,h,0);
  const boarded=g.gameFrame();
  while(g.gameFrame()-boarded<3)await frame();
  const held=()=>w.pedInPassengerSeat(h,0)===1&&w.pedVehicle(1)===h;
  if(!held()||!w.pedIsSittingInCar(1,h))throw Error('CJ did not board');
  // Record the real draw and first fixed-step request, independent of render rate.
  const give=m.world.givePlayerOrders,dismount=mount.dismountPassenger;
  let delay=-1,elapsed=-1,overlap=false;
  const start=g.gameTimeMs();
  m.world.givePlayerOrders=function(orders:any[],...args:any[]){
   delay=orders[0].delayMs;
   return give.call(this,orders,...args);
  };
  mount.dismountPassenger=function(...args:any[]){
   elapsed=g.gameTimeMs()-start;
   overlap=held()&&w.vehicleDriver(h)===driver&&m.peds.entity(driver)?.bikeExit?.phase==='getOff';
   return dismount.apply(this,args);
  };
  try{
   w.givePedScriptedTask(-1,{kind:'everyoneLeaveCar',vehicle:h},opcode);
   const waiting=held()&&!w.pedIsSittingInCar(1,h)&&!mount.active;
   while((held()||w.pedVehicle(driver)===h)&&g.gameTimeMs()-start<5000)await frame();
   return {delay,elapsed,overlap,waiting,out:w.pedVehicle(1)==null&&w.pedVehicle(driver)==null};
  }finally{m.world.givePlayerOrders=give;mount.dismountPassenger=dismount;}
 },scmOpcode('TASK_EVERYONE_LEAVE_CAR'));
 console.log('068B',JSON.stringify(result));
 expect(result).toMatchObject({waiting:true,overlap:true,out:true});
 expect(result.delay).toBeGreaterThanOrEqual(250);
 expect(result.delay).toBeLessThan(750);
 expect(result.elapsed).toBeGreaterThanOrEqual(result.delay);
 expect(result.elapsed-result.delay).toBeLessThanOrEqual(50);
});
