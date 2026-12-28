import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldFleet} from '../src/simulation/WorldFleet';
import type {WorldTrain} from '../src/simulation/WorldTrain';

beforeAll(async()=>{await RAPIER.init();});

test('the train nose and car bounds wake the next loaded sector at the 50 m edge',()=>{
 const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'train-wake-edge:');
 try{
  const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
  const car=Object.assign(Object.create(WorldCar.prototype),{car:{body},assets:{collision:{bounds:{center:[0,0,0],radius:2}}}});
  // Hold the rail pose fixed while stepTrains computes the actual 3 m nose window.
  const carriage={isFront:true,position:[39,25,0],forward:[1,0,0],moveSpeed:[0,0,0]};
  const train={carriage,frozen:true,nativeBody:{boundsMax:{y:8}},applyPose(){}} as unknown as WorldTrain;
  fleet['loadedTracks']=[];
  fleet.trains.add(train);fleet['trainOf'].set(train.carriage,train);
  const active=(noseX:number,carX:number,loaded=true)=>{
   sim.collisionLoaded=()=>loaded;
   carriage.position[0]=noseX-8;
   body.setTranslation({x:carX,y:0,z:-25},false);
   fleet.stepTrains(1,0,3);
   return fleet['trainCollisionActive'](car,body.translation());
  };
  // At 50 the first 25 preceding floats still round up after the sector offset.
  const ulp=2**-18;
  expect(active(47-26*ulp,55)).toBe(false);
  expect(active(47-25*ulp,55)).toBe(true);
  expect(active(47,55)).toBe(true);
  expect(active(47,55,false)).toBe(false);
  // Conversely a train entirely in sector 61 can reach a car straddling 60 and 61.
  expect(active(55,48-26*ulp)).toBe(false);
  expect(active(55,48)).toBe(true);
  expect(active(55,48,false)).toBe(false);
 }finally{fleet.trains.clear();fleet.dispose();sim.dispose();}
});

test('a stopped car in a loaded train sector accepts the locomotive contact while its neighbours sleep',()=>{
 const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'train-wake-test:');
 try{
  const world=sim.world;
  sim.player.position={x:25,y:0,z:-25};
  sim.collisionLoaded=x=>x!==35;
  const parked=(x:number)=>{
   const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,0,-25).setGravityScale(0));
   world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1).setMass(1500),body);
   const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),{
    car:{body},sim,assets:{collision:{bounds:{center:[0,0,0],radius:2}}},activeRadius:100,
    trainCollisionActive:fleet['trainCollisionActive'],fakeFrames:10,fakeForce:{x:0,y:0,z:0},fakeTorque:{x:0,y:0,z:0},
   });
   body.sleep();
   return car;
  };
  const target=parked(25),unloaded=parked(35),adjacent=parked(55);
  const engine=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(25,0,-22.8));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1),engine);
  world.step();
  fleet['trainCollisionWindows'].push({minX:60,maxX:60,minY:60,maxY:60});
  const rest=(car:WorldCar)=>{
   const marked=car.trainCollisionActive!(car,car.car.body.translation());
   expect(car['skipPhysics'](1/60,marked)).toBe(true);
  };
  // Test both an existing sleeper and the following frame's rest threshold.
  for(let i=0;i<2;i++){
   for(const car of [target,unloaded,adjacent])rest(car);
   expect(target.car.body.isSleeping()).toBe(false);
   expect(unloaded.car.body.isSleeping()).toBe(true);
   expect(adjacent.car.body.isSleeping()).toBe(true);
  }
  engine.setNextKinematicTranslation({x:25,y:0,z:-23.2});
  world.step();world.step();
  expect(target.car.body.linvel().z).toBeLessThan(0);
  fleet['trainCollisionWindows'].length=0;
  target.car.body.setLinvel({x:0,y:0,z:0},false);
  target.car.body.setAngvel({x:0,y:0,z:0},false);
  rest(target);
  expect(target.car.body.isSleeping()).toBe(true);
 }finally{fleet.dispose();sim.dispose();}
});
