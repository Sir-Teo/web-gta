import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {WorldTraffic} from '../src/simulation/WorldTraffic';
import {GangDriveBy} from '../src/simulation/GangDriveBy';

vi.mock('../src/simulation/trafficRoute',async original=>({
 ...await original<typeof import('../src/simulation/trafficRoute')>(),
 trafficLinks:()=>[{start:{x:70,z:0},from:{position:[70,0,0]},dx:1,dz:0}]
}));
beforeAll(async()=>{await RAPIER.init();});

test.each(['parked car','pedestrian','sensor'])('pedestrian standing room with a %s',kind=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-.5,0));
  const body=world.createRigidBody((kind==='pedestrian'?RAPIER.RigidBodyDesc.kinematicPositionBased():RAPIER.RigidBodyDesc.dynamic()).setTranslation(0,.95,0));
  const shape=kind==='pedestrian'?RAPIER.ColliderDesc.capsule(.6,.3):RAPIER.ColliderDesc.cuboid(1,.75,2);
  world.createCollider(shape.setSensor(kind==='sensor'),body);
  world.step();
  const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{sim:{world}});
  expect(!!crowd.populationSpawnPosition(0,0,3)).toBe(kind==='sensor');
  expect(crowd.populationSpawnPosition(5,0,3)).toBeDefined();
 }finally{world.free();}
});

function pendingAttack(){
 const car={maximumPassengers:3,occupied:false},addUnit=vi.fn(),removeTrafficCar=vi.fn();
 const host=Object.assign(Object.create(GangDriveBy.prototype),{
  paths:{loadAround:async()=>{},areas:new Map([[0,{nodes:[{position:[70,0,0]}]}]])},
  units:[],gangs:[['a','b']],gunCache:{info:{clip:20}},loadGun:async()=>({info:{type:22,clip:17}}),nextCheck:0,lastAttack:-Infinity,
  sim:{player:{position:{x:0,z:0},health:100}},random:()=>0,addUnit,
  gangTurf:()=>({gang:0,strength:200}),gangResident:()=>['a','b'],gangHatesPlayer:()=>true,
  canSpawn:()=>true,fleet:{cars:[],trafficGangModel:()=>400,trafficGangPick:()=>({gang:0,modelId:400}),removeTrafficCar,
   spawnTrafficCar:vi.fn(async(_model:number,_pos:unknown,_angle:number,allow:()=>boolean)=>allow()?car:undefined)},
 });
 return {host,addUnit,removeTrafficCar,car};
}

test.each(['no residents','script suppresses gangs'])('ambient crew cannot bypass population rules: %s',reason=>{
 const {host}=pendingAttack();
 if(reason==='no residents')host.gangResident=()=>[];
 else host.ambientCreationBlocked=()=>true;
 host.update(1000);
 expect(host.busy).toBeFalsy();
});

test.each(['turf','truce','distance','roster','script','budget','model','unchanged'])('a car finishes streaming after a change to %s',async change=>{
 const {host,addUnit}=pendingAttack();
 host.update(1000);
 await Promise.resolve();await Promise.resolve();
 expect(host.fleet.spawnTrafficCar).toHaveBeenCalledOnce();
 if(change==='turf')host.gangTurf=()=>undefined;
 if(change==='truce')host.gangHatesPlayer=()=>false;
 if(change==='distance')host.sim.player.position.x=68;
 if(change==='roster')host.gangResident=()=>[];
 if(change==='script')host.ambientCreationBlocked=()=>true;
 if(change==='budget')host.trafficRoom=()=>false;
 if(change==='model')host.fleet.trafficGangModel=()=>492;
 await vi.waitFor(()=>expect(host.busy).toBe(false),{interval:1});
 expect(host.error).toBeUndefined();
 expect(addUnit).toHaveBeenCalledTimes(change==='unchanged'?1:0);
 if(change!=='unchanged'){
  expect(host.fleet.removeTrafficCar).toHaveBeenCalledOnce();
  expect(host.lastAttack).toBe(-Infinity);
 }
});

test.each(['no car','another gang','civilian','full streets'])('no ambient pursuit is created for %s',reason=>{
 const {host}=pendingAttack();
 if(reason==='full streets')host.trafficRoom=()=>false;
 else host.fleet.trafficGangPick=()=>reason==='civilian'?undefined:reason==='no car'?{gang:0}:{modelId:400,gang:1};
 host.update(1000);
 expect(host.busy).toBeFalsy();
 expect(host.fleet.spawnTrafficCar).not.toHaveBeenCalled();
});

test.each([0,.124,.125,.8])('the drive-by needs a passenger in a two-door car, roll %s',async roll=>{
 const {host,car,addUnit,removeTrafficCar}=pendingAttack();
 car.maximumPassengers=1;
 let draws=0;
 host.random=()=>draws++<2?0:roll;
 host.update(1000);
 await vi.waitFor(()=>expect(host.busy).toBe(false),{interval:1});
 expect(host.error).toBeUndefined();
 expect(host.fleet.spawnTrafficCar).toHaveBeenCalledOnce();
 expect(addUnit).toHaveBeenCalledTimes(roll<.125?1:0);
 expect(removeTrafficCar).toHaveBeenCalledTimes(roll<.125?0:1);
 expect(host.lastAttack).toBe(roll<.125?1000:-Infinity);
});

test('an ambient driver shares the random traffic budget and the last fleet slot',()=>{
 const {host,car}=pendingAttack();
 host.units=[{car:{},wave:true},{car:{wrecked:true}},{car:{driverOut:true}}];
 const cars=new Set(Array.from({length:7},()=>({})));
 const traffic=Object.assign(Object.create(WorldTraffic.prototype),{
  fleet:{outside:()=>true,trafficDrivers:()=>3,cars},noSpawn:()=>false,
  drivers:[{}, {parking:{phase:'parked'}}],motorcycleDrivers:[{}],
  ambientAttackDrivers:()=>host.ambientDriverCount(),
 });
 expect(traffic.hasTrafficRoom()).toBe(true);
 cars.add(car);
 expect(traffic.hasTrafficRoom()).toBe(false);
 expect(traffic.hasTrafficRoom({})).toBe(false);
 expect(traffic.hasTrafficRoom(car)).toBe(true);
 host.units.push({car});
 expect(traffic.hasTrafficRoom(car)).toBe(false);
 cars.delete(car);
 expect(traffic.hasTrafficRoom()).toBe(false);
 car.occupied=true;
 expect(traffic.hasTrafficRoom()).toBe(true);
});

test.each(['unarmed','no instant hit','late truce','pistol'])('a gang passenger draws a weapon before attacking: %s',async result=>{
 const {host,addUnit}=pendingAttack();
 const draws=[result==='unarmed'?.9:0,0];
 host.random=()=>draws.shift()??0;
 host.loadGun=vi.fn(async()=>{
  if(result==='late truce')host.gangHatesPlayer=()=>false;
  return result==='no instant hit'?undefined:{info:{type:22,clip:17},asset:{},reloadSeconds:1};
 });
 host.update(1000);
 await vi.waitFor(()=>expect(host.busy).toBe(false),{interval:1});
 expect(host.error).toBeUndefined();
 if(result==='unarmed')expect(host.loadGun).not.toHaveBeenCalled();
 else expect(host.loadGun).toHaveBeenCalledExactlyOnceWith(22);
 if(result==='pistol'){
  expect(addUnit).toHaveBeenCalledOnce();
  expect(addUnit.mock.calls[0][0].shooter).toMatchObject({ammo:25001,weapon:{info:{type:22}},gunState:{rounds:17}});
 }else{
  expect(host.fleet.spawnTrafficCar).not.toHaveBeenCalled();
  expect(host.lastAttack).toBe(-Infinity);
 }
});
