import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// Greenwood has four independent doors. Keep the driver in place for the rear pair.
for(const [seat,opposite,clip] of [
 ['driver',0,'car_getout_rhs'],[0,'driver','car_getout_lhs'],
 [1,2,'car_getout_rhs'],[2,1,'car_getout_lhs'],
] as const)test(`a blocked Greenwood seat ${seat} uses the opposite door without taking seat ${opposite}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({seat,opposite,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),views=g.occupants();
  const frame=()=>new Promise(requestAnimationFrame),world=g.sim.world;
  const vehicle=m.vehicles.create(492,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);
  const car=m.vehicles.entity(vehicle),id=car.car.body.handle;
  await entry.clips.load(car.animGroup);
  const driver=seat!==0?m.peds.createInCar(4,'MALE01',vehicle,'driver'):-1;
  const handle=seat==='driver'?driver:w.createCharInsideCar(vehicle,4,7,seat);
  const key='script:'+id+':'+seat;
  const loaded=g.gameTimeMs()+6000;
  while((driver!==-1&&!m.peds.entity(driver)||!views.hitSpheresOf(key)?.length)&&g.gameTimeMs()<loaded)await frame();
  const rider=m.peds.entity(handle),ref=m.world.scriptPedCarried(rider)?.driveScan;
  if(!ref||!views.hitSpheresOf(key)?.length)throw Error('Missing seated actor');
  const point=car.worldPoint(entry.seatDoorPoint(car,seat)),exit=car.worldPoint(entry.seatDoorPoint(car,opposite));
  const wall=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(point.x,point.y,point.z));
  world.createCollider(g.RAPIER.ColliderDesc.cuboid(.35,2,.6),wall);
  const placed=g.gameFrame();
  while(g.gameFrame()===placed)await frame();
  const who=(seat:'driver'|number)=>seat==='driver'?w.vehicleDriver(vehicle):w.pedInPassengerSeat(vehicle,seat);
  const original=seat==='driver'?0:seat+1,initialDriverOut=car.driverOut;
  if(who(seat)!==handle||who(opposite)!==-1)throw Error('Wrong initial seats');
  w.givePedScriptedTask(handle,{kind:'leaveCar',vehicle},leave);
  const deadline=g.gameTimeMs()+6000;
  let held=true,driverFlags=true,doors=true,sample;
  while(g.gameTimeMs()<deadline&&!g.pedestrians().hasPed(m.peds.entity(handle))){
   await frame();
   const active=entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.insideVehicle);
   if(!active)continue;
   const {pose,clip}=active,progress=pose.seconds/clip.clip.duration;
   held&&=who(seat)===handle&&who(opposite)===-1&&pose.seat===original&&entry.isAnimatingSeatExit(car,original);
   driverFlags&&=entry.isAnimatingDriverExit(car)===(seat==='driver')&&
    (seat==='driver'?car.driverOut&&car.driverLeaving:car.driverOut===initialDriverOut&&!car.driverLeaving);
   doors&&=entry.isSeatDoorInUse(car,opposite)&&!entry.isSeatDoorInUse(car,seat);
   if(progress>=.25&&!sample){
    const local=entry.seatDoorPoint(car,opposite,progress);
    sample={clip:pose.clip,visible:!!views.views.get('leaving:'+id+':'+original)?.view.root.visible,
     correct:Math.hypot(pose.local.x-local.x,pose.local.y-local.y,pose.local.z-local.z)<.001};
   }
  }
  const actor=m.peds.entity(handle),at=actor?.actor?.player.position;
  return {held,doors,driverFlags,sample,distance:at?Math.hypot(exit.x-at.x,exit.z-at.z):null,
   same:!!at&&ref.body===actor&&m.world.scriptPedCarried(actor)?.driveScan===ref,
   released:!m.peds.rideOf(handle)&&who(seat)===-1&&who(opposite)===-1&&w.vehiclePassengerCount(vehicle)===0&&
    !entry.isSeatDoorInUse(car,opposite)&&!car.driverLeaving&&!entry.isAnimatingDriverExit(car),
   driver:w.vehicleDriver(vehicle)===(seat==='driver'?-1:driver)&&car.driverOut===(seat==='driver'||initialDriverOut)};
 },{seat,opposite,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log('Blocked Greenwood',seat,JSON.stringify(result));
 expect(result).toMatchObject({held:true,doors:true,driverFlags:true,sample:{clip,visible:true,correct:true},same:true,released:true,driver:true});
 expect(result.distance).toBeLessThan(.1);
});

for(const [model,clip] of [[492,undefined],[431,'bus_getout_lhs'],[437,'coach_outl']] as const)
test(`simultaneous exit orders from blocked passenger doors on model ${model} keep both riders distinct`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),world=g.sim.world;
  const frame=()=>new Promise(requestAnimationFrame),bus=model!==492;
  const carId=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(carId);
  w.freezeVehiclePosition(carId,true);
  const car=m.vehicles.entity(carId),before=car.driverOut;
  await entry.clips.load(car.animGroup);
  const seats=Array.from({length:bus?8:3},()=>w.createCharInsideCar(carId,4,7,-1));
  // A bus shares a front exit. Each sedan passenger's own rear door is blocked.
  const asked=bus?[7,1]:[1,2];
  const posed=()=>asked.every(i=>g.occupants().hitSpheresOf('script:'+car.car.body.handle+':'+i)?.length);
  const ready=g.gameTimeMs()+6000;
  while(!posed()&&g.gameTimeMs()<ready)await frame();
  if(!posed())throw Error('Missing two initial seat poses');
  const refs=asked.map(i=>m.world.scriptPedCarried(m.peds.entity(seats[i]))?.driveScan);
  if(!refs.every(Boolean))throw Error('Missing original scanner references');
  const walls=(bus?[0]:asked).map(i=>{
   const p=car.worldPoint(entry.seatDoorPoint(car,i));
   const wall=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));
   return world.createCollider(g.RAPIER.ColliderDesc.cuboid(.35,2,.65),wall);
  });
  const placed=g.gameFrame();
  while(g.gameFrame()===placed)await frame();
  for(const i of asked)w.givePedScriptedTask(seats[i],{kind:'leaveCar',vehicle:carId},leave);
  const active=()=>entry.npcPoses().filter(({pose}:any)=>pose.car===car&&pose.insideVehicle);
  const foot=(i:number)=>m.peds.entity(seats[i]);
  const held=(i:number)=>w.pedInPassengerSeat(carId,i)===seats[i]&&!w.vehiclePassengerSeatIsFree(carId,i);
  const steps:{index:number;clip:string;held:boolean;count:number;left:boolean}[]=[];
  const deadline=g.gameTimeMs()+9000;
  let overlap=false,waiting=false,stable=true;
  do{
   const motions=active();
   overlap||=motions.length>1;
   stable&&=car.driverOut===before&&w.vehicleDriver(carId)===-1&&!entry.isAnimatingDriverExit(car);
   for(const {pose} of motions){
    const index=pose.seat-1;
    if(!steps.some(s=>s.index===index))steps.push({index,clip:pose.clip,held:held(index),count:w.vehiclePassengerCount(carId),
     left:pose.local.x<0&&entry.isSeatDoorInUse(car,'driver')});
    const second=asked[1];
    if(index===asked[0]&&held(second)&&!foot(second)?.exitingSeat&&m.hasActiveScriptTask(seats[second]))waiting=true;
   }
   await frame();
  }while(g.gameTimeMs()<deadline&&!asked.every(i=>g.pedestrians().hasPed(foot(i))));
  const points=()=>asked.map(i=>foot(i)?.actor?.player.position);
  const distance=()=>{
   const [a,b]=points();
   return a&&b?Math.hypot(a.x-b.x,a.z-b.z):null;
  };
  const apart=distance(),placedAt=g.gameTimeMs();
  const clear=points().every(p=>p&&walls.every(wall=>!wall.containsPoint({x:p.x,y:wall.translation().y,z:p.z})));
  if(bus)while(g.gameTimeMs()-placedAt<1000)await frame();
  const [first,second]=asked.map(i=>foot(i)?.body?.translation());
  return {steps,waiting,overlap,stable,
   clear,apart,settled:distance(),heightDifference:first&&second?Math.abs(first.y-second.y):null,
   same:asked.every((i,j)=>refs[j]&&refs[j].body===foot(i)&&g.pedestrians().hasPed(foot(i))),
   released:asked.every(i=>!m.peds.rideOf(seats[i])&&w.pedInPassengerSeat(carId,i)===-1&&w.vehiclePassengerSeatIsFree(carId,i)),
   others:seats.every((_,i)=>asked.includes(i)||held(i))&&w.vehiclePassengerCount(carId)===seats.length-2};
 },{model,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log('Simultaneous',model,JSON.stringify(result));
 expect(result).toMatchObject({overlap:false,stable:true,clear:true,same:true,released:true,others:true});
 // Each standing ped has a 0.3 m capsule. The first rider's head cannot
 // become the walking surface for the second rider.
 expect(result.apart).toBeGreaterThan(.6);
 expect(result.settled).toBeGreaterThan(.6);
 expect(result.heightDifference).toBeLessThan(.6);
 if(model===492)expect(result.steps).toEqual([]);
 else{
  expect(result.apart).toBeLessThan(1.5);
  expect(result.waiting).toBe(true);
  expect(result.steps).toEqual([{index:7,clip,held:true,count:8,left:true},{index:1,clip,held:true,count:7,left:true}]);
 }
});

test('0622 keeps a moving passenger’s right rollout and corrects placement beside a wall',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const out=await page.evaluate(async leave=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),world=g.sim.world;
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.create(492,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  const car=m.vehicles.entity(vehicle),body=car.car.body;
  await entry.clips.load(car.animGroup);
  w.warpPedIntoCar(1,vehicle);
  const handle=w.createCharInsideCar(vehicle,4,7,2);
  const ready=g.gameTimeMs()+6000;
  while((!entry.seated||!m.peds.entity(handle)||!car.canStepOut()||!car.wheelGround.some(Boolean))&&g.gameTimeMs()<ready)await frame();
  const door=()=>car.worldPoint(entry.seatDoorPoint(car,2));
  const at=door(),fixed=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(at.x,at.y,at.z));
  const wall=world.createCollider(g.RAPIER.ColliderDesc.cuboid(.25,1.6,6),fixed);
  const start=g.gameFrame();
  while(g.gameFrame()===start)await frame();
  const rider=m.peds.entity(handle),ref=m.world.scriptPedCarried(rider)?.driveScan;
  if(!ref||!wall.containsPoint(door())||w.vehicleDriver(vehicle)!==1||!w.vehiclePassengerSeatIsFree(vehicle,1))
   throw Error('Expected CJ driving with the rear right door blocked and rear left seat free');
  const origin={...body.translation()},heading=car.heading();
  body.setLinvel({x:22*Math.sin(heading),y:0,z:22*Math.cos(heading)},true);
  const moving=g.gameTimeMs()+1000;
  while(Math.abs(body.translation().z-origin.z)<1.25&&g.gameTimeMs()<moving)await frame();
  if(car.canStepOut()||!wall.containsPoint(door()))throw Error('Expected a moving car with a blocked door');
  const travel=Math.abs(body.translation().z-origin.z),speed=Math.abs(body.linvel().z);
  // PositionPedOutOfCollision clears horizontal speed when the clip
  // passes .07 seconds. Sample at SetPedOut, before physics resumes.
  const seatDoor=m.world.scriptVehicleSeatDoor;
  let stopped=false;
  m.world.scriptVehicleSeatDoor=(v:unknown,s:number,jump:boolean)=>{
   const result=seatDoor(v,s,jump);
   if(v===car&&s===2&&jump){const after=body.linvel();stopped=Math.hypot(after.x,after.z)===0;}
   return result;
  };
  w.givePedScriptedTask(handle,{kind:'leaveCarImmediately',vehicle},leave);
  const held=m.peds.rideOf(handle)?.seat===2&&entry.isSeatDoorInUse(car,2)&&!stopped;
  const deadline=g.gameTimeMs()+3000;
  while(!m.peds.entity(handle)?.actor&&g.gameTimeMs()<deadline)await frame();
  m.world.scriptVehicleSeatDoor=seatDoor;
  const actor=m.peds.entity(handle),p=actor.actor.player.position;
  const released=!m.peds.rideOf(handle)&&w.vehiclePassengerSeatIsFree(vehicle,2)&&w.vehiclePassengerCount(vehicle)===0&&w.vehicleDriver(vehicle)===1;
  return {held,released,travel,speed,stopped,clip:actor.view.reactionName,down:actor.down>0,
   impulse:Math.hypot(actor.impulse.x,actor.impulse.z),clear:!wall.containsPoint({x:p.x,y:at.y,z:p.z}),height:p.y-at.y,same:ref.body===actor};
 },scmOpcode('TASK_LEAVE_CAR_IMMEDIATELY'));
 console.log('Moving passenger',JSON.stringify(out));
 expect(out).toMatchObject({clip:'car_rollout_rhs',down:true,clear:true,same:true,held:true,released:true,stopped:true,impulse:0});
 expect(out.height).toBeLessThan(.4);
 expect(out.travel).toBeGreaterThanOrEqual(1.25);
 expect(out.speed).toBeGreaterThan(10);
});
