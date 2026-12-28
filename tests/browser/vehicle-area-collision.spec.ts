import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('recorded vehicles and trains only block a player capsule in their own area or the shared area',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 // INTRO, TWAR7, Boat School and DRUGS4 each use a different vehicle class.
 const recordings=[[596,706],[461,30],[472,752],[497,352]];
 await page.evaluate(records=>{
  const m=(window as any).__game.missionForProfiling();
  for(const [,file] of records)m.runtime.game.vehicleRecordings.requestRecordingFile(file);
 },recordings);
 await page.waitForFunction(records=>records.every(([,file])=>(window as any).__game.carRecordings().framesOf(file)?.length),recordings);
 const vehicles=await page.evaluate(records=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const handles=records.map(([model,file])=>{
   const [x,y,z]=g.carRecordings().framesOf(file)[0].position;
   return m.vehicles.create(model,{x,y,z},0);
  });
  return [...handles,m.runtime.world.createMissionTrain(10,2278.18,-1144.88,27.51,true)] as number[];
 },recordings);
 await page.waitForFunction(ids=>ids.every(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)),vehicles,{timeout:45000});
 const slots=await page.evaluate(({vehicles,recordings})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setTrainSpeed(vehicles.at(-1),10);
  w.setTrainCruiseSpeed(vehicles.at(-1),20);
  return recordings.map(([,file],i)=>g.startCarPlayback(vehicles[i],file,true) as number);
 },{vehicles,recordings});
 expect(slots.every(s=>s>=0)).toBe(true);
 const sample=async(area:number,visible=true,collision?:boolean)=>{
  const start=await page.evaluate(({vehicles,area,visible,collision})=>{
   const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
   for(const h of vehicles){
    w.setVehicleVisible(h,visible);
    w.setVehicleAreaVisible(h,area);
    if(collision!==undefined)w.setVehicleCollision(h,collision);
   }
   return g.gameTimeMs();
  },{vehicles,area,visible,collision});
  await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+250,start);
  return page.evaluate(vehicles=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   return vehicles.map(h=>{
    const v=m.vehicles.entity(h),body=v.car.body,at=body.translation();
    const hit=g.sim.world.castShape({x:at.x,y:at.y+8,z:at.z},{x:0,y:0,z:0,w:1},{x:0,y:-16,z:0},
     new g.RAPIER.Capsule(.6,.3),0,1,true,undefined,undefined,undefined,undefined,(c:any)=>c.parent()?.handle===body.handle);
    return {visible:v.car.root.visible,enabled:body.isEnabled(),blocks:!!hit,
     clock:m.runtime.game.vehicleRecordings.playbacks[v.recordingSlot]?.runningTime as number,
     rail:v.carriage?.position as number[],position:[at.x,-at.z,at.y] as number[]};
   });
  },vehicles);
 };
 const expected=(visible:boolean,enabled:boolean,blocks=enabled)=>vehicles.map(()=>({visible,enabled,blocks}));
 const before=await sample(0,false);
 expect.soft(before).toMatchObject(expected(false,true));
 const hidden=await sample(5);
 expect.soft(hidden).toMatchObject(expected(false,false));
 // Switching scenes leaves the script clocks running. The train's disabled
 // Rapier body must also follow the rails to avoid jumping on re-entry.
 for(let i=0;i<recordings.length;i++)expect(hidden[i].clock).toBeGreaterThan(before[i].clock);
 const engine=hidden.at(-1)!;
 expect(Math.hypot(...engine.position.map((v,i)=>v-before.at(-1)!.position[i]))).toBeGreaterThan(.25);
 expect(Math.hypot(...engine.position.map((v,i)=>v-engine.rail[i]))).toBeLessThan(.01);
 expect.soft(await sample(13)).toMatchObject(expected(true,true));
 await sample(5,true,false);
 expect(await sample(0)).toMatchObject(expected(true,true,false));
 expect(await sample(0,true,true)).toMatchObject(expected(true,true));
});
