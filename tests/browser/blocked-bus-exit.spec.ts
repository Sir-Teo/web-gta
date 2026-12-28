import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,leftClip] of [[431,'bus_getout_lhs'],[437,'coach_outl']] as const)
for(const block of ['right','both','occupied'] as const)
test(`model ${model} high-seat passenger with front right exit blocked and driver side ${block==='right'?'clear':block==='both'?'blocked':'occupied'}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,leave,block})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),views=g.occupants();
  const world=g.sim.world,frame=()=>new Promise(requestAnimationFrame);
  const v=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(v);
  w.freezeVehiclePosition(v,true);
  const car=m.vehicles.entity(v),body=car.car.body.handle;
  await entry.clips.load(car.animGroup);
  const driver=block==='occupied'?m.peds.createInCar(4,'MALE01',v,'driver'):-1;
  const seats=Array.from({length:8},()=>w.createCharInsideCar(v,4,7,-1));
  const index=7,h=seats[index],key='script:'+body+':'+index;
  const ready=()=>seats.every(s=>m.peds.entity(s))&&(driver===-1||m.peds.entity(driver))&&views.hitSpheresOf(key)?.length;
  const start=g.gameTimeMs();
  while(!ready()&&g.gameTimeMs()-start<8000)await frame();
  const rider=m.peds.entity(h),ref=m.world.scriptPedCarried(rider)?.driveScan;
  if(!ref||!views.hitSpheresOf(key)?.length||m.peds.rideOf(h)?.seat!==index)throw Error('Missing high rear seat');
  const door=(seat:number|'driver')=>car.worldPoint(entry.seatDoorPoint(car,seat));
  const right=door(0),left=door('driver');
  const walls=(block==='both'?[right,left]:[right]).map(at=>{
   const fixed=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(at.x,at.y,at.z));
   return world.createCollider(g.RAPIER.ColliderDesc.cuboid(.35,2,1),fixed);
  });
  const placed=g.gameFrame();
  while(g.gameFrame()===placed)await frame();
  if(!walls[0].containsPoint(right)||block==='both'&&!walls[1].containsPoint(left))throw Error('Wall missed door');
  const driverOut=car.driverOut,driverBody=driver===-1?undefined:m.peds.entity(driver);
  const unchanged=()=>w.vehicleDriver(v)===driver&&(driver===-1||m.peds.entity(driver)===driverBody)&&
   car.driverOut===driverOut&&!car.driverLeaving&&!entry.isAnimatingDriverExit(car);
  if(!unchanged()||block==='occupied'&&!(driver>1&&driverBody))throw Error('Driver setup failed');
  w.givePedScriptedTask(h,{kind:'leaveCar',vehicle:v},leave);
  let stable=unchanged(),held=true,steps=0,poseSample;
  const deadline=g.gameTimeMs()+6000;
  while(g.gameTimeMs()<deadline&&!g.pedestrians().hasPed(m.peds.entity(h))){
   await frame();
   stable&&=unchanged();
   const active=entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.insideVehicle);
   if(!active)continue;
   const {pose,clip}=active;
   steps++;
   held&&=w.pedInPassengerSeat(v,index)===h&&!w.vehiclePassengerSeatIsFree(v,index)&&w.vehiclePassengerCount(v)===8&&
    entry.isAnimatingSeatExit(car,index+1)&&m.peds.entity(h)===rider;
   const progress=pose.seconds/clip.clip.duration;
   if(progress>=.25&&!poseSample){
    const local=entry.seatDoorPoint(car,'driver',progress);
    poseSample={seat:pose.seat,clip:pose.clip,visible:!!views.views.get('leaving:'+body+':'+(index+1))?.view.root.visible,
     left:pose.local.x<0&&Math.hypot(pose.local.x-local.x,pose.local.y-local.y,pose.local.z-local.z)<.001};
   }
  }
  const foot=m.peds.entity(h),at=foot?.actor?.player.position;
  const rotation=car.car.body.rotation();
  return {driverOut,steps,held,stable,poseSample,upright:1-2*(rotation.x**2+rotation.z**2)>.99,
   // Sampling ground on top of the blocker must not count as a free exit.
   clear:!!at&&walls.every(wall=>!wall.containsPoint({x:at.x,y:wall.translation().y,z:at.z})),
   leftDistance:at?Math.hypot(at.x-left.x,at.z-left.z):null,rightDistance:at?Math.hypot(at.x-right.x,at.z-right.z):null,
   same:!!at&&m.world.scriptPedCarried(foot)?.driveScan===ref&&ref.body===foot,
   released:!m.peds.rideOf(h)&&w.vehiclePassengerSeatIsFree(v,index)&&w.pedInPassengerSeat(v,index)===-1,
   others:w.vehiclePassengerCount(v)===7&&seats.slice(0,index).every((ped,i)=>w.pedInPassengerSeat(v,i)===ped)};
 },{model,leave:scmOpcode('TASK_LEAVE_CAR'),block});
 console.log('Blocked bus',model,block,JSON.stringify(result));
 expect(result).toMatchObject({stable:true,same:true,released:true,others:true,upright:true,clear:true});
 if(block==='right'){
  expect(result.steps).toBeGreaterThan(0);
  expect(result).toMatchObject({held:true,poseSample:{seat:8,clip:leftClip,visible:true,left:true}});
  expect(result.leftDistance).toBeLessThan(.1);
  expect(result.rightDistance).toBeGreaterThan(1);
 }else{
  // With neither door available ForcePedOut bypasses the normal clip.
  expect(result.steps).toBe(0);
  expect(result.rightDistance).toBeGreaterThan(.35);
 }
});
