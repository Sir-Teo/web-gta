import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a stable overturned car releases its driver and passenger, respecting the script flag and group follower',async({page},info)=>{
 test.setTimeout(140000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  // Use the open road in the roof damage tests so both doors and the camera are clear.
  g.placePlayer(2485,12.6,1672);
  const point={x:2491,y:-1680,z:13.3},car=m.vehicles.create(492,point,0);
  const seated=(seat:number|'driver')=>m.peds.createInCar(4,'MALE01',car,seat);
  return {car,driver:seated('driver'),passenger:seated(0),follower:seated(1),kept:m.peds.create(4,'MALE01',{...point,x:point.x+3})};
 });
 await page.waitForFunction(({car,driver,passenger,follower,kept})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.vehicles.entity(car)&&[driver,passenger,follower,kept].every(p=>!!m.peds.entity(p));
 },h,{timeout:35000});
 await page.evaluate(({car,driver,follower,kept})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.freezeVehiclePosition(car,true);
  w.setUpsideDownVehicleNotDamaged(car,true);
  w.setPedFlag(kept,'getOutUpsideDownCar',false);
  w.warpPedIntoCarAsPassenger(kept,car,2);
  const group=w.createGroup();w.setGroupLeader(group,driver);w.setGroupMember(group,follower);
 },h);
 await page.waitForFunction(({kept})=>(window as any).__game.missionForProfiling().peds.entity(kept)?.rider,h);
 const start=await page.evaluate(({car,kept})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),body=m.vehicles.entity(car).car.body;
  const p=m.vehicles.positionOf(car);
  m.runtime.game.camera.setCamPositionForFixedMode({x:p.x-4,y:p.y-5,z:p.z+2.5},{x:0,y:0,z:0});
  m.runtime.world.pointCameraAtVehicle(car,15,2);
  const q={x:0,y:0,z:1,w:0};
  body.setRotation(q,true);body.setNextKinematicRotation(q);
  return {at:g.gameTimeMs(),flag:m.peds.entity(kept).getOutUpsideDownCar};
 },h);
 expect(start.flag).toBe(false);
 const state=()=>page.evaluate(({car,driver,passenger,follower,kept})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(car);
  const riding=(p:number)=>m.peds.rideOf(p)?.vehicle===car;
  return {now:g.gameTimeMs(),inverted:c.upsideDownForCheck(),driver:riding(driver),passenger:riding(passenger),
   follower:riding(follower),kept:riding(kept),health:[driver,passenger,follower,kept].map(p=>m.peds.healthOf(p)),
   exits:g.carEntry().npcPoses().filter(({pose}:any)=>pose.car===c&&pose.insideVehicle).map(({pose}:any)=>[pose.seat,pose.clip,!!pose.crawl]).sort()};
 },h);
 await expect.poll(state,{timeout:12000,intervals:[50]}).toMatchObject({inverted:true,driver:true,passenger:true,
  exits:[[0,'car_crawloutrhs',true],[1,'car_crawloutrhs',true]]});
 expect((await state()).now-start.at).toBeGreaterThan(2000);
 // Mid-crawl the characters' heads must be above the pavement, including
 // when the rendered car's up axis points down into the road.
 await page.waitForFunction(({car})=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(car);
  const moving=g.carEntry().npcPoses().filter(({pose}:any)=>pose.car===c&&pose.crawl&&pose.insideVehicle);
  return moving.length===2&&moving.every(({pose,clip}:any)=>{
   const view=g.occupants().views.get('leaving:'+c.car.body.handle+':'+pose.seat)?.view;
   return pose.seconds>clip.clip.duration*.55&&view?.root.visible&&view.headPosition()?.y>pose.crawl.position.y+.1;
  });
 },h,{timeout:5000});
 await page.screenshot({path:info.outputPath('crawl.png')});
 await expect.poll(state,{timeout:10000}).toMatchObject({driver:false,passenger:false,kept:true,follower:true,health:[100,100,100,100]});
 await page.screenshot({path:info.outputPath('out.png')});
 await page.evaluate(({kept})=>(window as any).__game.missionForProfiling().runtime.world.setPedFlag(kept,'getOutUpsideDownCar',true),h);
 await expect.poll(state,{timeout:10000}).toMatchObject({kept:false,follower:true,health:[100,100,100,100]});
 expect(errors).toEqual([]);
});
