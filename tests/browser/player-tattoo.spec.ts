import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {inspectOutfit} from './inspectOutfit';

test('a tattoo purchase changes the live upper arm and removing the shirt reveals chest ink',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 const read=()=>inspectOutfit(page);
 const start=await read();
 const receipt=await page.evaluate(()=>{
  const g=(window as any).__game,{game,world}=g.missionForProfiling().runtime;
  g.sim.money=500;
  const shop=game.shopping;
  shop.loadPrices('Tattoos');
  shop.buy(game,shop.getKey('4spider',6));
  world.buildPlayerModel(0);
  return [g.sim.money,game.clothes.textureKeys[4]];
 });
 expect(receipt[0]).toBe(440);
 expect(receipt[1]).not.toBe(0);
 await expect.poll(async()=>(await read())[0].image).not.toEqual(start[0].image);
 const arm=await read();
 expect(arm[0].geometry).toEqual(start[0].geometry);
 expect(arm.map(p=>p.skeleton)).toEqual(start.map(p=>p.skeleton));
 const change=async(action:'undress'|'chest'|'dress'|'clear')=>{
  await page.evaluate(action=>{
   const g=(window as any).__game,{game,world}=g.missionForProfiling().runtime;
   const clothes=game.clothes;
   if(action==='undress')clothes.setTextureAndModelKeys(0,0,0);
   if(action==='chest')game.shopping.buy(game,game.shopping.getKey('9gun',6));
   if(action==='dress')clothes.setTextureAndModel('vest','vest',0);
   if(action==='clear')clothes.setTextureAndModelKeys(0,0,4);
   world.buildPlayerModel(0);
  },action);
  await page.waitForFunction(()=>(window as any).__game.playerBody().installed);
  return read();
 };
 const bare=await change('undress'),chest=await change('chest');
 expect(bare[0].image).not.toEqual(arm[0].image);
 expect(chest[0].image).not.toEqual(bare[0].image);
 expect(chest.slice(3)).toEqual(start.slice(3));
 expect(await change('dress')).toEqual(arm);
 expect(await change('clear')).toEqual(start);
});

test('the cutscene skeleton uses the current tattoo layer, shorts and boots',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 const original=await inspectOutfit(page);
 await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.game.clothes.setTextureAndModel('5gun','',5);
  m.runtime.game.clothes.setTextureAndModel('shortskhaki','shorts',2);
  m.runtime.game.clothes.setTextureAndModel('cowboyboot','biker',3);
  m.runtime.world.buildPlayerModel(0);
  m.runtime.game.currentArea=3;
  m.world.loadCutscene('INTRO1A');
 });
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().world.cutsceneState()?.state==='loaded',undefined,{timeout:60000});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().world.startCutscene());
 await page.waitForFunction(()=>(window as any).__game.cutscene()?.timeMs>300);
 const live=await inspectOutfit(page),scene=await inspectOutfit(page,true);
 for(const i of [0,3,4]){
  expect(live[i].image).not.toEqual(original[i].image);
  expect(scene[i].image).toEqual(live[i].image);
  expect(scene[i].geometry).toEqual(live[i].geometry);
  expect(scene[i].skeleton).not.toEqual(live[i].skeleton);
 }
});
