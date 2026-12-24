import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

test('DSKOOL introduces the school on visit one and opens the first lesson on visit two',async({page},info)=>{
 test.setTimeout(130000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.game.currentArea=3;r.world.setPedAreaVisible(1,3);
  r.world.setPedCoordinates(1,-2031.7,-116.4,1034.2);
 },STAT_CITY_UNLOCKED);
 // PC 1811236 records the visit in $5187 and 1811274 exits. Only the
 // graduation branch (1834464) awards FAR_1 and changes $86.
 const state=()=>page.evaluate(({pass,progress})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,i=(n:number)=>r.globals.getInt32(n*4,true);
  const t=r.active.find((a:any)=>a.thread.name==='DSKOOL')?.thread;
  return {active:!!t,ip:t&&t.ip-t.base,area:r.game.currentArea,ground:g.sim.player.grounded,hold:g.state().terrainHold,
   p:g.sim.player.position,intro:i(5187),graduated:i(86),unlocked:i(53),lesson:i(247),passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),
   control:m.playerControl,fail:m.snapshot().gaveUp,skips:m.snapshot().skipped,faults:g.state().subsystemFaults};
 },{pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE});
 const launch=async()=>{
  await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(71);});
  await expect.poll(state).toMatchObject({active:true});
 };
 await expect.poll(state,{timeout:20000}).toMatchObject({area:3,ground:true,hold:false,intro:0,graduated:0});
 const {passes,progress}=await state();
 const unchanged={passes,progress,graduated:0,fail:[],skips:[],faults:[]};
 await launch();
 await expect.poll(state,{timeout:55000}).toMatchObject({active:false,area:3,control:true,intro:1,unlocked:1,...unchanged});
 console.log('After instruction',await state());
 await launch();
 await expect.poll(state,{timeout:25000}).toMatchObject({active:true,area:0,control:false,hold:false,intro:1,lesson:1,...unchanged});
 // PC 1811635 waits for a menu frame. IP 1811639 follows that WAIT.
 await page.waitForFunction(()=>{
  const g=(window as any).__game,t=g.missionForProfiling().runtime.active.find((s:any)=>s.thread.name==='DSKOOL')?.thread;
  return t&&t.ip-t.base===1811639-1809870&&g.state().fadeAlpha===0&&!g.state().terrainHold;
 },undefined,{timeout:18000});
 // Wait long enough to catch an unnoticed fall behind the lesson menu.
 await page.waitForTimeout(1100);
 const yard=await state();
 console.log('Lesson menu',yard);
 expect(yard.ground).toBe(true);
 expect(yard.p.y).toBeCloseTo(34.19,1);
 expect(Math.hypot(yard.p.x+2035.4,yard.p.z-119.1)).toBeLessThan(.6);
 await page.screenshot({path:info.outputPath('lesson.png')});
 await page.keyboard.down('KeyF');
 try{await expect.poll(state,{timeout:14000}).toMatchObject({active:false,area:3,control:true,intro:1,unlocked:1,...unchanged});}
 finally{await page.keyboard.up('KeyF');}
 expect(errors).toEqual([]);
});
