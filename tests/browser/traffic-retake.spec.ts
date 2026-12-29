import {test,expect} from '@playwright/test';
import {stagePassengers} from './trafficPassengers';
import {EVENT,TASK} from '../../src/ped/nativeDecisionMaker';

for(const [response,protect] of [
 [TASK.stealCar,false],[TASK.killPedOnFoot,false],[TASK.killPedOnFoot,true],[TASK.smartFleeEntity,false],
] as const)test('traffic driver responds to a player jack with task '+response+(protect?' and a protected seat':''),async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,0);
 const result=await page.evaluate(async({event,response,protect})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),crowd=g.pedestrians();
  const car=g.passengerCar,entry=g.carEntry(),traffic=g.traffic();
  if(protect)m.runtime.world.setPedCantBeDraggedOut(1,true);
  Object.assign(traffic.driverRecord(car),{health:65,armour:12});
  // Exercise one pending response at a time, keeping the real driver,
  // animations, seat reservations and traffic simulation in place.
  const old=crowd.decide.bind(crowd);
  let driver:any;
  crowd.decide=(ped:any,type:number,...args:any[])=>{
   if(type!==event)return old(ped,type,...args);
   driver=ped;return response;
  };
  crowd.jackedRandom=()=>.2;
  const door=car.worldPoint(entry.doorPoint(car,'left'));
  g.placePlayer(door.x,g.groundAt(door.x,door.z,30)+.025,door.z);
  while(!g.sim.player.grounded)await new Promise(requestAnimationFrame);
  if(!entry.enter(car))throw Error('CJ could not start the entry');
  const start=g.gameTimeMs();
  let entered=false,pulled=false,recovered=false,attack=false,destroy=false;
  while(g.gameTimeMs()-start<20000){
   if(entry.seated&&entry.car===car&&!entered){entered=true;m.world.setScriptVehicleFrozen(car,false);}
   if(entry.phase==='draggedOut')pulled=true;
   if(driver&&traffic.escapeDriverInSeat(car)?.id===driver.id){recovered=true;break;}
   if(driver?.order?.kind==='destroyCar'&&driver.order.car===car){destroy=true;break;}
   if(driver?.retaliate>0){attack=true;break;}
   if(driver?.flee>0)break;
   await new Promise(requestAnimationFrame);
  }
  const actor=recovered?traffic.escapeDriverInSeat(car):driver;
  return {entered,pulled,recovered,attack,destroy,health:actor?.health,armour:actor?.armour,flight:driver?.fleePlayer?.safe??null,faults:g.state().subsystemFaults};
 },{event:EVENT.draggedOutCar,response,protect});
 expect(result).toMatchObject({entered:true,pulled:!protect&&response!==TASK.smartFleeEntity,recovered:response===TASK.stealCar,
  attack:!protect&&response===TASK.killPedOnFoot,destroy:protect,health:65,armour:12,flight:response===TASK.smartFleeEntity?60:null,faults:[]});
});
