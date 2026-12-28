import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const pilot of [false,true])test(`a same-seat ${pilot?'pilot':'passenger'} warp interrupts an airborne bailout`,async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const handle=await page.evaluate(async pilot=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const handle=m.vehicles.create(417,{x:p.x+10,y:p.y,z:p.z+90},0);
  await m.vehicles.whenSettled(handle);
  if(pilot)w.warpPedIntoCar(1,handle);
  else w.warpPedIntoCarAsPassenger(1,handle,0);
  return handle;
 },pilot);
 await page.waitForFunction(handle=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return !g.state().terrainHold&&!m.vehicles.entity(handle).grounded&&m.runtime.world.pedIsSittingInCar(1,handle);
 },handle);
 await page.evaluate(({handle,pilot})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,air=m.vehicles.entity(handle);
  // IS_CHAR_SITTING_IN_CAR turns false before the aircraft releases the
  // player. Issue the warp on that script tick, even under slow rendering.
  const step=m.step;
  m.step=function(...args:unknown[]){
   if(w.pedVehicle(1)===handle&&!w.pedIsSittingInCar(1,handle)){
    m.step=step;
    if(pilot)w.warpPedIntoCar(1,handle);
    else w.warpPedIntoCarAsPassenger(1,handle,0);
    g.bailoutWarp={time:g.gameTimeMs(),sitting:w.pedIsSittingInCar(1,handle)};
   }
   return step.apply(this,args);
  };
  addEventListener('keydown',()=>air.body.setLinvel({x:25,y:0,z:0},true),{capture:true,once:true});
 },{handle,pilot});
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.bailoutWarp&&g.gameTimeMs()>g.bailoutWarp.time+300;
 },undefined,{timeout:10000});
 const result=await page.evaluate(handle=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,air=m.vehicles.entity(handle);
  return {immediate:g.bailoutWarp.sitting,sitting:w.pedIsSittingInCar(1,handle),vehicle:w.pedVehicle(1),
   pilot:air.occupied,seat:air.playerPassengerSeat,collision:g.sim.playerCollider.isEnabled()};
 },handle);
 expect(result).toEqual({immediate:true,sitting:true,vehicle:handle,pilot,seat:pilot?0:1,collision:false});
 // Cancel only the stale task. A subsequent button press still works.
 await page.evaluate(handle=>{
  const air=(window as any).__game.missionForProfiling().vehicles.entity(handle);
  addEventListener('keydown',()=>air.body.setLinvel({x:25,y:0,z:0},true),{capture:true,once:true});
 },handle);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.missionForProfiling().runtime.world.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled()&&!g.sim.player.grounded;
 },undefined,{timeout:10000});
});
