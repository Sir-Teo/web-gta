import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readCol} from '../src/assets/col';
import {readHandling} from '../src/assets/handling';
import {AircraftImpactFrame} from '../src/simulation/AircraftImpactFrame';
import {carDamageHost} from '../src/simulation/carDamageHost';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {readVehiclePairs} from '../src/simulation/vehiclePropContacts';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldPlane} from '../src/simulation/WorldPlane';

beforeAll(async()=>{await RAPIER.init();});
const handling=prepareHandling(readHandling('TEST 1500 2000 0 0 0 0 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 1 12345 0 0 1 2 3').records[0],0);

// Equal masses, centered sphere contacts and zero spin. At 20 m/s closing
// speed, ApplyCollision records (20/50) * (1500/2) * 1.05 = 315 on each.
function pair(kind:'car'|'bike',options:{remote?:boolean;wheel?:boolean;recorded?:boolean;slot?:number;stopped?:boolean}={}){
 const world=new RAPIER.World({x:0,y:0,z:0});
 onTestFinished(()=>world.free());
 const col=readCol(new Uint8Array(readFileSync('tests/fixtures/dragonff-collision-v3.col')))[0];
 col.spheres=[{center:[0,0,0],radius:1,surface:col.spheres[0].surface}];
 col.boxes=[];col.mesh.indices=new Uint32Array();
 const hull=(x:number)=>installNativeVehicleBody(world,col,handling,{position:{x,y:0,z:0},rotation:{x:0,y:0,z:0,w:1}},{friction:0,restitution:0});
 const chassis=hull(0),body=chassis.body,planeBody=hull(options.stopped?2:1.98).body;
 const plane:WorldPlane=Object.assign(Object.create(WorldPlane.prototype),{
  body:planeBody,modelId:487,recordingSlot:options.slot??-1,assets:{handling},occupied:!options.remote,remoteControlled:!!options.remote,
 });
 if(options.wheel){
  planeBody.collider(0).setEnabled(false);
  world.createCollider(RAPIER.ColliderDesc.ball(1).setDensity(0),planeBody);
 }
 if(options.recorded)planeBody.setBodyType(RAPIER.RigidBodyType.KinematicVelocityBased,true);
 planeBody.setLinvel({x:-20,y:0,z:0},true);
 const previous=carDamageHost.playerVehicleBody;
 carDamageHost.playerVehicleBody=()=>plane.occupied?planeBody.handle:undefined;
 onTestFinished(()=>{carDamageHost.playerVehicleBody=previous;});
 const aircraftImpacts=new AircraftImpactFrame(),onCollisionDamage=vi.fn();
 const state={aircraftImpacts,sim:{world,playerCollider:{handle:-1}},health:1000,canBeDamaged:true,lastWeaponDamage:-1,
  assets:{vehicle:{type:kind},handling},stepVelocity:body.linvel(),stepTurn:body.angvel(),stepPairs:[]};
 const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),state,{car:chassis,modelId:400,mass:1500,turnMass:2000,input:{suspension:{}},
  collisionDamageMultiplier:1,boundsMaxX:1,touchedScratch:new Set(),stepBodyContacts:new Set(),audio:{contactWheels:0},onCollisionDamage});
 const bike:WorldBike=Object.assign(Object.create(WorldBike.prototype),state,{modelId:461,body,solidWheels:[],recordingSlot:-1});
 aircraftImpacts.capture({planes:new Set([plane]),cars:new Set(kind==='car'?[car]:[]),bikes:new Set(kind==='bike'?[bike]:[]),boats:new Set(),trains:new Set()});
 if(options.stopped)planeBody.setLinvel({x:0,y:0,z:0},true);
 world.step();
 readVehiclePairs(world,body,state.stepPairs);
 bike['stepPairsRead']=true;
 const process=()=>{
  if(kind==='car')car['collisionDamage'](car['collisions'](undefined));
  else bike['collisionKnockOff'](undefined);
 };
 return {car,bike,plane,world,target:kind==='car'?car:bike,process,onCollisionDamage};
}

for(const kind of ['car','bike'] as const){
 test.each([false,true])('a '+kind+' receives one chassis hit and records the original aircraft (remote %s)',remote=>{
  const {plane,target,car,process,onCollisionDamage}=pair(kind,{remote});
  process();
  expect(target.lastWeaponDamage).toBe(49);
  expect(target.lastDamagedBy?.car).toBe(plane);
  const raw=(315-25)*(kind==='car'?.6:handling.values.collisionDamageMultiplier);
  expect(target.health).toBeCloseTo(1000-raw/(remote?4:1.5),5);
  if(kind==='car'){
   expect(car.collisionIntensity).toBe(315);
   expect(onCollisionDamage).toHaveBeenCalledExactlyOnceWith(raw,!remote);
  }
 });

 test('an aircraft wheel helper alone never submits a '+kind+' damage record',()=>{
  const {target,process}=pair(kind,{wheel:true});
  expect(target.body.linvel().x).toBeLessThan(-1);
  process();
  expect(target.health).toBe(1000);expect(target.lastWeaponDamage).toBe(-1);
 });

 test('a kinematic hull outside recording playback still identifies the aircraft in the '+kind+' solver fallback',()=>{
  const {target,plane,process}=pair(kind,{recorded:true});
  process();
  expect(target.health).toBeLessThan(1000);
  expect(target.lastDamagedBy?.car).toBe(plane);
 });

 test('direct playback uses the moving aircraft mass and cannot push it back ('+kind+')',()=>{
  const {plane,target,car,process}=pair(kind,{recorded:true,slot:0});
  process();
  expect(plane.body.linvel().x).toBe(-20);
  expect(target.lastDamagedBy?.car).toBe(plane);
  const raw=(315-25)*(kind==='car'?.6:handling.values.collisionDamageMultiplier);
  expect(target.health).toBeCloseTo(1000-raw/1.5,5);
  if(kind==='car')expect(car.collisionIntensity).toBe(315);
 });

 test('collision proofing preserves '+kind+' health and the native order of source recording',()=>{
  const {target,process}=pair(kind);
  target.proofs={bullet:false,fire:false,explosion:false,collision:true,melee:false};
  process();
  expect(target.health).toBe(1000);
  // CBike records 49 before the proof check. CAutomobile returns first.
  expect(target.lastWeaponDamage).toBe(kind==='bike'?49:-1);
 });

 test('a stale '+kind+' contact loses its aircraft before the damage pass',()=>{
  const {target,plane,world,process}=pair(kind);
  world.removeRigidBody(plane.body);
  process();
  expect(target.health).toBe(1000);expect(target.lastDamagedBy).toBeUndefined();
 });
}

test.each([true,false])('player-only damage uses the pilot of the aircraft (remote %s)',remote=>{
 const {car,process}=pair('car',{remote});
 car.onlyDamagedByPlayer=true;
 process();
 expect(car.health).toBeCloseTo(remote?1000:884);
 expect(car.lastWeaponDamage).toBe(remote?-1:49);
});

test.each([
 {remote:false,lawEnforcer:true,expected:1},
 {remote:false,lawEnforcer:false,expected:0},
 {remote:true,lawEnforcer:true,expected:0},
])('a pilot ramming a police car checks the active law flag and vehicle ownership ($remote, $lawEnforcer)',({remote,lawEnforcer,expected})=>{
 const {car,plane,process}=pair('car',{remote});
 Object.assign(car,{modelId:596,lawEnforcer});
 const previous=WorldCar.onPlayerRammedLaw,report=vi.fn();
 WorldCar.onPlayerRammedLaw=report;
 onTestFinished(()=>{WorldCar.onPlayerRammedLaw=previous;});
 // The current speed, checked after collision response, must exceed 5 m/s
 // and be at least as great as the police car's.
 plane.body.setLinvel({x:-12,y:0,z:0},true);
 process();
 expect(report).toHaveBeenCalledTimes(expected);
});

test('a pre-solver approach by itself never damages a resting vehicle',()=>{
 const {car,process}=pair('car',{stopped:true});
 expect(car['stepPairs']).toHaveLength(1);
 process();
 expect(car.collisionIntensity).toBe(0);expect(car.health).toBe(1000);
});
