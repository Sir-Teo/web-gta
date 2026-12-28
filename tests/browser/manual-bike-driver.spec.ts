import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('F on one occupied PCJ-600 respects 039E and CJ’s group, then pulls the same driver off',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const setup=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(461,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  g.placePlayer(2498,g.groundAt(2498,1680,25)+.025,1680);
  const until=g.gameTimeMs()+8000;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!m.peds.entity(driver)||!g.sim.player.grounded||!g.bikeMount().ready(bike)){
   if(g.gameTimeMs()>until)throw Error('PCJ-600 and driver did not settle');
   await new Promise(requestAnimationFrame);
  }
  w.freezeVehiclePosition(id,true);
  // Keep a rejected F press from starting entry into the parked Grove Street cars.
  for(const car of g.fleet().cars)car.consideredByPlayer=false;
  return {id,driver,group:w.getPlayerGroup()};
 });
 // Three independent presses without moving CJ, replacing the rider or assigning an entry task.
 for(const protection of ['flag','group','none'] as const){
  const ready=await page.evaluate(({id,driver,group,protection})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,bike=m.vehicles.entity(id);
   w.setPedCantBeDraggedOut(driver,protection==='flag');
   if(protection==='group')w.setGroupMember(group,driver);
   if(protection==='none')w.removePedFromGroup(driver);
   return {leader:w.pedIsGroupLeader(1,group),member:w.pedIsInGroup(driver,group),
    flag:m.peds.entity(driver)?.cantBeDraggedOut,eligible:bike.consideredByPlayer&&bike.canStepOut()&&bike.distance()<5,
    held:w.vehicleDriver(id)===driver&&w.pedVehicle(driver)===id,passengers:w.vehiclePassengerCount(id)};
  },{...setup,protection});
  expect(ready).toEqual({leader:true,member:protection==='group',flag:protection==='flag',eligible:true,held:true,passengers:0});
  await page.keyboard.press('KeyF');
  const result=await page.evaluate(async({id,driver,group,protection})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,bike=m.vehicles.entity(id),mount=g.bikeMount();
   const start=g.gameTimeMs(),phases=new Set<string>(),clips=new Set<string>();
   let retained=true,pulled=false,fall:string|undefined;
   while(g.gameTimeMs()-start<(protection==='none'?6500:1200)){
    const p=m.peds.entity(driver);
    retained&&=w.vehicleDriver(id)===driver&&w.pedVehicle(driver)===id&&!p?.bikeExit&&w.pedIsInGroup(driver,group)===(protection==='group');
    if(g.bikeApproach())phases.add('approach');
    if(mount.active&&mount.bike===bike){
     phases.add(mount.phase);
     const clip=g.render().nativeCharacter.snapshot().vehicleClip;
     if(clip)clips.add(clip);
     if(mount.phase==='pullout'&&p?.bikeExit?.phase==='jacked'&&w.vehicleDriver(id)===driver)pulled=true;
    }
    if(p?.down>0)fall??=p.view.reactionName;
    if(bike.occupied)break;
    await new Promise(requestAnimationFrame);
   }
   return {retained,pulled,fall,phases:[...phases],clips:[...clips],free:!mount.active&&!g.bikeApproach()&&!g.carEntry().active,
    seated:bike.occupied&&w.vehicleDriver(id)===1&&w.pedVehicle(1)===id,collider:g.sim.playerCollider.isEnabled(),
    walking:!!m.peds.entity(driver)?.actor&&w.pedVehicle(driver)==null,errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
  },{...setup,protection});
  console.log('Manual PCJ-600 entry',protection,JSON.stringify({ready,result}));
  expect(result).toMatchObject({free:true,errors:[]});
  if(protection==='none')expect(result).toMatchObject({phases:['approach','pullout','mount'],clips:['bike_elbowl','bikes_jumponr'],
   pulled:true,fall:'bike_fall_off',seated:true,collider:false,walking:true});
  else expect(result).toMatchObject({phases:[],clips:[],retained:true,pulled:false,seated:false,collider:true,walking:false});
 }
 expect(errors).toEqual([]);
});
