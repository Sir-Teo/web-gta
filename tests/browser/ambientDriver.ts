import {expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

export async function stageTraffic(page:Page,model:400|461){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.traffic()?.paths&&!g.traffic().busy&&g.fleet()?.catalog&&g.pedestrians()?.catalog&&g.sim.player.grounded;
 });
 await page.evaluate(model=>{
  const g=(window as any).__game,fleet=g.fleet();
  // Keep the live traffic generator, geometry checks, driver model and seat allocation.
  // Select one vehicle model so the motorcycle case does not depend on a zone draw.
  // These scanner cases isolate a lone driver. Multi-occupant traffic uses stagePassengers.
  g.traffic().passengerRandom=()=>.75;
  fleet.trafficPick=()=>({modelId:model});
  fleet.patrolCarDue=()=>false;
  for(const car of fleet.cars)if(car.trafficOrigin&&!car.occupied)fleet.removeTrafficCar(car);
  const y=g.groundAt(2495,1680,30);
  if(y===null)throw Error('Missing Grove Street ground');
  g.placePlayer(2495,y+.025,1680);
 },model);
 await page.waitForFunction(model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),traffic=g.traffic(),fleet=g.fleet();
  const vehicle=[...(model===461?fleet.bikes:fleet.cars)].find(v=>v.modelId===model&&!v.missionCar&&!v.occupied&&v.autopilot&&
   (model===461?v.ambientRider:!v.driverOut&&traffic.driverOf(v)));
  if(!vehicle){traffic.nextCheck=0;return false;}
  const y=g.groundAt(2503,1680,30);
  if(y===null)return false;
  // Place the existing ambient vehicle in CJ's scan without allocating any SCM handles.
  const body=vehicle.car.body;
  body.setTranslation({x:2503,y:y+.7,z:1680},true);
  body.setRotation({x:0,y:0,z:0,w:1},true);
  body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);
  m.world.setScriptVehicleFrozen(vehicle,true);
  g.scanVehicle=vehicle;
  return true;
 },model,{timeout:35000});
 const before=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=g.scanVehicle,view=g.pedestrians().playerPedScanner;
  // Wait through sector insertion and one complete scanner cycle.
  const start=g.gameFrame();
  while(g.gameFrame()-start<19)await new Promise(requestAnimationFrame);
  const seats=view.references.filter((r:any)=>r?.body?.car===v&&r.body.seat==='driver');
  const ref=seats[0],index=view.references.indexOf(ref),q=v.car.body.translation(),p=g.sim.player.position;
  g.scanDriver=ref;
  return {distance:Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z),active:!!v.autopilot&&!v.disposed,
   count:seats.length,hidden:index>=0&&view.entities[index]===undefined,unqueried:!!ref&&m.peds.handleOf(ref.body)===undefined};
 });
 console.log(model,JSON.stringify(before));
 expect(before.distance).toBeLessThan(10);
 expect(before).toMatchObject({active:true,count:1,hidden:true,unqueried:true});
}

export async function stagePillion(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.traffic()?.paths&&!g.traffic().busy&&g.fleet()?.catalog&&g.pedestrians()?.catalog&&g.sim.player.grounded;
 });
 await page.evaluate(()=>{
  const g=(window as any).__game,fleet=g.fleet(),traffic=g.traffic(),crowd=g.pedestrians();
  // Fix the vehicle, successful pillion draw and a distinct pair of resident
  // civilians. WorldTraffic still finds a road and publishes the motorcycle.
  fleet.trafficPick=()=>({modelId:461});
  fleet.patrolCarDue=()=>false;
  traffic.passengerRandom=()=>.01;
  crowd.rosterDriver=(_:string,inside?:Set<string>)=>crowd.catalog.modelNames.find((n:string)=>!inside?.has(n.toLowerCase()));
  for(const bike of fleet.bikes)if(bike.ambientRider&&!bike.occupied)fleet.removeVehicle(bike);
  for(const car of fleet.cars)if(car.trafficOrigin&&!car.occupied)fleet.removeTrafficCar(car);
  const y=g.groundAt(2495,1680,30);
  if(y==null)throw Error('Missing Grove Street ground');
  g.placePlayer(2495,y+.025,1680);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  const bike=[...g.fleet().bikes].find(b=>b.modelId===461&&b.ambientRider&&b.autopilot&&!b.occupied);
  if(!bike){g.traffic().nextCheck=0;return false;}
  const y=g.groundAt(2503,1680,30);
  if(y==null)return false;
  bike.body.setTranslation({x:2503,y:y+.7,z:1680},true);
  bike.body.setRotation({x:0,y:0,z:0,w:1},true);
  bike.body.setLinvel({x:0,y:0,z:0},true);
  bike.body.setAngvel({x:0,y:0,z:0},true);
  g.missionForProfiling().world.setScriptVehicleFrozen(bike,true);
  g.testBike=bike;
  return true;
 },undefined,{timeout:35000});
 const seats=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,bike=g.testBike,view=g.pedestrians().playerPedScanner;
  const start=g.gameFrame();
  while(g.gameFrame()-start<19)await new Promise(requestAnimationFrame);
  const refs=view.references.filter((ref:any)=>ref?.body?.car===bike);
  g.pillionRef=refs.find((r:any)=>r.body.ambientPassenger&&r.body.seat===0);
  g.driverRef=refs.find((r:any)=>r.body.seat==='driver');
  const h=g.testVehicle=m.vehicles.handleFor(bike,bike.modelId);
  return {capacity:w.vehicleMaximumPassengers(h),count:w.vehiclePassengerCount(h),free:w.vehiclePassengerSeatIsFree(h,0),
   distinct:!!g.pillionRef&&!!g.driverRef&&g.driverRef.body.model!==g.pillionRef.body.model,
   passive:refs.every((r:any)=>m.peds.handleOf(r.body)===undefined&&view.entities[view.references.indexOf(r)]===undefined),crew:refs.length};
 });
 console.log('Scanned',JSON.stringify(seats));
 expect(seats).toEqual({capacity:1,count:1,free:false,distinct:true,passive:true,crew:2});
}
