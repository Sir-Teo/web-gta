import {expect,test} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('GET_CHAR_MODEL resolves resident roster indices through recruitment, boarding and mission adoption',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const start=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const crowd=g.pedestrians(),entry=g.carEntry(),p=g.sim.player.position,stats=m.runtime.game.stats;
  const car=await g.fleet().spawnScriptCar(492,{x:p.x-3,y:p.y+.5,z:p.z-2.5},0);
  await entry.clips.load(car.animGroup);
  stats.set(64,400);stats.set(68,400);stats.set(181,0);
  // Packaged parked drivers use numeric roster indices. Give them Families
  // affiliation so the normal recruitment and boarding paths accept them.
  const recruits=[0,1].map(index=>{
   const door=car.worldPoint(entry.seatDoorPoint(car,index));
   let ped:Pedestrian|undefined;
   crowd.spawnParkedDriver(index,{x:door.x,y:p.y,z:door.z},0,1,undefined,(actor:Pedestrian)=>{ped=actor;});
   if(!ped||ped.modelRef!==index)throw new Error('Expected a resident parked driver');
   if(crowd.groupControl('forward',{handle:ped.collider.handle,range:10})!=='joined')throw new Error('Recruitment failed');
   return ped;
  });
  const expected=recruits.map(ped=>crowd.modelIdOf(ped) as number);
  const front=w.groupMember(group,0),walking=w.pedModelId(front);
  if(m.peds.handleOf(recruits[1])!==undefined)throw new Error('Rear passenger already referenced');
  entry.warpIn(car);entry.stepPassengers(1/60);
  return {ids:recruits.map(ped=>ped.id),expected,front:front as number,walking:walking as number};
 });
 expect(start.expected.every((id,i)=>Number.isInteger(id)&&id>0&&id!==i)).toBe(true);
 await page.waitForFunction(()=>(window as any).__game.carEntry().recruitedPassengers().length===2,undefined,{timeout:10000});
 const inspect=()=>page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const handles=[0,1].map(i=>w.groupMember(group,i) as number);
  return {handles,models:handles.map(h=>w.pedModelId(h) as number)};
 });
 const riding=await inspect();
 expect(riding.handles[0]).toBe(start.front);
 expect(riding.handles[1]).toBeGreaterThan(1);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(({handles,ids})=>{
  const m=(window as any).__game.missionForProfiling();
  return handles.every((h,i)=>m.peds.entity(h)?.id===ids[i]);
 },{handles:riding.handles,ids:start.ids},{timeout:15000});
 const restored=await inspect();
 expect(restored.handles).toEqual(riding.handles);
 const adopted=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.removePedFromGroup(h);
  const p=w.pedPosition(h);
  const handle=w.randomPedInSphere(p.x,p.y,p.z,1,true,true,true);
  return {handle,model:w.pedModelId(handle),mission:m.peds.isMissionRider(handle),borrowed:m.referencedStreetPeds.has(handle)};
 },start.front);
 expect({walking:start.walking,riding:riding.models,restored:restored.models,adopted}).toEqual({
  walking:start.expected[0],riding:start.expected,restored:start.expected,
  adopted:{handle:start.front,model:start.expected[0],mission:true,borrowed:false},
 });
 expect(errors).toEqual([]);
});
