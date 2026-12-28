import {expect,test} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a street recruit keeps one scanner reference in the passenger seat and back on foot',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 // Retain the reference in the page so each comparison is by object identity.
 const scene=await page.evaluateHandle(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,stats=m.runtime.game.stats;
  const entry=g.carEntry(),crowd=g.pedestrians(),p=g.sim.player.position;
  const car=await g.fleet().spawnScriptCar(492,{x:p.x-3,y:p.y+.5,z:p.z-2.5},0);
  await entry.clips.load(car.animGroup);
  const door=car.worldPoint(entry.seatDoorPoint(car,0));
  const recruit=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
   if(!crowd.spawnParkedDriver('FAM1',{x:door.x,y:p.y,z:door.z},0,1,undefined,resolve))
    reject(new Error('Could not place the recruit at the front door'));
  });
  if(!recruit)throw new Error('FAM1 failed to load');
  stats.set(64,400);stats.set(68,400);stats.set(181,0);
  if(crowd.groupControl('forward',{handle:recruit.collider.handle,range:10})!=='joined')throw new Error('Recruitment failed');
  const handle=w.groupMember(w.getPlayerGroup(),0);
  if(m.peds.entity(handle)!==recruit||recruit.mission)throw new Error('Expected a street recruit');
  const refOf=(body:object)=>m.world.scriptPedCarried(body)?.driveScan;
  const ref=refOf(recruit);
  if(!ref||ref.body!==recruit)throw new Error('Recruit missing from world scans before boarding');
  w.freezePedPosition(handle,true);
  const observer=m.peds.create(4,'MALE01',{x:p.x+4,y:-p.z,z:p.y});
  const entries=()=>{const ped=m.peds.entity(observer);return ped&&refOf(ped)?.scan?.pedEntries;};
  let previous:readonly unknown[]|undefined;
  let previousBody:object=recruit;
  const inspect=()=>{
   const body=m.peds.entity(handle),released=!refOf(previousBody),slots=entries();
   previousBody=body;
   return {sameHandle:w.groupMember(w.getPlayerGroup(),0)===handle,sameRef:refOf(body)===ref,
    liveBody:ref.body===body,released,seen:slots.includes(ref),copies:slots.filter((v:any)=>v?.body===body).length,
    riding:!!body.rider,passengers:entry.recruitedPassengers().length};
  };
  return {
   seen:()=>entries()?.includes(ref),
   board:()=>{
    w.freezePedPosition(handle,false);
    entry.warpIn(car);
    entry.stepPassengers(1/60);
   },
   seated:()=>!!m.peds.entity(handle)?.rider,
   restored:()=>!entry.active&&m.peds.entity(handle)?.id===recruit.id&&m.peds.entity(handle)!==recruit,
   remember:()=>{previous=entries();},
   refreshed:()=>!!entries()&&entries()!==previous,
   inspect,
  };
 });
 await page.waitForFunction(s=>s.seen(),scene,{timeout:15000});
 // Wait for a fresh scan after each transition. An old cached sighting
 // alone would not prove that the new body belongs to a world sector.
 const inspect=async()=>{
  await scene.evaluate(s=>s.remember());
  await page.waitForFunction(s=>s.refreshed(),scene,{timeout:15000});
  return scene.evaluate(s=>s.inspect());
 };
 await scene.evaluate(s=>s.board());
 await page.waitForFunction(s=>s.seated(),scene,{timeout:15000});
 const seated=await inspect();
 await page.keyboard.press('KeyF');
 await page.waitForFunction(s=>s.restored(),scene,{timeout:15000});
 const restored=await inspect();
 await scene.dispose();
 await info.attach('recruit-scan-transfer',{body:JSON.stringify({seated,restored}),contentType:'application/json'});
 const same={sameHandle:true,sameRef:true,liveBody:true,released:true,seen:true,copies:1};
 expect(seated).toEqual({...same,riding:true,passengers:1});
 expect(restored).toEqual({...same,riding:false,passengers:0});
 expect(errors).toEqual([]);
});
