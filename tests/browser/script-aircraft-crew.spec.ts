import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a Maverick has its own pilot approach and an attached gunner holds a timed order',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded,undefined,{timeout:60000});
 await endStoryMission(page);
 const car=await page.evaluate(async()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  const h=m.vehicles.create(487,{x:p.x+9,y:p.y,z:p.z+7},0);
  await m.vehicles.whenSettled(h);
  m.runtime.world.freezeVehiclePosition(h,true);
  return h;
 });
 const {door,gunner}=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const vehicle=g.pedestrians().resolveScriptVehicle(h);
  const door=vehicle.doorPoint('driver',g.sim.player.position);
  return {door,gunner:m.peds.createOnCar(4,24,h,{x:-1.5,y:0,z:0})};
 },car);
 expect([door.x,door.y,door.z].every(Number.isFinite)).toBe(true);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),gunner,{timeout:30000});
 const start=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.givePedWeapon(h,30,60);
  w.givePedScriptedTask(h,{kind:'killPedOnFootTimed',target:1,time:4000},1957);
  return g.gameTimeMs();
 },gunner);
 const state=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.peds.entity(h);
  return {at:g.gameTimeMs(),target:r.driveBy?.target.handle,status:m.runtime.world.scriptTaskStatus(h,1957),attached:!!r.offset};
 },gunner);
 await expect.poll(state).toMatchObject({target:1,attached:true});
 await expect.poll(state,{timeout:20000}).toMatchObject({status:7,attached:true});
 expect((await state()).at-start).toBeGreaterThanOrEqual(3900);
 expect(errors).toEqual([]);
});

test('a player sequence boards the Maverick and its pilot can leave after CJ dismounts',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 const {car,pilot}=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const car=m.vehicles.create(487,{x:p.x+8,y:p.y,z:p.z+1},0);
  await m.vehicles.whenSettled(car);
  w.freezeVehiclePosition(car,true);
  return {car,pilot:m.peds.createInCar(28,118,car,'driver')};
 });
 await page.waitForFunction(pilot=>!!(window as any).__game.missionForProfiling().peds.entity(pilot),pilot);
 await page.evaluate(car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const door=g.pedestrians().resolveScriptVehicle(car).doorPoint(0,g.sim.player.position);
  w.setPedCoordinates(1,door.x+2,-door.z,-100);
  // WUZI5 issues this sequence before its in-cabin conversation.
  w.givePedSequence(1,[{kind:'enterCarAsPassenger',vehicle:car,seat:0,time:-1}],false,0x618);
 },car);
 await expect.poll(()=>page.evaluate(car=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  return {vehicle:w.pedVehicle(1),driver:w.vehicleDriver(car),front:w.pedInPassengerSeat(car,0)};
 },car),{timeout:15000}).toEqual({vehicle:car,driver:pilot,front:1});
 const transfer=await page.evaluate(car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.attachPedToCar(1,car,{x:-1.4,y:1,z:-.1},1,90,38);
  return {attached:w.isCharAttachedToAnyCar(1),pilot:w.vehicleDriver(car),free:w.vehiclePassengerSeatIsFree(car,0),
   seat:m.vehicles.entity(car).playerPassengerSeat,weapon:g.weapons().inventory.selected};
 },car);
 expect(transfer).toEqual({attached:true,pilot,free:true,seat:0,weapon:38});
 const released=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.detachPedFromCar(1);
  return {attached:w.isCharAttachedToAnyCar(1),riding:!!w.pedVehicle(1),collision:g.sim.playerCollider.isEnabled()};
 });
 expect(released).toEqual({attached:false,riding:false,collision:true});
 // Script pilots use TASK_LEAVE_ANY_CAR too. They must leave the cabin
 // without replacing the pilot handle or disturbing CJ's collision.
 await page.evaluate(pilot=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(pilot,{kind:'leaveAnyCar'},0x633);
 },pilot);
 await expect.poll(()=>page.evaluate(({pilot,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return {onFoot:!!m.peds.entity(pilot)&&!w.pedVehicle(pilot),free:!(w.vehicleDriver(car)>0),
   aboveWater:w.pedPosition(pilot).z>0,collision:g.sim.playerCollider.isEnabled(),faults:m.snapshot().gaveUp};
 },{pilot,car})).toEqual({onFoot:true,free:true,aboveWater:true,collision:true,faults:[]});
 expect(errors).toEqual([]);
});

test('DRUGS4 attached SWAT reacts to a hated player through the foot decision table',async({page},info)=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 const {gunner,car}=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const car=m.vehicles.create(497,{x:p.x+8,y:p.y,z:p.z+6},0);
  await m.vehicles.whenSettled(car);
  w.freezeVehiclePosition(car,true);
  const gunner=m.peds.create(27,285,{x:p.x+6,y:p.y+3,z:p.z});
  return {gunner,car};
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),gunner);
 await page.evaluate(({gunner,car})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.setPedShootRate(gunner,70);
  w.attachPedToCar(gunner,car,{x:-1.4,y:1.3,z:-.1},1,190*Math.PI/180,29);
 },{gunner,car});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.offset,gunner);
 const toggle=(onFoot:boolean)=>page.evaluate(({gunner,onFoot})=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.world.givePedScriptedTask(gunner,{kind:'togglePedThreatScanner',onFoot,inCar:!onFoot,duringScriptTask:false},0x688);
 },{gunner,onFoot});
 await toggle(false);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.threatScanner?.onFoot===false,gunner);
 await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.setPedRelationship(h,4,0);
  w.setPedDecisionMaker(h,m.runtime.game.decisionMakers.load(2,false,false));
 },gunner);
 const read=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.peds.entity(h);
  return {automatic:!!r.threat,seconds:r.driveBy?.attachedSeconds,status:m.runtime.world.scriptTaskStatus(h,1957),
   target:r.driveBy?.target?.handle,rate:r.driveBy?.fireRate,shot:r.driveBy?.shotAge!==undefined,ammo:r.weapon?.ammo,health:g.sim.player.health,
   decision:r.decisionMaker,attached:!!r.offset,step:g.gameTimeMs(),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
 },gunner);
 const before=await read();
 await page.evaluate(car=>{
  const r=(window as any).__game.missionForProfiling().runtime,p=r.world.vehiclePosition(car),camera=r.game.camera;
  camera.setCamPositionForFixedMode({x:p.x-5,y:p.y-1,z:p.z+.6},{x:0,y:0,z:0});
  camera.takeControlNoEntity({x:p.x-1.4,y:p.y+1.3,z:p.z+.25},2,1);
 },car);
 await page.waitForFunction(()=>(window as any).__game.render().fixedCamera);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+3200,before.step);
 // The aircraft itself is not a WorldCar. The attached officer needs an
 // independent visible skeleton, both for drawing and for return fire.
 const visibleTarget=()=>page.evaluate(h=>{
  const g=(window as any).__game,r=g.missionForProfiling().peds.entity(h),weapons=g.weapons();
  const target=weapons.attachedPeds()?.find((a:any)=>a.rider===r);
  const hit=target?.hitSpheres()?.find((s:any)=>s.piece===3);
  if(!hit)return false;
  const {x,y,z}=hit.center;
  return weapons.directRiderHit({x:x-4,y,z},{x:1,y:0,z:0},6)?.target.rider===r;
 },gunner);
 await expect.poll(visibleTarget,{timeout:5000}).toBe(true);
 await page.screenshot({path:info.outputPath('gunner.png')});
 expect((await read()).target).toBeUndefined();
 await toggle(true);
 // The gunner faces north. CJ starts 1.3 m behind him, within the
 // turret arc but outside the on-foot scanner's forward half-plane.
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h).threatScanner?.onFoot,gunner);
 const behind=await read();
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+1000,behind.step);
 expect((await read()).target).toBeUndefined();
 await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  g.placePlayer(p.x,p.y,p.z-5);
 });
 await expect.poll(read,{timeout:10000}).toMatchObject({target:1,attached:true,failed:[],skipped:[]});
 await expect.poll(read,{timeout:10000}).toMatchObject({target:1,shot:true,ammo:30000,rate:70});
 await page.waitForFunction(h=>{
  const g=(window as any).__game,r=g.missionForProfiling().peds.entity(h);
  const key='script:'+r.car.car.body.handle+':on:'+r.attachmentId;
  return g.occupants().bonePoseOf(key,24)?.clip==='attached_fire_29';
 },gunner,{timeout:5000});
 await page.screenshot({path:info.outputPath('firing.png')});
 // A direct attack must supersede the reaction, then report its own completion.
 const start=await page.evaluate(h=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.givePedScriptedTask(h,{kind:'killPedOnFootTimed',target:1,time:1200},1957);
  return g.gameTimeMs();
 },gunner);
 await expect.poll(read).toMatchObject({automatic:false,seconds:1.2,target:1});
 await expect.poll(read,{timeout:10000}).toMatchObject({status:7});
 expect((await read()).step-start).toBeGreaterThanOrEqual(1100);
 expect(errors).toEqual([]);
});
