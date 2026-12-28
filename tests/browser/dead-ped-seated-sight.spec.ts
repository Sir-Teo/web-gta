import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('CJ and a passenger use the tilted seat frame to see a cached dying pedestrian',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // Keep both sight lines clear of the road and traffic.
  const x=2490,y=-1680,z=22,car=m.vehicles.create(400,{x,y,z},0);
  await m.vehicles.whenSettled(car);
  w.freezeVehiclePosition(car,true);
  w.warpPedIntoCar(1,car);
  const passenger=m.peds.createInCar(4,'MALE01',car,0);
  const target=m.peds.create(4,'MALE01',{x:x+6,y:y-1,z});
  return {car,passenger,target,x,y,z};
 });
 await page.waitForFunction(({target,passenger})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),ped=m.peds.entity(target);
  const rider=m.peds.entity(passenger);
  return ped&&!ped.collisionWait&&rider?.rider&&g.pedestrians().playerPedScanner.entities.includes(ped)
   &&m.world.scriptPedCarried(rider).driveScan?.scan?.pedEntries.some((ref:any)=>ref?.body===ped);
 },ids);
 const result=await page.evaluate(({car,target,passenger,x,y,z})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,observers=[1,passenger];
  w.freezePedPosition(target,true);
  w.setVehicleQuaternion(car,Math.sin(.2),0,0,Math.cos(.2));
  const seats=observers.map(h=>w.pedMatrix(h));
  const sight=()=>observers.map(h=>w.pedCanSeeDeadPed(h));
  // The target is behind both seats horizontally. Only a full 3D
  // forward test sees the high point in front of the pitched car.
  w.setPedCoordinates(target,x+6,y-1,z+5);
  const living=sight();
  w.setPedHealth(target,0);
  const high=sight(),at=w.pedPosition(target);
  w.setPedCoordinates(target,x+6,y-1,z-3);
  const low=sight();
  // Move the same cached body to the far right. Its raised point is
  // just inside the passenger's 40 m sphere and outside the driver's.
  const right=seats[1].position;
  w.setPedCoordinates(target,x+40,right.y+1,right.z-1.75);
  const edge=sight(),end=w.pedPosition(target);
  return {seats,at,living,high,low,edge,end};
 },ids);
 const body=JSON.stringify(result);
 console.log(body);
 await info.attach('seated-sight.json',{body,contentType:'application/json'});
 for(const {position,forward} of result.seats){
  const horizontal=(result.at.x-position.x)*forward.x+(result.at.y-position.y)*forward.y;
  expect(horizontal).toBeLessThan(0);
  expect(horizontal+(result.at.z+.75-position.z)*forward.z).toBeGreaterThan(0);
 }
 expect(result.living).toEqual([false,false]);
 expect(result.high).toEqual([true,true]);
 expect(result.low).toEqual([false,false]);
 const ranges=result.seats.map(({position:p})=>Math.hypot(result.end.x-p.x,result.end.y-p.y,result.end.z+.75-p.z));
 expect(ranges[0]).toBeGreaterThan(40);
 expect(ranges[1]).toBeLessThan(40);
 expect(result.edge).toEqual([false,true]);
});
