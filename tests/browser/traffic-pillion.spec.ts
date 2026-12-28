import {expect,test} from '@playwright/test';
import {stagePillion} from './ambientDriver';

test('a traffic PCJ-600 has a distinct visible pillion with its own bullet hit and SCM identity',async({page})=>{
 test.setTimeout(90000);
 await stagePillion(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.occupants().hitSpheresOf(`script:${g.testBike.body.handle}:pillion`)?.length;
 },undefined,{timeout:10000});
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,bike=g.testBike,h=g.testVehicle;
  const ref=g.pillionRef,p=ref.body,driver=g.driverRef.body,health=driver.health,view=g.occupants(),key=`script:${bike.body.handle}:pillion`;
  const head=view.headOf(key),root=view.positionOf(key),pose=view.views.get(key).view.snapshot();
  const hit=g.weapons().bikerHit({x:head.x+2,y:head.y,z:head.z},{x:-1,y:0,z:0},3);
  if(hit?.target.rider!==p)throw Error('The head ray did not hit the scanned pillion');
  const accepted=g.weapons().damageSeated(hit.target,10,22,false,3,'ped');
  const passive=m.peds.handleOf(p)===undefined;
  const handle=w.pedInPassengerSeat(h,0);
  return {rear:root.distanceTo(bike.worldPoint(bike.backSeat())),clip:pose.vehicleClip,visible:pose.visible,accepted,passive,
   same:handle>1&&m.peds.entity(handle)===p&&m.world.scriptPedCarried(p)?.driveScan===ref&&w.pedInPassengerSeat(h,0)===handle,
   hurt:p.health>0&&p.health<100,driverSafe:driver.health===health,weapon:w.pedLastWeaponDamage(handle),source:w.pedLastDamagedBy(handle)?.ped};
 });
 console.log('Hit',JSON.stringify(result));
 expect(result.rear).toBeLessThan(.01);
 expect(result).toMatchObject({clip:'bikes_passenger',visible:true,accepted:'hit',passive:true,same:true,hurt:true,driverSafe:true,weapon:22,source:1});
});

for(const queried of [false,true])test(`a thrown traffic pillion keeps the scanned pedestrian ${queried?'after a seat query':'without an SCM handle'}`,async({page})=>{
 test.setTimeout(90000);
 await stagePillion(page);
 const result=await page.evaluate(async queried=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,bike=g.testBike,h=g.testVehicle;
  const ref=g.pillionRef,p=ref.body,view=g.pedestrians().playerPedScanner;
  const target=g.weapons().seatedPeds(false,bike.body.handle).find((t:any)=>t.rider===p);
  if(g.weapons().damageSeated(target,10,22,false,3,'ped')!=='hit')throw Error('Missing hit on the passenger');
  const handle=queried?w.pedInPassengerSeat(h,0):undefined;
  if(queried&&(!(handle>1)||m.peds.entity(handle)!==p))throw Error('Passenger handle mismatch');
  const health=p.health;
  if(!bike.passengerKnockOffSpot())throw Error('No safe passenger ejection point');
  // Dispatch the passenger event directly so this does not depend on hitting
  // a wall or knocking off the driver on the same frame.
  bike.ejectRider(0,'ko_skid_back',{x:2,y:3,z:0});
  const start=g.gameTimeMs();
  while(ref.body===p&&g.gameTimeMs()-start<3000)await new Promise(requestAnimationFrame);
  const foot=ref.body,clip=foot.view?.reactionName,frame=g.gameFrame();
  while(g.gameFrame()-frame<19)await new Promise(requestAnimationFrame);
  const i=view.references.indexOf(ref);
  return {count:w.vehiclePassengerCount(h),free:w.vehiclePassengerSeatIsFree(h,0),driver:bike.ambientRider,
   out:foot!==p&&g.pedestrians().hasPed(foot),clip,
   scanner:i>=0&&view.entities[i]===foot&&m.world.scriptPedCarried(foot)?.driveScan===ref,
   handle:m.peds.handleOf(foot)===handle&&(!queried||m.peds.entity(handle)===foot&&!m.peds.rideOf(handle)),
   hurt:health<100&&foot.health===health,weapon:m.world.scriptPedLastWeaponDamage(foot),
   shooter:m.world.scriptPedLastDamagedBy(foot)?.player===true};
 },queried);
 console.log('Ejected',JSON.stringify(result));
 expect(result).toEqual({count:0,free:true,driver:true,out:true,clip:'ko_skid_back',scanner:true,
  handle:true,hurt:true,weapon:22,shooter:true});
});

test('when a traffic motorcyclist leaves, both scanned riders get off the bike',async({page})=>{
 test.setTimeout(90000);
 await stagePillion(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),bike=g.testBike,view=g.pedestrians().playerPedScanner;
  const refs=[g.driverRef,g.pillionRef],seated=refs.map(r=>r.body);
  if(!bike.exitFoot())throw Error('No clear ground next to the motorcycle');
  bike.releaseAmbientRider();
  const start=g.gameTimeMs();
  while(refs.some((ref,i)=>ref.body===seated[i])&&g.gameTimeMs()-start<6000)await new Promise(requestAnimationFrame);
  const frame=g.gameFrame();
  while(g.gameFrame()-frame<19)await new Promise(requestAnimationFrame);
  return {count:m.runtime.world.vehiclePassengerCount(g.testVehicle),distinct:refs[0].body!==refs[1].body,
   bothOnFoot:refs.every(ref=>g.pedestrians().hasPed(ref.body)&&ref.body.health>0&&ref.body.lastVehicle===bike&&
    m.peds.handleOf(ref.body)===undefined&&view.entities[view.references.indexOf(ref)]===ref.body)};
 });
 expect(result).toEqual({count:0,distinct:true,bothOnFoot:true});
});
