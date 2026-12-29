import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('FINALEC follows the credit camera after EPILOG until Skip is tapped',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 // Isolated scene fixture, no connected slot or checkpoint is created. Load the original
 // thread, let its GOSUB and initialization run through the first WAIT, then cue credits.
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.loadAndLaunchMission(112);
  const t=r.active[0].thread;
  t.run(g.gameTimeMs(),8);
  if(t.ip!==t.base+58||t.name!=='FINALEC')throw Error('Unexpected FINALEC opening');
  t.ip=t.base+41451;
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,{game}=g.missionForProfiling().runtime;
  if(game.cutscene.running)g.skipCutscene();
  return game.credits.going&&game.camera.moveLinearStartTime>=0;
 },undefined,{timeout:42000});
 // The script places CJ above the active camera each frame to stream the current view.
 // Following CJ instead of the paired vectors feeds his new position into the next shot.
 const shot=await page.waitForFunction(()=>{
  const g=(window as any).__game,{game}=g.missionForProfiling().runtime;
  const elapsed=g.gameTimeMs()-game.camera.moveLinearStartTime;
  if(elapsed<500)return;
  return {elapsed,position:g.render().camera.position.toArray()};
 });
 const {elapsed,position:[x,z,back]}=(await shot.jsonValue())!;
 expect(elapsed).toBeLessThanOrEqual(2000);
 expect(z).toBeCloseTo(57.202,2);
 expect(x).toBeGreaterThan(2514);expect(x).toBeLessThan(2523);
 expect(back).toBeGreaterThan(1733);expect(back).toBeLessThan(1747);
 const skip=page.getByRole('button',{name:'Skip',exact:true});
 await skip.tap({timeout:5000});
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {credits:r.game.credits.going,skip:r.offersSceneSkip,widescreen:r.game.widescreenOn,
   errors:[...m.snapshot().gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 }),{timeout:6000}).toEqual({credits:false,skip:false,widescreen:false,errors:[]});
 await expect(skip).toBeHidden();
 expect(errors).toEqual([]);
});
