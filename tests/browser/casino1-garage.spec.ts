import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {scareDriver} from './scareDriver';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
test('CASINO1 drives through the closing door and hands the car back after the scare meter fills',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_CASINO1!=='full','Plays Fender Ketchup from the opening scene through the handoff');
 test.setTimeout(420000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,84,'City access and direct launch. The opening drive runs under script control. Travel and the speed and starting position for each handbrake turn are assisted. Keyboard steering and handbrake.');
 const before=await page.evaluate(stats=>{
  const r=(window as any).__game.missionForProfiling().runtime,game=r.game;
  const initial={progress:game.stats.get(stats.progress),passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),money:game.money};
  game.stats.set(stats.city,3);r.loadAndLaunchMission(84);
  return initial;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='CASINO1'));
 await scareDriver(page,info,before,false);
 expect(errors).toEqual([]);
});
