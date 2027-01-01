import {writeFileSync} from 'node:fs';
import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const state=(page:Page)=>page.evaluate(()=>(window as any).__game.state());

test('Just Business exits area 18 onto the adjacent plaza at the same height',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const move=(area:number,x:number,y:number,z:number)=>page.evaluate(({area,x,y,z})=>{
  const {runtime:r}=(window as any).__game.missionForProfiling();
  r.world.setPlayerControl(0,false);
  r.game.currentArea=area;
  r.world.setPedAreaVisible(1,area);
  r.world.setPedCoordinates(1,x,y,z);
 },{area,x,y,z});
 // DRUGS1 creates the guards while CJ is still on the street. The plaza
 // under the atrium must not become their ground while the scene loads.
 await move(0,1722.57,-1597.92,12.45);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&s.player.grounded&&Math.abs(s.player.position.x-1722.57)<2;
 });
 const guards=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // Both decision makers and the contiguous block of eleven CREATE_CHAR
  // instructions, with their area, health and weapon setup.
  const space=new Uint8Array([...bytes.subarray(917828,917876),...bytes.subarray(920693,921910),0x4e,0]);
  const {thread}=r.start(0,[],{space,mission:true});
  thread.usesMissionCleanup=false;
  // Model and weapon requests can suspend the thread between placements.
  const deadline=performance.now()+25000;
  while(!thread.terminated){
   if(performance.now()>deadline)throw Error('Guard setup stalled at '+thread.ip);
   await new Promise(requestAnimationFrame);
  }
  return [42,43,44,45,46,47,48,51,52,53,54].map(slot=>({slot,handle:thread.locals.getInt32(slot*4,true)}));
 });
 const actors=()=>page.evaluate(guards=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return guards.flatMap(({slot,handle})=>{
   const ped=m.peds.entity(handle);
   if(!ped)return [];
   return [{slot,z:w.pedPosition(handle).z,area:w.pedAreaCode(handle),active:ped.body.isEnabled(),
    ready:!ped.collisionWait&&ped.actor.player.grounded}];
  });
 },guards);
 const checkGuards=async(active:boolean)=>{
  await expect.poll(async()=>(await actors()).filter(p=>p.active===active&&(!active||p.ready)).length,
   {timeout:15000}).toBe(11);
  const start=await page.evaluate(()=>(window as any).__game.gameTimeMs());
  await page.waitForFunction(t=>(window as any).__game.gameTimeMs()-t>1500,start);
  const samples=await actors();
  expect(samples).toHaveLength(11);
  for(const guard of samples){
   expect(guard).toMatchObject({area:18,active});
   const level=[51,53,54].includes(guard.slot)?23.74:20.2;
   expect(Math.abs(guard.z-level),`guard ${guard.slot} at ${guard.z}`).toBeLessThan(.35);
  }
 };
 await checkGuards(false);
 await move(18,1725.93,-1638.37,19.22);
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:45000}).toBe(18);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:15000}).toBe(true);
 await checkGuards(true);
 // Both locations are within the same streaming radius and height band.
 await move(0,1696.34,-1666.9,19.2);
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:15000}).toBe(0);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:15000}).toBe(true);
 expect((await state(page)).following?.enabled).toBe(true);
 await checkGuards(false);
});

// A script's SET_AREA_VISIBLE and SET_CHAR_COORDINATES take CJ between an interior and the street without a door, as
// INTRO2 takes him out of the pizza place to Sweet's car: CStreaming loads what CGame::currArea names round him, so the
// browser swaps its one window for the new place and he stands on its ground. A cutscene's area set while he waits
// outside (SWEET1B) leaves the street under him.
test('a script takes CJ into his house and out to the street without a door',async({page})=>{
 test.setTimeout(420000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 // These are script/cutscene transfers: keep native automatic doors from starting a competing walk-in.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,false));
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:60000}).toBe(true);
 const script=(area:number,x:number,y:number,z:number)=>page.evaluate(([area,x,y,z])=>{
  const m=(window as any).__game.missionForProfiling();m.runtime.game.currentArea=area;m.adapterRef.setPedAreaVisible(1,area);
  if(x!==undefined)m.adapterRef.setPedCoordinates(1,x,y,z);},[area,x,y,z] as [number,number,number,number]);
 // A cutscene's area with no teleport: the street stays.
 await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.currentArea=1;});
 await page.waitForTimeout(3000);
 expect((await state(page)).lighting.area).toBe(0);
 expect((await state(page)).player.grounded).toBe(true);
 // Into CJ's house (area 3), by its CARLS exit.
 await script(3,2496.05,-1692.93,1014.75);
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:120000}).toBe(3);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:30000}).toBe(true).catch(async error=>{const data=await page.evaluate(()=>{const g=(window as any).__game,m=g.missionForProfiling();return{scene:g.sceneForProfiling(),player:g.state().player,ground:m.runtime.world.groundZFor3DCoord(2496.05,-1692.93,1100),body:g.sim.playerBody.translation()};});writeFileSync('artifacts/script-area-transfer-failure.json',JSON.stringify({data,errors},null,2));throw error;});
 const inside=(await state(page)).player.position;const insideScene=await page.evaluate(()=>(window as any).__game.sceneForProfiling());
 expect(Math.hypot(inside.x-2496.05,inside.z-1692.93)).toBeLessThan(1.5);
 expect(inside.y).toBeGreaterThan(1012);expect(inside.y).toBeLessThan(1016);
 expect((await state(page)).following).toBeNull();
 // Out to the pizza place's car park, as INTRO2 does (SET_AREA_VISIBLE 0, SET_CHAR_AREA_VISIBLE $3 0, then the point).
 await script(0,2102.21,-1806.65,12.4);
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:120000}).toBe(0).catch(async error=>{const data=await page.evaluate(()=>{const g=(window as any).__game,m=g.missionForProfiling();return{scene:g.sceneForProfiling(),player:g.state().player,following:g.state().following,paused:g.state().paused,ground:m.runtime.world.groundZFor3DCoord(2102.21,-1806.65,1000)};});writeFileSync('artifacts/script-area-return-failure.json',JSON.stringify({data,errors},null,2));throw error;});
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:30000}).toBe(true);
 const out=(await state(page)).player.position;writeFileSync('artifacts/script-area-transfer.json',JSON.stringify({inside,insideScene,out,scene:await page.evaluate(()=>(window as any).__game.sceneForProfiling()),errors},null,2));
 expect(Math.hypot(out.x-2102.21,out.z-1806.65)).toBeLessThan(1.5);
 expect(out.y).toBeGreaterThan(11);expect(out.y).toBeLessThan(15);
 expect((await state(page)).following?.enabled).toBe(true);
 expect((await state(page)).entryExits.stack).toEqual([]);
 await page.waitForTimeout(1500);
 await page.screenshot({path:'artifacts/script-area-transfer.png'});
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().snapshot().gaveUp)).toEqual([]);
 expect(errors).toEqual([]);await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,true));
});
