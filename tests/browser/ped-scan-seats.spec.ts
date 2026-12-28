import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a seated passenger reserves a walker scan slot and reappears in that slot on exit',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),x=2490,y=-1680,z=g.groundAt(x,-y,30);
  if(z===null)throw new Error('Missing Grove Street ground');
  const car=m.vehicles.create(400,{x,y,z},0);
  await m.vehicles.whenSettled(car);
  m.runtime.world.freezeVehiclePosition(car,true);
  const rider=m.peds.createInCar(4,'MALE01',car,0);
  const observer=m.peds.create(4,'MALE01',{x:x+4,y,z});
  const walker=m.peds.create(4,'MALE01',{x:x+12,y,z});
  return {car,rider,observer,walker,x,y,z};
 });
 await page.waitForFunction(({observer,walker,rider})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(observer);
  return p?.pedScanner&&m.world.scriptPedCarried(p).driveScan?.scan&&m.peds.entity(rider)?.rider&&
   [observer,walker].every(id=>m.peds.entity(id)&&!m.peds.entity(id).collisionWait);
 },ids);
 const result=await page.evaluate(async({observer,walker,rider,x,y,z})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(observer);
  const frame=()=>new Promise(requestAnimationFrame);
  w.freezePedPosition(observer,true);
  w.freezePedPosition(walker,true);
  const scan=m.world.scriptPedCarried(p).driveScan.scan;
  const read=()=>({
   walkers:p.pedScanner.entities.slice(0,2).map((v:any)=>v==='player'?1:v?m.peds.handleOf(v):null),
   all:scan.pedEntries.slice(0,2).map((v:any)=>v==='player'?1:v?m.peds.handleOf(v.body):null),
  });
  const refresh=async()=>{
   const old=scan.pedEntries;
   while(scan.pedEntries===old)await frame();
  };
  await refresh();
  const seated=read(),hidden=p.pedScanner.entities[0]===undefined,vehicle=w.pedVehicle(rider),slots=scan.pedEntries,ref=slots[0];
  // Move beyond the other walker. The held references should update their
  // bodies immediately, with distance order changing only on the next scan.
  w.warpPedFromCarToCoord(rider,x+15,y,z);
  while(!m.peds.entity(rider)||m.peds.entity(rider).rider)await frame();
  w.freezePedPosition(rider,true);
  const exited=read(),sameSlot=scan.pedEntries===slots&&slots[0]===ref&&ref?.body===m.peds.entity(rider);
  await refresh();
  return {seated,hidden,vehicle,exited,sameSlot,refreshed:read()};
 },ids);
 await info.attach('ped-scan-seats',{body:JSON.stringify(result),contentType:'application/json'});
 const {rider,walker,car}=ids;
 expect(result.vehicle).toBe(car);
 expect(result.seated).toEqual({walkers:[null,walker],all:[rider,walker]});
 expect(result.hidden).toBe(true);
 expect(result.sameSlot).toBe(true);
 expect(result.exited).toEqual({walkers:[rider,walker],all:[rider,walker]});
 expect(result.refreshed).toEqual({walkers:[walker,rider],all:[walker,rider]});
});

for(const startsInCar of [false,true])test(`${startsInCar?'an observer created in a car':'a walking observer'} keeps the sighting made while riding until the next scan after exit`,async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(async startsInCar=>{
  const m=(window as any).__game.missionForProfiling();
  const car=m.vehicles.create(400,{x:2517,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(car);
  m.runtime.world.freezeVehiclePosition(car,true);
  const walker=(x:number)=>m.peds.create(4,'MALE01',{x,y:-1680,z:-100}) as number;
  const observer=startsInCar?m.peds.createInCar(4,'MALE01',car,0):walker(2467);
  return {car,observer,first:walker(2471),second:walker(2522),startsInCar};
 },startsInCar);
 await page.waitForFunction(({observer,first,second,startsInCar})=>{
  const m=(window as any).__game.missionForProfiling();
  return (startsInCar?m.peds.entity(observer)?.rider:m.peds.entity(observer)?.pedScanner)&&
   [first,second].every(id=>m.peds.entity(id)?.pedScanner&&!m.peds.entity(id).collisionWait)&&
   !!m.world.scriptPedCarried(m.peds.entity(observer)).driveScan?.scan;
 },ids);
 const result=await page.evaluate(async({car,observer,first,second,startsInCar})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise(requestAnimationFrame);
  for(const id of [first,second])w.freezePedPosition(id,true);
  const p=m.peds.entity(observer),view=p.pedScanner,scan=m.world.scriptPedCarried(p).driveScan.scan;
  const references=(bodies:any[])=>[first,second].filter(id=>bodies.includes(m.peds.entity(id)));
  const driving=()=>references(scan.pedEntries.map((v:any)=>v?.body));
  const refresh=async()=>{
   const slots=scan.pedEntries;
   while(scan.pedEntries===slots)await frame();
  };
  let initial:number[]|undefined;
  if(!startsInCar){
   w.freezePedPosition(observer,true);
   await refresh();
   initial=references(view.entities);
   w.warpPedIntoCarAsPassenger(observer,car,0);
   while(!m.peds.entity(observer)?.rider)await frame();
  }
  // A complete scan period in the new neighborhood, independent of the boarding tick.
  await refresh();
  await refresh();
  const seated=driving(),held=scan.pedEntries;
  // A new scan on exit would see neither walker. The old pre-ride list sees only first.
  w.setPedCoordinates(second,2475,-1680,-100);
  w.warpPedFromCarToCoord(observer,2520,-1680,-100);
  while(!m.peds.entity(observer)?.pedScanner)await frame();
  const exited=m.peds.entity(observer),after=references(exited.pedScanner.entities);
  const beforeRefresh=scan.pedEntries===held,live=driving(),original=view&&references(view.entities);
  const separation=Math.abs(w.pedPosition(observer).x-w.pedPosition(second).x);
  await refresh();
  return {initial,seated,after,beforeRefresh,live,original,separation,refreshed:references(exited.pedScanner.entities)};
 },ids);
 await info.attach('ped-scan-observer',{body:JSON.stringify(result),contentType:'application/json'});
 if(!startsInCar)expect(result.initial).toEqual([ids.first]);
 expect(result.seated).toEqual([ids.second]);
 expect(result.separation).toBeGreaterThan(30);
 expect(result.beforeRefresh).toBe(true);
 expect(result.live).toEqual([ids.second]);
 expect(result.after).toEqual([ids.second]);
 if(!startsInCar)expect(result.original).toEqual([ids.second]);
 expect(result.refreshed).toEqual([]);
});
