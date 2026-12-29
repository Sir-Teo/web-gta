import {test,expect} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {endStoryMission} from './freeRoam';
import {scmOpcode} from '../../src/engine/scmOpcodes';

test('a grounded car keeps wheel contact through a heading change but loses it on teleport',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const handle=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const h=w.createCar(492,2489,-1672,-100);
  await m.vehicles.whenSettled(h);
  w.warpPedIntoCar(1,h);
  return h as number;
 });
 const settled=(driving=false)=>page.waitForFunction(({h,driving})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(h);
  return !g.sceneForProfiling().terrainPause&&m.runtime.world.pedVehicle(1)===h&&
   c.wheelsOnGround===4&&Math.abs(c.body.linvel().y)<.1&&
   (!driving||c.gasPedal>0&&Math.hypot(c.body.linvel().x,c.body.linvel().z)>.5);
 },{h:handle,driving});
 await settled();
 const first=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(h);
  const contacts=()=>Object.values(c.car.snapshot().wheelFrame.drivetrain.contacts);
  const before=contacts(),p=w.vehiclePosition(h);
  w.setVehicleHeading(h,90);
  const turned=contacts(),heading=w.vehicleHeading(h);
  w.setVehicleCoordinates(h,p.x+2,p.y,p.z);
  return {before,turned,heading,moved:contacts()};
 },handle);
 await page.keyboard.down('w');
 await settled(true);
 const air=await page.evaluate(async h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(h);
  const car=c.car,contacts=()=>Object.values(car.snapshot().wheelFrame.drivetrain.contacts);
  const rolls=()=>Object.values(car.wheelSnapshot()).map(({rotation,speed}:any)=>({rotation,speed}));
  const before=contacts(),rolling=rolls(),p=w.vehiclePosition(h);
  // 00A1 takes the occupied vehicle up with CJ. Observe its very next tyre pass,
  // before ordinary airborne contact retention could expire between browser polls.
  w.setPedCoordinates(1,p.x,p.y,p.z+10);
  const moved=contacts(),wheels=rolls(),rise=c.body.translation().y-p.z;
  const firstStep=await new Promise(resolve=>{
   const step=car.stepPlayer;
   car.stepPlayer=(...args:unknown[])=>{
    car.stepPlayer=step;
    const result=step.apply(car,args);
    resolve({after:contacts(),compression:Object.values(result.sampled.compression),accelerating:result.pedals.gas>0,
     responses:Object.keys(result.tires.responses),motions:result.tires.motions.length});
    return result;
   };
  });
  return {before,rolling,moved,wheels,rise,firstStep};
 },handle);
 await page.keyboard.up('w');
 const grounded=[4,4,4,4],clear=[0,0,0,0];
 expect(first.before).toEqual(grounded);
 expect(first.heading).toBeCloseTo(90,3);
 expect(first.turned).toEqual(grounded);
 expect(first.moved).toEqual(clear);
 expect(air.rise).toBeGreaterThan(9);
 expect(air.before).toEqual(grounded);
 expect(air.moved).toEqual(clear);
 expect(air.rolling.some(wheel=>wheel.rotation!==0&&wheel.speed!==0)).toBe(true);
 expect(air.wheels).toEqual(air.rolling.map(({speed})=>({rotation:0,speed})));
 expect(air.firstStep).toEqual({after:clear,compression:[1,1,1,1],accelerating:true,responses:[],motions:0});
});

test('teleporting CJ on a frozen BMX then deleting it in the same script step keeps the destination',async({page})=>{
 test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  m.runtime.world.setPlayerControl(0,false);
  return m.vehicles.create(481,{x:p.x+5,y:-p.z,z:p.y+1},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h,{timeout:60000});
 await page.evaluate(h=>{const w=(window as any).__game.missionForProfiling().runtime.world;w.freezeVehiclePosition(h,true);w.warpPedIntoCar(1,h);},h);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)===h,h);
 // ZERO4's return teleports its still-frozen bicycle and deletes it before another physics step.
 const destination={x:-2244.669,y:132.167,z:34.320};
 const immediate=await page.evaluate(({h,destination})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const before=w.pedPosition(1);
  w.setVehicleCoordinates(h,before.x,before.y,before.z);
  const vehicleLift=w.vehiclePosition(h).z-before.z;
  w.setPedCoordinates(1,destination.x,destination.y,destination.z);
  const bike=m.vehicles.entity(h),body={...bike.body.translation()},seated=w.pedPosition(1);
  // The BMX frame ends above both solid tyres. Measure the clearance independently
  // of the offset selected by the coordinate command, before the solver can lift it.
  const clearance=Math.max(...bike.wheelSupports.map((wheel:any)=>wheel.radius-wheel.center.z));
  w.deleteVehicle(h);
  return{before,body,clearance,vehicleLift,seated,after:w.pedPosition(1),ride:w.pedVehicle(1)};
 },{h,destination});
 writeFileSync('artifacts/script-player-vehicle-teleport.json',JSON.stringify({destination,immediate,errors},null,2));
 expect(immediate.vehicleLift).toBeCloseTo(immediate.clearance,4);
 expect(immediate.body.y-destination.z).toBeCloseTo(immediate.clearance,4);
 expect(immediate.seated.x).toBeCloseTo(destination.x,3);
 expect(immediate.seated.y).toBeCloseTo(destination.y,3);
 expect(immediate.after.x).toBeCloseTo(destination.x,3);
 expect(immediate.after.y).toBeCloseTo(destination.y,3);
 await page.waitForFunction(destination=>{
  const g=(window as any).__game,s=g.sceneForProfiling(),state=g.state(),p=state.player;
  const floor=g.groundAt(destination.x,-destination.y,p.position.y+.1);
  return s.area===0&&!s.terrainPause&&!s.scriptAreaHold&&!s.savedTransferInstalling&&!s.installingScene&&!s.pendingPrebuild
   &&p.grounded&&state.following?.enabled&&floor!==null&&Math.abs(p.position.y-floor)<.15;
 },destination,{timeout:120000});
 const final=await page.evaluate(()=>{const g=(window as any).__game,m=g.missionForProfiling();return{player:g.state().player,scene:g.sceneForProfiling(),skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};});
 writeFileSync('artifacts/script-player-vehicle-teleport.json',JSON.stringify({destination,immediate,final,errors},null,2));
 expect(Math.hypot(final.player.position.x-destination.x,final.player.position.z+destination.y)).toBeLessThan(1.5);
 expect(final.player.grounded).toBe(true);
 expect(final.player.position.y).toBeGreaterThan(30);expect(final.player.position.y).toBeLessThan(38);
 expect(final.skipped).toEqual([]);expect(final.gaveUp).toEqual([]);expect(errors).toEqual([]);
});

test('warping CJ out of a car to unloaded ground holds physics and leaves the car behind',async({page})=>{
 test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.sceneForProfiling();
  const state=g.state();
  return state.player.grounded&&state.following?.pending===null&&s.area===0&&!s.terrainPause&&!s.installingScene&&!s.pendingPrebuild;
 },undefined,{timeout:90000});
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  m.runtime.world.setPlayerControl(0,false);
  return m.vehicles.create(400,{x:p.x+5,y:-p.z,z:p.y+1},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h,{timeout:60000});
 const destination={x:2165.185,y:1692.317,z:-100};
 const warp=scmOpcode('WARP_CHAR_FROM_CAR_TO_COORD'),wait=scmOpcode('WAIT');
 const immediate=await page.evaluate(async({h,destination,warp,wait})=>{
  const path='/src/engine/ScmThread.ts';
  const {ScmThread}=await import(path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // Leave a window in flight for an intermediate destination before the script makes its final move.
  w.setPedCoordinates(1,2074,-1787,12.66);
  const obsoleteRequest=g.state().following.pending;
  w.freezeVehiclePosition(h,true);w.warpPedIntoCar(1,h);
  const body=m.vehicles.entity(h).car.body,start={...body.translation()};
  const overrides=g.state().following.supportOverrides;
  const bytes=new Uint8Array(26),view=new DataView(bytes.buffer);
  view.setUint16(0,warp,true);bytes[2]=1;view.setInt32(3,1,true);
  [destination.x,destination.y,destination.z].forEach((value,i)=>{bytes[7+i*5]=6;view.setFloat32(8+i*5,value,true);});
  view.setUint16(22,wait,true);bytes[24]=4;
  const thread=new ScmThread(bytes,0,0,undefined,m.runtime);
  thread.run(Math.trunc(performance.now()),2);
  const hold=g.sceneForProfiling().terrainPause;
  if(hold){
   const captureRelease=()=>{
    if(g.sceneForProfiling().terrainPause)requestAnimationFrame(captureRelease);
    else (window as any).__warpReleasedHeight=g.sim.player.position.y;
   };
   requestAnimationFrame(captureRelease);
  }
  return {overrides,obsoleteRequest,request:g.state().following.pending,start,car:{...body.translation()},ride:w.pedVehicle(1),feet:{...g.sim.player.position},hold};
 },{h,destination,warp,wait});
 expect(immediate.ride).not.toBe(h);
 expect(immediate.car).toEqual(immediate.start);
 expect(immediate.feet.x).toBeCloseTo(destination.x,3);
 expect(immediate.feet.z).toBeCloseTo(-destination.y,3);
 expect(immediate.feet.y).toBe(20);
 expect(immediate.hold).toBe(true);
 expect(immediate.obsoleteRequest).toBeGreaterThan(0);
 expect(immediate.request).toBeGreaterThan(immediate.obsoleteRequest);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.sceneForProfiling(),p=g.state().player;
  return !s.terrainPause&&!s.installingScene&&p.grounded&&(window as any).__warpReleasedHeight!==undefined;
 },undefined,{timeout:30000});
 const final=await page.evaluate(destination=>{
  const g=(window as any).__game,s=g.state(),mission=g.missionForProfiling(),m=mission.snapshot();
  const ground=mission.runtime.world.groundZFor3DCoord(destination.x,destination.y,1000);
  return {ground,releasedHeight:(window as any).__warpReleasedHeight,player:s.player,overrides:s.following.supportOverrides,skipped:m.skipped,gaveUp:m.gaveUp};
 },destination);
 expect(Math.hypot(final.player.position.x-destination.x,final.player.position.z+destination.y)).toBeLessThan(1.5);
 expect(Math.abs(final.ground-immediate.feet.y)).toBeGreaterThan(.4);
 expect(Math.abs(final.releasedHeight-final.ground)).toBeLessThan(.15);
 expect(Math.abs(final.player.position.y-final.ground)).toBeLessThan(.15);
 expect(final.overrides).toBe(immediate.overrides);
 expect(final.skipped).toEqual([]);expect(final.gaveUp).toEqual([]);expect(errors).toEqual([]);
});

test('an occupied car placed above unloaded terrain keeps its height until physics resumes',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return s.player.grounded&&s.following?.pending===null&&!s.terrainHold;
 },undefined,{timeout:45000});
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),at=g.sim.player.position;
  mission.runtime.world.setPlayerControl(0,false);
  return mission.vehicles.create(400,{x:at.x+5,y:-at.z,z:at.y+1},0);
 });
 await page.waitForFunction(car=>!!(window as any).__game.missionForProfiling().vehicles.entity(car),car,{timeout:45000});
 const spot={x:2091.2,y:-1788,z:17};
 const transition=await page.evaluate(({car,spot})=>new Promise<{seated:number;initialHold:boolean;held:boolean;released:number;authored:number;overrides:number;retried:boolean}>(resolve=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),world=mission.runtime.world;
  const vehicle=mission.vehicles.entity(car),body=vehicle.car.body,overrides=g.state().following.supportOverrides;
  world.warpPedIntoCar(1,car);
  world.setPedCoordinates(1,spot.x,spot.y,spot.z);
  const initialHold=g.sceneForProfiling().terrainPause,authored=body.translation().y,seated=world.pedVehicle(1);
  let retried=false;
  const started=performance.now();
  const sample=()=>{
   const scene=g.sceneForProfiling();
   retried||=scene.pendingFollowing;
   if(scene.terrainPause&&performance.now()-started<30000){requestAnimationFrame(sample);return;}
   resolve({seated,initialHold,held:scene.terrainPause,authored,released:body.translation().y,
    overrides:g.state().following.supportOverrides-overrides,retried});
  };
  requestAnimationFrame(sample);
 }),{car,spot});
 expect(transition).toMatchObject({seated:car,initialHold:true,held:false,overrides:0,retried:false});
 expect(transition.authored).toBeGreaterThan(spot.z);
 expect(transition.released).toBeCloseTo(transition.authored,2);
 await page.waitForFunction(({car,spot})=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),body=mission.vehicles.entity(car).car.body;
  const p=body.translation(),floor=g.groundAt(p.x,p.z,p.y);
  return mission.runtime.world.pedVehicle(1)===car&&Math.hypot(p.x-spot.x,p.z+spot.y)<2&&floor!==null&&p.y>floor&&p.y-floor<2&&Math.abs(body.linvel().y)<.2;
 },{car,spot},{timeout:20000});
 expect(errors).toEqual([]);
});
for(const owner of ['car','ped','previous ride'] as const){
 test(`a pending ${owner} ground lookup cannot override a later occupied vehicle placement`,async({page})=>{
  test.setTimeout(120000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.waitForFunction(()=>{
   const s=(window as any).__game.state();
   return s.player.grounded&&s.following?.pending===null&&!s.terrainHold;
  });
  const result=await page.evaluate(async owner=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const {x:here,y:height,z:depth}=g.sim.player.position,x=36.09,y=1921.04;
   w.setPlayerControl(0,false);
   const handles=(owner==='previous ride'?[8,15]:[8]).map(dx=>w.createCar(400,here+dx,-depth,height));
   await Promise.all(handles.map(h=>m.vehicles.whenSettled(h)));
   for(const h of handles)w.freezeVehiclePosition(h,true);
   const [handle,previous]=handles;
   const car=m.vehicles.entity(handle),body=car.car.body;
   const floorBefore=g.groundAt(x,-y,1000),before=g.state().following.supportOverrides;
   if(owner==='car'){
    w.warpPedIntoCar(1,handle);
    w.setVehicleCoordinates(handle,x,y,-100);
    // Same position as the temporary fallback. The second command owns its explicit height.
    w.setPedCoordinates(1,x,y,20);
   }else{
    w.setVehicleCoordinates(handle,x,y,20);
    if(previous!==undefined)w.warpPedIntoCarAsPassenger(1,previous,0);
    w.setPedCoordinates(1,x,y,-100);
    w.warpPedIntoCar(1,handle);
   }
   const held=g.sceneForProfiling().terrainPause,initial=body.translation().y;
   const deadline=performance.now()+30000;
   while(g.sceneForProfiling().terrainPause&&performance.now()<deadline)await new Promise(requestAnimationFrame);
   const released=body.translation().y,player=g.sim.player.position.y;
   let previousBase:number|undefined;
   if(previous!==undefined){
    const old=m.vehicles.entity(previous);
    while(old.settleSpawnGround&&performance.now()<deadline)await new Promise(requestAnimationFrame);
    previousBase=old.car.body.translation().y-old.scriptBaseOffset;
   }
   return {held,stillHeld:g.sceneForProfiling().terrainPause,seated:w.pedVehicle(1)===handle,floorBefore,
    floor:g.groundAt(x,-y,1000),initial,released,player,previousBase,
    overrides:g.state().following.supportOverrides-before};
  },owner);
  expect(result).toMatchObject({held:true,stillHeld:false,seated:true,floorBefore:null,overrides:0});
  expect(result.floor).toBeCloseTo(16.64,2);
  expect(result.initial).toBeGreaterThan(20);
  expect(result.released).toBeCloseTo(result.initial,3);
  expect(result.player).toBeCloseTo(result.initial,3);
  if(owner==='previous ride')expect(result.previousBase).toBeCloseTo(result.floor,3);
 });
}

test('seated characters move loaded and pending vehicles to the floor in a newly streamed scene',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await endStoryMission(page);
 const loaded=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  const vehicle=w.createCar(400,p.x+8,-p.z,p.y);
  return {vehicle,ped:w.createCharInsideCar(vehicle,8,'FAM1','driver')};
 });
 await page.waitForFunction(({vehicle,ped})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.vehicles.entity(vehicle)&&!!m.peds.entity(ped);
 },loaded,{timeout:45000});

 const destination={x:-2244.669,y:132.167};
 const cases=await page.evaluate(({loaded,x,y})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  const bike=w.createCar(461,p.x+13,-p.z,p.y),rider=w.createCharInsideCar(bike,8,'FAM1','driver');
  const pending=m.vehicles.entity(bike)===undefined;
  w.setPedCoordinatesNoOffset(loaded.ped,x,y,-100);
  w.setPedCoordinates(rider,x-7,y,-100);
  w.setVehicleHeading(bike,90);
  return [{...loaded,x,y,pending:false},{vehicle:bike,ped:rider,x:x-7,y,pending}];
 },{loaded,...destination});
 expect(cases[1].pending).toBe(true);

 await page.waitForFunction(cases=>{
  const m=(window as any).__game.missionForProfiling();
  return cases.every(({vehicle,ped})=>!!m.vehicles.entity(vehicle)&&!!m.peds.entity(ped));
 },cases,{timeout:45000});
 const initial=await page.evaluate(cases=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return cases.map(({vehicle,ped,x,y})=>{
   const v=m.vehicles.entity(vehicle);
   w.freezeVehiclePosition(vehicle,true);
   // Android PCJ-600 wheel Z -0.179502 + suspension lower limit -0.16 - radius 0.335.
   // Landstalker: wheel Z -0.612111 + lower limit -0.14 - radius 0.384.
   const offset=v.modelId===461 ? .674502 : 1.136111;
   return {pose:m.vehicles.positionOf(vehicle),floor:g.groundAt(x,-y,1000),offset,model:v.modelId,held:v.frozen&&v.car.body.isKinematic(),
    waiting:w.vehicleIsWaitingForWorldCollision(vehicle),ride:w.pedVehicle(ped)};
  });
 },cases);
 expect(initial.map(({model})=>model)).toEqual([400,461]);
 for(const [i,{pose,floor,offset,waiting,ride,held}] of initial.entries()){
  expect(held).toBe(true);
  expect(floor).toBeNull();expect(waiting).toBe(true);expect(ride).toBe(cases[i].vehicle);
  expect(pose.x).toBeCloseTo(cases[i].x,2);expect(pose.z).toBeCloseTo(20+offset,3);
 }
 await page.evaluate(({x,y})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x+5,y,34.61828),destination);
 await expect.poll(()=>page.evaluate(cases=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return cases.map(({vehicle,x,y})=>({position:m.vehicles.positionOf(vehicle),floor:g.groundAt(x,-y,1000),waiting:w.vehicleIsWaitingForWorldCollision(vehicle)}));
 },cases).then(states=>states.every(({position,floor,waiting},i)=>floor>25&&!waiting&&Math.abs(position.z-floor-initial[i].offset)<.04)),
 {timeout:15000}).toBe(true);
 const after=await page.evaluate(cases=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return cases.map(({vehicle,ped})=>{
   const v=m.vehicles.entity(vehicle);
   return {ride:w.pedVehicle(ped),heading:w.vehicleHeading(vehicle),held:v.frozen&&v.car.body.isKinematic()};
  });
 },cases);
 expect(after.map(({ride})=>ride)).toEqual(cases.map(({vehicle})=>vehicle));
 expect(after.every(({held})=>held)).toBe(true);
 expect(after[1].heading).toBeCloseTo(90,2);
});

test('vehicle coordinate opcodes settle at the loaded floor and apply the model offset only when requested',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await endStoryMission(page);
 const vehicles=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  const handles=[7,14,21].map(dx=>w.createCar(400,p.x+dx,-p.z,p.y));
  await Promise.all(handles.map(handle=>m.vehicles.whenSettled(handle)));
  return handles;
 });
 const target={x:-2244.669,y:132.167};
 const placements=[
  {...target,x:target.x-7,handle:vehicles[0],opcode:scmOpcode('SET_CAR_COORDINATES_NO_OFFSET')},
  {...target,handle:vehicles[1],opcode:scmOpcode('SET_CAR_COORDINATES')},
 ];
 const superseded={x:target.x-14,y:target.y,handle:vehicles[2]};
 const trace=await page.evaluate(async({placements,superseded})=>{
  const path='/src/engine/ScmThread.ts',{ScmThread}=await import(path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  for(const {handle} of placements)w.freezeVehiclePosition(handle,true);
  // A second position at the same temporary height explicitly replaces the pending ground request.
  w.freezeVehiclePosition(superseded.handle,true);
  w.setCarCoordinatesNoOffset(superseded.handle,superseded.x,superseded.y,-100);
  w.setCarCoordinatesNoOffset(superseded.handle,superseded.x,superseded.y,20);
  const ride=placements[1].handle;
  w.warpPedIntoCar(1,ride);
  const before=g.state().following.supportOverrides;
  const initial=placements.map(({handle,opcode,x,y})=>{
   const bytes=new Uint8Array(24),view=new DataView(bytes.buffer);
   view.setUint16(0,opcode,true);bytes[2]=1;view.setInt32(3,handle,true);
   [x,y,-100].forEach((value,i)=>{bytes[7+i*5]=6;view.setFloat32(8+i*5,value,true);});
   view.setUint16(22,0x4e,true);
   new ScmThread(bytes,0,0,undefined,m.runtime).run(Math.trunc(performance.now()),2);
   return m.vehicles.positionOf(handle).z;
  });
  const held=g.sceneForProfiling().terrainPause;
  w.setVehicleHeading(ride,90);
  const deadline=performance.now()+30000;
  while(g.sceneForProfiling().terrainPause&&performance.now()<deadline)await new Promise(requestAnimationFrame);
  return {held,stillHeld:g.sceneForProfiling().terrainPause,initial,release:g.sim.player.position.y,ride:w.pedVehicle(1),
   base:m.vehicles.entity(ride).scriptBaseOffset,heading:w.vehicleHeading(ride),
   overrides:g.state().following.supportOverrides-before};
 },{placements,superseded});
 expect(trace).toMatchObject({held:true,stillHeld:false,ride:vehicles[1],overrides:0});
 expect(trace.initial[0]).toBeCloseTo(20,4);
 expect(trace.initial[1]).toBeCloseTo(20+trace.base,4);
 expect(trace.heading).toBeCloseTo(90,3);
 const floor=await page.evaluate(({x,y})=>(window as any).__game.groundAt(x,-y,1000),target);
 expect(floor).toBeGreaterThan(30);
 expect(trace.release).toBeCloseTo(floor+trace.base,3);
 await expect.poll(()=>page.evaluate(({handle,x,y})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),floor=g.groundAt(x,-y,1000);
  return floor>30&&!m.runtime.world.vehicleIsWaitingForWorldCollision(handle)&&Math.abs(m.vehicles.positionOf(handle).z-floor)<.025;
 },placements[0]),{timeout:10000}).toBe(true);
 const retained=await page.evaluate(({handle,x,y})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return {floor:g.groundAt(x,-y,1000),height:m.vehicles.positionOf(handle).z};
 },superseded);
 expect(retained.floor).toBeGreaterThan(25);
 expect(retained.height).toBeCloseTo(20,4);
});

test('Home Coming sets CJ’s occupied car on both axles before releasing each terrain hold',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold&&!s.following?.pending;});
 const car=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position,w=m.runtime.world;
  const h=w.createCar(540,p.x+5,-p.z,p.y);await m.vehicles.whenSettled(h);w.warpPedIntoCar(1,h);
  return h;
 });
 // The second trip returns to a previously streamed sector and turns onto a slope.
 for(const [x,y,z,heading] of [[1521.194,-1671.913,13.15,0],[2514.461,-1674.104,13.25,90]]){
  const result=await page.evaluate(async({car,x,y,z,heading})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(car),body=c.car.body;
   const before=g.state().following.supportOverrides;
   w.setCarCoordinatesNoOffset(car,x,y,z);w.setVehicleHeading(car,heading);w.setVehicleForwardSpeed(car,0);
   const waiting=g.state().terrainHold&&!body.isEnabled();
   while(g.state().terrainHold)await new Promise(requestAnimationFrame);
   const {frontY,rearY,frontHeight,rearHeight}=c.car.roadPose,angle=heading*Math.PI/180;
   const axle=(distance:number)=>g.groundAt(x-distance*Math.sin(angle),-y-distance*Math.cos(angle),20);
   const expected=((axle(frontY)+frontHeight)*rearY+(axle(-rearY)+rearHeight)*frontY)/(frontY+rearY);
   const released=body.translation().y;
   for(let frame=0;frame<15;frame++)await new Promise(requestAnimationFrame);
   return {waiting,expected,released,enabled:body.isEnabled(),height:body.translation().y,vertical:body.linvel().y,
    overrides:g.state().following.supportOverrides-before,ride:w.pedVehicle(1)};
  },{car,x,y,z,heading});
  expect(result.waiting).toBe(true);expect(result.enabled).toBe(true);expect(result.ride).toBe(car);
  expect(result.overrides).toBe(0);
  expect(Math.abs(result.released-result.expected)).toBeLessThan(.01);
  expect(Math.abs(result.height-result.expected)).toBeLessThan(.04);
  expect(Math.abs(result.vertical)).toBeLessThan(.25);
 }
 expect(errors).toEqual([]);
});
