import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('moving a carrier to another area removes seated and attached targets, including pending hits',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const car=m.vehicles.create(478,{...p,x:p.x+8},0);
  await m.vehicles.whenSettled(car);
  w.freezeVehiclePosition(car,true);w.setVehicleCanBeTargetted(car,true);
  const seat=m.peds.createInCar(4,'MALE01',car,0),roof=m.peds.create(4,'MALE01',{...p,x:p.x+4});
  return {car,seat,roof};
 });
 await page.waitForFunction(({seat,roof})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.entity(seat)&&m.peds.entity(roof)?.actor;
 },ids);
 await page.evaluate(({car,seat,roof})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.attachPedToCar(roof,car,{x:0,y:-2,z:1},0,0,0);
  w.setPedHealth(seat,500);w.setPedSuffersCriticalHits(seat,false);
 },ids);
 const read=()=>page.evaluate(({car,seat,roof})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=g.weapons(),v=m.vehicles.entity(car),body=v.car.body;
  const seated=m.peds.entity(seat),attached=m.peds.entity(roof),views=g.occupants().views;
  const key='script:'+body.handle+':';
  return {
   seatVisible:!!views.get(key+'0')?.view.root.visible,roofVisible:!!views.get(key+'on:'+attached.attachmentId)?.view.root.visible,
   seat:w.seatedPeds().some((t:any)=>t.rider===seated),roof:w.attachedPeds().some((t:any)=>t.rider===attached),
   aim:w.automaticAimTargets().some((t:any)=>t.vehicleBody===body.handle),
   heat:w.heatSeekCandidates().some((t:any)=>t.key===body.handle&&t.targetable),tracking:!!w.heatSeekTarget(body.handle),
   health:seated.health,faults:g.state().subsystemFaults,
  };
 },ids);
 const available={seatVisible:true,roofVisible:true,seat:true,roof:true,aim:true,heat:true,tracking:true,health:500,faults:[]};
 await expect.poll(read,{timeout:20000}).toEqual(available);
 const stale=await page.evaluate(({car,seat,roof})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=g.weapons(),v=m.vehicles.entity(car),rider=m.peds.entity(seat);
  const target=w.seatedPeds().find((t:any)=>t.rider===rider),head=target.head;
  const attached=w.attachedPeds().find((t:any)=>t.rider===m.peds.entity(roof)),roofHealth=attached.rider.health;
  const from={x:head.x+6,y:head.y+.1,z:head.z},dir={x:-1,y:0,z:0};
  const shot=()=>g.pedestrians().seatedShot(from,dir,10,g.sim.playerBody,v.car.body,{distance:10,tyre:false});
  const p=v.car.body.translation(),aircraftAim=()=>w.driveByAimQuery([p.x-6,-p.z,p.y],[p.x+6,-p.z,p.y],g.sim.playerBody,true)
   .vehicles.some((q:any)=>q.position[0]===p.x&&q.position[1]===-p.z&&q.position[2]===p.y);
  const pending=shot(),aimBefore=aircraftAim();
  if(pending?.victim!==rider)throw Error('Missing seated head contact');
  m.runtime.world.setVehicleAreaVisible(car,5);
  const fresh=shot()?.victim===rider;
  pending.hit(25,22);
  const afterNpc=rider.health;
  w.damageSeated(target,25,22,false,9,'ped');
  w.damageSeated(attached,25,22,false,3,'ped');
  return {fresh,afterNpc,afterPlayer:rider.health,roofDamage:roofHealth-attached.rider.health,aimBefore,aimAfter:aircraftAim()};
 },ids);
 expect.soft(stale).toEqual({fresh:false,afterNpc:500,afterPlayer:500,roofDamage:0,aimBefore:true,aimAfter:false});
 await expect.poll(read,{timeout:4000}).toEqual({seatVisible:false,roofVisible:false,seat:false,roof:false,aim:false,heat:false,tracking:false,health:500,faults:[]});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setVehicleAreaVisible(h,13),ids.car);
 await expect.poll(read).toEqual(available);
});

test('a scripted passenger waits until both vehicles share the active area before firing',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const ids=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const car=m.vehicles.create(596,{x:p.x+8,y:p.y+8,z:-100},0),target=m.vehicles.create(596,{x:p.x+8,y:p.y+22,z:-100},0);
  await Promise.all([m.vehicles.whenSettled(car),m.vehicles.whenSettled(target)]);
  w.freezeVehiclePosition(car,true);w.freezeVehiclePosition(target,true);
  return {car,target,rider:m.peds.createInCar(7,'MALE01',car,0)};
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),ids.rider);
 await page.evaluate(({car,target,rider})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleAreaVisible(car,5);
  w.givePedWeapon(rider,32,3);w.setPedAccuracy(rider,100);
  w.givePedScriptedTask(rider,{kind:'driveBy',targetPed:-1,targetVehicle:target,x:.25,y:0,z:0,radius:25,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
 },ids);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h).driveBy,ids.rider);
 const state=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return {shots:m.peds.entity(h).driveBy?.shots,ammo:m.runtime.world.pedWeaponAmmo(h,32),faults:g.state().subsystemFaults};
 },ids.rider);
 const expectPaused=async()=>{
  const start=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
  await page.waitForFunction(t=>(window as any).__game.gameTimeMs()-t>=1000,start);
  expect(await state()).toEqual({shots:0,ammo:3,faults:[]});
 };
 await expectPaused();
 await page.evaluate(({car,target})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleAreaVisible(target,5);w.setVehicleAreaVisible(car,13);
 },ids);
 await expectPaused();
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setVehicleAreaVisible(h,0),ids.target);
 await expect.poll(async()=>(await state()).shots).toBeGreaterThan(0);
 expect((await state()).ammo).toBeLessThan(3);
});
