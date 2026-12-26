import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('the kart carries speed up the Santa Maria boardwalk steps on throttle',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 // MANSON5 recording 704 runs west onto the boardwalk at (643, -1786).
 const pose={x:690,y:12.25,z:1799,heading:1.297};
 await page.evaluate(({x,y,z})=>(window as any).__game.placePlayer(x+3,y,z),pose);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&g.groundAt(690,1799,18)!=null&&!g.state().terrainHold;
 },null,{timeout:30000});
 await page.evaluate(async({x,y,z,heading})=>{
  const g=(window as any).__game,c=await g.fleet().spawnScriptCar(571,{x,y,z},heading);
  g.carEntry().warpIn(c);
 },pose);
 await page.waitForFunction(()=>(window as any).__game.fleet().occupied?.wheelsOnGround===4);
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,c=g.fleet().occupied;
  return {...c.body.translation(),time:g.gameTimeMs(),hp:c.health};
 });
 const start=await sample();
 await page.keyboard.down('KeyW');
 try{
  await page.waitForFunction(t=>{
   const g=(window as any).__game;
   return g.fleet().occupied.body.translation().x<636||g.gameTimeMs()>t+9000;
  },start.time);
 }finally{await page.keyboard.up('KeyW');}
 const end=await sample();
 expect(end.x).toBeLessThan(637);
 expect(end.y).toBeGreaterThan(13);
 expect(end.hp).toBeGreaterThan(250);
});
