import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('mission train creation recovers after a track download outage', async ({page, context}) => {
 test.setTimeout(180000);
 let requests=0;
 let available=false;
 await context.route('**/play/world/files/data/paths/tracks3.dat',route=>{
  requests++;
  return available?route.continue():route.fulfill({status:503});
 });
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const spawnTrain=()=>page.evaluate(async()=>{
  const mission=(window as any).__game.missionForProfiling(),world=mission.runtime.world;
  const engine=world.createMissionTrain(10,2278.18,-1144.88,27.51,true);
  await mission.vehicles.whenSettled(engine);
  const exists=mission.vehicles.exists(engine);
  return {engine:exists,carriage:exists?world.trainCarriage(engine,1):-1};
 });
 expect(await spawnTrain()).toEqual({engine:false,carriage:-1});
 const failedRequests=requests;
 expect(failedRequests).toBeGreaterThan(0);
 available=true;
 const result=await spawnTrain();
 expect(requests).toBeGreaterThan(failedRequests);
 expect(result.engine).toBe(true);
 expect(result.carriage).toBeGreaterThan(0);
 expect(errors).toEqual([]);
});

/** CTrain for CREATE_MISSION_TRAIN: the type's carriages on the nearest track (type 10: a freight engine and one flat
 * car, as RYDER3 makes it), drawn up to the cruise speed along the rails, the carriage a car's length behind. */
test('a mission train runs along its track at its cruise speed',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const train=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.createMissionTrain(10,2278.18,-1144.88,27.51,true));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),train,{timeout:60000});
 const carriage=await page.evaluate(h=>{const w=(window as any).__game.missionForProfiling().runtime.world;w.setTrainSpeed(h,10);w.setTrainCruiseSpeed(h,20);return w.trainCarriage(h,1);},train);
 expect(carriage).toBeGreaterThan(0);
 const read=()=>page.evaluate(({h,c})=>{const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return {engine:m.vehicles.positionOf(h),carriage:m.vehicles.positionOf(c),isTrain:w.vehicleIsTrain(h),none:w.trainCarriage(h,5),clockwise:w.findTrainDirection(h)};},{h:train,c:carriage});
 const first=await read();
 expect(first.isTrain).toBe(true);expect(first.none).toBe(-1);expect(first.clockwise).toBe(true);
 // On the rails near where it was asked for, and a flat car's length behind the engine.
 expect(Math.hypot(first.engine.x-2278.18,first.engine.y+1144.88)).toBeLessThan(40);
 const gap=Math.hypot(first.engine.x-first.carriage.x,first.engine.y-first.carriage.y);
 expect(gap).toBeGreaterThan(10);expect(gap).toBeLessThan(25);
 // ADD_BLIP_FOR_CAR on the engine (SCRASH2 follows its train so): its cone stands over the carriage's box, which the
 // marker read from a car's assets and threw on every frame.
 await page.evaluate(h=>{const r=(window as any).__game.missionForProfiling().runtime;r.game.radar.setEntityBlip(1,h,3);},train);
 await page.waitForTimeout(6000);
 const markers=await page.evaluate(()=>(window as any).__game.missionForProfiling().radarMarkers(false));
 expect(markers.some((m:any)=>m.kind==='cone')).toBe(true);
 const later=await read();
 expect(Math.hypot(later.engine.x-first.engine.x,later.engine.y-first.engine.y)).toBeGreaterThan(5);
 const gapLater=Math.hypot(later.engine.x-later.carriage.x,later.engine.y-later.carriage.y);
 expect(Math.abs(gapLater-gap)).toBeLessThan(3);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.deleteMissionTrain(h),train);
 expect(await page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.exists(h),train)).toBe(false);
 expect(errors).toEqual([]);
});

test('SCRASH2 releases optional trains even when other slots are empty',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const result=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const engine=w.createMissionTrain(11,851.782,-1400.67,-2.597,false);
  await m.vehicles.whenSettled(engine);
  const train=m.vehicles.entity(engine).carriage;
  const flags=()=>[train,train.next,train.next.next].map(c=>c.missionTrain);
  const before=flags();
  // The loop at PC 1443393 visits three slots regardless of which trains spawned.
  for(const handle of [0,engine,0])w.markMissionTrainAsNoLongerNeeded(handle);
  return {before,after:flags(),exists:m.vehicles.exists(engine)};
 });
 expect(result).toEqual({before:[true,true,true],after:[false,false,false],exists:true});
});

test('a train repositioned in its creation frame stays stopped',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const state=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  // A track 0 node close to Market Station. Move the engine before another physics frame.
  const h=w.createMissionTrain(11,851.782,-1400.67,-2.597,false);
  await m.vehicles.whenSettled(h);
  const engine=m.vehicles.entity(h).carriage;
  const initial=[engine,engine.next,engine.next.next].map(c=>Math.hypot(...c.moveSpeed));
  w.setMissionTrainCoordinates(h,858.788,-1407.465,-.153);
  return {h,initial,speed:Math.abs(engine.speed),track:engine.trackId};
 });
 expect(state).toMatchObject({initial:[0,0,0],speed:0,track:0});
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.entity(h).carriage.position[2]!==Math.fround(-.153);
 },state.h);
 const at=await page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.positionOf(h),state.h);
 expect(Math.hypot(at.x-858.788,at.y+1407.465)).toBeLessThan(.1);
});

test('a mission tram keeps five passenger slots, the mirrored driver and both sideways rear poses',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const args=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const car=w.createMissionTrain(9,2278.18,-1144.88,27.51,true);
  await m.vehicles.whenSettled(car);
  w.setTrainSpeed(car,0);
  if(w.vehicleDriver(car)!==-1)throw new Error('A tram should have no generated engine driver');
  const slots=['driver',0,1,2,3,4,5];
  return {car,ids:slots.map(slot=>w.createCharInsideCar(car,4,7,slot))};
 });
 await page.waitForFunction(({ids})=>ids.every((id:number)=>!!(window as any).__game.missionForProfiling().peds.entity(id)),args);
 const read=()=>page.evaluate(({car,ids})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,tram=m.vehicles.entity(car);
  const seats=g.weapons().seatedPeds(false,tram.body.handle).sort((a:any,b:any)=>a.seat-b.seat);
  return {model:tram.modelId,capacity:w.vehicleMaximumPassengers(car),count:w.vehiclePassengerCount(car),
   slots:ids.map((id:number)=>m.peds.rideOf(id)?.seat),free:[0,1,2,3,4,5].map(i=>w.vehiclePassengerSeatIsFree(car,i)),
   last:w.pedInPassengerSeat(car,4),poses:seats.filter((s:any)=>s.head).length,
   frames:seats.map((s:any)=>[s.local.x,s.local.y,s.local.z,s.headingOffset]),
   faults:g.state().subsystemFaults};
 },args);
 await expect.poll(read,{timeout:12000}).toMatchObject({model:449,capacity:5,count:5,slots:['driver',0,1,2,3,4,-1],
  free:[false,false,false,false,false,false],last:args.ids[5],poses:6,faults:[]});
 const {frames}=await read();
 expect(frames).toHaveLength(6);
 expect(frames[0][0]).toBeCloseTo(-.462793,5);
 expect(frames[1][0]).toBeCloseTo(.462793,5);
 expect(frames[2].slice(1)).toEqual([.6,0,-Math.PI/2]);
 expect(frames[3]).toEqual([0,0,0,Math.PI/2]);
 expect(frames[4]).toEqual(frames[1]);
 expect(frames[5]).toEqual(frames[1]);
});

test('SCRASH2 reporter exits carriage two onto the Market platform and walks to the first marker',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,815.045,-1323.097,12.504));
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded&&Math.abs(g.sim.player.position.x-815)<4;
 });
 const {reporter,carriage}=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  // Select the main line, then reproduce the engine stop measured in the full mission.
  const engine=w.createMissionTrain(11,851.782,-1400.67,-2.597,false);
  await m.vehicles.whenSettled(engine);
  w.setMissionTrainCoordinates(engine,858.788,-1407.465,-.153);w.setTrainSpeed(engine,0);
  const carriage=w.trainCarriage(engine,2);
  const reporter=w.createCharInsideCar(carriage,4,147,'driver');
  return {reporter,carriage};
 });
 await page.waitForFunction(({reporter,carriage})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return !!m.peds.entity(reporter)&&w.pedVehicle(reporter)===carriage&&w.vehicleIsStopped(carriage)&&
   Math.abs(w.vehiclePosition(carriage).x-830.175)<.1;
 },{reporter,carriage});
 // SCRASH2 assigns the reporter to the driver's slot on the second Streak carriage.
 // Confirm the skinned head, seat origin and touch candidate all refer to that rider.
 const seat=()=>page.evaluate(({reporter,carriage})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),train=m.vehicles.entity(carriage),w=g.weapons(),body=train.body.handle;
  const seats=w.seatedPeds(false,body).filter((t:any)=>t.rider===m.peds.entity(reporter));
  const candidates=w.automaticAimTargets(w.inventory.info(30)).filter((t:any)=>t.vehicleBody===body);
  const t=candidates[0],s=seats[0];
  return {model:train.modelId,capacity:m.runtime.world.vehicleMaximumPassengers(carriage),seats:seats.length,candidates:candidates.length,local:s?.local,inTrain:t?.inTrain,range:t?.rangeMultiplier,
   tracked:s?.head&&t&&Math.hypot(s.head.x-t.position.x,s.head.y-t.position.y,s.head.z-t.position.z)<.001,
   posed:!!g.occupants().headOf(`script:${body}:driver`)};
 },{reporter,carriage});
 await expect.poll(seat,{timeout:10000}).toMatchObject({model:570,capacity:5,seats:1,candidates:1,inTrain:true,range:3,tracked:true,posed:true});
 const {local}=await seat();
 expect(local.x).toBeCloseTo(0,5);
 expect(local.y).toBeCloseTo(1.961964,5);
 expect(local.z).toBeCloseTo(-1.130174,5);
 const leave=scmOpcode('TASK_LEAVE_CAR'),walk=scmOpcode('TASK_GO_STRAIGHT_TO_COORD');
 await page.evaluate(({reporter,carriage,leave})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(reporter,{kind:'leaveCar',vehicle:carriage},leave);
 },{reporter,carriage,leave});
 const read=(opcode:number)=>page.evaluate(({reporter,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return {vehicle:w.pedVehicle(reporter),p:w.pedPosition(reporter),feet:m.peds.entity(reporter)?.actor?.player.position.y,
   grounded:m.peds.entity(reporter)?.actor?.player.grounded,status:w.scriptTaskStatus(reporter,opcode),
   errors:[...m.snapshot().skipped,...m.snapshot().gaveUp,...g.state().subsystemFaults]};
 },{reporter,opcode});
 await expect.poll(()=>read(leave)).toMatchObject({vehicle:undefined,grounded:true,status:7,errors:[]});
 await expect.poll(seat).toMatchObject({seats:0,candidates:0,posed:false});
 const exit=await read(leave);
 expect(exit.feet).toBeCloseTo(-1.508,1);
 expect(exit.p.y).toBeLessThan(-1376);
 await page.evaluate(({reporter,walk})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(reporter,{kind:'goStraightToCoord',x:833.449,y:-1374.261,z:-1.508,speed:4,time:-1},walk);
 },{reporter,walk});
 await expect.poll(()=>read(walk),{timeout:15000}).toMatchObject({grounded:true,status:7,errors:[]});
 const {p}=await read(walk);
 expect(Math.hypot(p.x-833.449,p.y+1374.261)).toBeLessThan(1.2);
 expect(errors).toEqual([]);
});

test('the original SMOKE3 reposition opcode places the engine between rail nodes',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const engine=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.createMissionTrain(11,1725.55,-1953.278,12.5,false));
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.carriage.moveSpeed.every((v:number)=>v===0),engine,{timeout:60000});
 const moved=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,path='/src/assets/scm.ts';
  const {readScmHeader,decodeScmInstructions}=await import(/* @vite-ignore */ path);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const block=readScmHeader(bytes).missions[29];
  const site=decodeScmInstructions(bytes,block.start,block.end).find((i:{offset:number;opcode:number})=>i.offset===903016&&i.opcode===0x07c7);
  if(!site)throw new Error('Missing SMOKE3 SET_MISSION_TRAIN_COORDINATES');
  const code=new Uint8Array(site.end-site.offset+2);
  code.set(bytes.subarray(site.offset,site.end));code.set([0x4e,0],site.end-site.offset);
  const t=r.start(0,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;t.locals.setInt32(40*4,h,true);
  t.run(g.gameTimeMs(),100,1);
  const c=m.vehicles.entity(h).carriage;
  return {position:m.vehicles.positionOf(h),centre:c.railDistance+c.model.boxLength/2,carriage:r.world.trainCarriage(h,1)};
 },engine);
 expect(moved.position).toEqual({x:Math.fround(1880.06),y:Math.fround(-1953.67),z:Math.fround(12.44)});
 expect(moved.centre).toBeCloseTo(5491.27,1);
 await expect.poll(async()=>{
  const {front,spacing}=await page.evaluate(({engine,carriage})=>{
   const m=(window as any).__game.missionForProfiling(),front=m.vehicles.positionOf(engine),back=m.vehicles.positionOf(carriage);
   return {front,spacing:Math.hypot(back.x-front.x,back.y-front.y)};
  },{engine,carriage:moved.carriage});
  return Math.abs(front.x-1880.06)<.1&&Math.abs(front.y+1953.75)<.02&&spacing>10&&spacing<25?true:{front,spacing};
 },{timeout:15000}).toBe(true);
 expect(errors).toEqual([]);
});

test('station skip follows a caboose to its engine, bypasses locked cities and advances the clock',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 const train=await page.evaluate(()=>{const m=(window as any).__game.missionForProfiling();m.runtime.game.stats.set(181,0);return m.runtime.world.createMissionTrain(10,-1944.1,139.877,24.7148,true);});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),train,{timeout:60000});
 const result=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(h),fleet=g.fleet(),caboose=w.getTrainCaboose(h);
  const locked=!w.isNextStationAllowed(h),distance=fleet.stationDist[2],old=v.carriage.position.slice();
  // CGameLogic::PassTime reads whole minutes and SetGameClock clears seconds.
  const before=Math.floor(g.sim.timeMinutes);
  const expectedMinutes=Math.trunc(23+Math.hypot(Math.fround(1725.12)-old[0],Math.fround(-1953.81)-old[1])/20),cj={...g.sim.player.position};
  w.skipTrainToNextStation(caboose);
  return {locked,caboose,railDistance:v.carriage.railDistance,speed:v.carriage.speed,expectedDistance:Math.fround(distance-20),minutes:(g.sim.timeMinutes-before+1440)%1440,expectedMinutes,cj};
 },train);
 expect(result.locked).toBe(true);expect(result.caboose).toBeGreaterThan(0);
 expect(result.railDistance).toBe(result.expectedDistance);expect(result.speed).toBe(Math.fround(.1));expect(result.minutes).toBeCloseTo(result.expectedMinutes,6);
 await expect.poll(()=>page.evaluate(h=>{const p=(window as any).__game.missionForProfiling().vehicles.positionOf(h);return Math.hypot(p.x-1725.12,p.y+1953.81);},train),{timeout:15000}).toBeLessThan(50);
 const end=await page.evaluate(({h,caboose})=>{const g=(window as any).__game,m=g.missionForProfiling(),a=m.vehicles.positionOf(h),b=m.vehicles.positionOf(caboose);return {gap:Math.hypot(a.x-b.x,a.y-b.y),cj:g.sim.player.position};},{h:train,caboose:result.caboose});
 expect(end.gap).toBeGreaterThan(10);expect(end.gap).toBeLessThan(25);
 expect(Math.hypot(end.cj.x-result.cj.x,end.cj.y-result.cj.y,end.cj.z-result.cj.z)).toBeLessThan(.1);expect(errors).toEqual([]);
});

test('a scripted slowdown brakes the mission train at a locked crossing and the unlock releases it',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const train=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.createMissionTrain(11,225.3,-1032.67,20.22,true));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),train,{timeout:60000});
 await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(h).carriage;
  c.timeWhenStoppedAtStation=(g.gameTimeMs()-40000)>>>0;
  w.setTrainSpeed(h,20);w.setTrainCruiseSpeed(h,50);w.setTrainForcedToSlowDown(h,false);
 },train);
 const read=()=>page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.entity(h).carriage;
  return {gas:c.gas,brake:c.brake,speed:c.speed,towards:c.moveSpeed[0]<-.2,unlock:m.runtime.game.stats.get(181)};
 },train);
 await expect.poll(read).toMatchObject({gas:255,brake:0,towards:true,unlock:0});
 const speed=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.world.setTrainForcedToSlowDown(h,true);return m.vehicles.entity(h).carriage.speed;
 },train);
 await expect.poll(async()=>{const c=await read();return {gas:c.gas,brake:c.brake,slowed:c.speed<speed};}).toEqual({gas:0,brake:512,slowed:true});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.stats.set(181,1));
 await expect.poll(read).toMatchObject({gas:255,brake:0,unlock:1});
 expect(errors).toEqual([]);
});

test('the SMOKE3 Streak impact triggers the shipped parked-car explosion beyond player physics range',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.placePlayer(2204,22,1855));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),p=s.player.position;
  return s.player.grounded&&!s.terrainHold&&Math.hypot(p.x-2204,p.z-1855)<3&&
   g.sim.collisionLoaded(2200,1732)&&g.sim.collisionLoaded(2144,1740);
 },undefined,{timeout:60000});
 const scene=await page.evaluateHandle(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const path='/src/assets/scm.ts',{readScmHeader}=await import(/* @vite-ignore */ path);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const base=readScmHeader(bytes).missions[29].start;
  const run=(start:number,end:number,train=0,car=0)=>{
   const code=new Uint8Array(end-base+2);
   code.set(bytes.subarray(start,end),start-base);code.set([0x4e,0],end-base);
   const t=r.start(start-base,[],{space:code,mission:true}).thread;
   t.usesMissionCleanup=false;t.locals.setInt32(40*4,train,true);t.locals.setInt32(57*4,car,true);
   t.run(g.gameTimeMs(),100,1);
   if(t.ip!==code.length)throw new Error(`SMOKE3 fragment stopped at ${base+t.ip}`);
   return t;
  };
  const car=run(907848,907881).locals.getInt32(57*4,true);
  const outside=run(907848,907881).locals.getInt32(57*4,true);
  r.world.setVehicleCoordinates(outside,2144,-1740,12.28);
  const train=r.world.createMissionTrain(11,2199,-1780,12.44,false);
  const step=()=>{
   const v=m.vehicles.entity(car),engine=m.vehicles.entity(train);
   const t=run(910174,910265,train,car);
   return {stage:t.locals.getInt32(108*4,true),wrecked:v.wrecked,weapon:v.lastWeaponDamage,
    struckByEngine:v.lastDamagedBy?.car===engine,missionCar:v.missionCar,trainY:engine.carriage.position[1],
    carAt:v.car.body.translation(),health:v.health,enabled:v.car.body.isEnabled(),
    outsideEnabled:m.vehicles.entity(outside).car.body.isEnabled()};
  };
  // Check the shipped fragment on mission ticks. The engine can be the
  // damager for a few frames before the next carriage makes contact.
  let impact:ReturnType<typeof step>|undefined;
  return {car,train,outside,step,watch(){
   const update=m.step;
   m.step=function(now:number,dt:number){
    const result=update.call(this,now,dt);
    const current=step();
    if(current.stage===2){impact=current;m.step=update;}
    return result;
   };
  },impact:()=>impact};
 });
 const handles=await scene.evaluate(({car,train,outside})=>({car,train,outside}));
 await page.waitForFunction(({car,train,outside})=>{
  const m=(window as any).__game.missionForProfiling(),v=m.vehicles.entity(car);
  return !!m.vehicles.entity(train)&&v&&!v.car.body.isEnabled()&&m.vehicles.entity(outside)?.car.body.isEnabled()===false;
 },handles,{timeout:45000});
 expect(await scene.evaluate(s=>s.step())).toMatchObject({stage:0,wrecked:false,weapon:-1,struckByEngine:false,missionCar:true,enabled:false});
 await scene.evaluate(s=>{
  s.watch();const train=s.train;
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  m.vehicles.entity(train).carriage.timeWhenStoppedAtStation=(g.gameTimeMs()-40000)>>>0;
  r.world.setTrainSpeed(train,15);r.world.setTrainCruiseSpeed(train,15);
 });
 await expect.poll(()=>scene.evaluate(s=>!!s.impact()),{timeout:15000}).toBe(true);
 const impact=await scene.evaluate(s=>s.impact()!);
 expect(impact).toMatchObject({stage:2,wrecked:true,weapon:49,struckByEngine:true,missionCar:false,health:0,outsideEnabled:false});
 // The front strikes the parked car before the engine centre passes it.
 expect(impact.trainY).toBeLessThan(-1731.94);
 expect(errors).toEqual([]);
});

test('all four SMOKE3 roof attachments are drawn on the moving train and use their scripted pose',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.placePlayer(1725,24,1932));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold&&s.player.position.x>1700&&s.player.position.x<1750;},undefined,{timeout:60000});
 const {train,peds}=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  return {train:m.runtime.world.createMissionTrain(11,1725.55,-1953.278,12.5,false) as number,
   peds:[108,110,110,110].map((model,i)=>m.peds.create(i===3?27:24,model,{x:1727+2*i,y:-1932,z:16}) as number)};
 });
 await page.waitForFunction(({train,peds})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.entity(train)&&peds.every(h=>m.peds.entity(h));
 },{train,peds},{timeout:60000});
 await expect.poll(()=>page.evaluate(h=>{
  const g=(window as any).__game,t=g.missionForProfiling().vehicles.entity(h),rail=g.fleet().trainGround;
  const surfaceLoaded=t.track.nodes.some((node:object)=>rail.trainLights.has(node));
  const ambient=g.render().lighting.nativeWorldAmbient,contact=t.carriage.contactSurfaceBrightness;
  const expected=(ambient.reduce((sum:number,value:number)=>sum+value,0)/3+contact)*.95+.05;
  return {surfaceLoaded,contactApplied:Math.abs(t.ambient.directMultiplier.value-expected)<1e-6,
   reflectionsApplied:Math.abs(t.reflection.state.specIntensity.value-expected*1.85)<2e-6};
 },train),{timeout:15000}).toEqual({surfaceLoaded:true,contactApplied:true,reflectionsApplied:true});
 await page.evaluate(async({train,peds})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const run=(start:number,end:number)=>{
   const code=new Uint8Array(end-start+2);
   code.set(bytes.subarray(start,end));code.set([0x4e,0],end-start);
   const t=r.start(0,[],{space:code,mission:true}).thread;
   t.usesMissionCleanup=false;t.locals.setInt32(40*4,train,true);
   peds.forEach((h,i)=>t.locals.setInt32((34+i)*4,h,true));
   t.run(g.gameTimeMs(),100,1);
  };
  run(904414,904587); // The first three actors are fire-proof, not bullet-proof.
  run(905158,905173); // The fourth actor is protected until his scripted exit.
  run(908988,909048); // TRAN_STMB is held on the second actor and sets the stage to 3.
  m.vehicles.entity(train).carriage.timeWhenStoppedAtStation=(g.gameTimeMs()-40_000)>>>0;
  r.world.setTrainSpeed(train,8);r.world.setTrainCruiseSpeed(train,8);
 },{train,peds});
 const read=()=>page.evaluate(({train,peds})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),t=m.vehicles.entity(train),occupants=g.occupants();
  const prefix=`script:${t.body.handle}:`,poses=[];
  for(const [key,{view,contactVehicle}] of occupants.views){
   if(!key.startsWith(prefix+'on:')||!view.root.visible)continue;
   const position=occupants.positionOf(key),local=t.root.worldToLocal(position.clone());
   poses.push({offset:[local.x,-local.z,local.y],position:position.toArray(),clip:view.vehicleClip,bound:view.hasVehicleClip(view.vehicleClip),inheritsLight:!!contactVehicle});
  }
  const world=m.runtime.world,driver=occupants.views.get(prefix+'driver')?.view;
  const local=driver?.root.visible?t.root.worldToLocal(occupants.positionOf(prefix+'driver').clone()):undefined;
  // Streak's ped_frontseat, mirrored for the driver in the native model frame.
  const seat={x:-.707389,y:5.990610,z:.365495};
  return {trainX:t.body.translation().x,poses:poses.sort((a,b)=>a.offset[1]-b.offset[1]),
   driver:local?{clip:driver.vehicleClip,seated:Math.hypot(local.x-seat.x,-local.z-seat.y,local.y-seat.z)<.01}:null,
   actors:peds.map(h=>world.pedPosition(h)),playing:world.pedIsPlayingAnim(peds[1],'TRAN_STMB'),
   progress:world.pedAnimProgress(peds[1],'TRAN_STMB')};
 },{train,peds});
 await expect.poll(async()=>{const {poses,driver}=await read();return {clips:poses.map(p=>p.clip),driver};},{timeout:30000})
  .toEqual({clips:['idle_stance','idle_stance','tran_stmb','idle_stance'],driver:{clip:'car_sit',seated:true}});
 const first=await read();
 await expect.poll(async()=>(await read()).trainX-first.trainX,{timeout:15000}).toBeGreaterThan(6);
 await expect.poll(async()=>{const {playing,progress}=await read();return {playing,progress};},{timeout:10000})
  .toEqual({playing:true,progress:1});
 const later=await read();
 expect(later.driver).toEqual({clip:'car_sit',seated:true});
 for(const [i,y] of [-6.1,-3,2,5].entries()){
  const {offset,position,bound,inheritsLight}=later.poses[i],actor=later.actors[3-i];
  expect(bound).toBe(true);
  expect(inheritsLight).toBe(false);
  expect(offset[0]).toBeCloseTo(0,4);expect(offset[1]).toBeCloseTo(y,4);expect(offset[2]).toBeCloseTo(3,4);
  expect(Math.hypot(position[0]-actor.x,position[1]-actor.z,position[2]+actor.y)).toBeLessThan(.05);
 }
 // Keep the original internal jumps: a missed animation check waits one frame and retries, as in SMOKE3.
 const completion=await page.evaluate(async ped=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const scmpath='/src/assets/scm.ts',{readScmHeader}=await import(/* @vite-ignore */ scmpath);
  const base=readScmHeader(bytes).missions[29].start,start=909048-base,success=909399-base,retry=909453-base;
  const code=new Uint8Array(retry+11);
  code.set(bytes.subarray(909048,909399),start);
  code.set([0x4e,0],success);
  code.set(bytes.subarray(897239,897243),retry); // WAIT 0
  code.set([2,0,1],retry+4); // GOTO back to the held TRAN_STMB check.
  new DataView(code.buffer).setInt32(retry+7,-start,true);
  const t=r.start(start,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;t.locals.setInt32(35*4,ped,true);
  return new Promise<{hang:boolean;stage:number;progress:number;ip:number;success:number}>(resolve=>{
   let hang=false;
   const deadline=performance.now()+40000;
   const check=()=>{
    hang||=r.world.pedIsPlayingAnim(ped,'TRAN_HNG');
    if(t.terminated||performance.now()>=deadline)
     resolve({hang,stage:t.locals.getInt32(105*4,true),progress:t.locals.getFloat32(39*4,true),ip:t.ip,success:success+2});
    else requestAnimationFrame(check);
   };
   requestAnimationFrame(check);
  });
 },peds[1]);
 expect(completion).toMatchObject({hang:true,stage:5,progress:1,ip:completion.success});
 const impacts=await page.evaluate(async({train,peds})=>{
  const dep='/tests/fixtures/native-render-dependencies.ts',probe='/tests/fixtures/fireNpcMountedAt.ts',geometry='/src/combat/nativePedHitSpheres.ts';
  const {RAPIER}=await import(/* @vite-ignore */ dep),{fireNpcMountedAt}=await import(/* @vite-ignore */ probe),{pedSphereHit}=await import(/* @vite-ignore */ geometry);
  const g=(window as any).__game,m=g.missionForProfiling(),w=g.weapons(),r=m.runtime,engine=m.vehicles.entity(train);
  const axes=[{x:0,y:0,z:1},{x:0,y:0,z:-1},{x:1,y:0,z:0},{x:-1,y:0,z:0}];
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const runProofs=(start:number,end:number,i:number)=>{
   const code=new Uint8Array(end-start+2);
   code.set(bytes.subarray(start,end));code.set([0x4e,0],end-start);
   const t=r.start(0,[],{space:code,mission:true}).thread;
   t.usesMissionCleanup=false;t.locals.setInt32((34+i)*4,peds[i],true);
   t.run(g.gameTimeMs(),100,1);
  };
  runProofs(909431,909446,1);
  const actors=peds.map(handle=>{
   const rider=m.peds.entity(handle);
   return {rider,spheres:g.occupants().hitSpheresOf(`script:${engine.body.handle}:on:${rider.attachmentId}`)};
  });
  return actors.map(({rider,spheres},i)=>{
   const center=spheres?.find((s:{piece:number})=>s.piece===3)?.center;
   if(!center)throw new Error(`Missing roof actor ${i} collision pose`);
   const ray=axes.map(direction=>({direction,source:{x:center.x-4*direction.x,y:center.y,z:center.z-4*direction.z}})).find(({source,direction})=>{
    const hit=w.npcBulletLine(source,direction,8,g.sim.playerBody);
    const piece=pedSphereHit(source,direction,hit?.timeOfImpact??8,spheres);
    return piece?.piece===3&&!actors.some((other,j)=>i!==j&&other.spheres&&pedSphereHit(source,direction,piece.t,other.spheres));
   });
   if(!ray)throw new Error(`No exposed torso for roof actor ${i}`);
   const {source,direction}=ray,worldHit=w.npcBulletLine(source,direction,8,g.sim.playerBody);
   const contact=g.pedestrians().seatedShot(source,direction,8,g.sim.playerBody,worldHit?.collider.parent(),{distance:worldHit?.timeOfImpact??8,tyre:false});
   const first=rider.health,before=engine.health;
   const fired=fireNpcMountedAt(g,source,direction,RAPIER),after=rider.health;
   const transferred=!!w.seatedHit(source,direction,8,engine.body);
   let afterClearing=after,afterCover=after;
   if(i===3){
    runProofs(909754,909769,3);
    const cover=g.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,.2,.2).setTranslation(source.x+2*direction.x,source.y,source.z+2*direction.z));
    try{g.sim.world.step();fireNpcMountedAt(g,source,direction,RAPIER);afterCover=rider.health;}
    finally{g.sim.world.removeCollider(cover,true);}
    g.sim.world.step();fireNpcMountedAt(g,source,direction,RAPIER);afterClearing=rider.health;
   }
   return {direct:contact?.victim===rider&&contact?.direct===true,fired,first,after,afterCover,afterClearing,trainDamage:before-engine.health,transferred};
  });
 },{train,peds});
 for(const [i,hit] of impacts.entries()){
  expect(hit,`roof actor ${i}`).toMatchObject({direct:true,fired:true,transferred:false,trainDamage:0});
  if(i<3)expect(hit.after).toBeLessThan(hit.first);
  else{expect(hit.after).toBe(hit.first);expect(hit.afterCover).toBe(hit.first);expect(hit.afterClearing).toBeLessThan(hit.first);}
 }
 expect(errors).toEqual([]);
});

test('SMOKE3 Smoke uses the shipped decisions, damages a roof actor and switches targets on the moving train',async({page})=>{
 test.setTimeout(150000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.placePlayer(1880,22,1946));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold&&s.player.position.x>1870&&s.player.position.x<1890;},undefined,{timeout:60000});
 const handles=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  return {train:m.runtime.world.createMissionTrain(11,1880.06,-1953.67,12.44,false) as number,
   bike:m.vehicles.create(468,{x:1880,y:-1946,z:13.3},270) as number,
   smoke:m.peds.create(23,290,{x:1880,y:-1945,z:14}) as number,
   target:m.peds.create(24,108,{x:1882,y:-1945,z:14}) as number};
 });
 await page.waitForFunction(({train,bike,smoke,target})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.entity(train)&&m.vehicles.entity(bike)&&m.peds.entity(smoke)&&m.peds.entity(target);
 },handles,{timeout:45000});
 await page.evaluate(async({train,bike,smoke,target})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const run=(ranges:readonly [number,number][])=>{
   const code=new Uint8Array(ranges.reduce((size,[start,end])=>size+end-start,2));
   let at=0;for(const [start,end] of ranges){code.set(bytes.subarray(start,end),at);at+=end-start;}
   code.set([0x4e,0],at);
   const t=r.start(0,[],{space:code,mission:true}).thread;
   t.usesMissionCleanup=false;t.locals.setInt32(34*4,target,true);t.locals.setInt32(40*4,train,true);
   t.run(g.gameTimeMs(),100,1);
  };
  r.globals.setInt32(130*4,smoke,true);
  run([[896490,896497],[904269,904276],[904414,904429],[904459,904491],[905482,905643]]);
  w.freezeVehiclePosition(bike,true);
  w.warpPedIntoCar(1,bike);
  w.warpPedIntoCarAsPassenger(smoke,bike,0);
 },handles);
 await page.waitForFunction(({smoke,bike,target})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.peds.entity(smoke)?.car===m.vehicles.entity(bike)&&g.weapons().attachedPeds().some((t:any)=>t.rider===m.peds.entity(target)&&t.hitBounds());
 },handles,{timeout:30000});
 const initial=await page.evaluate(async({train,bike,smoke,target})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const dep='/tests/fixtures/native-render-dependencies.ts';
  const {THREE:{Vector3}}=await import(/* @vite-ignore */ dep);
  const weapons=g.weapons(),bikeBody=m.vehicles.entity(bike).body,rider=m.peds.entity(smoke);
  const bulletLine=weapons.npcBulletLine,npcShot=weapons.npcShot,{fireOffset,weaponRange,accuracy}=weapons.native.infos.get('32:1');
  const rays:{clip:string;flashError:number;originDistance:number;extended:boolean}[]=g.__smoke3Rays=[];
  let pending:{clip:string;hand:import('three').Vector3;source:import('three').Vector3;extended:boolean}|undefined;
  weapons.npcBulletLine=function(from:any,direction:any,range:number,own:any){
   if(own===bikeBody&&rider.driveBy?.target?.handle===target){
    const view=g.occupants().views.get(`script:${bikeBody.handle}:pillion`)?.view;
    const matrix=view?.boneMatrix(24);
    // At accuracy 70 the random endpoint stays within the norm of (+/-0.2, +/-0.1, +/-0.2) times the spread.
    const spreadBound=Math.hypot(.2,.1,.2)*30/accuracy;
    if(matrix&&view.vehicleClip?.startsWith('pass_driveby_'))pending={clip:view.vehicleClip,
     hand:new Vector3(...fireOffset as [number,number,number]).applyMatrix4(matrix),source:new Vector3().copy(from),
     extended:Math.abs(range-3*weaponRange)<=spreadBound+.0001};
   }
   return bulletLine.call(this,from,direction,range,own);
  };
  weapons.npcShot=function(from:any,to:any,weapon:number,hit:boolean){
   if(weapon===32&&pending){
    rays.push({clip:pending.clip,flashError:pending.hand.distanceTo(from),originDistance:pending.source.distanceTo(from),extended:pending.extended});
    pending=undefined;
   }
   return npcShot.call(this,from,to,weapon,hit);
  };
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const start=906219,end=906252,code=new Uint8Array(end-start+2);
  code.set(bytes.subarray(start,end));code.set([0x4e,0],end-start);
  const t=r.start(0,[],{space:code,mission:true}).thread;t.usesMissionCleanup=false;
  const c=m.vehicles.entity(train).carriage;c.timeWhenStoppedAtStation=(g.gameTimeMs()-40000)>>>0;
  w.setTrainSpeed(train,1);w.setTrainCruiseSpeed(train,1);
  w.setPedMaxHealth(target,1000);w.setPedHealth(target,1000);
  t.run(g.gameTimeMs(),100,1);
  return {accuracy:rider.accuracy,weapon:rider.weapon?.type,x:m.vehicles.positionOf(train).x,health:m.peds.healthOf(target)};
 },handles);
 expect(initial).toMatchObject({weapon:32,accuracy:70,health:1000});
 await expect.poll(()=>page.evaluate(({smoke,target,train,initial})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),task=m.peds.entity(smoke)?.driveBy;
  const traced=g.__smoke3Rays.some((ray:{flashError:number;originDistance:number;extended:boolean})=>ray.flashError<.0001&&ray.originDistance>.05&&ray.extended);
  return {moving:Math.abs(m.vehicles.positionOf(train).x-initial.x)>.15,target:task?.target?.handle,traced,damaged:m.peds.healthOf(target)<initial.health};
 },{...handles,initial}),{timeout:10000}).toEqual({moving:true,target:handles.target,traced:true,damaged:true});
 const next=await page.evaluate(target=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(target);
  return m.peds.create(24,108,{x:p.x+12,y:p.y,z:p.z}) as number;
 },handles.target);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h),next);
 await page.evaluate(async({train,next})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const start=904491,end=904523,code=new Uint8Array(end-start+2);
  code.set(bytes.subarray(start,end));code.set([0x4e,0],end-start);
  const t=r.start(0,[],{space:code,mission:true}).thread;t.usesMissionCleanup=false;
  t.locals.setInt32(35*4,next,true);t.locals.setInt32(40*4,train,true);t.run(g.gameTimeMs(),100,1);
 },{train:handles.train,next});
 // A long-lived drive-by has already used up the scanner's cooldown by the time this actor dies.
 await page.waitForFunction(({smoke,target})=>{
  const m=(window as any).__game.missionForProfiling(),task=m.peds.entity(smoke)?.driveBy;
  return task?.target?.handle===target&&task.seconds>=3.2&&m.peds.healthOf(target)>0;
 },handles,{timeout:20000});
 const retarget=await page.evaluate(({smoke,target,next})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  m.runtime.world.setPedHealth(target,0);
  const began=g.gameTimeMs();
  return new Promise<{target:number|undefined;elapsed:number}>(resolve=>{
   const check=()=>{
    const active=m.peds.entity(smoke)?.driveBy?.target?.handle,elapsed=g.gameTimeMs()-began;
    if(active===next||elapsed>=5000)resolve({target:active,elapsed});
    else requestAnimationFrame(check);
   };
   requestAnimationFrame(check);
  });
 },{...handles,next});
 expect(retarget.target).toBe(next);
 expect(retarget.elapsed).toBeLessThan(1000);
 await expect.poll(()=>page.evaluate(h=>(window as any).__game.missionForProfiling().peds.healthOf(h),next),
  {timeout:10000}).toBeLessThan(100);
 expect(errors).toEqual([]);
});

test('SMOKE3 random-train switches gate a Unity Station stop without blocking departure or retirement',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const switches=await page.evaluate(async()=>{
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  return {off:[...bytes.slice(896571,896577),0x4e,0],on:[...bytes.slice(916207,916211),0x4e,0]};
 });
 const toggle=(code:number[])=>page.evaluate(code=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const thread=r.start(0,[],{space:new Uint8Array(code)}).thread;
  thread.run(g.gameTimeMs(),100,1);
  return r.game.disableRandomTrains;
 },code);
 expect(await toggle(switches.off)).toBe(true);
 await page.evaluate(()=>{
  const g=(window as any).__game,fleet=g.fleet();let i=0;
  // Sample the shipped Unity Station node, then use a clockwise approach and the top cruise roll.
  fleet.trainPopulation.randomInt=()=>[330,1,29][i++%3];
  g.placePlayer(1725,24,1932);
 });
 await page.waitForFunction(()=>{
  const state=(window as any).__game.state(),[x,,z]=state.camera.position;
  return state.player.grounded&&!state.terrainHold&&Math.hypot(x-1725,z-1954)<45;
 },undefined,{timeout:60000});
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,fleet=g.fleet();
  const trains=[...fleet.trains].filter((t:any)=>!t.carriage.missionTrain),head=trains.find((t:any)=>t.carriage.isFront) as any;
  return {count:trains.length,position:head?.carriage.position.slice() as [number,number,number]|undefined,speed:head?.carriage.speed,
   cruise:head?.carriage.cruiseSpeed,stop:head?.carriage.timeWhenStoppedAtStation,
   now:g.gameTimeMs(),boarding:trains.filter((t:any)=>t.carriage.passengersCanEnterAndLeave).length,
   stopped:trains.filter((t:any)=>t.carriage.stoppedAtStation).length,
   failures:fleet.snapshot().failures.filter((f:{id:string})=>f.id.includes('train'))};
 });
 const disabledAt=(await read()).now;
 await page.waitForFunction(at=>(window as any).__game.gameTimeMs()>=at+1000,disabledAt);
 expect((await read()).count).toBe(0);
 expect(await toggle(switches.on)).toBe(false);
 await expect.poll(read,{timeout:15000}).toMatchObject({count:3,cruise:44,failures:[]});
 const spawn=await read();
 expect(spawn.position?.[0]).toBeGreaterThan(1850);
 expect(spawn.stop).toBe(0);
 // Keep a direct reference only. Calling GET_DRIVER_OF_CAR would require
 // publishing the ambient train to the script pool before its distance cull.
 const original=await page.evaluateHandle(()=>{
  const g=(window as any).__game,crowd=g.pedestrians();
  const engine=[...g.fleet().trains].find(t=>t.carriage.isFront&&!t.carriage.missionTrain);
  const drivers=[...crowd.seatedPeds()].filter(p=>p.car===engine&&p.seat==='driver'&&!p.offset);
  if(drivers.length!==1||crowd.pedSlotOf(drivers[0])===undefined)throw new Error('Missing ambient engine driver');
  return drivers[0];
 });
 await expect.poll(async()=>{const t=await read();return {arrived:t.stop>0,boarding:t.boarding,count:t.count};},
  {timeout:90000}).toEqual({arrived:true,boarding:3,count:3});
 const arrived=await read();
  expect(arrived.position?.[0]).toBeLessThan(1720);
  expect(arrived.position?.[0]).toBeGreaterThan(1650);
  // Run only SWITCH_RANDOM_TRAINS off this time; the existing train should finish its stop and depart.
 expect(await toggle([...switches.off.slice(0,4),0x4e,0])).toBe(true);
 expect((await read()).count).toBe(3);
  const missionTrain=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.createMissionTrain(10,2278.18,-1144.88,27.51,true));
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),missionTrain);
  await expect.poll(async()=>{const t=await read();return {boarding:t.boarding,stopped:t.stopped,still:Math.abs(t.speed)<.002};},
   {timeout:70000}).toEqual({boarding:0,stopped:3,still:true});
  const closed=await read();
  expect(closed.now-closed.stop).toBeGreaterThanOrEqual(20_000);
  expect(closed.now-closed.stop).toBeLessThan(28_000);
  await expect.poll(async()=>{const t=await read();return {boarding:t.boarding,stopped:t.stopped,moving:t.speed>.1};},
   {timeout:45000}).toEqual({boarding:0,stopped:0,moving:true});
  const departed=await read();
  expect(departed.stop).toBe(arrived.stop);
  expect(departed.now-departed.stop).toBeGreaterThanOrEqual(28_000);
 expect(await original.evaluate(driver=>{
  const g=(window as any).__game,crowd=g.pedestrians();
  return [...crowd.seatedPeds()].includes(driver)&&crowd.pedSlotOf(driver)!==undefined&&g.missionForProfiling().vehicles.handleOf(driver.car)===undefined;
 })).toBe(true);
 await page.evaluate(()=>(window as any).__game.placePlayer(2480,24,1659));
 await expect.poll(read,{timeout:60000}).toMatchObject({count:0,failures:[]});
 await expect.poll(()=>original.evaluate(driver=>{
  const crowd=(window as any).__game.pedestrians();
  return driver.car.disposed&&![...crowd.seatedPeds()].includes(driver)&&crowd.pedSlotOf(driver)===undefined;
 })).toBe(true);
 await original.dispose();
  expect(await page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.exists(h),missionTrain)).toBe(true);
  console.log(JSON.stringify({spawn:{at:spawn.position,speed:spawn.speed},arrived:arrived.position,
   boardingClosedAfterMs:closed.now-arrived.stop,departedAfterMs:departed.now-arrived.stop}));
 expect(errors).toEqual([]);
});

test('a script can seat the player in a stopped engine, drive and leave it',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const h=w.createMissionTrain(10,2278.18,-1144.88,27.51,true);
  await m.vehicles.whenSettled(h);
  w.setTrainSpeed(h,0);w.setTrainCruiseSpeed(h,0);
  w.warpPedIntoCar(1,h);
 });
 const riding=()=>page.evaluate(()=>!!(window as any).__game.fleet().occupiedTrain);
 expect(await riding()).toBe(true);
 await page.keyboard.down('KeyW');
 await page.waitForFunction(()=>Math.abs((window as any).__game.fleet().occupiedTrain?.carriage.speed)>.003,undefined,{timeout:30000});
 await page.keyboard.up('KeyW');
 await page.evaluate(()=>{(window as any).__game.fleet().occupiedTrain.carriage.speed=0;});
 await page.keyboard.press('KeyF');
 await expect.poll(riding).toBe(false);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
 expect(errors).toEqual([]);
});

async function stoppedFreight(){
 const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
 const h=w.createMissionTrain(10,2278.18,-1144.88,27.51,true);
 await m.vehicles.whenSettled(h);
 w.setTrainSpeed(h,0);w.setTrainCruiseSpeed(h,0);
 const t=m.vehicles.entity(h),c=t.carriage,[x,y,z]=c.position,side=t.nativeBody.boundsMax.x+1;
 g.placePlayer(x+c.right[0]*side,z+1,-y-c.right[1]*side);
 return h as number;
}

async function observeCabEntry(h:number){
 const g=(window as any).__game,t=g.missionForProfiling().vehicles.entity(h),start=g.gameTimeMs();
 const angle=(side:string)=>{
  const m=t.root.getObjectByName('door_'+side+'f_dummy').matrix.elements;
  return Math.atan2(m[1],m[0]);
 };
 const clips:string[]=[];
 let right=0,left=0,concurrent=false;
 while(g.gameTimeMs()-start<12000&&(g.fleet().occupiedTrain!==t||t.cabEntry)){
  await new Promise(requestAnimationFrame);
  const cj=g.render().nativeCharacter,driver=g.occupants().views.get(`script:${t.body.handle}:driver`)?.view;
  const clip=cj?.root.visible?cj.snapshot().vehicleClip:undefined;
  if(clip?.startsWith('truck_')&&!clip.startsWith('truck_align')&&clips.at(-1)!==clip)clips.push(clip);
  if(clip==='truck_getin_rhs')right=Math.max(right,angle('r'));
  if(clip==='truck_getin_lhs')left=Math.min(left,angle('l'));
  if(driver?.root.visible&&driver.snapshot().vehicleClip==='truck_getout_lhs'){
   left=Math.min(left,angle('l'));
   concurrent||=clip==='truck_shuffle'&&Math.abs(angle('r'))<.001;
  }
 }
 return {clips,right,left,concurrent,aboard:g.fleet().occupiedTrain===t&&!t.cabEntry,driver:!!t.engineDriver};
}

test('039E protects a Freight driver from manual entry but 036A still replaces him',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const h=await page.evaluate(stoppedFreight);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.playerControl&&g.sim.player.grounded&&g.fleet().trainForEntry()===m.vehicles.entity(h);
 },h,{timeout:20000});
 const driver=await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,ped=w.vehicleDriver(h);
  w.setPedCantBeDraggedOut(ped,true);
  return ped as number;
 },h);
 expect(driver).toBeGreaterThan(1);
 await page.keyboard.press('KeyF');
 const start=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(now=>(window as any).__game.gameTimeMs()>=now+3000,start);
 const read=()=>page.evaluate(({h,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,t=m.vehicles.entity(h);
  return {driver:w.vehicleDriver(h),aboard:g.fleet().occupiedTrain===t,collider:g.sim.playerCollider.isEnabled(),
   seat:w.pedVehicle(driver)??-1,onFoot:g.pedestrians().people.includes(m.peds.entity(driver)),faults:g.state().subsystemFaults};
 },{h,driver});
 expect(await read()).toEqual({driver,aboard:false,collider:true,seat:h,onFoot:false,faults:[]});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,h),h);
 await expect.poll(read).toEqual({driver:1,aboard:true,collider:false,seat:-1,onFoot:true,faults:[]});
 await page.keyboard.press('KeyF');
 await expect.poll(read).toMatchObject({driver:-1,aboard:false,collider:true,faults:[]});
 // Return to the left door of the same empty cab. No second driver or pullout.
 await page.evaluate(h=>{
  const g=(window as any).__game,t=g.missionForProfiling().vehicles.entity(h);
  const foot=t.exitFoot(g.sim.world,-1);
  g.placePlayer(foot.x,foot.y+.05,foot.z);
 },h);
 await page.waitForFunction(h=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&g.fleet().trainForEntry()===g.missionForProfiling().vehicles.entity(h);
 },h,{timeout:12000});
 await page.keyboard.press('KeyF');
 const cab=await page.evaluate(observeCabEntry,h);
 console.log('Empty Freight cab',JSON.stringify(cab));
 expect(cab).toMatchObject({aboard:true,driver:false,concurrent:false,clips:['truck_open_lhs','truck_getin_lhs','truck_closedoor_lhs']});
 expect(cab.left).toBeCloseTo(-.4*Math.PI,5);
 expect(await read()).toMatchObject({driver:1,aboard:true,collider:false,faults:[]});
});

test.describe('touch boarding',()=>{
 test.use({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
 test('enter boards the pictured train and the driver cannot fire or cycle a pistol',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/?touch=1');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  const h=await page.evaluate(stoppedFreight);
  const enter=page.locator('.touch-button.enter');
  await expect(enter).toBeVisible({timeout:30000});
  await expect.poll(()=>page.evaluate(()=>{
   const g=(window as any).__game;
   return {train:!!g.touchEntryVehicle()?.train,grounded:g.sim.player.grounded,control:g.missionForProfiling().playerControl};
  }),{timeout:12000}).toEqual({train:true,grounded:true,control:true});
  await enter.tap();
  // CJ enters from the passenger side. The driver leaves on his own
  // side while CJ shuffles across, after CJ has closed the right door.
  const cab=await page.evaluate(observeCabEntry,h);
  console.log('Freight cab',JSON.stringify(cab));
  expect(cab).toMatchObject({aboard:true,driver:false,concurrent:true});
  expect(cab.clips).toEqual([
   'truck_open_rhs','truck_getin_rhs','truck_closedoor_rhs','truck_shuffle',
  ]);
  expect(cab.right).toBeCloseTo(.4*Math.PI,5);
  expect(cab.left).toBeCloseTo(-.4*Math.PI,5);
  const ammo=()=>page.evaluate(()=>{
   const inv=(window as any).__game.weapons().inventory,a=inv.ammo.get(22);
   return {selected:inv.selected,ammo:a.clip+a.reserve};
  });
  await page.evaluate(()=>{const inv=(window as any).__game.weapons().inventory;inv.give(22,100);inv.select(22);});
  const before=await ammo();
  expect(before.selected).toBe(22);
  await page.keyboard.down('ControlLeft');await page.waitForTimeout(500);await page.keyboard.up('ControlLeft');
  await page.keyboard.press('KeyE');await page.waitForTimeout(250);
  expect(await ammo()).toEqual(before);
  // The keyboard hides the touch controls until the next screen tap.
  await page.touchscreen.tap(420,180);
  await enter.tap({timeout:5000});
  await expect.poll(()=>page.evaluate(()=>!!(window as any).__game.fleet().occupiedTrain)).toBe(false);
 });
});
