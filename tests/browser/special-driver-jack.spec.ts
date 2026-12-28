import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// EnterCarAsDriver continues from 820 to 807 at 0x635a3c–5c. The
// displaced driver runs 704 concurrently, including the Coach's exit on the right.
for(const [model,inside,outside,side] of [
 [437,'coach_inl','coach_outr','right'],[432,'tank_getin_lhs','tank_getout_lhs','left'],
] as const)test(`CJ enters occupied ${model} from the left while its driver steps out`,async({page})=>{
 test.setTimeout(90000);
 const faults:string[]=[];page.on('pageerror',e=>faults.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const setup=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const id=m.vehicles.create(model,{x:2498,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  await entry.clips.load(car.animGroup);
  const target=m.peds.createInCar(4,'MALE01',id,'driver');
  while(!car.canStepOut()||!car.wheelGround.some(Boolean)||!m.peds.entity(target))await new Promise(requestAnimationFrame);
  w.setPedHealth(target,67);m.peds.setArmour(target,23);
  w.setVehicleDoorLock(id,2);
  const door=car.worldPoint(entry.doorPoint(car,'left')),centre=car.body.translation();
  const dx=door.x-centre.x,dz=door.z-centre.z,k=.75/Math.hypot(dx,dz);
  const x=door.x+dx*k,z=door.z+dz*k,y=g.groundAt(x,z,door.y+5);
  if(y===null)throw Error('Missing ground by the driver door');
  g.placePlayer(x,y+.025,z);
  return {id,target};
 },model);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>(window as any).__game.carEntry().phase==='locked');
 await page.waitForFunction(()=>!(window as any).__game.carEntry().active);
 const refused=await page.evaluate(({id,target})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const held=w.vehicleDriver(id)===target&&w.pedVehicle(target)===id&&w.pedVehicle(1)!==id;
  w.setVehicleDoorLock(id,1);
  return held;
 },setup);
 expect(refused).toBe(true);
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(async({id,target})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(id),entry=g.carEntry();
  const start=g.gameTimeMs(),phases=new Set<string>(),clips=new Set<string>();
  let pair,down=false;
  while(g.gameTimeMs()-start<9000){
   if(entry.car===car&&entry.phase)phases.add(entry.phase+':'+entry.side);
   const pose=entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.seat===0)?.pose;
   if(pose){
    clips.add(pose.clip);
    if(entry.phase==='getIn'&&pose.seconds>.1&&!pair)pair={
     opener:entry.pose()?.clip,victim:pose.clip,side:pose.local.x>0?'right':'left',
     driver:w.vehicleDriver(id)===target&&w.pedVehicle(target)===id,
    };
   }
   const ped=m.peds.entity(target);
   if(ped?.actor){
    down||=ped.down>0||/^getup/i.test(ped.view.reactionName);
    if(entry.seated)break;
   }
   await new Promise(requestAnimationFrame);
  }
  const ped=m.peds.entity(target);
  return {phases:[...phases],clips:[...clips],pair,down,
   driving:entry.seated&&entry.car===car&&w.vehicleDriver(id)===1,
   walker:!!ped?.actor&&m.peds.handleOf(ped)===target&&w.pedVehicle(target)!==id,
   health:w.pedHealth(target),armour:m.peds.armourOf(target)};
 },setup);
 console.log('Direct driver entry',model,JSON.stringify(result));
 expect(result.phases).toContain('open:left');
 expect(result.phases).not.toContain('pullout:left');
 expect(result.clips).toEqual([outside]);
 expect(result.pair).toEqual({opener:inside,victim:outside,side,driver:true});
 expect(result).toMatchObject({driving:true,walker:true,down:false,health:67,armour:23});
 expect(faults).toEqual([]);
});

// GetNearestCarDoor falls back to door 8 at 0x64d768. Groups 15 and
// 16 then reject a slow jack on that side at 0x64deac–c8.
for(const [model,inside] of [[437,'coach_inr'],[431,'bus_getin_rhs']] as const)
test(`CJ can use the right door on ${model} beside a protected passenger when the left is blocked`,async({page})=>{
 test.setTimeout(90000);
 const faults:string[]=[];page.on('pageerror',e=>faults.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const setup=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const id=m.vehicles.create(model,{x:2498,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),frame=()=>new Promise(requestAnimationFrame);
  await entry.clips.load(car.animGroup);
  const target=m.peds.createInCar(4,'MALE01',id,0);
  while(!car.canStepOut()||!car.wheelGround.some(Boolean)||!m.peds.entity(target))await frame();
  w.setVehicleDoorLock(id,1);
  w.setPedCantBeDraggedOut(target,true);
  const door=(side:string)=>car.worldPoint(entry.doorPoint(car,side));
  const left=door('left'),right=door('right'),centre=car.body.translation();
  const dx=right.x-centre.x,dz=right.z-centre.z,k=.75/Math.hypot(dx,dz);
  const x=right.x+dx*k,z=right.z+dz*k,y=g.groundAt(x,z,right.y+5);
  if(y===null)throw Error('Missing ground by the passenger door');
  g.placePlayer(x,y+.025,z);
  while(!g.sim.player.grounded)await frame();
  const before=entry.entrySide(car),world=g.sim.world;
  const fixed=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(left.x,left.y,left.z));
  const wall=world.createCollider(g.RAPIER.ColliderDesc.cuboid(.25,3,.75),fixed);
  const placed=g.gameFrame();
  while(g.gameFrame()===placed)await frame();
  return {id,target,before,after:entry.entrySide(car),blocked:wall.containsPoint(door('left')),
   protected:entry.frontPassengerOf(car)?.cantBeDraggedOut,driver:w.vehicleDriver(id)};
 },model);
 expect(setup).toMatchObject({before:'left',after:'right',blocked:true,protected:true,driver:-1});
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(async({id,target})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(id),entry=g.carEntry();
  const start=g.gameTimeMs(),phases=new Set<string>(),rider=m.peds.entity(target);
  let held=true,clip;
  while(g.gameTimeMs()-start<8000){
   if(entry.car===car&&entry.phase)phases.add(entry.phase+':'+entry.side);
   held&&=w.pedInPassengerSeat(id,0)===target&&m.peds.entity(target)===rider&&!entry.isAnimatingSeatExit(car,1);
   if(entry.phase==='getIn')clip=entry.pose()?.clip;
   if(entry.seated)break;
   await new Promise(requestAnimationFrame);
  }
  return {phases:[...phases],clip,held,driving:entry.seated&&entry.car===car&&w.vehicleDriver(id)===1};
 },setup);
 console.log('Shared door entry',model,JSON.stringify(result));
 expect(result.phases).toContain('getIn:right');
 expect(result.phases).not.toContain('pullout:right');
 expect(result).toMatchObject({clip:inside,held:true,driving:true});
 expect(faults).toEqual([]);
});
