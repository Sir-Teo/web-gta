import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {stagePassengers} from './trafficPassengers';

for(const [model,index,kind,role] of [
 [596,0,'police','patrol partner'],[416,1,'emergency','rear medic'],
 [407,0,'emergency','firefighter'],[492,0,'driveby','gang shooter'],
 [400,0,'script','traffic passenger'],
] as const)for(const all of model===400?[false]:[false,true])
test(all?`TASK_EVERYONE_LEAVE_CAR preserves the ${role} and driver on foot`:
 `SCM can find the ${role} in the original crew seat and keep the same ped on exit`,async({page})=>{
 test.setTimeout(90000);
 if(model===400)await stagePassengers(page,1);
 else{
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
 }
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.police()?.paths&&g.emergency()?.snapshot().ready&&g.driveby()?.snapshot().ready&&g.pedestrians()?.catalog;
 });
 const result=await page.evaluate(async({model,index,kind,leave,all})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,police=g.police(),e=g.emergency();
  const crowd=g.pedestrians(),view=crowd.playerPedScanner,frame=()=>new Promise(requestAnimationFrame);
  const x=2499,z=1680,y=g.groundAt(x,z,30);
  if(y===null)throw Error('Missing Grove Street ground');
  g.sim.playerCanBeDamaged=false;
  let car;
  if(model===400)car=g.passengerCar;
  else if(model===596){
   const {random,canSpawn}=police;
   try{
    police.random=()=>.25;
    police.canSpawn=()=>true;
    car=await police.spawnPatrol({x,y,z},Math.PI/2);
   }finally{police.random=random;police.canSpawn=canSpawn;}
  }else if(model===492){
   car=await g.fleet().spawnTrafficCar(model,{x,y,z},0);
   if(!car||!g.driveby().adoptAttackCar(car,0))throw Error('Missing gang crew');
  }else{
   const placement=e.emergencyPlacement,list=model===407?e.trucks:e.units;
   const initial=list.length;
   try{
    e.emergencyPlacement=()=>({position:{x,y:y+.55,z},heading:0});
    e.scriptGenerate(model,{x:x+100,y:-z,z:y});
    const start=g.gameTimeMs();
    while(list.length===initial&&g.gameTimeMs()-start<5000)await frame();
    car=list[initial]?.car;
   }finally{e.emergencyPlacement=placement;}
  }
  if(!car)throw Error('Missing crew vehicle');
  m.world.setScriptVehicleFrozen(car,true);
  const start=g.gameFrame();
  while(g.gameFrame()-start<19)await frame();
  const refs=view.references.filter((r:any)=>r?.body?.car===car);
  const passenger=refs.find((r:any)=>r.body.seat===index),driver=refs.find((r:any)=>r.body.seat==='driver');
  if(!driver||!passenger)throw Error('Missing crew slot');
  const rider=passenger.body,vehicle=m.vehicles.handleFor(car,model),weapons=g.weapons();
  const count=()=>w.vehiclePassengerCount(vehicle),free=()=>w.vehiclePassengerSeatIsFree(vehicle,index);
  const carId=car.car.body.handle,occupants=g.occupants(),entry=g.carEntry();
  const key=kind==='driveby'?`driveby-shooter:${carId}`:`${kind}:${carId}:${kind==='script'?index:index+1}`;
  const leaving=`leaving:${carId}:${index+1}`;
  const loaded=g.gameTimeMs()+3000;
  while(!occupants.positionOf(key)&&g.gameTimeMs()<loaded)await frame();
  const before={count:count(),free:free(),refs:refs.length,rendered:!!occupants.positionOf(key),
   passive:refs.every((ref:any)=>m.peds.handleOf(ref.body)===undefined)};
  const target=weapons.seatedPeds(false,car.car.body.handle).find((t:any)=>t.kind===kind&&t.seat===index+1);
  if(!target)throw Error('Crew seat is missing its weapon target');
  const health=rider.health;
  const accepted=weapons.damageSeated(target,10,22,false,3,'ped');
  police.law.setLevel(0);
  const unqueried=m.peds.handleOf(rider)===undefined,hp=rider.health;
  const handle=w.pedInPassengerSeat(vehicle,index);
  if(!(handle>1))return {before,handle};
  const read=()=>({weapon:w.pedLastWeaponDamage(handle),source:w.pedLastDamagedBy(handle)?.ped});
  const seat={accepted,hurt:hp<health&&w.pedHealth(handle)===hp,unqueried,same:m.peds.entity(handle)===rider&&
   m.world.scriptPedCarried(rider)?.driveScan===passenger&&w.pedInPassengerSeat(vehicle,index)===handle,
   count:count(),free:free(),driver:m.peds.handleOf(driver.body)===undefined,...read()};
  const list=police.crew.list;
  try{
   // Avoid recalling the newly dismounted officer while awaiting a fresh scan.
   if(model===596)police.crew.list=()=>[];
   const seatedDriver=driver.body,driverHandle=all?w.vehicleDriver(vehicle):-1;
   if(all)w.givePedScriptedTask(-1,{kind:'everyoneLeaveCar',vehicle},leave);
   else w.givePedScriptedTask(handle,{kind:'leaveCar',vehicle},leave);
   const deadline=g.gameTimeMs()+6000;
   let samples=0,duplicates=0,targets=0,driverExit=false;
   while((!passenger.body.actor||all&&!driver.body.actor)&&g.gameTimeMs()<deadline){
    await frame();
    if(all&&entry.isAnimatingSeatExit(car,0)&&occupants.positionOf(`leaving:${carId}:0`))driverExit=true;
    if(!entry.isAnimatingSeatExit(car,index+1)||!m.peds.rideOf(handle)||!occupants.positionOf(leaving))continue;
    samples++;
    if(occupants.positionOf(key))duplicates++;
    if(weapons.seatedPeds(false,carId).some((t:any)=>t.car===car&&t.seat===index+1))targets++;
   }
   const slots=view.references;
   while(slots===view.references&&g.gameTimeMs()<deadline+1000)await frame();
   const actor=passenger.body;
   const foot={outside:crowd.hasPed(actor)&&!m.peds.rideOf(handle),count:count(),free:free(),
    empty:w.pedInPassengerSeat(vehicle,index)===-1,health:actor.health===hp&&w.pedHealth(handle)===hp,
    same:m.peds.entity(handle)===actor&&m.world.scriptPedCarried(actor)?.driveScan===passenger,
    projected:view.entities[view.references.indexOf(passenger)]===actor,
    copies:view.references.filter((ref:any)=>ref?.body===actor||ref?.body===rider).length,...read()};
   const both=all?{driverExit,handles:driverHandle>1&&handle!==driverHandle&&m.peds.exists(driverHandle)&&m.peds.exists(handle),
    outside:crowd.hasPed(driver.body)&&!m.peds.rideOf(driverHandle),empty:w.vehicleDriver(vehicle)===-1,
    same:m.peds.entity(driverHandle)===driver.body&&m.world.scriptPedCarried(driver.body)?.driveScan===driver,
    projected:view.entities[view.references.indexOf(driver)]===driver.body,
    copies:view.references.filter((ref:any)=>ref?.body===driver.body||ref?.body===seatedDriver).length,
    posed:[driver,passenger].every(ref=>!!ref.body.view?.bonePosition(3))}:undefined;
   return {before,handle,seat,foot,both,animation:{samples,duplicates,targets}};
  }finally{police.crew.list=list;}
 },{model,index,kind,all,leave:scmOpcode(all?'TASK_EVERYONE_LEAVE_CAR':'TASK_LEAVE_CAR')});
 console.log('Crew',model,JSON.stringify(result));
 expect(result.before).toEqual({count:1,free:false,refs:2,passive:true,rendered:true});
 expect(result.handle).toBeGreaterThan(1);
 expect(result.seat).toEqual({accepted:'hit',hurt:true,unqueried:true,same:true,count:1,free:false,driver:true,weapon:22,source:1});
 expect(result.animation?.samples).toBeGreaterThan(0);
 expect(result.animation).toMatchObject({duplicates:0,targets:0});
 expect(result.foot).toEqual({outside:true,count:0,free:true,empty:true,health:true,same:true,projected:true,copies:1,weapon:22,source:1});
 if(all)expect(result.both).toEqual({driverExit:true,handles:true,outside:true,empty:true,same:true,projected:true,copies:1,posed:true});
});
