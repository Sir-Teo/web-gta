import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// A fresh GetNearestCarDoor checks the driver before either route
// (0x64d710–72c). An ordinary protected passenger redirects a right
// approach toward the free left door (0x64d8ac–b4, 0x64d83c–50).
// 0x64d71c and 0x64d834 test group membership independently of +587 bit 5.
for(const [model,seat,protection] of [
 [507,'driver','flag'],[507,'passenger','flag'],[431,'driver','flag'],
 [507,'driver','group'],[507,'passenger','group'],
] as const)test(protection==='group'?
 `CJ approaches a ${model} from the right with a group member in the ${seat} seat`:
 `CJ approaches ${model} from the right with a protected ${seat}`,async({page})=>{
 test.setTimeout(90000);
 const faults:string[]=[];page.on('pageerror',e=>faults.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const setup=await page.evaluate(async({model,seat,protection})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const id=m.vehicles.create(model,{x:2498,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),frame=()=>new Promise(requestAnimationFrame);
  await entry.clips.load(car.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const target=seat==='passenger'?m.peds.createInCar(4,'WMYBU',id,0):driver;
  const ready=()=>car.canStepOut()&&car.wheelGround.some(Boolean)&&!!m.peds.entity(driver)&&!!m.peds.entity(target);
  const start=g.gameTimeMs();
  while(!ready()&&g.gameTimeMs()-start<6000)await frame();
  if(!ready())throw Error('Expected stopped vehicle with its script occupants');
  w.setVehicleDoorLock(id,1);
  const door=(side:string)=>car.worldPoint(entry.doorPoint(car,side));
  const right=door('right'),centre=car.body.translation();
  const dx=right.x-centre.x,dz=right.z-centre.z,k=.75/Math.hypot(dx,dz);
  const x=right.x+dx*k,z=right.z+dz*k,y=g.groundAt(x,z,right.y+5);
  if(y===null)throw Error('Missing ground by the passenger door');
  g.placePlayer(x,y+.025,z);
  while(!g.sim.player.grounded)await frame();
  if(model===431){
   if(entry.entrySide(car)!=='left')throw Error('Bus should prefer the driver door before blocking it');
   const left=door('left'),world=g.sim.world;
   const fixed=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(left.x,left.y,left.z));
   const wall=world.createCollider(g.RAPIER.ColliderDesc.cuboid(.25,3,.75),fixed);
   const placed=g.gameFrame();
   while(g.gameFrame()===placed)await frame();
   if(!wall.containsPoint(door('left')))throw Error('Left door missed the obstacle');
  }
  const group=w.getPlayerGroup();
  w.setPedCantBeDraggedOut(target,false);
  const unprotected=entry.entrySide(car);
  if(protection==='group')w.setGroupMember(group,target);
  else w.setPedCantBeDraggedOut(target,true);
  const who=seat==='driver'?entry.driverOf(car):entry.frontPassengerOf(car);
  return {id,driver,target,group,unprotected,chosen:entry.entrySide(car)??null,
   leader:w.pedIsGroupLeader(1,group),follower:w.pedIsInGroup(target,group),
   protected:who?.cantBeDraggedOut,flag:m.peds.entity(target).cantBeDraggedOut};
 },{model,seat,protection});
 expect(setup).toMatchObject({unprotected:'right',leader:true,follower:protection==='group',
  protected:protection==='flag',flag:protection==='flag',chosen:seat==='driver'?null:'left'});
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(async({id,driver,target,group,follower})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(id),entry=g.carEntry();
  const start=g.gameTimeMs(),phases=new Set<string>();
  const rider=m.peds.entity(target);
  let held=true;
  while(g.gameTimeMs()-start<10000){
   if(entry.car===car&&entry.phase)phases.add(entry.phase+':'+entry.side);
   const actual=target===driver?w.vehicleDriver(id):w.pedInPassengerSeat(id,0);
   held&&=actual===target&&m.peds.entity(target)===rider&&w.pedIsInGroup(target,group)===follower&&
    !entry.isAnimatingSeatExit(car,target===driver?0:1);
   if(entry.seated||!entry.active&&g.gameTimeMs()-start>1200)break;
   await new Promise(requestAnimationFrame);
  }
  return {held,phases:[...phases],driver:w.vehicleDriver(id),walking:!!m.peds.entity(driver)?.actor,
   driving:w.pedVehicle(1)===id,active:entry.active};
 },setup);
 console.log('Protected entry',model,seat,protection,JSON.stringify({setup,result}));
 if(seat==='passenger'){
  expect(result.phases).toContain('pullout:left');
  expect(result).toMatchObject({held:true,driver:1,walking:true,driving:true});
 }else{
  expect(result).toMatchObject({held:true,driver:setup.driver,walking:false,driving:false,active:false});
  expect(result.phases).toEqual([]);
 }
 expect(faults).toEqual([]);
});
