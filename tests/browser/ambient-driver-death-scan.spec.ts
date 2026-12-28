import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

test('only CJ still scans an ambient driver once the two-second death task finishes in the seat',async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,400);
 const observer=await page.evaluate(()=>{
  const g=(window as any).__game,z=g.groundAt(2499,1680,30);
  if(z===null)throw Error('Missing observer ground');
  return g.missionForProfiling().peds.create(4,18,{x:2499,y:-1680,z});
 });
 await page.waitForFunction(h=>{
  const ped=(window as any).__game.missionForProfiling().peds.entity(h);
  return ped?.pedScanner&&!ped.collisionWait;
 },observer);
 const result=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),traffic=g.traffic(),crowd=g.pedestrians();
  const car=g.scanVehicle,ref=g.scanDriver,driver=ref.body.trafficDriver;
  m.runtime.world.freezePedPosition(h,true);
  const npc=m.peds.entity(h).pedScanner,cj=crowd.playerPedScanner;
  const sample=()=>({npc:npc.references.includes(ref),cj:cj.references.includes(ref)});
  const refresh=()=>{
   // A full scanner period, independent of the observer's initial tick.
   for(let i=0;i<17;i++)crowd.stepPedScanners(g.fleet().cars);
   return sample();
  };
  const before=refresh(),shot=traffic.driverShot(car,1000,false,'remote',22);
  // Advance traffic and scanners synchronously to see both sides of the deadline.
  const start=traffic.simulationMs;
  for(let i=0;i<119;i++)traffic.beforeStep(1/60);
  traffic.beforeStep((start+1999-traffic.simulationMs)/1000);
  const dying={...refresh(),health:driver.health,active:!!driver.dying};
  // A stopped car permits a door exit. Keep this one moving at the deadline.
  m.world.setScriptVehicleFrozen(car,false);
  car.car.body.setLinvel({x:0,y:0,z:-2},true);
  traffic.beforeStep(.002);
  const cached=sample();
  const dead={...refresh(),inSeat:!!driver.deadInSeat&&!car.driverOut,unqueried:m.peds.handleOf(ref.body)===undefined};
  return {before,shot,dying,cached,dead};
 },observer);
 console.log(JSON.stringify(result));
 expect(result.before).toEqual({npc:true,cj:true});
 expect(result.shot).toBe('killed');
 expect(result.dying).toEqual({npc:true,cj:true,health:0,active:true});
 expect(result.cached).toEqual({npc:true,cj:true});
 expect(result.dead).toEqual({npc:false,cj:true,inSeat:true,unqueried:true});
});
