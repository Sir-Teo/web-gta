import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('heart pickups share the restaurant healing counter and award capacity on the next processed frame',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return g.missionForProfiling()?.playerControl&&g.gameTimeMs()>2000&&s.player.grounded&&!s.terrainHold&&!s.fadeAlpha&&!s.paused;
 },undefined,{timeout:30000});
 const initial=await page.evaluate(()=>{
  const g=(window as any).__game,{game}=g.missionForProfiling().runtime,s=game.stats;
  for(let i=0;i<19;i++){g.sim.player.health=50;s.increment(335,50);}
  return [s.foodHealthCredit,s.get(24),game.playerInfo.maxHealth,g.sim.player.health];
 });
 expect(initial).toEqual([950,569,125,100]);
 const take=async(health:number)=>{
  const handle=await page.evaluate(health=>{
   const g=(window as any).__game,{world,game}=g.missionForProfiling().runtime;
   g.sim.player.health=health;
   return game.pickups.createPickup(1240,3,world.pedPosition(1)) as number;
  },health);
  expect(handle).toBeGreaterThan(0);
  await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.game.pickups.hasBeenCollected(h),handle,{timeout:15000});
 };
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,{game}=g.missionForProfiling().runtime,s=game.stats;
  return [s.foodHealthCredit,s.get(24),game.playerInfo.maxHealth,g.sim.player.health];
 });
 await take(74.75);
 expect(await read()).toEqual([1000,569,125,125]);
 await take(124);
 await expect.poll(read).toEqual([0,589,129,125]);
 const bar=page.getByRole('progressbar',{name:'Health',exact:true});
 await expect(bar).toHaveAttribute('aria-valuemax','129');
 await expect(bar).toHaveAttribute('aria-valuenow','125');
 expect(errors).toEqual([]);
});
