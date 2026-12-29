import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
for(const jet of [false,true])test('HEIST5 mounts and leaves the depot gun with one touch each'+(jet?' after dropping a jetpack':''),async({page})=>{
 test.setTimeout(110000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true})));
 await page.goto('/?touch=1');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(city=>{
  const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime;
  r.game.stats.set(city,3);r.world.setPedCoordinates(1,2033.974,1017.29,9.82);
  g.sim.player.armour=100;
  r.loadAndLaunchMission(100);
 },STAT_CITY_UNLOCKED);
 await page.waitForFunction(()=>{
  const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,ms=g.gameTimeMs(),w=r.world;
  if(r.game.cutscene.running)g.skipCutscene();
  if(!m.playerControl||g.state().terrainHold)return false;
  if(!b.gate&&r.game.messages.briefs[0]?.key==='HM5_1'){
   w.setPedCoordinates(1,2441,2772,9.8);b.gate=ms;
  }else if(b.gate&&!b.roof&&ms-b.gate>1300){
   w.setPedCoordinates(1,2596.589,2758.158,22.862);b.roof=ms;
  }
  return !!b.roof&&r.missionLocals.getInt32(151*4,true)===1;
 },undefined,{timeout:90000});
 const button=page.getByRole('button',{name:'Enter',exact:true});
 const status=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,l=(i:number)=>r.missionLocals.getInt32(i*4,true);
  return {mode:g.render().firstPerson??null,gun:l(111),mounted:l(152),pack:!!g.sim.jetPack};
 });
 if(jet){
  await page.evaluate(()=>{(window as any).__game.sim.startJetPack();});
  await expect(page.locator('.help-box')).toContainText('Drop the jetpack');
  await button.tap();
  await expect.poll(status).toMatchObject({gun:1,mounted:0,pack:false});
 }
 // The mission loops through WAIT for voice lines between triangle polls.
 // A quick tap must last until the next poll, then release before the next one.
 await expect(page.locator('.help-box')).toContainText('Tap ENTER to use the gun');
 await button.tap();
 await expect.poll(status,{timeout:10000}).toMatchObject({gun:3,mounted:1,mode:'heliCannon',pack:false});
 await expect(page.locator('.help-box')).toContainText('Tap ENTER to quit');
 await button.tap();
 await expect.poll(status,{timeout:10000}).toMatchObject({gun:1,mounted:0,mode:null});
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
