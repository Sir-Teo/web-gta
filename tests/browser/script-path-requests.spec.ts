import {highjackRequest,highjackReleases,runRoadScript} from './highjackRoads';
import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function roads(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),script=g.scriptCars().pathAreas();
  const maps=[script,g.traffic()?.paths?.areas,g.pedestrians()?.catalog?.areas,g.police()?.paths?.areas];
  const at=m.runtime.world.nthClosestVehicleNode(-1720,480,10,1);
  return {
   corridor:maps.map(map=>[17,25,33,41].filter(id=>map?.has(id))),
   local:script?.has(15),nearest:Math.hypot(at.x+1720,at.y-480),
   faults:g.state().subsystemFaults,
  };
 });
}

test('Highjack retains the requested road corridor away from CJ until either exit or mission interruption',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.scriptCars().pathAreas()?.has(15)&&g.pedestrians()?.catalog&&g.traffic()?.paths&&g.police()?.paths;
 });
 const empty=[[],[],[],[]],loaded=Array.from({length:4},()=>[17,25,33]);
 const before=await roads(page);
 expect(before.corridor).toEqual(empty);
 expect(before.nearest).toBeGreaterThan(1000);
 // Save a road closure while this part of the map is absent, then restore it while resident.
 const closure=async(off:boolean)=>page.evaluate(off=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.game.nodeSwitches.switchRoadsOffInArea(
   {xMin:-1775,xMax:-1660,yMin:420,yMax:540,zMin:-50,zMax:80},off,true,!off);
 },off);
 const closed=()=>page.evaluate(()=>{
  const g=(window as any).__game;
  return [g.scriptCars().pathAreas(),g.traffic().paths.areas,g.pedestrians().catalog.areas,g.police().paths.areas]
   .map(map=>map.get(33).nodes.filter((node:any)=>node.switchedOff&&!node.switchedOffOriginal).length);
 });
 for(const exit of [...highjackReleases,undefined]){
  if(exit===highjackReleases[1])await closure(true);
  await runRoadScript(page,highjackRequest);
  await expect.poll(async()=>(await roads(page)).corridor,{timeout:9000}).toEqual(loaded);
  // Force a real neighbourhood refresh with CJ still in Los Santos.
  const maps=await page.evaluate(async()=>{
   const g=(window as any).__game,{x,z}=g.sim.player.position;
   await Promise.all([g.traffic().paths,g.police().paths,g.pedestrians().catalog].map(paths=>paths.loadAround(x,z)));
   return g.missionForProfiling().snapshot().gaveUp;
  });
  expect(maps).toEqual([]);
  if(exit===highjackReleases[1]){
   const switched=await closed();
   expect(switched.every(n=>n>0)).toBe(true);
   await closure(false);
   const restored=await closed();
   expect(restored.every((n,i)=>n<switched[i])).toBe(true);
  }
  const active=await roads(page);
  expect(active).toMatchObject({corridor:loaded,local:true,faults:[]});
  expect(active.nearest).toBeLessThan(100);
  if(exit)await runRoadScript(page,exit);
  else await runRoadScript(page,[0x4e,0],true);
  await expect.poll(async()=>(await roads(page)).corridor,{timeout:6000}).toEqual(empty);
  expect(await roads(page)).toEqual(before);
 }
});
