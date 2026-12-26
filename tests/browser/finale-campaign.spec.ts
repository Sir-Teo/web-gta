import {expect,test} from '@playwright/test';
import {campaignControls} from './campaignControls';
import {campaign} from './countryside';

test('the post-credits Johnson house save returns to free roam at Sweet’s old marker',async({page})=>{
 const slot=process.env.CAMPAIGN_AFTER_CREDITS;
 test.skip(!slot,'Supply a Johnson house save made just after End of the Line');
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const {walk}=await campaignControls(page,slot!);
 const finale=()=>page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  return {area:r.game.currentArea,city:r.game.stats.get(181),stage:r.globals.getInt32(2516,true),
   riot:r.world.laRiotsActive(),credits:r.game.credits.going,
   live:r.active.some(({thread}:any)=>/^FINALE[ABC]$/.test(thread.name))};
 });
 const saved=await campaign(page);
 expect(saved).toMatchObject({pass:'RIOT_4',control:true,busy:false});
 const complete={city:4,stage:5,riot:false,credits:false,live:false};
 expect(await finale()).toEqual({...complete,area:3});
 await walk([2496.05,-1692.73],.85);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return s.lighting.area===0&&s.player.grounded&&!s.terrainHold&&!s.entryExits.active&&s.fadeAlpha===0;
 });
 await walk([2496,-1681],1.1);
 await walk([2515.07,-1673.98],.7);
 // Let the Grove contact evaluate the same trigger that started the mission.
 await page.waitForTimeout(1700);
 expect(await finale()).toEqual({...complete,area:0});
 expect(await campaign(page)).toMatchObject({pass:'RIOT_4',passes:saved.passes,progress:saved.progress,
  control:true,busy:false,faults:[],errors:[],skips:[]});
 expect(errors).toEqual([]);
});
