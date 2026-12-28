import {test,expect,type Page} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const emergency=(page:Page)=>page.evaluate(()=>(window as any).__game.state().emergency);

const deathModes=['ignition','moving wreck','stopped wreck','wrecked warning'] as const;
for(const model of [407,416])for(const scenario of model===407?[...deathModes,'cold ignition' as const]:deathModes)test(`${model===407?'fire engine':'ambulance'}: ${scenario} crew death`,async({page})=>{
 test.setTimeout(120000);
 const mode=scenario==='cold ignition'?'ignition':scenario;
 let releaseStats:(()=>void)|undefined,held=false;
 if(scenario==='cold ignition'){
  // Keep the pedestrian catalog pending until the passenger has actually left the cab.
  const manifest=await (await page.request.get('/play/world/manifest.json')).json() as {resources:{path:string;packed?:{file:string}}[]};
  const stats=manifest.resources.find(r=>r.path==='data/pedstats.dat')!;
  const gate=new Promise<void>(resolve=>{releaseStats=resolve;});
  await page.route(`**/play/world/${stats.packed?.file??'files/'+stats.path}`,async route=>{
   held=true;
   await gate;
   if(!page.isClosed())await route.continue();
  });
  page.once('close',()=>releaseStats?.());
 }
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect.poll(async()=>(await emergency(page))?.ready,{timeout:60000}).toBe(true);
 await page.evaluate(model=>{
  const g=(window as any).__game,e=g.emergency();
  const x=2480,z=1668,y=g.groundAt(x,z,50)+.55,placement=e.emergencyPlacement;
  // Near enough that the bodies stay: past 25 m the game drops people the camera does not see.
  g.placePlayer(x+10,g.groundAt(x+10,z+10,50)+.025,z+10);
  e.emergencyPlacement=()=>({position:{x,y,z},heading:0});
  e.scriptGenerate(model,{x:x+30,y:-z,z:y});
  g.__terminalEmergency={placement,x,y,z,exits:[],event:0};
 },model);
 await page.waitForFunction(model=>{
  const g=(window as any).__game,e=g.emergency(),crew=model===407?e.trucks.at(-1):e.units.at(-1);
  return !!crew?.car.onIgnition;
 },model);
 await page.evaluate(async ({model,mode})=>{
  const g=(window as any).__game,e=g.emergency(),m=g.missionForProfiling(),a=m.adapterRef,s=g.__terminalEmergency;
  e.emergencyPlacement=s.placement;
  const crew=model===407?e.trucks.at(-1):e.units.at(-1),car=crew.car;
  await e.clips.load(car.animGroup);
  s.crew=crew;
  const vehicle=m.vehicles.handleFor(car,model),driver=m.runtime.world.vehicleDriver(vehicle);
  if(driver<=1)throw new Error('Expected an emergency driver handle');
  s.driver=driver;
  if(model===407||mode==='moving wreck')a.setCharForceDieInCar(driver,true);
  const release=e.onSeatDiesAfterExit,dispatch=e.vehicleOnFire.bind(e);
  e.onSeatDiesAfterExit=(source:unknown,...args:[unknown,{x:number;y:number;z:number},unknown,unknown])=>{
   if(source===car){s.exits.push(args[1]);s.exitMs=g.gameTimeMs()-s.fireMs;}
   release(source,...args);
  };
  e.vehicleOnFire=(source:unknown)=>{
   dispatch(source);
   if(source===car&&s.event===0){s.fireMs=g.gameTimeMs();s.event=a.getCharHighestPriorityEvent(driver);}
  };
  g.placeFleetCar(`handle:${car.body.handle}`,s.x,s.y,s.z,0);
  car.holdForEntry=true;
  if(mode!=='ignition'){
   car.onIgnition(car);
   if(mode==='wrecked warning')car.wrecked=true;
   else{
    const game=m.runtime.game,modelId=g.pedestrians().modelIdByName(crew.model);
    const before=game.modelsKilledByPlayer(modelId);
    car.blowUp();s.event=a.getCharHighestPriorityEvent(driver);
    s.credits=game.modelsKilledByPlayer(modelId)-before;
   }
   if(mode!=='moving wreck'){
    car.body.setLinvel({x:0,y:0,z:0},true);
    car.body.setAngvel({x:0,y:0,z:0},true);
   }
  }
  else car.health=0;
 },{model,mode});
 if(scenario==='cold ignition'){
  try{
   const exit=await page.waitForFunction(()=>{
    const g=(window as any).__game,s=g.__terminalEmergency;
    if(s.exits.length)return {ready:g.state().pedestrians.ready,elapsed:s.exitMs,count:s.exits.length,event:s.event,wrecked:s.crew.car.wrecked};
   },undefined,{timeout:8000});
   const result=(await exit.jsonValue())!;
   expect(held).toBe(true);
   expect(result).toMatchObject({ready:false,count:1,event:79,wrecked:false});
   // truck_getout_rhs lasts 0.8 s. The exit finishes on the following physics tick.
   expect(result.elapsed).toBeGreaterThanOrEqual(800);
   expect(result.elapsed).toBeLessThanOrEqual(834);
  }finally{releaseStats?.();}
 }
 if(mode==='moving wreck'||mode==='stopped wreck'){
  expect(await page.evaluate(()=>(window as any).__game.__terminalEmergency.credits)).toBe(2);
 }
 if(mode==='moving wreck'){
  await expect.poll(()=>page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),{crew,driver,exits,event}=g.__terminalEmergency,car=crew.car;
   const ped=m.peds.entity(driver);
   return {health:ped?.health,stillRegistered:m.world.scriptPedAlive(ped),blast:car.pendingExplosion,wrecked:car.wrecked,event,exits:exits.length,
    scorched:g.emergency().poses().filter((p:any)=>p.car===car&&p.scorched).map((p:any)=>p.seat)};
  }),{timeout:8000}).toEqual({health:0,stillRegistered:true,blast:false,wrecked:true,event:35,exits:0,scorched:model===407?[0,1]:[0,2]});
  return;
 }
 await expect.poll(()=>page.evaluate(({model,mode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{crew,driver,exits,event}=g.__terminalEmergency,car=crew.car;
  const people=g.pedestrians().people;
  const bodies=exits.filter((at:{x:number;z:number})=>people.some((ped:any)=>{
   const p=ped.actor.player.position;
   return ped.health<=0&&!!ped.renderScorched===(mode==='stopped wreck')&&ped.pedType===(model===407?'FIREMAN':'MEDIC')&&Math.hypot(p.x-at.x,p.z-at.z)<1;
  })).length;
  const ped=m.peds.entity(driver);
  return {out:car.driverOut,dead:ped?.health===0,foot:!!ped?.actor,blast:car.pendingExplosion,wrecked:car.wrecked,event,bodies};
 },{model,mode}),{timeout:8000}).toEqual({out:model===416,dead:true,foot:model===416,blast:false,
  wrecked:mode!=='ignition',event:mode==='stopped wreck'?35:79,bodies:model===407?1:2});
});

test('a fire engine retains its driving route for a nearby replacement fire',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldEmergency},{ScriptCarMissions}]=await Promise.all(
   ['/src/simulation/WorldEmergency.ts','/src/simulation/ScriptCarMissions.ts'].map(p=>import(/* @vite-ignore */ p)));
  const position={x:0,y:0,z:0},car={car:{body:{translation:()=>position}}};
  const fire=(x:number)=>({active:true,position:{x,y:0,z:0},beingExtinguished:false});
  const first=fire(60),near=fire(65),far=fire(65.01);
  const driving=new ScriptCarMissions(()=>undefined);
  const e=Object.assign(Object.create(WorldEmergency.prototype),{driving,fires:{fires:[first,near,far]},stepDeadDriver:()=>false});
  const truck={car,fire:first};
  e.truckDriveToFire(truck,first);
  const initial=driving.missions.get(car);
  first.beingExtinguished=true;
  e.stepTruck(truck,1/60);
  const close={target:e.fires.fires.indexOf(truck.fire),sameRoute:driving.missions.get(car)===initial,driveX:driving.missions.get(car).goal.x};
  near.beingExtinguished=true;
  e.stepTruck(truck,1/60);
  const distant={target:e.fires.fires.indexOf(truck.fire),sameRoute:driving.missions.get(car)===initial,driveX:driving.missions.get(car).goal.x};
  return {close,distant};
 });
 expect(result.close).toEqual({target:1,sameRoute:true,driveX:60});
 expect(result.distant).toEqual({target:2,sameRoute:false,driveX:65.01});
});

test('a fire engine stops spraying outside active physics before it looks for another fire',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldEmergency},{ScriptCarMissions}]=await Promise.all(
   ['/src/simulation/WorldEmergency.ts','/src/simulation/ScriptCarMissions.ts'].map(p=>import(/* @vite-ignore */ p)));
  let enabled=true;
  const car={car:{body:{translation:()=>({x:0,y:0,z:0}),isEnabled:()=>enabled,isDynamic:()=>true}}};
  const fire={active:true,position:{x:10,y:0,z:0},beingExtinguished:false};
  const next={...fire,position:{x:40,y:0,z:0}};
  const driving=new ScriptCarMissions(()=>undefined);
  const truck={car,fire,mission:'cannon'};
  const e=Object.assign(Object.create(WorldEmergency.prototype),{trucks:[truck],driving,fires:{fires:[fire,next]},stepDeadDriver:()=>false});
  const physics=e.cannons().length;
  enabled=false;
  const streamedOut=e.cannons().length;
  e.stepTruck(truck,1/60);
  const between={mission:truck.mission,stillOld:truck.fire===fire};
  fire.active=false;enabled=true;
  e.stepTruck(truck,1/60);
  return {physics,streamedOut,between,next:{mission:truck.mission,found:truck.fire===next}};
 });
 expect(result).toEqual({physics:1,streamedOut:0,between:{mission:'cannonDone',stillOld:true},next:{mission:'toFire',found:true}});
});

test('a fire engine finishes driving to a burned-out fire before taking the next call',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldEmergency},{ScriptCarMissions}]=await Promise.all(
   ['/src/simulation/WorldEmergency.ts','/src/simulation/ScriptCarMissions.ts'].map(p=>import(/* @vite-ignore */ p)));
  const position={x:0,y:0,z:0},car={car:{body:{translation:()=>position}}};
  const first={active:true,position:{x:60,y:0,z:0},beingExtinguished:false};
  const next={...first,position:{x:80,y:0,z:0}};
  const driving=new ScriptCarMissions(()=>undefined);
  const truck={car,fire:first};
  const e=Object.assign(Object.create(WorldEmergency.prototype),{trucks:[truck],driving,fires:{fires:[first,next]},stepDeadDriver:()=>false});
  e.truckDriveToFire(truck,first);
  const route=driving.missions.get(car);
  const tick=()=>e.stepTruck(truck,1/60);
  first.active=false;
  tick();
  const enRoute=truck.fire===first&&driving.missions.get(car)===route;
  position.x=36;
  tick();
  const arrival={mission:Reflect.get(truck,'mission'),spraying:e.cannons().length};
  tick();
  tick();
  return {enRoute,arrival,next:truck.fire===next&&driving.missions.get(car)?.goal.x===80};
 });
 expect(result).toEqual({enRoute:true,arrival:{mission:'cannon',spraying:0},next:true});
});

test('a responding fire engine has its own audible jet while CJ is on foot',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 await expect.poll(async()=>(await emergency(page))?.ready,{timeout:30000}).toBe(true);
 await page.evaluate(()=>{
  const g=(window as any).__game,e=g.emergency(),w=g.weapons();
  // Keep the crew within earshot. Only the initial road placement is staged.
  const x=2480,z=1668,y=g.groundAt(x,z,50)+.65;
  g.placePlayer(x+8,g.groundAt(x+8,z+5,50)+.025,z+5);
  const fire={x:x+15,y:-z,z:g.groundAt(x+15,z,50)+.25};
  w.fires.startFire(fire,120000,0,{nowMs:w.nowMs,random:Math.random});
  const placement=e.emergencyPlacement;
  e.emergencyPlacement=()=>{e.emergencyPlacement=placement;return {position:{x,y,z},heading:0};};
  e.scriptGenerate(407,fire);
 });
 const spray=await page.waitForFunction(()=>{
  const g=(window as any).__game,truck=g.emergency().cannons()[0]?.car;
  if(!truck)return;
  const s=g.state(),slots=s.waterCannon.slots,i=slots.findIndex((slot:any)=>slot.drawn>0&&slot.sections>8);
  const audio=s.audio.native.waterCannon.slots[i];
  if(!audio?.jetPosition||audio.playing<2)return;
  const node=truck.car.frameWorldPosition('misc_a'),p=audio.jetPosition;
  return {occupied:!!g.fleet().occupied,model:truck.modelId,playing:audio.playing,vertices:slots[i].drawn,
   offset:Math.hypot(p.x-node.x,p.y+node.z,p.z-node.y)};
 },undefined,{timeout:30000});
 const sample=(await spray.jsonValue())!;
 expect(sample).toMatchObject({occupied:false,model:407});
 expect(sample.offset).toBeCloseTo(1.2,1);
 console.log('Responding engine',JSON.stringify(sample));
});

// GenerateEmergencyServicesCar's fire engine (iOS dispatch trace): three ambient fires bring one with
// its siren on; CTaskComplexDriveFireTruck drives it to within 25 units of the nearest, and CTaskComplexUseWaterCannon's
// FireTruckControl turns the nozzle onto the fire and puts it out (CFire::ExtinguishWithWater).
test('three fires in Grove Street bring a fire engine whose cannon puts them out',async({page})=>{
 test.setTimeout(420000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await expect.poll(async()=>(await emergency(page))?.ready,{timeout:60000}).toBe(true);
 // Three world fires in the street west of CJ (native axes), burning two minutes.
 await page.evaluate(()=>{const g=(window as any).__game,w=g.weapons(),p=g.sim.player.position;
  for(const dx of [-14,-17,-20])w.fires.startFire({x:p.x+dx,y:-p.z,z:p.y-.9},120000,0,{nowMs:w.nowMs,random:Math.random});});
 expect(await page.evaluate(()=>(window as any).__game.weapons().fires.active.length)).toBeGreaterThanOrEqual(3);
 // The 35-second native cooldown uses game time, which can advance slower than wall time under headless rendering.
 await page.waitForFunction(()=>{const e=(window as any).__game.emergency();return e.trucks.length>0||e.seconds*1000>e.lastFireTruckMs+35000;},undefined,{timeout:120000});
 await expect.poll(async()=>{const s=await page.evaluate(()=>{const g=(window as any).__game,e=g.emergency();return {trucks:e.trucks.length,seconds:e.seconds,enabled:e.enabled(),wanted:e.wanted(),outside:e.outside(),busy:e.gameLogicBusy(),level:e.level(),cars:g.fleet().cars.size,fires:g.weapons().fires.fires.filter((f:any)=>f.active&&!f.script).length,error:e.error??null};});writeFileSync(test.info().outputPath('emergency-fire-truck-dispatch.json'),JSON.stringify(s,null,2));return s.trucks;},{timeout:60000}).toBeGreaterThan(0);
 expect((await emergency(page)).trucks[0].siren).toBe(true);
 // The truck reaches its 25 units and turns its cannon on.
 const cannon=await page.waitForFunction(()=>{
  const e=(window as any).__game.emergency(),truck=e.trucks[0];
  if(truck?.mission!=='cannon'||!e.cannons().some((c:any)=>c.car===truck.car))return false;
  const out=truck.car.driverOut;
  try{
   truck.car.driverOut=true;
   return {running:true,spraysWithoutDriver:e.cannons().some((c:any)=>c.car===truck.car)};
  }finally{truck.car.driverOut=out;}
 },undefined,{timeout:150000});
 expect(await cannon.jsonValue()).toEqual({running:true,spraysWithoutDriver:false});
 await page.waitForTimeout(3000);
 await page.evaluate(()=>{const g=(window as any).__game,t=g.state().emergency.trucks[0],me=g.state().player.position;g.render().yaw=Math.atan2(t.position.x-me.x,t.position.z-me.z)+Math.PI;});
 await page.waitForTimeout(1500);
 await page.screenshot({path:'artifacts/emergency-fire-truck.png'});
 // The water puts the fire it is turned on out long before its two minutes are up. (A fire the jet only grazed stays
 // m_IsBeingExtinguished, which FindNearestFire passes over, so the truck may leave it to burn down, as in the original.)
 await expect.poll(async()=>page.evaluate(()=>(window as any).__game.weapons().fires.active.length),{timeout:90000,intervals:[1000]}).toBeLessThan(3);
 expect(errors).toEqual([]);
});

// CREATE_EMERGENCY_SERVICES_CAR (CRASH1's fire engine, ScriptGenerateOneEmergencyServicesCar): one is made on a road out
// of sight and drives with its siren to the script's point; with no fire there it goes back to its rounds.
test('a script\'s fire engine arrives with its siren and both firefighters escape without pedestrian nodes',async({page})=>{
 test.setTimeout(420000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await expect.poll(async()=>(await emergency(page))?.ready,{timeout:60000}).toBe(true);
 // The point: the street twenty units west of CJ (native axes).
 const goal=await page.evaluate(()=>{const g=(window as any).__game,p=g.sim.player.position,goal={x:p.x-20,y:-p.z,z:p.y};
  g.missionForProfiling().adapterRef.createEmergencyServicesVehicle(407,goal.x,goal.y,goal.z);return goal;});
 // GenerateOneEmergencyServicesCar's tries for a crossing of the 160-unit circle can all miss in Grove Street's grid
 // (about a third of calls here), and then the command makes nothing; the spec asks again, as a script's loop would.
 let asked=Date.now();
 await expect.poll(async()=>{const n=(await emergency(page)).trucks.length;
  if(!n&&Date.now()-asked>8000){asked=Date.now();await page.evaluate(g=>(window as any).__game.missionForProfiling().adapterRef.createEmergencyServicesVehicle(407,g.x,g.y,g.z),goal);}
  return n;},{timeout:90000,intervals:[1000]}).toBeGreaterThan(0);
 const first=(await emergency(page)).trucks[0];
 expect(first.mission).toBe('toPoint');expect(first.siren).toBe(true);
 const away=(t:any)=>Math.hypot(t.position.x-goal.x,-t.position.z-goal.y);
 // It arrives (within the 25 units FIRETRUCK_TARGET_RADIUS) and, finding no fire, wanders with the siren off.
 await expect.poll(async()=>(await emergency(page)).trucks[0]?.mission,{timeout:180000,intervals:[1000]}).toBe('wander');
 expect(away((await emergency(page)).trucks[0])).toBeLessThan(away(first));
 expect((await emergency(page)).trucks[0].siren).toBe(false);
 await page.evaluate(handle=>{
  const g=(window as any).__game,truck=g.emergency().trucks.find((t:any)=>t.car.body.handle===handle);
  if(!truck)throw new Error('Fire engine disappeared before ignition');
  const emergency=g.emergency(),crowd=g.pedestrians(),hear=crowd.hearSoundQuiet.bind(crowd);
  const m=g.missionForProfiling(),a=m.adapterRef,vehicle=m.vehicles.handleFor(truck.car,truck.car.modelId);
  const driver=m.runtime.world.vehicleDriver(vehicle);
  if(driver<=1)throw new Error('Expected a script handle for the firefighter');
  const group=a.createGroup(0);a.setGroupLeader(group,1);a.setGroupMember(group,driver);
  g.__fireEngineDriverGroup={group,driver};
  const fire=emergency.vehicleOnFire.bind(emergency);g.__fireEngineEvents=[];
  emergency.vehicleOnFire=(candidate:unknown)=>{
   fire(candidate);
   if(candidate===truck.car)g.__fireEngineEvents.push(a.getCharHighestPriorityEvent(driver));
  };
  const crew=[m.peds.entity(driver),emergency.vitals(truck,1)];
  crowd.nearestNode=()=>undefined;g.__fireEngineDoorSounds=[];
  crowd.hearSoundQuiet=(event:{source:unknown;level:number})=>{
   const seat=crew.indexOf(event.source);
   if(seat>=0)g.__fireEngineDoorSounds.push([seat,event.level]);
   hear(event);
  };
  g.__burningFireEngine=truck.car;truck.car.health=249;
 },first.handle);
 const escapes=()=>page.evaluate(()=>{
  const g=(window as any).__game,car=g.__burningFireEngine;
  const escaping=g.pedestrians().people.filter((p:any)=>p.lastVehicle===car&&p.health>0&&!p.crew&&p.fleePlayer?.safe===15&&p.flee>0);
  return {out:car.driverOut,fleeing:escaping.filter((p:any)=>Math.hypot(p.actor.player.position.x-p.fleePlayer.tracked.start.x,
   p.actor.player.position.z-p.fleePlayer.tracked.start.z)>2).length};
 });
 await expect.poll(escapes,{timeout:15000}).toEqual({out:false,fleeing:1});
 await page.evaluate(()=>{(window as any).__game.__burningFireEngine.health=1000;});
 await page.waitForFunction(()=>(window as any).__game.__burningFireEngine.burnTimer===0);
 await page.evaluate(()=>{
  const g=(window as any).__game,{group,driver}=g.__fireEngineDriverGroup;
  g.missionForProfiling().adapterRef.setGroupLeader(group,driver);g.__burningFireEngine.health=249;
 });
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{driver}=g.__fireEngineDriverGroup;
  return {out:g.__burningFireEngine.driverOut,materialized:!!m.peds.entity(driver)?.actor,sounds:g.__fireEngineDoorSounds.toSorted(),events:g.__fireEngineEvents};
 }),{timeout:15000}).toEqual({out:true,materialized:true,sounds:[[0,60],[1,60]],events:[0,79]});
 expect(errors).toEqual([]);
});
