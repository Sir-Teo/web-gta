import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const model of [492,522])for(const mode of [
 'CJ takes over','NPC replaces CJ','script replaces script','during GetOut','same actor','same actor during GetOut',
] as const)
test(`WARP_CHAR_INTO_CAR ${model} ${mode}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error'&&message.text().includes('Subsystem fault'))errors.push(message.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,mode,leave,drive})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,peds=m.peds,views=g.occupants();
  const bike=model===522,mid=mode.endsWith('during GetOut'),same=mode.startsWith('same actor');
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(check:()=>boolean,label:string)=>{
   const deadline=g.gameTimeMs()+6000;
   while(!check()&&g.gameTimeMs()<deadline)await frame();
   if(!check())throw Error('Timeout waiting for '+label);
  };
  const at={x:2485,y:-1732.25,z:g.groundAt(2485,1732.25,30)};
  if(at.z===null)throw Error('No road beneath vehicle');
  const vehicle=m.vehicles.create(model,at,90);
  await m.vehicles.whenSettled(vehicle);
  const car=m.vehicles.entity(vehicle),body=car.car.body,key='script:'+body.handle+':driver';
  await wait(()=>body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(car),'vehicle collision');
  w.freezeVehiclePosition(vehicle,true);
  await (bike?g.bikeMount().clips:g.carEntry().clips).load(bike?car.assets.animGroup:car.animGroup);
  const old=mode==='NPC replaces CJ'?1:peds.createInCar(4,'MALE01',vehicle,'driver');
  if(old===1)w.warpPedIntoCar(1,vehicle);
  const next=same?old:mode==='CJ takes over'?1:peds.create(4,18,{...at,x:at.x+5});
  const scan=(ped:any)=>m.world.scriptPedCarried(ped)?.driveScan;
  await wait(()=>w.vehicleDriver(vehicle)===old&&car.canStepOut()&&
   (old===1?car.occupied:!!views.hitSpheresOf(key)?.length&&!!scan(peds.entity(old)))&&
   (next===1||!!scan(peds.entity(next))),'original driver and replacement');
  const prior=old===1?undefined:peds.entity(old),ref=prior&&scan(prior);
  const nextRef=next===1?undefined:scan(peds.entity(next));
  if(prior){w.setPedHealth(old,73);w.addArmourToPed(old,19);}
  if(mid){
   w.givePedScriptedTask(old,{kind:'leaveCar',vehicle},leave);
   await wait(()=>prior.exitingSeat&&(bike?prior.bikeExit?.time>0:
    g.carEntry().npcPoses().some(({pose}:any)=>pose.car===car&&pose.seconds>0)),'driver GetOut underway');
  }
  const keys=()=>[...views.views.keys()].filter(k=>k.includes(':'+body.handle+':')||k==='driver:'+body.handle||k==='motorcyclist:'+body.handle);
  const targets=()=>g.weapons().seatedPeds(false,body.handle).filter((t:any)=>t.car===car&&t.seat===0);
  const role=()=>w.vehicleDriver(vehicle)===next&&w.pedInPassengerSeat(vehicle,-1)===next&&w.pedVehicle(next)===vehicle&&
   car.occupied===(next===1)&&peds.driverOf(vehicle)===(next===1?undefined:next);
  // VehicleOccupants stores one view per key. Inspect the poses supplied to
  // update as well, so two drivers written to the same key cannot pass.
  const update=views.update;
  let duplicate=false,pair=false,stable=true,separateHeads=false;
  views.update=function(poses:any[],...rest:any[]){
   const ids=poses.filter(p=>p.car===car).map(p=>p.key);
   if(ids.length!==new Set(ids).size)duplicate=true;
   return update.call(this,poses,...rest);
  };
  try{
   w.warpPedIntoCar(next,vehicle);
   const immediate=role();
   await wait(()=>next===1||!!peds.entity(next)?.rider,'new driver');
   const end=g.gameTimeMs()+(mid?3000:500);
   while(g.gameTimeMs()<end){
    await frame();
    stable&&=role();
    if(mid&&prior.exitingSeat){
     const exit=bike?'dismount:'+body.handle+':'+prior.displacedDriver:'leaving:'+body.handle+':0';
     if(views.positionOf(exit)&&views.positionOf(key)){
      pair=true;
      const riders=targets(),leaving=riders.find((t:any)=>t.rider===prior),driving=riders.find((t:any)=>t.rider===peds.entity(next));
      const matches=(head:any,point:any)=>!!head&&!!point&&Math.hypot(head.x-point.x,head.y-point.y,head.z-point.z)<.01;
      separateHeads||=riders.length===2&&matches(leaving?.head,views.headOf(exit))&&matches(driving?.head,views.headOf(key))
       &&!matches(leaving.head,driving.head);
     }
    }
   }
   const former=old===1?undefined:peds.entity(old),incoming=next===1?undefined:peds.entity(next);
   const formerOk=old===1?!car.occupied&&w.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled():
    ref.body===former&&scan(former)===ref&&peds.handleOf(former)===old&&peds.healthOf(old)===73&&peds.armourOf(old)===19&&
    (old===next?!!former.rider:w.pedVehicle(old)==null&&!!former.actor&&g.pedestrians().hasPed(former));
   const nextOk=next===1?!g.sim.playerCollider.isEnabled():nextRef.body===incoming&&scan(incoming)===nextRef&&
    peds.handleOf(incoming)===next&&w.pedIsSittingInCar(next,vehicle);
   const slots=peds.occupantsOf(vehicle);
   const unique=next===1?slots.length===0&&!keys().length&&!targets().length:
    slots.length===1&&slots[0]===next&&keys().length===1&&keys()[0]===key&&!!views.hitSpheresOf(key)?.length&&
    targets().length===1&&targets()[0].rider===incoming;
   const free=bike?!prior?.bikeExit:!car.driverOut&&!car.driverLeaving&&!car.holdForEntry&&!g.carEntry().isSeatDoorInUse(car,'driver');
   let drove=false;
   if(mid){
    // More than a full exit clip has elapsed. The displaced driver's
    // SetPedOut must not have abandoned the new driver's vehicle.
    const start=w.vehiclePosition(vehicle);
    w.freezeVehiclePosition(vehicle,false);
    w.givePedScriptedTask(next,{kind:'carDriveToCoord',vehicle,x:2440,y:-1732.25,z:13,speed:13,driveStyle:2,model,drivingStyle:2},drive);
    const deadline=g.gameTimeMs()+5000;
    while(g.gameTimeMs()<deadline){
     await frame();stable&&=role();
     if(start.x-w.vehiclePosition(vehicle).x>2&&g.scriptCars().missions.has(car)){drove=true;break;}
    }
   }
   const poses=keys().map(k=>k.replace(':'+body.handle,''));
   return {immediate,stable,formerOk,nextOk,unique,free,duplicate,pair,drove,separateHeads,poses,targets:targets().map((t:any)=>t.kind)};
  }finally{views.update=update;}
 },{model,mode,leave:scmOpcode('TASK_LEAVE_CAR'),drive:scmOpcode('TASK_CAR_DRIVE_TO_COORD')});
 console.log(model,mode,JSON.stringify(result));
 expect(result).toMatchObject({immediate:true,stable:true,formerOk:true,nextOk:true,unique:true,free:true,duplicate:false,
  pair:mode==='during GetOut',drove:mode.endsWith('during GetOut'),separateHeads:mode==='during GetOut',
  poses:mode==='CJ takes over'?[]:['script:driver'],
  targets:mode==='CJ takes over'?[]:['script']});
 expect(errors).toEqual([]);
});

for(const model of [492,522])for(const seat of ['driver',0] as const)
test(`WARP_CHAR_INTO_CAR ${model} replaces dead incumbent in ${seat==='driver'?'driver':'passenger'} seat`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,seat})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,peds=m.peds,views=g.occupants();
  const wait=async(check:()=>boolean)=>{
   const until=g.gameTimeMs()+5000;
   while(!check()&&g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   if(!check())throw Error('Missing incumbent or incoming actor');
  };
  const at={x:2485,y:-1732.25,z:g.groundAt(2485,1732.25,30)};
  const vehicle=m.vehicles.create(model,at,90);
  await m.vehicles.whenSettled(vehicle);
  const car=m.vehicles.entity(vehicle),body=car.car.body,key='script:'+body.handle+':'+(model===522&&seat===0?'pillion':seat);
  w.freezeVehiclePosition(vehicle,true);
  const old=peds.createInCar(4,'MALE01',vehicle,seat),next=peds.create(4,18,{...at,x:at.x+5});
  const scan=(ped:any)=>m.world.scriptPedCarried(ped)?.driveScan;
  const occupant=()=>seat==='driver'?w.vehicleDriver(vehicle):w.pedInPassengerSeat(vehicle,seat);
  await wait(()=>occupant()===old&&!!views.hitSpheresOf(key)?.length&&!!scan(peds.entity(old))&&!!scan(peds.entity(next)));
  const original=peds.entity(old),ref=scan(original);
  // Hold the corpse in the seat so its normal die-and-exit task cannot
  // independently free the slot before the replacement command.
  w.setCharForceDieInCar(old,true);
  w.setPedHealth(old,0);
  await wait(()=>original.diedInSeat&&w.pedIsDeadForScript(old));
  const before={occupant:occupant()??null,old,seated:w.pedVehicle(old)===vehicle};
  if(seat==='driver')w.warpPedIntoCar(next,vehicle);
  else w.warpPedIntoCarAsPassenger(next,vehicle,seat);
  const immediate=occupant()===next&&w.pedVehicle(next)===vehicle&&w.pedVehicle(old)==null;
  await wait(()=>!!peds.entity(next)?.rider);
  const end=g.gameTimeMs()+800;
  while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  const former=peds.entity(old),incoming=peds.entity(next),slots=peds.occupantsOf(vehicle);
  return {before,immediate,released:w.pedVehicle(old)==null,dead:w.pedIsDeadForScript(old)&&peds.healthOf(old)===0,
   onFoot:!!former?.actor&&g.pedestrians().hasPed(former),retained:!!former&&peds.handleOf(former)===old&&scan(former)===ref&&ref.body===former,
   installed:occupant()===next&&slots.length===1&&slots[0]===next&&w.pedIsSittingInCar(next,vehicle)&&
    views.views.get(key)?.model===incoming.model&&!!views.hitSpheresOf(key)?.length};
 },{model,seat});
 console.log(model,seat,JSON.stringify(result));
 expect(result).toMatchObject({before:{seated:true},immediate:true,released:true,dead:true,onFoot:true,retained:true,installed:true});
 expect(errors).toEqual([]);
});
