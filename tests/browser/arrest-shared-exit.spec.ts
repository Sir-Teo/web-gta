import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// 0x6485d4 and 0x649e8c. At the shared right door 820 ends immediately.
// Seat zero takes LeaveCar instead of the jacked clip, even if the actual
// suspect is further back. An already open door bypasses 802 and that pair.
for(const [model,clip,doorState,seat] of [
 [431,'bus_getout_rhs','closed',0],[437,'coach_outr','closed',0],
 [431,'bus_getout_rhs','open',0],[437,'coach_outr','missing',0],
 [431,'bus_getout_rhs','closed',7],[431,'bus_getout_rhs','protected',7],
] as const)
test(`06E4 targets CJ in seat ${seat} at the ${doorState} shared passenger door on model ${model}`,async({page})=>{
 test.setTimeout(100000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,arrest,doorState,seat})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(done:()=>boolean,label:string)=>{
   const end=g.gameTimeMs()+6000;
   while(!done()&&g.gameTimeMs()<end)await frame();
   if(!done())throw Error(label);
  };
  const id=m.vehicles.create(model,{x:2498,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  await entry.clips.load(car.animGroup);
  await wait(()=>car.canStepOut()&&car.wheelGround.some(Boolean)&&w.vehicleDriver(id)===driver&&!!m.peds.entity(driver),'Missing parked driver');
  const body=m.peds.entity(driver);
  // Bus warps take the first available slot. Fill 0–6 to reach 7.
  const riders:number[]=Array.from({length:seat},()=>w.createCharInsideCar(id,4,7,-1));
  await wait(()=>riders.every((h,i)=>m.peds.entity(h)&&w.pedInPassengerSeat(id,i)===h),'Missing lower seats');
  const front=riders[0]??1;
  w.warpPedIntoCarAsPassenger(1,id,seat);
  const seated=()=>w.pedVehicle(1)===id&&w.pedInPassengerSeat(id,seat)===1;
  const frontSeated=()=>w.pedVehicle(front)===id&&w.pedInPassengerSeat(id,0)===front;
  if(!seated()||!frontSeated())throw Error('Expected both the suspect and front passenger seated');
  const door=car.worldPoint(entry.doorPoint(car,'left')),centre=car.body.translation();
  const dx=door.x-centre.x,dz=door.z-centre.z,k=.75/Math.hypot(dx,dz);
  const x=door.x+dx*k,z=door.z+dz*k,y=g.groundAt(x,z,door.y+5);
  const actor=m.peds.create(6,'LAPD1',{x,y:-z,z:y});
  await wait(()=>!!m.peds.entity(actor),'Missing officer');
  const cop=m.peds.entity(actor);
  g.setWantedLevel(0);
  w.givePedWeapon(actor,3,1);
  w.setVehicleDoorLock(id,2);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target:1},arrest);
  await wait(()=>cop.order?.door?.phase==='locked','Expected a lock attempt');
  const locked=cop.order.door.side;
  await wait(()=>cop.order?.refusedCar===car,'Expected a lock refusal');
  if(doorState==='protected')w.setPedCantBeDraggedOut(front,true);
  w.setVehicleDoorLock(id,1);
  if(doorState==='missing')w.popVehicleDoor(id,3,false);
  if(doorState==='open'){car.setDoorOpen(3);car.openDoor(3,1);}
  const phases=new Set<string>(),clips=new Set<string>();
  // 0x642bdc–c0c checks the door occupant, even when the suspect
  // sits further back. Observe longer than the normal approach and
  // opening, then lift just that protection without reissuing 06E4.
  let protection;
  if(doorState==='protected'){
   const order=cop.order,start=g.gameTimeMs();
   let opened=false,pursuit=true;
   while(g.gameTimeMs()-start<6500&&frontSeated()){
    const phase=cop.order?.door?.phase;
    opened||=phase==='open'||phase==='waitForPullout'||car.doors[3].ratio>.05;
    pursuit&&=cop.order===order&&order.target===1&&w.scriptTaskStatus(actor,arrest)===1;
    if(opened||!pursuit)break;
    await frame();
   }
   protection={opened,pursuit,active:m.peds.entity(front)?.cantBeDraggedOut,front:frontSeated(),cj:seated()};
   w.setPedCantBeDraggedOut(front,false);
  }
  const start=g.gameTimeMs();
  let victim,driverKept=true,held=true,paired=false,braked=false,arrested=false;
  let aligned=false,clearedAt=0;
  while(g.gameTimeMs()-start<15000){
   const d=cop.order?.door;
   if(d)phases.add(d.phase+':'+d.side);
   if(d?.phase==='align'&&d.side==='right'&&car.doorFullyOpen(3))aligned=true;
   if(aligned&&d?.phase!=='align'&&!clearedAt)clearedAt=g.gameTimeMs();
   driverKept&&=w.vehicleDriver(id)===driver&&m.peds.entity(driver)===body&&!car.driverOut;
   braked||=!!car.exitHandbrake||!!car.arrestedDriver;
   arrested||=g.state().wanted.arrested;
   paired||=d?.phase==='pullout'||/pullout/.test(cop.view.reactionName);
   if(!frontSeated()||arrested)break;
   if(clearedAt&&g.gameTimeMs()-clearedAt>500&&(doorState==='open'||doorState==='missing'))break;
   const pose=seat===0?entry.pose():entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.seat===1)?.pose;
   if(pose?.car===car){
    clips.add(pose.clip);
    if(pose.seconds>.12&&!victim)victim={side:pose.local?.x>0?'right':'left',issuer:d?.phase,
     seat:d?.drag?.seat,door:d?.drag?.door,leave:d?.drag?.leave};
    held&&=seated()&&entry.isSeatDoorInUse(car,7)&&!w.vehiclePassengerSeatIsFree(id,0)&&w.scriptTaskStatus(actor,arrest)===1;
   }
   await frame();
  }
  const out=w.pedVehicle(front)!==id&&w.vehiclePassengerSeatIsFree(id,0),down=g.sim.knockdown>0;
  const elapsed=g.gameTimeMs()-start;
  if(out)await wait(()=>!entry.isSeatDoorInUse(car,7),'Officer kept the shared door after set-out');
  if(out&&seat===7)await wait(()=>!!m.peds.entity(front)?.actor,'Original passenger never returned to the street');
  return {locked,phases:[...phases],clips:[...clips],victim,driverKept,held,paired,braked,arrested,out,down,elapsed,protection,
   cleared:!!clearedAt,missing:car.doorMissing(3),seated:seated(),
   otherSeats:riders.every((h,i)=>i===0||w.pedInPassengerSeat(id,i)===h)};
 },{model,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR'),doorState,seat});
 console.log('shared exit',model,doorState,JSON.stringify(result));
 if(doorState==='protected')expect(result.protection).toEqual({opened:false,pursuit:true,active:true,front:true,cj:true});
 if(doorState==='open'||doorState==='missing'){
  expect(result).toMatchObject({locked:'left',cleared:true,missing:doorState==='missing',driverKept:true,paired:false,
   braked:false,arrested:false,down:false,seated:true,clips:[]});
  expect(result.phases).not.toContain('waitForPullout:right');
  expect(result.phases).not.toContain('open:right');
  return;
 }
 expect(result.phases).toEqual(['approach:right','align:right','open:right','waitForPullout:right']);
 expect(result.clips).toEqual([clip]);
 expect(result).toMatchObject({locked:'left',driverKept:true,held:true,paired:false,braked:false,arrested:false,out:true,down:false,
  seated:seat===7,otherSeats:true,victim:{side:'right',issuer:'waitForPullout',seat,door:3,leave:true}});
});
