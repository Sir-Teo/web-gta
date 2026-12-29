import {test,expect} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
for(const mode of ['courier','quarry','controller','first try'])
test('the side job cancel control follows the active script on '+mode,async({page})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>{
  localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true}));
  const w=window as any;
  w.pad={id:'Xbox',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[w.pad]});
 });
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(async({mode,city})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  if(mode==='courier'){
   const bike=m.vehicles.create(481,{x:2514.461,y:-1674.104,z:13.25},90);
   await m.vehicles.whenSettled(bike);r.world.warpPedIntoCar(1,bike);
   r.loadAndLaunchMission(131);
  }else{
   r.game.stats.set(city,3);
   // The replay flag and the prior best time for quarry job one.
   if(mode!=='first try'){r.globals.setInt32(5972,1,true);r.globals.setInt32(32696,210,true);}
   r.loadAndLaunchMission(118);
  }
 },{mode,city:STAT_CITY_UNLOCKED});
 const button=(name:string)=>page.getByRole('button',{name,exact:true}),cancel=button('Cancel');
 const active=()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return {running:r.active.some((t:any)=>['QUARRY','BCOUR'].includes(t.thread.name)),index:r.globals.getInt32(32684,true)};
 });
 if(mode==='first try'){
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.globals.getInt32(32688,true)>0);
  await expect(cancel).toBeHidden();expect(await active()).toEqual({running:true,index:0});return;
 }
 await expect(cancel).toBeVisible({timeout:30000});
 if(mode!=='courier')await expect(page.locator('.help-box')).toContainText('Tap CANCEL');
 if(mode==='quarry'){
  await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   r.world.warpPedIntoCar(1,r.missionLocals.getInt32(87*4,true));
  });
  await expect(button('Blade')).toBeVisible();
 }
 if(mode==='controller'){
  const r3=(pressed:boolean)=>page.evaluate(pressed=>{(window as any).pad.buttons[11]={pressed,value:Number(pressed)};},pressed);
  await r3(true);
  await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.missionLocals.getInt32(292*4,true))).toBe(1);
  expect(await active()).toEqual({running:true,index:0});await r3(false);
 }else{
  await button('Look back').tap();
  await expect(cancel).toBeVisible();expect(await active()).toEqual({running:true,index:0});
  await cancel.tap();
 }
 await expect.poll(active).toEqual({running:false,index:mode==='courier'?0:1});
 await expect(cancel).toBeHidden();
});
