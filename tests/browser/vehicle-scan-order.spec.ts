import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a bus stop uses the cached vehicle scanner to resolve equally distant buses',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const x=2475,y=-1700,z=g.groundAt(x,-y,40);
  if(z===null)throw new Error('No ground at bus stop');
  const ped=m.peds.create(4,18,{x,y,z});
  const spawn=async(dy:number)=>{
   const h=m.vehicles.create(431,{x,y:y+dy,z},0);
   await m.vehicles.whenSettled(h);
   w.freezeVehiclePosition(h,true);
   return h;
  };
  const first=await spawn(11),second=await spawn(-11);
  return {ped,first,second,x,y,z:z+1};
 });
 await page.waitForFunction(({ped})=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(ped);
  return p?.vehicleScanner&&!p.collisionWait;
 },ids);
 await page.evaluate(async({ped,first,second,x,y,z})=>{
  const {AttractorQueue}=await import(/* @vite-ignore */ '/src/simulation/nativeAttractors.ts' as string);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),p=m.peds.entity(ped);
  w.freezePedPosition(ped,true);
  const buses=[first,second].map(h=>m.vehicles.entity(h));
  g.moveBus=(h:number,dx:number,dy:number)=>w.setCarCoordinatesNoOffset(h,x+dx,y+dy,z);
  // One full scanner period with no physics frame in between captures
  // the sector list directly after a teleport.
  g.refreshBusScan=()=>{for(let i=0;i<17;i++)crowd.stepPedScanners(g.fleet().cars);};
  g.busScan=()=>{
   const q=w.pedPosition(ped);
   const distances=[first,second].map(h=>{
    const at=w.vehiclePosition(h);
    return (at.x-q.x)**2+(at.y-q.y)**2+(at.z-q.z)**2;
   });
   const order=p.vehicleScanner.entities.filter((v:unknown)=>buses.includes(v)).map((v:unknown)=>buses.indexOf(v));
   const key='scan-order',queue=new AttractorQueue({key,type:2,position:[x,y,z],queueDir:[1,0,0],useDir:[1,0,0],forwardDir:[1,0,0]});
   crowd.attractorQueues.set(key,queue);queue.register(p.id);
   crowd.beginAttractor(p,key,2,0);
   crowd.stepBusStop(p,0,g.fleet().cars);
   const chosen=buses.indexOf(p.attract?.bus?.car);
   crowd.leaveAttractor(p);
   return {distances,order,chosen};
  };
  g.moveBus(first,0,11);g.moveBus(second,0,-11);
 },ids);
 const settle=async()=>{
  const start=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
  await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+650,start);
  return page.evaluate(()=>(window as any).__game.busScan());
 };
 // Both buses are 11 metres from the stop. The second bus sits in
 // the lower native Y sector and must be visited before the first.
 const sectors=await settle();
 // Both collision spheres now fit inside the same 50 m square.
 const immediate=await page.evaluate(({first,second})=>{
  const g=(window as any).__game;
  g.moveBus(first,-10,-10);g.moveBus(second,10,-10);
  g.refreshBusScan();
  return g.busScan();
 },ids);
 const settled=await settle();
 const eligibility=await page.evaluate(({first})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const bus=m.vehicles.entity(first),seats=new Set([0,1,2,3,4,5]);
  crowd.busOccupiedSeats.set(bus,seats);
  const twoOpen=g.busScan().chosen;
  seats.add(6);
  const oneOpen=g.busScan().chosen;
  crowd.busOccupiedSeats.delete(bus);
  // Test two velocities in the same frame so the cached order and positions stay fixed.
  w.freezeVehiclePosition(first,false);
  w.setVehicleForwardSpeed(first,.249);
  const below=g.busScan().chosen;
  w.setVehicleForwardSpeed(first,.25);
  const velocity=bus.body.linvel(),speed=Math.hypot(velocity.x,velocity.y,velocity.z);
  const boundary=g.busScan().chosen;
  w.freezeVehiclePosition(first,true);
  return {capacity:bus.maximumPassengers,twoOpen,oneOpen,below,speed,boundary};
 },ids);
 const reinserted=await page.evaluate(async({first})=>{
  const g=(window as any).__game,at=g.gameTimeMs();
  g.moveBus(first,-55,-10);
  while(g.gameTimeMs()<at+80)await new Promise(requestAnimationFrame);
  g.moveBus(first,-10,-10);
  g.refreshBusScan();
  return g.busScan();
 },ids);
 const again=await settle();
 const deletion=await page.evaluate(({ped,first,second})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),scan=m.peds.entity(ped).vehicleScanner;
  const a=m.vehicles.entity(first),b=m.vehicles.entity(second);
  const index=scan.entities.indexOf(b),other=scan.entities.indexOf(a);
  m.runtime.world.deleteVehicle(second);
  const hole=index>=0&&scan.entities[index]===undefined&&scan.entities[other]===a;
  g.refreshBusScan();
  return {hole,retained:scan.entities.includes(a),removed:!scan.entities.includes(b)&&!scan.entities.includes(undefined)};
 },ids);
 const senses=await page.evaluate(({ped,first})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const scan=m.peds.entity(ped).vehicleScanner,bus=m.vehicles.entity(first);
  const seen=()=>scan.entities.includes(bus);
  g.moveBus(first,0,22);
  g.refreshBusScan();
  const mission=seen();
  w.setPedSenseRange(ped,20);
  const cached=seen();
  g.refreshBusScan();
  const reduced=seen();
  w.setPedSenseRange(ped,30);
  g.refreshBusScan();
  const restored=seen();
  g.moveBus(first,0,31);
  g.refreshBusScan();
  return {mission,cached,reduced,restored,outside:seen()};
 },ids);
 // At 22 m the player and the script actor initially see each other. A
 // targeted override only affects CJ, while -1 applies to both observers.
 const shared=await page.evaluate(({x,y,ped,first})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const p=m.peds.entity(ped),bus=m.vehicles.entity(first),ground=g.groundAt(x+22,-y,40);
  if(ground===null)throw new Error('No ground near bus stop');
  g.placePlayer(x+22,ground+.025,-y);
  g.moveBus(first,0,22);
  const refresh=()=>{
   g.refreshBusScan();
   return [crowd.playerPedScanner.entities.includes(p),p.pedScanner.entities.includes('player'),p.vehicleScanner.entities.includes(bus)];
  };
  const initial=refresh();
  w.setPedSenseRange(1,20);
  const targeted=refresh();
  w.setPedSenseRange(-1,30);
  const expanded=refresh();
  w.setPedSenseRange(-1,20);
  return {initial,targeted,expanded,reduced:refresh()};
 },ids);
 const trace={sectors,immediate,settled,reinserted,again};
 const body=JSON.stringify({...trace,deletion,eligibility,senses,shared});
 console.log(body);
 await info.attach('scans.json',{body,contentType:'application/json'});
 for(const observation of Object.values(trace)){
  expect(observation.distances[0]).toBe(observation.distances[1]);
  expect(observation.order).toHaveLength(2);
  expect(observation.chosen).toBe(observation.order[0]);
 }
 expect(sectors.order).toEqual([1,0]);
 // Teleport prepends a vehicle. The next collision pass processes the
 // newest first and prepends each again, even for these frozen buses.
 expect(immediate.order).toEqual([1,0]);
 expect(settled.order).toEqual([0,1]);
 expect(reinserted.order).toEqual([0,1]);
 expect(again.order).toEqual([1,0]);
 expect(deletion).toEqual({hole:true,retained:true,removed:true});
 expect(eligibility).toEqual({capacity:8,twoOpen:0,oneOpen:1,below:0,speed:.25,boundary:1});
 expect(senses).toEqual({mission:true,cached:true,reduced:false,restored:true,outside:false});
 expect(shared).toEqual({initial:[true,true,true],targeted:[false,true,true],expanded:[true,true,true],reduced:[false,false,false]});
});
