import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {stagePassengers} from './trafficPassengers';

async function fullBus(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 return page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const vehicle=m.vehicles.create(431,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);
  const car=m.vehicles.entity(vehicle);
  await g.carEntry().clips.load(car.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',vehicle,'driver');
  const seats=Array.from({length:8},()=>w.createCharInsideCar(vehicle,4,7,-1));
  const start=g.gameTimeMs();
  while(![driver,...seats].every(h=>m.peds.entity(h)?.rider)&&g.gameTimeMs()-start<5000)await new Promise(requestAnimationFrame);
  if(w.vehiclePassengerCount(vehicle)!==8||w.vehicleDriver(vehicle)!==driver)throw Error('Bus not full');
  return {vehicle,driver,seats};
 });
}

test('a moving bus brakes for its driver and keeps passengers 1 and 7 seated until the shared door opens',async({page})=>{
 test.setTimeout(90000);
 const bus=await fullBus(page);
 const result=await page.evaluate(async({vehicle,driver,seats,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const car=m.vehicles.entity(vehicle),body=car.car.body,frame=()=>new Promise(requestAnimationFrame);
  const crew=[driver,seats[1],seats[7]],step=(h:number)=>m.runners.get(h)?.step?.kind;
  const cruise=()=>g.scriptCars().autopilotSettings(car).cruiseSpeed;
  const active=()=>entry.npcPoses().filter(({pose}:any)=>pose.car===car&&pose.insideVehicle).map(({pose}:any)=>pose.seat);
  w.freezeVehiclePosition(vehicle,false);
  body.setLinvel({x:0,y:0,z:-5},true);
  w.setVehicleCruiseSpeed(vehicle,18);
  for(const h of crew.slice(1))w.givePedScriptedTask(h,{kind:'leaveCar',vehicle},leave);
  const passengerCruise=cruise();
  w.givePedScriptedTask(driver,{kind:'leaveCar',vehicle},leave);
  const initial={steps:crew.map(step),cruise:cruise(),seats:active(),count:w.vehiclePassengerCount(vehicle)};
  // A second command during the braking task must be reset by the next
  // WaitToSlowDown tick. A passenger alone never writes the driver's speed.
  w.setVehicleCruiseSpeed(vehicle,18);
  const resetFrom=cruise(),start=g.gameTimeMs();
  let restoredWhileMoving=false,overlap=false,parallel=false;
  const leaving=new Set<number>(),held:number[]=[];
  while(g.gameTimeMs()-start<10000){
   await frame();
   if(crew.every(h=>step(h)==='slowing')&&Math.abs(body.linvel().z)>.5&&cruise()===0)restoredWhileMoving=true;
   const slots=active(),right=slots.filter((seat:number)=>seat>0);
   overlap||=right.length>1;
   parallel||=slots.includes(0)&&right.length===1;
   if(right.length&&!leaving.has(right[0])){
    leaving.add(right[0]);
    held.push(w.vehiclePassengerCount(vehicle));
   }
   if(crew.every(h=>!m.peds.rideOf(h)&&g.pedestrians().hasPed(m.peds.entity(h))))break;
  }
  return {initial,passengerCruise,resetFrom,restoredWhileMoving,overlap,parallel,leaving:[...leaving].sort(),held,
   outside:crew.every(h=>!m.peds.rideOf(h)&&g.pedestrians().hasPed(m.peds.entity(h))),count:w.vehiclePassengerCount(vehicle),
   stable:seats.every((h,i)=>w.pedInPassengerSeat(vehicle,i)===([1,7].includes(i)?-1:h))};
 },{...bus,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log('Moving bus',JSON.stringify(result));
 expect(result).toEqual({initial:{steps:['slowing','slowing','slowing'],cruise:0,seats:[],count:8},
  passengerCruise:18,resetFrom:18,restoredWhileMoving:true,overlap:false,parallel:true,leaving:[2,8],held:[8,7],
  outside:true,count:6,stable:true});
});

for(const ambient of [false,true])test(`an immediate moving exit rolls a ${ambient?'traffic passenger':'bus passenger in seat 1'} out to the right`,async({page})=>{
 test.setTimeout(90000);
 if(ambient)await stagePassengers(page,3);
 const fixture=ambient?undefined:await fullBus(page);
 const result=await page.evaluate(async({fixture,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const vehicle=fixture?.vehicle??g.passengerHandle,index=fixture?1:0;
  const car=m.vehicles.entity(vehicle),body=car.car.body,handle=w.pedInPassengerSeat(vehicle,index);
  const rider=m.peds.entity(handle),ref=m.world.scriptPedCarried(rider)?.driveScan;
  const before=w.vehiclePassengerCount(vehicle),driver=w.vehicleDriver(vehicle);
  const entry=g.carEntry(),views=g.occupants().views;
  await entry.clips.load(car.animGroup);
  w.freezeVehiclePosition(vehicle,false);
  body.setLinvel({x:0,y:0,z:-7},true);
  // A slow frame can span the complete seated part of a jump. Render
  // its start with the game clock paused, then let physics run normally.
  w.setTimeScale(0);
  w.givePedScriptedTask(handle,{kind:'leaveCarImmediately',vehicle},leave);
  const leaving='leaving:'+body.handle+':'+(index+1),sitting='script:'+body.handle+':'+index;
  for(let n=0;n<20&&!views.has(leaving);n++)await new Promise(requestAnimationFrame);
  const pose=entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.seat===index+1)?.pose;
  const held={busy:entry.isSeatDoorInUse(car,index),seat:w.pedInPassengerSeat(vehicle,index)===handle,
   sitting:w.pedIsSittingInCar(handle,vehicle),sittingAnywhere:w.pedIsSittingInAnyCar(handle),
   count:w.vehiclePassengerCount(vehicle)===before,active:w.scriptTaskStatus(handle,leave)!==7,
   inside:pose?.insideVehicle,clip:pose?.clip,visible:!!views.get(leaving)?.view.root.visible,duplicate:views.has(sitting)};
  w.setTimeScale(1);
  const start=g.gameTimeMs();
  while(!m.peds.entity(handle)?.actor&&g.gameTimeMs()-start<4000)await new Promise(requestAnimationFrame);
  const person=m.peds.entity(handle);
  return {held,clip:person?.view?.reactionName,down:person?.down>0,same:!!ref&&m.world.scriptPedCarried(person)?.driveScan===ref,
   continued:person?.view?.reaction?.time>.07,
   driver:w.vehicleDriver(vehicle)===driver,freed:!m.peds.rideOf(handle)&&w.vehiclePassengerSeatIsFree(vehicle,index)&&!entry.isSeatDoorInUse(car,index),
   delta:before-w.vehiclePassengerCount(vehicle)};
 },{fixture,leave:scmOpcode('TASK_LEAVE_CAR_IMMEDIATELY')});
 console.log('Moving exit',JSON.stringify(result));
 expect(result).toEqual({held:{busy:true,seat:true,sitting:false,sittingAnywhere:false,count:true,active:true,inside:true,clip:'car_rollout_rhs',visible:true,duplicate:false},
  clip:'car_rollout_rhs',down:true,same:true,continued:true,driver:true,freed:true,delta:1});
});

test('a borrowed traffic driver brakes for LEAVE_ANY_CAR while the passengers keep their seats',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3);
 const result=await page.evaluate(async leave=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=g.passengerCar,vehicle=g.passengerHandle;
  const driver=w.vehicleDriver(vehicle),actor=m.peds.entity(driver),body=car.car.body;
  const scan=m.world.scriptPedCarried(actor)?.driveScan;
  const step=()=>m.runners.get(driver)?.step?.kind;
  const request=()=>w.givePedScriptedTask(driver,{kind:'leaveAnyCar'},leave);
  w.freezeVehiclePosition(vehicle,false);
  body.setLinvel({x:0,y:0,z:-5},true);
  request();
  const initial=step(),traffic=g.traffic();
  const active=traffic.scriptDriverSlowing(car);
  w.clearPedTasks(driver);
  const cancelled=!traffic.scriptDriverSlowing(car)&&w.vehicleDriver(vehicle)===driver&&m.peds.entity(driver)===actor;
  request();
  let braked=false;
  const start=g.gameTimeMs();
  while(g.gameTimeMs()-start<7000&&!g.pedestrians().hasPed(m.peds.entity(driver))){
   await new Promise(requestAnimationFrame);
   const pedals=car.autopilot?.native;
   if(step()==='slowing'&&pedals?.gas===0&&pedals.brake>0)braked=true;
  }
  const walker=m.peds.entity(driver);
  return {initial,active,cancelled,braked,out:g.pedestrians().hasPed(walker)&&!m.peds.rideOf(driver)&&!traffic.scriptDriverSlowing(car),
   same:!!scan&&m.world.scriptPedCarried(walker)?.driveScan===scan,count:w.vehiclePassengerCount(vehicle),
   seated:g.passengerRefs.every(({body}:any,index:number)=>body.car===car&&body.seat===index&&!body.gone&&m.peds.handleOf(body)===undefined)};
 },scmOpcode('TASK_LEAVE_ANY_CAR'));
 console.log('Driver exit',JSON.stringify(result));
 expect(result).toEqual({initial:'slowing',active:true,cancelled:true,braked:true,out:true,same:true,count:3,seated:true});
});

test('an ordinary clear preserves the active traffic passenger exit but can drop its script observer',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3);
 const result=await page.evaluate(async leave=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const car=g.passengerCar,vehicle=g.passengerHandle;
  await entry.clips.load(car.animGroup);
  const handle=w.pedInPassengerSeat(vehicle,0),rider=m.peds.entity(handle);
  const request=()=>w.givePedScriptedTask(handle,{kind:'leaveCar',vehicle},leave);
  const state=()=>({seated:w.pedInPassengerSeat(vehicle,0)===handle&&m.peds.entity(handle)===rider,
   active:m.world.streetPassengerExiting(rider),busy:entry.isSeatDoorInUse(car,0),
   running:!!rider.passengerExit?.running(),task:w.scriptTaskStatus(handle,leave)!==7,count:w.vehiclePassengerCount(vehicle)});
  const until=async(done:()=>boolean)=>{
   const start=g.gameTimeMs();
   while(!done()&&g.gameTimeMs()-start<4000)await new Promise(requestAnimationFrame);
  };
  request();
  await until(()=>entry.npcPoses().some(({pose}:any)=>pose.car===car&&pose.seat===1&&pose.seconds>0));
  const started=state();
  w.clearPedTasks(handle);
  const cleared=state();
  rider.passengerExit?.cancel();
  await until(()=>w.scriptTaskStatus(handle,leave)===7);
  const cancelled=state();

  // A population exit can be aborted before set-out. Its script observer
  // must finish even though the same rider is still in the original seat.
  m.world.requestStreetPassengerExit(rider);
  const populationExit=rider.passengerExit;
  request();
  const observing=state();
  populationExit.cancel();
  await until(()=>w.scriptTaskStatus(handle,leave)===7);
  const released=state();

  // Clearing an observing task cannot cancel the population's own exit.
  m.world.requestStreetPassengerExit(rider);
  const natural=rider.passengerExit;
  request();
  w.clearPedTasks(handle);
  const held=state(),sameTask=rider.passengerExit===natural;
  await until(()=>g.pedestrians().hasPed(m.peds.entity(handle)));
  const walker=m.peds.entity(handle);
  const remaining=w.vehiclePassengerCount(vehicle);
  const rear=w.pedInPassengerSeat(vehicle,1);
  w.givePedScriptedTask(rear,{kind:'leaveCar',vehicle},leave);
  await until(()=>entry.npcPoses().some(({pose}:any)=>pose.car===car&&pose.seat===2&&pose.seconds>0));
  const exiting=entry.isSeatDoorInUse(car,1)&&!!m.peds.entity(rear)?.passengerExit?.running();
  w.clearPedTasksImmediately(rear);
  const immediate={exiting,busy:entry.isSeatDoorInUse(car,1),free:w.vehiclePassengerSeatIsFree(vehicle,1),
   count:w.vehiclePassengerCount(vehicle),status:w.scriptTaskStatus(rear,leave)};
  await until(()=>g.pedestrians().hasPed(m.peds.entity(rear)));
  return {started,cleared,cancelled,observing,released,held,sameTask,immediate,
   sameRear:m.world.scriptPedCarried(m.peds.entity(rear))?.driveScan===g.passengerRefs[1],
   outside:!m.peds.rideOf(handle)&&g.pedestrians().hasPed(walker)&&m.world.scriptPedCarried(walker)?.driveScan===g.passengerRefs[0],
   freed:w.vehiclePassengerSeatIsFree(vehicle,0)&&!entry.isSeatDoorInUse(car,0),remaining};
 },scmOpcode('TASK_LEAVE_CAR'));
 console.log('Traffic passenger exit ownership',JSON.stringify(result));
 const idle={seated:true,active:false,busy:false,running:false,task:false,count:3};
 const active={...idle,active:true,busy:true,running:true};
 expect(result).toEqual({started:{...active,task:true},cleared:{...active,task:true},cancelled:idle,
  immediate:{exiting:true,busy:false,free:true,count:1,status:7},sameRear:true,
  observing:{...active,task:true},released:idle,held:active,sameTask:true,outside:true,freed:true,remaining:2});
});

test('repeated same-seat warps flush a traffic passenger’s own exit with or without a script observer',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3);
 const samples=await page.evaluate(async leave=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const car=g.passengerCar,vehicle=g.passengerHandle,handle=w.pedInPassengerSeat(vehicle,0),rider=m.peds.entity(handle);
  await entry.clips.load(car.animGroup);
  const sample=()=>({busy:entry.isSeatDoorInUse(car,0),closed:car.doors[3].ratio===0,
   leaving:m.world.streetPassengerExiting(rider),sitting:w.pedIsSittingInCar(handle,vehicle),
   same:w.pedInPassengerSeat(vehicle,0)===handle&&m.peds.entity(handle)===rider,count:w.vehiclePassengerCount(vehicle)});
  const results=[];
  for(const observe of [false,true]){
   // The natural exit scheduled when CJ takes a traffic car has its own
   // handle. A script observing it owns only its wait for that exit.
   rider.leaveTrafficAt=g.gameTimeMs();
   m.world.requestStreetPassengerExit(rider);
   if(observe)w.givePedScriptedTask(handle,{kind:'leaveCar',vehicle},leave);
   entry.stepNpc(.45);
   const started=sample();
   w.warpPedIntoCarAsPassenger(handle,vehicle,0);
   w.warpPedIntoCarAsPassenger(handle,vehicle,0);
   const after=sample(),finished=w.scriptTaskStatus(handle,leave)===7;
   // Advance past the old animation and the next traffic exit check.
   entry.stepNpc(3);
   const frame=g.gameFrame();
   while(g.gameFrame()<frame+3)await new Promise(requestAnimationFrame);
   results.push({started,after,finished,later:sample()});
   if(!after.sitting)break;
  }
  return results;
 },scmOpcode('TASK_LEAVE_CAR'));
 const started={busy:true,closed:false,leaving:true,sitting:false,same:true,count:3};
 const seated={busy:false,closed:true,leaving:false,sitting:true,same:true,count:3};
 expect(samples).toEqual(Array(2).fill({started,after:seated,finished:true,later:seated}));
});
