import {test,recordScenario,finishScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {resumeScriptSave} from './campaignReload';
import {endStoryMission} from './freeRoam';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

// PC and Android both exit before the normal mission path on these branches.
// The same run cannot play the alternate opening and register a pass.
for(const branch of [
 {id:56,name:'WUZI2',stat:225,value:50,scene:'W2_ALT',x:-2154.815,y:641.316},
 {id:81,name:'MAF4',stat:21,value:601,scene:'D8_ALT',x:419.449,y:2529.914},
 {id:82,name:'DES10',stat:21,value:601,scene:'D10_ALT',x:419.449,y:2529.914},
])test(branch.name+' alternate opening returns control without granting a pass',async({page})=>{
 test.skip(process.env.SWEEP_VERIFY_ALTERNATES!=='1','Full alternate opening playback');
 test.setTimeout(290000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,branch.id,`Direct launch at stat ${branch.stat} = ${branch.value}. Unskipped alternate introduction with a scripted early exit.`);
 const before=await page.evaluate(({branch,passed,progress})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,game=r.game;
  const observed:any[]=[],prior=game.cutscene.onPlayback;
  game.cutscene.onPlayback=(scene:any)=>{observed.push(scene);prior?.(scene);};
  // Stage an existing campaign beyond the compact intro save format.
  r.globals.setInt32(448*4,2,true);r.globals.setInt32(1972,2,true);
  game.stats.set(passed,27);game.stats.set(progress,26);
  game.stats.set(branch.stat,branch.value);
  const totals=()=>({passes:game.stats.get(passed),progress:game.stats.get(progress),money:game.money});
  const start=totals();
  r.loadAndLaunchMission(branch.id);
  const active=()=>r.active.some(({thread}:any)=>thread.name===branch.name);
  g.readAlternate=()=>({active:active(),observed,totals:totals(),area:game.currentArea,control:g.missionForProfiling().playerControl,
   position:r.world.pedPosition(1),faults:g.state().subsystemFaults});
  return start;
 },{branch,passed:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE});
 await page.waitForFunction(()=>(window as any).__game.readAlternate().active);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.readAlternate();
  return !s.active&&s.control&&!g.state().terrainHold&&g.state().fadeAlpha===0;
 },undefined,{timeout:105000});
 const result=await page.evaluate(()=>(window as any).__game.readAlternate());
 console.log(branch.name,JSON.stringify(result));
 expect(result.observed).toMatchObject([{name:branch.scene,outcome:'finished'}]);
 expect(result).toMatchObject({area:0,control:true,totals:before,faults:[]});
 expect(Math.hypot(result.position.x-branch.x,result.position.y-branch.y)).toBeLessThan(2);
 // Early exits must also release mission ownership so campaign saving works.
 await finishScenario(page);
 const gate=await page.evaluate(stat=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  if(r.missionRunning||r.playerOnAMission())throw Error('Alternate opening left mission ownership active');
  r.world.activateSaveMenu();
  return r.game.stats.get(stat);
 },branch.stat);
 await resumeScriptSave(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.runtime.globals.getInt32(1972,true)===2&&m.playerControl&&!g.state().terrainHold&&g.sim.player.grounded;
 },undefined,{timeout:60000});
 const resumed=await page.evaluate(({stat,passed,progress})=>{
  const r=(window as any).__game.missionForProfiling().runtime,stats=r.game.stats;
  return {gate:stats.get(stat),passes:stats.get(passed),progress:stats.get(progress),mission:r.missionRunning};
 },{stat:branch.stat,passed:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE});
 console.log(branch.name,'resumed',JSON.stringify(resumed));
 expect(resumed).toEqual({gate,passes:before.passes,progress:before.progress,mission:false});
 expect(errors).toEqual([]);
});
