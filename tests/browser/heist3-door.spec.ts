import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// HEIST3, PC 2321373 and Android 2373139. The last walk is untimed.
// The script holds the camera and waits for the sequence to finish.
test('the last walk in HEIST3 climbs the porch without stalling on the top step',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  (window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2037.891,2730,9.813);
 });
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold;});
 const actor=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.create(194,'CROGRL3',{x:2037.329,y:2724.535,z:9.828});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),actor);
 const started=await page.evaluate(h=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.givePedScriptedTask(h,{kind:'goStraightToCoord',x:2037.378,y:2721.449,z:10.547,speed:4,time:-1},0x05d3);
  return g.gameTimeMs();
 },actor);
 await page.waitForFunction(({h,start})=>{
  const g=(window as any).__game;
  return g.missionForProfiling().runtime.world.scriptTaskStatus(h,0x05d3)===7||g.gameTimeMs()-start>9500;
 },{h:actor,start:started});
 const end=await page.evaluate(h=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  return {p:w.pedPosition(h),status:w.scriptTaskStatus(h,0x05d3),faults:g.state().subsystemFaults};
 },actor);
 expect(end.faults).toEqual([]);
 expect(end.status).toBe(7);
 expect(Math.hypot(end.p.x-2037.378,end.p.y-2721.449)).toBeLessThan(.51);
 expect(end.p.z).toBeGreaterThan(11.4);
});
