import {expect,test} from '@playwright/test';
import {resumeScriptSave} from './campaignReload';
import {endStoryMission} from './freeRoam';

test('the finale phone script reads whole percentages of the live gang districts',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game?.gangWars());
 const counts=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,war=g.gangWars();
  const measure=()=>{
   war.updateTerritoryUnderControlPercentage();
   return [r.game.stats.get(236),r.world.getTerritoryUnderControlPercentage()];
  };
  // INITIAL starts with 11 of 53. Move through the last two counts
  // around MOB_LA2's GET_TERRITORY_UNDER_CONTROL_PERCENTAGE > 34 check.
  const result=[measure()];
  for(const zone of ['LIND1A','LIND1B','LIND2A','LIND2B','LIND3','VERO1','VERO2','VERO3']){
   r.game.zones.setGangStrength(zone,0,0);
   r.game.zones.setGangStrength(zone,1,20);
   result.push(measure());
  }
  return [result[0],...result.slice(-2)];
 });
 expect(counts).toEqual([[11,20],[18,33],[19,35]]);
});

test('a campaign reload keeps riot mode and the last captured district together',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game?.gangWars());
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  // Stage the full campaign format after RIOT2. Finish one district change
  // before opening the script's normal Save game dialog.
  r.globals.setInt32(448*4,2,true);
  r.globals.setInt32(1972,2,true);
  r.globals.setInt32(629*4,2,true);
  r.world.setGangWarsActive(true);
  r.world.setLaRiots(true);
  r.game.zones.setGangStrength('LIND1A',0,0);
  r.game.zones.setGangStrength('LIND1A',1,20);
  g.gangWars().updateTerritoryUnderControlPercentage();
  r.world.activateSaveMenu();
 });
 await resumeScriptSave(page);
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return {war:g.gangWars()?.active,riots:r.world.laRiotsActive(),local:g.fleet()?.riotsHere(),
   held:r.game.stats.get(236),pct:r.world.getTerritoryUnderControlPercentage(),faults:g.state().subsystemFaults};
 }),{timeout:30000}).toEqual({war:true,riots:true,local:true,held:12,pct:22,faults:[]});
});
