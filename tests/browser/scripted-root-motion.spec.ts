import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('WUZI1 transfers the player animation into world movement exactly once',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 const origin=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const player=g.sim.player;
  player.heading=Math.PI/2;
  // CS_PLYR_PT1, both motion flags set. Use a level stretch of Grove Street.
  const space=new Uint8Array([...bytes.slice(1452725,1452764),0x4e,0]);
  r.start(0,[],{space,mission:true}).thread.usesMissionCleanup=false;
  return {...player.position};
 });
 const mid=await (await page.waitForFunction(()=>{
  const g=(window as any).__game,c=g.render().nativeCharacter;
  if(c?.reactionName==='cs_plyr_pt1'&&c.reactionProgress>.7){
   return {p:{...g.sim.player.position},root:c.bonePosition(0)};
  }
 })).jsonValue();
 if(!mid)throw Error('No root position while playing CS_PLYR_PT1');
 expect(mid.p.x-origin.x).toBeGreaterThan(1);
 expect(Math.abs(mid.root.x-mid.p.x)).toBeLessThan(.25);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.reactionName!=='cs_plyr_pt1');
 const stop=await page.evaluate(()=>{
  const g=(window as any).__game;
  return {p:{...g.sim.player.position},root:g.render().nativeCharacter.bonePosition(0),heading:g.sim.player.heading};
 });
 console.log({origin,mid,stop});
 expect(stop.p.x-origin.x).toBeCloseTo(4.0205078125,1);
 expect(stop.p.z).toBeCloseTo(origin.z,1);
});
