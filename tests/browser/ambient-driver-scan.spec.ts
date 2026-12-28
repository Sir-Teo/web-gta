import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

for(const [model,name] of [[400,'car driver'],[461,'motorcyclist']] as const)
test(`CJ scans an ambient ${name} before GET_DRIVER_OF_CAR and retains a single identity`,async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,model);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=g.scanVehicle,ref=g.scanDriver;
  const view=g.pedestrians().playerPedScanner,slots=view.references,index=slots.indexOf(ref);
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.handleFor(v,v.modelId),driver=w.vehicleDriver(vehicle),seat=m.peds.entity(driver);
  const match=(entry:any)=>entry?.body?.car===v&&entry.body.seat==='driver';
  const queried={driver,again:w.vehicleDriver(vehicle),same:seat===ref.body&&m.world.scriptPedCarried(seat)?.driveScan===ref,
   inPlace:view.references===slots&&index>=0&&slots[index]===ref,count:slots.filter(match).length};
  while(view.references===slots)await frame();
  const held=view.references,at=held.indexOf(ref);
  const refreshed={same:at>=0,count:held.filter(match).length};
  if(model===461)g.fleet().removeVehicle(v);
  else g.traffic().removeScriptDriver(v);
  const start=g.gameFrame();
  while(g.gameFrame()===start)await frame();
  const removed={hole:at>=0&&held[at]===undefined,gone:!view.references.includes(ref),handle:!m.peds.exists(driver)};
  const old=view.references;
  while(view.references===old)await frame();
  return {queried,refreshed,removed,remaining:view.references.filter(match).length};
 },model);
 console.log(model,JSON.stringify(result));
 expect(result.queried.driver).toBeGreaterThan(1);
 expect(result.queried).toMatchObject({again:result.queried.driver,same:true,inPlace:true,count:1});
 expect(result.refreshed).toEqual({same:true,count:1});
 expect(result.removed).toEqual({hole:true,gone:true,handle:true});
 expect(result.remaining).toBe(0);
});

test('an unqueried traffic driver keeps the scanned identity on leaving a parked car',async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,400);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),crowd=g.pedestrians(),view=crowd.playerPedScanner;
  const vehicle=g.scanVehicle,ref=g.scanDriver,seat=ref.body;
  g.traffic().onParked(vehicle);
  const start=g.gameTimeMs();
  while(ref.body===seat&&g.gameTimeMs()-start<6000)await new Promise(requestAnimationFrame);
  const walker=ref.body,old=view.references;
  while(view.references===old)await new Promise(requestAnimationFrame);
  const index=view.references.indexOf(ref);
  return {exited:vehicle.driverOut&&walker!==seat&&crowd.hasPed(walker),same:m.world.scriptPedCarried(walker)?.driveScan===ref,
   unqueried:m.peds.handleOf(walker)===undefined,projected:index>=0&&view.entities[index]===walker,
   count:view.references.filter((r:any)=>r?.body===walker||r?.body===seat).length};
 });
 console.log(JSON.stringify(result));
 expect(result).toEqual({exited:true,same:true,unqueried:true,projected:true,count:1});
});
