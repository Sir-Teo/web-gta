import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {recoveryLimit} from '../src/simulation/WorldTraffic';

beforeAll(async()=>{await RAPIER.init();});

test('traffic recovery waits at lights, clears dead ends fast and jams slowly',()=>{
  expect(recoveryLimit(null)).toBe(0);
  expect(recoveryLimit('traffic light')).toBe(0);
  expect(recoveryLimit('end of route')).toBe(8);
  expect(recoveryLimit('off route')).toBe(8);
  expect(recoveryLimit('unloaded road')).toBe(8);
  expect(recoveryLimit('obstacle')).toBeGreaterThan(30.4); // The 30 s recovery can finish its 400 ms reverse.
});

test('traffic models cycle the fixed trio without zones or catalog',()=>{
  const sim=new Simulation(),scene=new Scene();
  const fleet=new WorldFleet(sim,scene,{} as never,undefined,'traffic-model-test:');
  try{
    expect([fleet.trafficModel(),fleet.trafficModel(),fleet.trafficModel(),fleet.trafficModel()]).toEqual([492,404,551,492]);
    expect(fleet.pedLimits()).toBeUndefined();
    expect(fleet.trafficDrivers()).toBeUndefined();
  }finally{fleet.dispose();sim.dispose();}
});

test('an aircraft cleared out of the world frees its generator to make another',()=>{
  const sim=new Simulation(),scene=new Scene();
  const fleet=new WorldFleet(sim,scene,{} as never,undefined,'plane-generator-test:');
  try{
    const plane={occupied:false,missionCar:false,disposed:false,policeHeli:false,car:{body:{translation:()=>({x:0,y:0,z:0})}},cancelEntry(){},dispose(){this.disposed=true;}} as any;
    fleet.planes.add(plane);(fleet as any).generatedPlanes.set(plane,'airport-1');(fleet as any).attempted.add('airport-1');
    expect(fleet.clearCarsInArea({x:0,z:0},50)).toBe(1);
    expect(plane.disposed).toBe(true);
    expect(fleet.planes.has(plane)).toBe(false);
    expect((fleet as any).attempted.has('airport-1')).toBe(false);
    expect((fleet as any).generatedPlanes.size).toBe(0);
  }finally{fleet.dispose();sim.dispose();}
});

test('an aircraft the player is still climbing out of is left to him, and removing it sets him down first',()=>{
  const sim=new Simulation(),scene=new Scene();
  const fleet=new WorldFleet(sim,scene,{} as never,undefined,'plane-getout-test:');
  try{
    let finished=0;
    const plane={occupied:false,missionCar:false,disposed:false,entryBusy:true,car:{body:{translation:()=>({x:0,y:0,z:0})}},cancelEntry(){finished++;this.entryBusy=false;},dispose(){this.disposed=true;}} as any;
    fleet.planes.add(plane);
    expect(fleet.clearCarsInArea({x:0,z:0},50)).toBe(0);
    expect(plane.disposed).toBe(false);
    fleet.removePlane(plane);
    expect(finished).toBe(1);expect(plane.disposed).toBe(true);
  }finally{fleet.dispose();sim.dispose();}
});

test('a car inside a safehouse garage is left alone by the clear (CGarages::IsPointWithinHideOutGarage)',()=>{
  const sim=new Simulation(),scene=new Scene();
  const fleet=new WorldFleet(sim,scene,{} as never,undefined,'hideout-clear-test:');
  try{
    const car=(x:number)=>({occupied:false,locked:false,missionCar:false,disposed:false,car:{body:{translation:()=>({x,y:0,z:0})}},cancelEntry(){},dispose(){this.disposed=true;}} as any);
    const kept=car(5),gone=car(-5);fleet.cars.add(kept);fleet.cars.add(gone);
    fleet.insideHideOutGarage=at=>at.x>0;
    expect(fleet.clearCarsInArea({x:0,z:0},50)).toBe(1);
    expect(kept.disposed).toBe(false);expect(gone.disposed).toBe(true);expect(fleet.cars.has(kept)).toBe(true);
  }finally{fleet.dispose();sim.dispose();}
});

test.each(['bikes','boats','planes'] as const)('taking parked %s detaches the generator once and keeps the vehicle',kind=>{
 const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'taken-test:');
 const vehicle={occupied:true,disposed:false,dispose(){this.disposed=true;}} as any;
 try{
  const internals=fleet as any;
  const links=kind==='planes'?internals.generatedPlanes:internals.generatedOther;
  fleet[kind].add(vehicle);
  links.set(vehicle,'spot');
  internals.generatorSpawned({id:'spot'},1000);
  internals.randomModels.set('spot',{model:522});
  fleet.update(5000);
  expect(links.has(vehicle)).toBe(false);
  expect(internals.randomModels.has('spot')).toBe(false);
  expect(internals.generatorState.get('spot')).toEqual({nextGen:61004,waitFar:true});
  fleet.update(6000);
  expect(internals.generatorState.get('spot').nextGen).toBe(61004);
  expect(fleet[kind].has(vehicle)).toBe(true);
  expect(vehicle.disposed).toBe(false);
 }finally{fleet[kind].delete(vehicle);fleet.dispose();sim.dispose();}
});

test.each(['cutscene','switched off','cleared'] as const)('a plane still loading when its generator is %s never occupies the spot',async reason=>{
 const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'delayed-plane-test:');
 try{
  const internal=fleet as any;
  internal.catalog={};
  sim.player.position={x:0,y:1,z:0};
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(40,.5,40).setTranslation(0,-.5,0));
  sim.world.step();
  let active=true,held=false,spent=0;
  fleet.generatorsSuspended=()=>held;
  fleet.setGenerators([{id:'airport',modelId:511,position:[15,0,1],angle:0,flags:3,primaryColor:-1,secondaryColor:-1,
   source:'test',sourceIndex:0,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0,generateCount:()=>active?1:0,spent:()=>{spent++;}}]);
  let finish!:(plane:any)=>void;
  fleet.spawnPlane=()=>new Promise(resolve=>{finish=resolve;});
  fleet.update(1000);
  expect(internal.attempted.has('airport')).toBe(true);
  if(reason==='cutscene')held=true;
  if(reason==='switched off')active=false;
  if(reason==='cleared')fleet.clearCarsInArea({x:15,z:0},5);
  const plane={disposed:false,cancelEntry(){},dispose(){this.disposed=true;}} as any;
  fleet.planes.add(plane);
  finish(plane);
  await new Promise(resolve=>setTimeout(resolve,0));
  expect(plane.disposed).toBe(true);
  expect(fleet.planes.size).toBe(0);
  expect(internal.attempted.size).toBe(0);
  expect(internal.cleared.size).toBe(0);
  expect(spent).toBe(0);
  if(held){
   expect(internal.generatorState.has('airport')).toBe(false);
   held=false;fleet.update(1200);
   expect(internal.attempted.has('airport')).toBe(true);
   const replacement={...plane,disposed:false};
   fleet.planes.add(replacement);finish(replacement);
   await new Promise(resolve=>setTimeout(resolve,0));
   expect(internal.generatedPlanes.get(replacement)).toBe('airport');
   expect(spent).toBe(1);
   fleet.removePlane(replacement);
  }
 }finally{fleet.dispose();sim.dispose();}
});
