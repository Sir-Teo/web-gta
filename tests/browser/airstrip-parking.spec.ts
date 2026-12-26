import {test,expect} from '@playwright/test';
import {ENEX} from '../../src/world/nativeEntryExits';

test('vehicles parked above the Verdant Meadows safehouse stay on the airstrip',async({page})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,cityUnlocked:3,savedLocation:{x:429,y:2535.52,z:15.54,heading:0,timeMinutes:720},
 })));
 await page.goto('/?area=verdant-meadows');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 const ready=(area:number)=>page.waitForFunction(area=>{
  const s=(window as any).__game?.state();
  return s?.lighting.area===area&&s.entryExits?.count===376&&!s.entryExits.loading&&s.player.grounded&&!s.terrainHold&&s.fadeAlpha===0;
 },area);
 await ready(0);
 const handles=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const handles=[487,400,468].map((model,i)=>m.vehicles.create(model,{x:437-i*12,y:2502.8,z:-100},0));
  await Promise.all(handles.map(h=>m.vehicles.whenSettled(h)));
  return handles as number[];
 });
 const vehicles=()=>page.evaluate(handles=>handles.map(h=>{
  const v=(window as any).__game.missionForProfiling().vehicles.entity(h),body=v.car.body;
  return {model:v.modelId,height:body.translation().y,enabled:body.isEnabled(),speed:body.linvel().y};
 }),handles);
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+1600,await page.evaluate(()=>(window as any).__game.gameTimeMs()));
 await expect.poll(async()=>(await vehicles()).every(v=>v.enabled&&v.height>14&&v.height<20&&Math.abs(v.speed)<.3)).toBe(true);
 const start=await vehicles();
 const enter=(area:number)=>page.evaluate(({area,access})=>{
  const g=(window as any).__game,enex=g.entryExits(),id=enex.pool.findIndex((e:any)=>e.name==='DESHOUS'&&e.area===area);
  enex.pool[id].flags|=access;
  const {x,y,z}=g.entryExitEntrance(id);
  g.placePlayer(x,g.groundAt(x,-y,z+1),-y);
 },{area,access:ENEX.ENABLE_ACCESS});
 await enter(10);await ready(10);
 // The two areas overlap in x/y and are separated by only six metres.
 const inside=await vehicles();
 expect(inside.map(v=>v.enabled)).toEqual([false,false,false]);
 await enter(0);await ready(0);
 await expect.poll(async()=>(await vehicles()).every(v=>v.enabled)).toBe(true);
 const end=await vehicles();
 for(const [i,v] of start.entries()){
  expect(Math.abs(inside[i].height-v.height),JSON.stringify(inside)).toBeLessThan(.5);
  expect(Math.abs(end[i].height-v.height),JSON.stringify(end)).toBeLessThan(.5);
 }
});
