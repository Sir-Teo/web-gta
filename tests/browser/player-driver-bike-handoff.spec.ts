import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const action of ['continue','replace','ordinary clear','immediate clear'] as const)
test('05CB on a driven PCJ-600 during the elbow — '+action,async({page})=>{
 test.setTimeout(65000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async action=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(461,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const other=m.peds.create(4,'WMYBU',{x:2506,y:-1680,z:-100});
  const until=g.gameTimeMs()+12000;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!m.peds.entity(driver)||!m.peds.entity(other)?.actor.player.grounded||!mount.ready(bike)){
   if(g.gameTimeMs()>until)throw Error('Bike and riders did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  const original=m.peds.entity(driver),door=mount.exitPoint(bike,'left',false,1,true);
  g.placePlayer(door.x,g.groundAt(door.x,door.z,door.y+4)+.025,door.z);
  await frame();
  w.setPlayerControl(0,false);
  w.setPedHealth(other,73);w.addArmourToPed(other,13);
  w.givePedScriptedTask(1,{kind:'enterCarAsDriver',vehicle:id,time:5000},0x05cb);
  while(mount.phase!=='pullout'||mount.time<.05){
   if(g.gameTimeMs()>until)throw Error('Expected the front saddle elbow');
   await frame();
  }
  const before={clip:mount.pose()?.clip,held:w.vehicleDriver(id)===driver,reserved:mount.reservesEntry(bike,'driver'),
   victim:original.bikeExit?.phase,collision:g.sim.playerCollider.isEnabled()};
  if(action==='replace'){
   w.deletePed(driver);
   w.warpPedIntoCar(other,id);
  }else if(action==='ordinary clear')w.clearPedTasks(1);
  else if(action==='immediate clear')w.clearPedTasksImmediately(1);
  const cancelled=!mount.active,observe=g.gameTimeMs()+3200;
  let jumped=false,heldReplacement=false,inherited=false,fall:string|undefined;
  while(g.gameTimeMs()<observe){
   const newDriver=m.peds.entity(other),old=m.peds.entity(driver);
   if(mount.phase==='mount'){
    jumped=true;
    if(w.vehicleDriver(id)===other)heldReplacement=true;
   }
   if(newDriver?.bikeExit||newDriver?.down>0)inherited=true;
   if(old?.down>0)fall??=old.view.reactionName;
   await frame();
  }
  return {before,cancelled,jumped,heldReplacement,inherited,fall,otherOnFoot:!!m.peds.entity(other)?.actor,
   health:w.pedHealth(other),armour:m.peds.armourOf(other),driver:w.vehicleDriver(id),occupied:bike.occupied,
   released:!mount.active&&!mount.reservesEntry(bike,'driver'),contacts:g.sim.playerCollider.isEnabled(),
   status:w.scriptTaskStatus(1,0x05cb),faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },action);
 console.log(action,JSON.stringify(result));
 const quit=action==='immediate clear',replace=action==='replace';
 expect(errors).toEqual([]);
 expect(result.before).toMatchObject({clip:'bike_elbowl',held:true,reserved:true,victim:'jacked',collision:false});
 expect(result).toMatchObject({cancelled:quit,jumped:!quit,heldReplacement:replace,inherited:false,otherOnFoot:true,
  health:73,armour:13,driver:quit?-1:1,occupied:!quit,released:true,contacts:quit,status:7,faults:[]});
 if(!replace)expect(result.fall).toBe('bike_fall_off');
});
