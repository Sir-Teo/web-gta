import {test,expect} from '@playwright/test';
import {campaignControls} from './campaignControls';

test('A Home in the Hills leaves Four Dragons and reaches the aircraft after the opening scene',async({page})=>{
 const slot=process.env.CAMPAIGN_BISTRO;
 test.skip(!slot,'Supply the Four Dragons save after Saint Mark’s Bistro');
 test.setTimeout(150000);
 const {walk,press}=await campaignControls(page,slot!);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,s=g.state();
  const t=r.active.find(({thread}:any)=>thread.name==='MANSIO1')?.thread;
  const jet=t&&t.locals.getInt32(96*4,true);
  return {pass:r.game.missionPassedKey,area:r.game.currentArea,scene:r.game.cutscene.running,
   jet:jet&&m.vehicles.entity(jet)?.modelId,held:s.terrainHold,
   errors:m.gaveUp,skips:[...m.skipped.values()],faults:s.subsystemFaults};
 });
 expect(await read()).toMatchObject({pass:'CASIN10',area:0});
 await walk([2019.49,1007.11],.55);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return s.lighting.area===10&&s.player.grounded&&!s.entryExits.loading&&!s.entryExits.active&&s.fadeAlpha===0;
 });
 await walk([1999,1017]);
 await walk([1980,1017]);
 await walk([1977,1006]);
 await walk([1977,997]);
 await walk([1975,991]);
 await walk([1970.5,986.7],.85);
 await walk([1970,980.57],.63);
 await walk([1966,979],.74);
 await walk([1962.43,974.67],1.18);
 await expect.poll(async()=>(await read()).scene,{timeout:17000}).toBe(true);
 await press('Enter');
 // Re-entering the exterior used to lose the directional camera request.
 // The Andromada is created only after the scene load returns.
 await expect.poll(read,{timeout:45000}).toMatchObject({
  area:0,jet:592,scene:false,held:false,errors:[],skips:[],faults:[],
 });
});
