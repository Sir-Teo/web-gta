import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {installTerrainReplyGate} from './terrainReplyGate';

test('a scripted aircraft landing waits for the hillside even after high flight',async({page})=>{
 test.setTimeout(90000);
 await installTerrainReplyGate(page,{watchCollision:true});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const heli=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(487,{x:2490,y:-1666,z:170},0);
  await m.vehicles.whenSettled(h);
  w.warpPedIntoCar(1,h);
  return h as number;
 });
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.aircraft?.altitude>100&&!s.terrainHold&&s.following?.pending===null;
 });

 // Use VCRASH1’s spare Maverick spawn, well above the 40 m flight threshold.
 // Neither ordinary terrain nor supplemental collision can supply its floor yet.
 const target={x:-1343.2197,y:2538.3367,z:87.0107};
 const before=await page.evaluate(({heli,target})=>{
  const host=window as any,g=host.__game,gate=host.terrainReplyGate;
  gate.hold=gate.holdCollision=true;
  g.missionForProfiling().runtime.world.setVehicleCoordinates(heli,target.x,target.y,target.z);
  return {time:g.gameTimeMs(),height:g.state().aircraft.position.y};
 },{heli,target});
 await page.waitForFunction(()=>(window as any).terrainReplyGate.replies.some((r:{id:number})=>r.id>0));
 const held=await page.evaluate(()=>{
  const host=window as any,g=host.__game,gate=host.terrainReplyGate,s=g.state();
  const state={time:g.gameTimeMs(),height:s.aircraft.position.y,held:s.terrainHold};
  gate.hold=gate.holdCollision=false;
  while(gate.replies.length)gate.release();
  return state;
 });
 expect(held).toEqual({...before,held:true});
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return !s.terrainHold&&s.aircraft?.grounded&&s.following?.pending===null;
 });
 const landed=await page.evaluate(({x,y})=>{
  const g=(window as any).__game;
  return {height:g.state().aircraft.position.y,floor:g.groundAt(x,-y,95),time:g.gameTimeMs()};
 },target);
 expect(landed.floor).toBeGreaterThan(85);
 expect(landed.height).toBeGreaterThan(landed.floor);
 expect(landed.time).toBeGreaterThan(before.time);
});
