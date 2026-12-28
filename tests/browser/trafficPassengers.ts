import {expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

export async function publishPassengers(page:Page,count:number,{modelId=400,repeatModel=false,duplicateFirst=false,gang}:{
 modelId?:number;repeatModel?:boolean;duplicateFirst?:boolean;gang?:{index:number;model:string};
}={}){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.traffic()?.paths&&!g.traffic().busy&&g.fleet()?.catalog&&g.pedestrians()?.catalog&&g.sim.player.grounded;
 });
 await page.evaluate(async({count,repeatModel,duplicateFirst,modelId,gang})=>{
  const g=(window as any).__game,fleet=g.fleet(),traffic=g.traffic(),crowd=g.pedestrians();
  // Keep WorldTraffic's own road search, publication and seat generation.
  // A single success comes on the last draw, so it attempts seat zero.
  if(gang){
   await crowd.catalog.character(gang.model);
   const roster=crowd.gangRoster,choose=roster.choose.bind(roster);
   roster.choose=(index:number)=>index===gang.index?gang.model:choose(index);
  }
  fleet.trafficPick=()=>({modelId,gang:gang?.index});
  fleet.patrolCarDue=()=>false;
  const names:string[]=crowd.catalog.modelNames;
  if(names.length<4)throw Error('Expected four loaded civilian models');
  let choices=0;
  crowd.rosterDriver=(_:string,inside?:Set<string>)=>{
   if(duplicateFirst&&inside&&choices++===0)return inside.values().next().value;
   return repeatModel?names[0]:names.find(n=>!inside?.has(n.toLowerCase()));
  };
  // Several cars may publish before the first poll. Count draws for the
  // selected vehicle only, including draws later discarded by a van's cap.
  const populate=traffic.onPopulatePassengers.bind(traffic);
  g.passengerDraws=new WeakMap();
  let draws=0,capacity=0;
  traffic.passengerRandom=()=>draws++<capacity-count ? .75 : .01;
  traffic.onPopulatePassengers=(car:{maximumPassengers:number},gang:number|undefined,random:()=>number)=>{
   draws=choices=0;capacity=car.maximumPassengers;
   populate(car,gang,random);
   g.passengerDraws.set(car,draws);
  };
  for(const car of fleet.cars)if(car.trafficOrigin&&!car.occupied)fleet.removeTrafficCar(car);
  const y=g.groundAt(2495,1680,30);
  if(y==null)throw Error('Missing Grove Street ground');
  g.placePlayer(2495,y+.025,1680);
  if(modelId===431||modelId===437){
   // The ordinary road search excludes buses on Grove Street's single lanes.
   // Install a traffic driver on a staged bus and invoke the same seat population hook.
   let car;
   for(const x of [2505,2481,2465,2450,2425]){
    car=await fleet.spawnTrafficCar(modelId,{x,y,z:1680},Math.PI/2);
    if(car)break;
   }
   if(!car)throw Error('No available bus clearance');
   if(!traffic.takeEscapeDriver(car,{health:100,armour:0,pedType:'CIVMALE'}))throw Error('Missing bus driver, ready='+traffic.canTakeEscapeDriver(car)+', stopped='+car.canStepOut());
   traffic.onPopulatePassengers(car,undefined,traffic.passengerRandom);
  }
 },{count,repeatModel,duplicateFirst,modelId,gang});
 await page.waitForFunction(modelId=>{
  const g=(window as any).__game,m=g.missionForProfiling(),traffic=g.traffic();
  const car=[...g.fleet().cars].find(c=>c.modelId===modelId&&g.passengerDraws.has(c)&&!c.missionCar&&!c.occupied&&c.autopilot&&!c.driverOut&&traffic.driverOf(c));
  if(!car){traffic.nextCheck=0;return false;}
  // Bring a published car into view and hold it still through the scan.
  const y=g.groundAt(2503,1680,30);
  if(y==null)return false;
  const body=car.car.body;
  body.setTranslation({x:2503,y:y+.7,z:1680},true);
  body.setRotation({x:0,y:0,z:0,w:1},true);
  body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);
  m.world.setScriptVehicleFrozen(car,true);
  g.passengerCar=car;
  return true;
 },modelId,{timeout:35000});
 const initial=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=g.passengerCar,view=g.pedestrians().playerPedScanner;
  const start=g.gameFrame();
  while(g.gameFrame()-start<19)await new Promise(requestAnimationFrame);
  const crew=view.references.filter((ref:any)=>ref?.body?.car===car);
  const passengers=crew.filter((ref:any)=>ref.body.ambientPassenger===true).sort((a:any,b:any)=>a.body.seat-b.body.seat);
  g.passengerRefs=passengers;
  const vehicle=m.vehicles.handleFor(car,car.modelId),w=m.runtime.world;
  g.passengerHandle=vehicle;
  return {draws:g.passengerDraws.get(car),capacity:w.vehicleMaximumPassengers(vehicle),count:w.vehiclePassengerCount(vehicle),
   free:[0,1,2].map(i=>w.vehiclePassengerSeatIsFree(vehicle,i)),
   held:[1,2,3].map(i=>g.carEntry().passengerSeatTaken(car,i)),models:crew.map((r:any)=>r.body.model),
   seats:passengers.map((r:any)=>r.body.seat),driver:crew.filter((r:any)=>r.body.seat==='driver').length,
   passive:crew.every((r:any)=>m.peds.handleOf(r.body)===undefined&&view.entities[view.references.indexOf(r)]===undefined)};
 });
 console.log('Generated',JSON.stringify(initial));
 return initial;
}

export async function stagePassengers(page:Page,count:number,repeatModel=false){
 const initial=await publishPassengers(page,count,{repeatModel});
 const expected=repeatModel?0:count;
 expect(initial.draws).toBeGreaterThanOrEqual(3);
 expect(initial).toMatchObject({capacity:3,count:expected,free:[0,1,2].map(i=>i>=expected),
  held:[0,1,2].map(i=>i<expected),seats:[0,1,2].slice(0,expected),driver:1,passive:true});
 expect(initial.models).toHaveLength(expected+1);
 expect(new Set(initial.models).size).toBe(expected+1);
}
