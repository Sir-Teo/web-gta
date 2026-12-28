import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('mission speech and regular mutes are independent and queued dialogue counts as talking',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return m.peds.create(4,'RYDER',{...p,x:p.x+3});
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game;
  return !!g.missionForProfiling().peds.entity(h)?.actor&&g.state().audio.native?.banks?.slots?.length>0;
 },h);
 const read=()=>page.evaluate(h=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  return {time:g.gameTimeMs(),count:g.state().audio.native.painCries,player:w.pedIsTalking(1),other:w.pedIsTalking(h)};
 },h);
 const trigger=()=>page.evaluate(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  g.pedestrians().onPain(p,p.actor.player.position);
  g.sim.onPlayerPain('high');
 },h);
 const before=await read();
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setAllPedSpeechDisabled(true);w.startPedFacialTalk(h,5000);
 },h);
 await trigger();
 await expect.poll(async()=>(await read()).time).toBeGreaterThan(before.time+750);
 expect(await read()).toMatchObject({count:before.count,player:false,other:false});
 const release=await page.evaluate(h=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setAllPedSpeechDisabled(false);
  w.setPedSpeechDisabled(h,true);w.shutPedUpForScriptedSpeech(h,true);w.enablePedSpeech(h);
  w.shutPedUpForScriptedSpeech(1,true);
  return g.gameTimeMs();
 },h);
 await trigger();
 await expect.poll(async()=>(await read()).time).toBeGreaterThan(release+600);
 expect(await read()).toMatchObject({count:before.count,player:false,other:false});
 let releaseBank!:()=>void;
 const held=new Promise<void>(resolve=>{releaseBank=resolve;});
 await page.route('**/play/audio/pain/bank-145.bin',async route=>{await held;await route.continue();});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.shutPedUpForScriptedSpeech(h,false),h);
 await trigger();
 try{
  await expect.poll(read).toMatchObject({count:before.count,other:true,player:false});
 }finally{releaseBank();}
 await expect.poll(read).toMatchObject({count:before.count+1,other:true});
 const stopped=await page.evaluate(h=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.disablePedSpeech(h,true);
  w.shutPedUpForScriptedSpeech(1,false);
  return {count:g.state().audio.native.painCries,other:w.pedIsTalking(h)};
 },h);
 expect(stopped).toEqual({count:before.count+1,other:false});
 await trigger();
 await expect.poll(read,{intervals:[25,50,80],timeout:6000}).toMatchObject({count:before.count+2,player:true});
 await expect.poll(read).toMatchObject({count:before.count+2,player:false,other:false});
});

test('removing a passenger during a shared bank load cancels only their line',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(400,{x:p.x+6,y:-p.z,z:p.y+.7},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 const riders=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling();
  return [0,1].map(seat=>m.peds.createInCar(4,'MALE01',h,seat));
 },car);
 await page.waitForFunction(ids=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return ids.every(h=>m.peds.entity(h)?.rider)&&!g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length;
 },riders);
 let release!:()=>void;
 const hold=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/play/audio/script/bank-166.bin',async route=>{await hold;await route.continue();});
 const started=page.waitForRequest('**/play/audio/script/bank-166.bin');
 const read=()=>page.evaluate(()=>(window as any).__game.state().audio.native.dealerComments);
 const before=await read();
 try{
  const talking=await page.evaluate(ids=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   ids.forEach((h,i)=>w.pedSayScript(h,5809+i,false,true,false));
   return ids.map(h=>w.pedIsTalking(h));
  },riders);
  expect(talking).toEqual([true,true]);
  await started;
  await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.deletePed(h),riders[0]);
 }finally{release();}
 await expect.poll(read).toBeGreaterThan(before);
 await page.waitForFunction(h=>!(window as any).__game.missionForProfiling().runtime.world.pedIsTalking(h),riders[1]);
 expect(await read()).toBe(before+1);
});
