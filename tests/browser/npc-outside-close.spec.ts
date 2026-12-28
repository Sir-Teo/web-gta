import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {stagePassengers} from './trafficPassengers';

test('ordinary and immediate clears during outside close keep separate rear doors and transfer each rider once',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3);
 const result=await page.evaluate(async leave=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),views=g.occupants().views;
  const car=g.passengerCar,vehicle=g.passengerHandle,driver=w.vehicleDriver(vehicle);
  await entry.clips.load(car.animGroup);
  const frame=()=>new Promise(requestAnimationFrame);
  const seats=[1,2].map(index=>({index,handle:w.pedInPassengerSeat(vehicle,index),door:car.doors[index+3],
   view:'leaving:'+car.car.body.handle+':'+(index+1)}));
  const motion=(index:number)=>entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.seat===index+1);
  const held=({index,handle}:typeof seats[number])=>entry.isSeatDoorInUse(car,index)&&
   w.pedInPassengerSeat(vehicle,index)===handle&&!w.vehiclePassengerSeatIsFree(vehicle,index)&&
   !w.pedIsSittingInAnyCar(handle)&&w.scriptTaskStatus(handle,leave)!==7&&m.world.streetPassengerExiting(m.peds.entity(handle));
  const released=({index,handle,door}:typeof seats[number])=>!entry.isSeatDoorInUse(car,index)&&
   w.vehiclePassengerSeatIsFree(vehicle,index)&&door.closed&&w.scriptTaskStatus(handle,leave)===7;
  // Both rear exits share the same animation duration. Freeze the clock so the
  // two different task clears can be issued on the very first close frame.
  w.setTimeScale(0);
  for(const {handle} of seats)w.givePedScriptedTask(handle,{kind:'leaveCar',vehicle},leave);
  const getOut=seats.map(({index})=>motion(index)?.pose.clip);
  entry.stepNpc(motion(1).clip.clip.duration);
  for(let i=0;i<30&&!seats.every(({view})=>views.get(view)?.view.root.visible);i++)await frame();
  const close=seats.map(seat=>{
   const {pose}=motion(seat.index),root=views.get(seat.view)?.view.root,at=pose.crawl?.position;
   return {clip:pose.clip,anchored:!!at&&!!root?.visible&&
    Math.hypot(at.x-root.position.x,at.y+1-root.position.y,at.z-root.position.z)<.001,held:held(seat),open:seat.door.ratio>0};
  });
  const [ordinary,immediate]=seats;
  w.clearPedTasks(ordinary.handle);
  w.clearPedTasksImmediately(immediate.handle);
  const cleared={ordinary:held(ordinary),immediate:released(immediate),count:w.vehiclePassengerCount(vehicle)};
  entry.stepNpc(motion(1).clip.clip.duration*.97);
  const latched=held(ordinary)&&ordinary.door.closed;
  w.setTimeScale(1);
  const start=g.gameTimeMs(),out=({handle}:typeof seats[number])=>g.pedestrians().hasPed(m.peds.entity(handle));
  while(g.gameTimeMs()-start<4000&&!seats.every(s=>out(s)&&released(s)))await frame();
  return {getOut,close,cleared,latched,driver:w.vehicleDriver(vehicle)===driver,count:w.vehiclePassengerCount(vehicle),
   released:seats.every(released),out:seats.every(s=>out(s)&&!m.peds.rideOf(s.handle)&&
    m.world.scriptPedCarried(m.peds.entity(s.handle))?.driveScan===g.passengerRefs[s.index])};
 },scmOpcode('TASK_LEAVE_CAR'));
 expect(result).toEqual({getOut:['car_getout_lhs','car_getout_rhs'],
  close:['car_close_lhs','car_close_rhs'].map(clip=>({clip,anchored:true,held:true,open:true})),
  cleared:{ordinary:true,immediate:true,count:2},latched:true,driver:true,count:1,released:true,out:true});
});

test('a right-door takeover at lock 0 lets CJ drive while the old driver closes the left door',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,0);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const car=g.passengerCar,vehicle=g.passengerHandle,driver=w.vehicleDriver(vehicle);
  const ref=m.world.scriptPedCarried(m.peds.entity(driver)).driveScan;
  // Lock 0 still permits entry but skips the special unlocked (1) escape.
  // EnterCar's shuffle goes directly to SetPedInAsDriver (0x635ae4).
  w.setVehicleDoorLock(vehicle,0);
  const door=car.worldPoint(entry.doorPoint(car,'right'));
  g.placePlayer(door.x,g.groundAt(door.x,door.z,30)+.025,door.z);
  if(!entry.enter(car)||entry.side!=='right')throw Error('Missing right-hand entry');
  const driving=()=>entry.seated&&car.occupied&&w.vehicleDriver(vehicle)===1;
  let overlap=false,interrupted=false;
  const out=()=>g.pedestrians().hasPed(m.peds.entity(driver));
  const start=g.gameTimeMs();
  while(g.gameTimeMs()-start<12000){
   await new Promise(requestAnimationFrame);
   const closing=entry.npcPoses().some(({pose}:any)=>pose.car===car&&pose.seat===0&&pose.clip==='car_close_lhs'&&pose.insideVehicle);
   if(closing&&driving()&&entry.isSeatDoorInUse(car,'driver'))overlap=true;
   if(overlap&&!driving())interrupted=true;
   if(out()&&!closing)break;
  }
  return {lock:w.vehicleDoorLockStatus(vehicle),overlap,interrupted,driving:driving(),
   closed:car.doors[2].closed&&!entry.isSeatDoorInUse(car,'driver')&&!car.driverLeaving,
   same:!!ref&&out()&&!m.peds.rideOf(driver)&&m.world.scriptPedCarried(m.peds.entity(driver)).driveScan===ref};
 });
 expect(result).toEqual({lock:0,overlap:true,interrupted:false,driving:true,closed:true,same:true});
});
