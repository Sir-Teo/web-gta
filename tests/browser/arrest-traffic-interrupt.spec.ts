import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {stagePassengers} from './trafficPassengers';

for(const action of ['warp','delete'] as const)test(`06E4 cannot recreate a borrowed traffic driver after a mid-pullout ${action}`,async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,0);
 const result=await page.evaluate(async({action,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const car=g.passengerCar,vehicle=g.passengerHandle,entry=g.carEntry(),crowd=g.pedestrians();
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(check:()=>boolean,ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(!check()&&g.gameTimeMs()<end)await frame();
   if(!check())throw Error('Timed out waiting for '+check);
  };
  await entry.clips.load(car.animGroup);
  const clear=()=>entry.roomAtSeat(car,'driver',(c:any)=>!crowd.people.some((p:any)=>p.collider.handle===c.handle));
  for(const x of [2501,2499,2507,2510]){
   if(clear())break;
   g.placeFleetCar('handle:'+car.body.handle,x,g.groundAt(x,1680,30)+.7,1680,0);
   await frame();
  }
  if(!clear())throw Error('Driver door obstructed');
  const target=w.vehicleDriver(vehicle),rider=m.peds.entity(target),ref=m.world.scriptPedCarried(rider)?.driveScan;
  if(!rider.trafficDriver||ref?.body!==rider)throw Error('Expected borrowed traffic driver');
  const point=car.worldPoint(entry.doorPoint(car,'left')),centre=car.body.translation();
  const dx=point.x-centre.x,dz=point.z-centre.z,scale=.75/Math.hypot(dx,dz);
  const x=point.x+dx*scale,z=point.z+dz*scale;
  const actor=m.peds.create(6,'LAPD1',{x,y:-z,z:g.groundAt(x,z,point.y+5)});
  await wait(()=>!!m.peds.entity(actor),5000);
  const cop=m.peds.entity(actor);
  g.setWantedLevel(0);
  w.setPedHealth(target,76);
  w.givePedWeapon(actor,3,1);
  w.setVehicleDoorLock(vehicle,2);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target},arrest);
  await wait(()=>cop.order?.attack?.car===car&&cop.order.refusedCar===car,8000);
  w.setVehicleDoorLock(vehicle,1);
  const exit=()=>entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.insideVehicle);
  await wait(()=>exit()?.pose.seconds>.25&&/pullout/i.test(cop.view.reactionName),6000);
  const {pose,clip}=exit();
  const paired=pose.who?.soundSource===rider&&pose.clip==='car_jackedlhs'&&w.pedVehicle(target)===vehicle;
  // Run past the abandoned clip's original set-out marker. A stale
  // onDriverOut can create an extra civilian without a script handle.
  const until=g.gameTimeMs()+(clip.clip.duration-pose.seconds)*1000+800;
  if(action==='warp')w.warpPedFromCarToCoord(target,2515,-1680,13.5);
  else w.deletePed(target);
  const stale=new Set<number>();
  let stillPlaying=false;
  const changed=g.gameTimeMs();
  while(g.gameTimeMs()<until){
   await frame();
   if(g.gameTimeMs()-changed>100&&exit())stillPlaying=true;
   for(const p of crowd.people)if(p.lastVehicle===car&&p!==m.peds.entity(target))stale.add(p.id);
  }
  const foot=m.peds.entity(target),q=foot?.actor?.player.position;
  return {paired,stillPlaying,stale:[...stale],empty:w.vehicleDriver(vehicle)===-1,exists:m.peds.exists(target),
   status:w.scriptTaskStatus(actor,arrest),same:!!foot&&ref.body===foot&&m.peds.handleOf(foot)===target,
   health:foot?.health,distance:q&&Math.hypot(q.x-2515,q.z-1680),pursuing:!!foot&&cop.foe===foot};
 },{action,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('interrupt',action,JSON.stringify(result));
 expect(result).toMatchObject({paired:true,empty:true,stillPlaying:false,stale:[]});
 if(action==='warp'){
  expect(result).toMatchObject({exists:true,status:1,same:true,health:76,pursuing:true});
  expect(result.distance).toBeLessThan(1);
 }else expect(result).toMatchObject({exists:false,status:7});
});
