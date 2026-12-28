import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('an attached ped keeps a held animation through a change of offset and leaves on elegant removal',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state().player.grounded);
 await endStoryMission(page);
 const handles=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const car=m.vehicles.create(478,{x:p.x+8,y:-p.z,z:p.y},0);
  const ped=m.peds.create(4,'MALE01',{x:p.x+4,y:-p.z,z:p.y});
  return {car,ped};
 });
 await page.waitForFunction(({car,ped})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.vehicles.entity(car)&&!!m.peds.entity(ped);
 },handles);
 const passenger=await page.evaluate(({car,ped})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.givePedScriptedTask(ped,{kind:'playAnim',animationName:'KO_SHOT_FRONT',animationFile:'PED',blendSpeed:2,
   loop:false,lockX:false,lockY:false,keepLastFrame:true,time:-1,interruptable:false},'TASK_PLAY_ANIM_NON_INTERRUPTABLE');
  w.attachPedToCar(ped,car,{x:0,y:-2,z:1},0,0,0);
  return m.peds.createInCar(4,'MALE01',car,0);
 },handles);
 const pose=()=>page.evaluate(ped=>{
  const rider=(window as any).__game.missionForProfiling().peds.entity(ped);
  if(rider?.clip?.animation)return {y:rider.offset.y,name:rider.clip.name,started:rider.clip.started};
 },handles.ped);
 await expect.poll(pose,{timeout:15000}).toMatchObject({y:-2,name:'ko_shot_front'});
 const first=await pose();
 await page.evaluate(({car,ped})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.detachPedFromCar(ped);
  w.attachPedToCar(ped,car,{x:0,y:-2.5,z:1},0,0,0);
 },handles);
 await expect.poll(pose).toEqual({...first,y:-2.5});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),passenger);
 // DOC2 toggles 0332 on the pickup bed. A true passenger retains the
 // flag too, but must not replenish the marks once the patient stops.
 const bleeding=(ped:number,value:boolean)=>page.evaluate(({ped,value})=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.world.setPedSimpleFlag(ped,'bleeding',value);
  return m.peds.entity(ped).bleeding;
 },{ped,value});
 const trail=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.render(),marks=r.scene.getObjectByName('Native blood pools');
  return {time:g.gameTimeMs(),visible:marks.visible,
   drawn:marks.visible&&marks.geometry.drawRange.count>0&&marks.material.uniforms.raster.value===r.lighting.sunTexture.extraTexture('bloodpool_64')};
 });
 expect(await bleeding(handles.ped,true)).toBe(true);
 await expect.poll(trail).toMatchObject({drawn:true});
 expect(await bleeding(handles.ped,false)).toBe(false);
 expect(await bleeding(passenger,true)).toBe(true);
 const stop=await trail();
 expect(stop.visible).toBe(true);
 await expect.poll(async()=>(await trail()).time-stop.time,{timeout:20000}).toBeGreaterThan(6100);
 expect((await trail()).visible).toBe(false);
 expect(await bleeding(passenger,false)).toBe(false);
 const removed=await page.evaluate(ids=>{
  const m=(window as any).__game.missionForProfiling();
  return ids.map(h=>{
   const body=m.peds.entity(h);
   m.runtime.world.removePedElegantly(h);
   return !m.peds.exists(h)&&!!body.gone;
  });
 },[handles.ped,passenger]);
 expect(removed).toEqual([true,true]);
});
