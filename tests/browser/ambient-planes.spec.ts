import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {publishPassengers} from './trafficPassengers';

async function stage(page:Page,desert:boolean){
 if(desert)await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,cityUnlocked:3,ownedProperties:[['3411,20245',80000]],
  savedLocation:{x:640.75,y:2451.375,z:30.05,heading:0,timeMinutes:720},flyingSkill:600,
  flightSchool:{bestScores:Array(10).fill(85),unlocked:12,selected:12,introduced:true,licenceNoticeShown:true},
  flightSchoolStory:{stage:6,hasStoryMarker:true},
 })));
 await page.goto(desert?'/?area=verdant-meadows':'/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 if(desert){
  await page.waitForFunction(()=>{
   const g=(window as any).__game,s=g?.state();
   return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&Math.abs(s.player.position.x-640.75)<2&&
    g.weather().region===4&&g.missionForProfiling()&&!g.missionForProfiling().playerOnAMission();
  });
 }else{
  await endStoryMission(page);
  await stageGroveStreet(page);
 }
}

for(const model of [0,577,497,520])test(
 !model?'DESERT6 suppresses ambient traffic, resumes after cooldown, and leaves a script aircraft intact':
 model===520?'a four-star pilot draws a Hydra through the shared switch and keeps the Dodo after shutdown':
 `0923 preserves a pending model ${model} until enabled and removes its flight on shutdown`,async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 // The small planes start 140 m away. At 4:3 the native 70° removal
 // radius is 148.75 m. The widescreen contrast is tested separately.
 if(!model)await page.setViewportSize({width:960,height:720});
 if(model===577)await page.setViewportSize({width:1280,height:720});
 await stage(page,!model);
 if(model===520)await page.waitForFunction(()=>(window as any).__game.police()?.snapshot().ready);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,fleet=g.fleet(),scheduler=fleet.ambientAircraft;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const ambient=()=>[...fleet.planes].filter(p=>p.ambientFlight);
  const state=()=>({enabled:r.game.ambientPlanes,pending:scheduler.pendingModel??null,count:ambient().length});
  const run=(ops:Uint8Array|number[])=>{
   const space=new Uint8Array([...ops,0x4e,0]);
   r.start(0,[],{space}).thread.run(g.gameTimeMs(),100,0);
  };
  const toggle=(enabled:boolean)=>{
   // DESERT6's setup and cleanup issue these four-byte commands beside separate weather changes.
   const at=enabled?1981426:1980837;
   run(bytes.subarray(at,at+4));
   return state();
  };
  const wait=async(frames:number)=>{
   const until=g.gameFrame()+frames;
   while(g.gameFrame()<until)await new Promise(requestAnimationFrame);
  };
  const dodo=async()=>{
   const p=g.sim.player.position;
   const h=m.vehicles.create(593,{x:p.x+35,y:-p.z,z:p.y+80},0);
   if(!await m.vehicles.whenSettled(h))throw Error('The script Dodo did not spawn');
   w.planeStartsInAir(h);
   w.freezeVehiclePosition(h,true);
   return h;
  };
  toggle(false);
  if(model===577){
   // At 16:9 a held 50° lens gives ~61° for removal, keeping the
   // AT-400's 340 m approach within the ~361 m limit.
   const path='/src/engine/scmOpcodes.ts',{scmOpcode}=await import(path);
   const op=(name:string)=>[scmOpcode(name)&255,scmOpcode(name)>>8];
   const float=(n:number)=>[6,...new Uint8Array(new Float32Array([n]).buffer)];
   run([...op('SET_FIXED_CAMERA_POSITION'),...[2510,-1684,18,0,0,0].flatMap(float),
    ...op('POINT_CAMERA_AT_POINT'),...[2510,-1660,30].flatMap(float),4,2,
    ...op('CAMERA_SET_LERP_FOV'),...float(50),...float(50),5,0x30,0x75,4,0]);
  }
  let retained:number|undefined;
  if(model===520){
   retained=await dodo();
   w.warpPedIntoCar(1,retained);
   if(w.pedVehicle(1)!==retained)throw Error('CJ did not take the Dodo');
   r.game.setMaximumWantedLevel(6);
   g.police().law.setLevel(4);
  }
  // Exercise the real selector in the desert and at four stars. For the
  // AT-400 and Police Maverick, stage a model already waiting for publication.
  const asset=model?fleet.scriptVehicleModel(model):undefined,owner={};
  if(asset)await asset.retain(owner);
  // Draw the car pool on the cleared street, as well as below with a driver.
  if(model===497)scheduler.rand=()=>0;
  if(model===577||model===497)scheduler.pendingModel=model;
  else scheduler.lastGeneration=(g.gameTimeMs()-(model===520?60001:120001))>>>0;
  const generation=scheduler.lastGeneration;
  await wait(36);
  const off=state(),fov=g.render().activeCameraFov,drawFov=g.render().drawFov;
  if(scheduler.lastGeneration!==generation)throw Error('Clock advanced with 0923 off');
  if(!model)scheduler.lastGeneration=g.gameTimeMs();
  const on=toggle(true);
  let cooling;
  if(!model){
   await wait(68);
   cooling=state();
   scheduler.lastGeneration=(g.gameTimeMs()-120001)>>>0;
  }
  const until=g.gameFrame()+180;
  while(!ambient().length&&g.gameFrame()<until)await new Promise(requestAnimationFrame);
  const plane=ambient()[0];
  if(!plane)throw Error('No flight '+JSON.stringify({model,off,on,cooling,now:state(),region:g.weather().region,
   fleet:[...fleet.planes].map(p=>p.modelId),faults:g.state().subsystemFaults}));
  const p=plane.body.translation(),born=state(),published=scheduler.lastGeneration;
  asset?.release(owner);
  const live=()=>{
   if(plane.disposed||!plane.body.isValid())throw Error('Lost ambient aircraft '+plane.modelId);
   const q=plane.body.translation();
   return {model:plane.modelId,mission:(plane.heliPilot??plane.planePilot)?.mission,altitude:q.y,
    command:plane.autopilot&&['throttle','pitch','roll','rudder'].every(key=>Number.isFinite(plane.autopilot[key])),
    collision:[...plane.physical.sources.keys()].some(k=>g.sim.world.getCollider(k).isEnabled()),
    moved:Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z),engine:plane.engineOn,autopilot:!!plane.autopilot,
    airborne:!plane.grounded,rendered:!!plane.root.parent,enabled:plane.body.isEnabled(),player:plane.occupied};
  };
  await wait(10);
  const first=live();
  await wait(80);
  const flight=live();
  retained??=await dodo();
  const other=m.vehicles.entity(retained),offAgain=toggle(false);
  const released=plane.disposed&&!plane.body.isValid()&&!fleet.planes.has(plane)&&!plane.root.parent;
  await wait(36);
  return {off,on,cooling,born,first,flight,offAgain,released,after:state(),fov,drawFov,
   clock:published>0&&published===scheduler.lastGeneration,
   kept:other.body.isValid()&&fleet.planes.has(other)&&m.vehicles.entity(retained)===other,
   stillPilot:model!==520||w.pedVehicle(1)===retained,faults:g.state().subsystemFaults};
 },model);
 console.log('Aircraft',model,JSON.stringify(result));
 const pending=model===577||model===497?model:null;
 expect(result.off).toEqual({enabled:false,pending,count:0});
 expect(result.on).toEqual({enabled:true,pending,count:0});
 if(!model){
  expect(result.cooling).toEqual(result.on);
  expect(result.drawFov).toBeCloseTo(70,2);
 }
 if(model===577){
  expect(result.fov).toBe(50);
  expect(result.drawFov).toBeCloseTo(61,2);
 }
 expect(result.born).toEqual({enabled:true,pending:null,count:1});
 for(const sample of [result.first,result.flight]){
  expect(model?[model]:[476,511,512]).toContain(sample.model);
  expect(model===497?[38,39]:model===520?[59]:[36]).toContain(sample.mission);
  expect(sample).toMatchObject({engine:true,autopilot:true,command:true,collision:model!==577,
   airborne:true,rendered:true,enabled:true,player:false});
  expect(sample.altitude).toBeGreaterThan(0);
 }
 expect(result.flight.moved).toBeGreaterThan(10);
 expect(result.offAgain).toEqual({enabled:false,pending:null,count:0});
 expect(result.after).toEqual(result.offAgain);
 expect(result).toMatchObject({released:true,kept:true,stillPilot:true,clock:true,faults:[]});
 expect(errors).toEqual([]);
});

test('at 16:9 an offscreen Rustler is removed on its publication frame and retains the cooldown timestamp',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1280,height:720});
 await stage(page,true);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,fleet=g.fleet(),scheduler=fleet.ambientAircraft,render=g.render();
  const model=fleet.scriptVehicleModel(476),owner={};
  await model.retain(owner);
  // Place the 140 m spawn on the opposite side from the camera's look
  // direction. Sampling once per render would miss same-frame removal.
  const forward=()=>render.camera.getWorldDirection(render.camera.position.clone());
  scheduler.rand=()=>{
   const d=forward();
   return (360+Math.round(Math.atan2(d.z,-d.x)*180/Math.PI))%360;
  };
  const ambient=()=>[...fleet.planes].filter(p=>p.ambientFlight);
  const publish=scheduler.published.bind(scheduler),remove=fleet.removePlane.bind(fleet);
  let plane:any,frame=-1,removed=-1,clock=-1,count=0,range=0,dot=0;
  const start=scheduler.lastGeneration;
  scheduler.published=(now:number)=>{
   publish(now);
   count++;
   [plane]=ambient();
   const p=plane.body.translation(),focus=g.sim.worldFocus,d=forward(),x=p.x-focus.x,z=p.z-focus.z;
   range=Math.hypot(x,z);
   dot=(x*d.x+z*d.z)/range;
   frame=g.gameFrame();
   clock=now>>>0;
  };
  fleet.removePlane=(p:any)=>{
   if(p===plane)removed=g.gameFrame();
   return remove(p);
  };
  scheduler.pendingModel=476;
  const until=g.gameFrame()+160;
  while(!count&&g.gameFrame()<until)await new Promise(requestAnimationFrame);
  model.release(owner);
  const next=g.gameFrame()+68;
  while(g.gameFrame()<next)await new Promise(requestAnimationFrame);
  return {frame,removed,start,clock,last:scheduler.lastGeneration,count,range,dot,model:plane?.modelId,
   fov:render.activeCameraFov,drawFov:render.drawFov,aspect:render.camera.aspect,pending:scheduler.pendingModel??null,
   disposed:plane?.disposed&&!plane.body.isValid(),alive:ambient().length,faults:g.state().subsystemFaults};
 });
 console.log('Wide Rustler',JSON.stringify(result));
 expect(result).toMatchObject({model:476,fov:70,count:1,pending:null,alive:0,disposed:true,faults:[]});
 expect(result.aspect).toBeCloseTo(16/9,3);
 expect(result.drawFov).toBeCloseTo(81,2);
 expect(result.range).toBeCloseTo(140,2);
 expect(result.dot).toBeLessThan(-.8);
 expect(result.removed).toBe(result.frame);
 expect(result.clock).toBeGreaterThan(result.start);
 expect(result.last).toBe(result.clock);
});

test('a Police Maverick follows a civilian car, startles its driver and departs on loss of the target',async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 // Let the road controller publish the Greenwood and its driver, then
 // hold it on Grove Street for reproducible target and range checks.
 await publishPassengers(page,0,{modelId:492});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,fleet=g.fleet(),traffic=g.traffic(),car=g.passengerCar,body=car.car.body;
  const driver=traffic.scriptDriverInSeat(car),scheduler=fleet.ambientAircraft;
  if(!driver||car.missionCar||!car.trafficOrigin)throw Error('Expected a civilian driver');
  traffic.noSpawn=()=>true;
  for(const other of fleet.cars)if(other!==car&&other.trafficOrigin)fleet.removeTrafficCar(other);
  // Vehicle forward points west toward CJ. Draw angle 0 (east of CJ)
  // and the even target class (cars) without changing global randomness.
  body.setRotation({x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
  scheduler.rand=()=>0;
  scheduler.pendingModel=497;
  const wait=async(frames:number,done:()=>boolean=()=>false)=>{
   const until=g.gameFrame()+frames;
   while(!done()&&g.gameFrame()<until)await new Promise(requestAnimationFrame);
  };
  const helicopter=()=>[...fleet.planes].find(p=>p.ambientFlight);
  await wait(160,()=>!!helicopter());
  const plane=helicopter(),pilot=plane?.heliPilot;
  if(!pilot)throw Error('Ambient helicopter did not start');
  const sample=()=>{
   const target=body.translation(),p=plane.body.translation(),[x,y,z]=pilot.destination;
   return {mission:pilot.mission,range:Math.hypot(p.x-target.x,p.z-target.z),
    delta:Math.hypot(x-target.x,y+target.z,z-target.y),cruise:driver.cruiseSpeed,avoid:driver.avoidCars};
  };
  await wait(5);
  const first=sample();
  const position=body.translation();
  body.setTranslation({...position,x:position.x-2},true);
  await wait(15);
  const follow=sample();
  await wait(270,()=>driver.cruiseSpeed===100);
  const close={...sample(),onRails:!!driver.rails,active:car.inActiveRange(),pursuit:car.helicopterPursuit};
  fleet.removeTrafficCar(car);
  await wait(4);
  return {first,follow,close,mission:pilot.mission,cleared:!pilot.target,faults:g.state().subsystemFaults};
 });
 console.log('Maverick and Greenwood',JSON.stringify(result));
 for(const shot of [result.first,result.follow]){
  expect(shot.mission).toBe(39);
  expect(shot.delta).toBeLessThan(.05);
  expect(shot.cruise).toBeLessThan(100);
 }
 expect(result.follow.range).toBeLessThan(result.first.range);
 expect(result.close).toMatchObject({mission:39,cruise:100,avoid:true,onRails:false,active:true,pursuit:true});
 expect(result.close.range).toBeLessThan(25);
 expect(result).toMatchObject({mission:42,cleared:true,faults:[]});
 expect(errors).toEqual([]);
});
