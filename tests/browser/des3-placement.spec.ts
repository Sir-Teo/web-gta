import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

test('DES3 puts CJ on the landing strip for his scripted walk',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);
  r.world.setPedCoordinates(1,-429.025,2226.223,41.43);
 },STAT_CITY_UNLOCKED);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return !g.state().terrainHold&&p.grounded&&Math.abs(p.position.x+429)<1;
 });
 // DES3: fixed camera, player control off, clear, coordinate, heading, straight walk.
 const code=[...readFileSync('public/play/world/files/scripts/main.scm').subarray(1947054,1947176),0x4e,0];
 const before=await page.evaluate(code=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const t=r.start(0,[],{space:new Uint8Array(code),mission:true}).thread;
  t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;t.run(g.gameTimeMs(),100,1);
  const {x,y,z}=g.sim.player.position;
  return {x,y,z,floor:g.groundAt(x,z,45),mode:g.sim.pendingPedPlacement,hold:g.state().terrainHold};
 },code);
 console.log('Authored placement',JSON.stringify(before));
 expect(before.y).toBeCloseTo(40.43,2);
 expect(before.floor).toBeCloseTo(41.43,1);
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return {...p.position,grounded:p.grounded,dist:Math.hypot(p.position.x+432.306,p.position.z+2234.375)};
 });
 await page.waitForTimeout(650);
 const mid=await sample();
 console.log('Walking',JSON.stringify(mid));
 await page.screenshot({path:info.outputPath('walk.png')});
 expect(mid.y).toBeGreaterThan(41.3);
 expect(mid.dist).toBeLessThan(4);
 await expect.poll(async()=>{const p=await sample();return p.grounded&&p.dist<.7&&p.y>41.3;},{timeout:7000}).toBe(true);
 await page.screenshot({path:info.outputPath('arrival.png')});
 console.log('Arrived',JSON.stringify(await sample()));
 expect(errors).toEqual([]);
});
