import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readCol} from '../src/assets/col';
import {readHandling} from '../src/assets/handling';
import {nativePhysicalAmbientState} from '../src/assets/nativeMaterial';
import {AircraftImpactFrame} from '../src/simulation/AircraftImpactFrame';
import {carDamageHost} from '../src/simulation/carDamageHost';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {readVehiclePairs} from '../src/simulation/vehiclePropContacts';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {WorldCar} from '../src/simulation/WorldCar';

beforeAll(async()=>{await RAPIER.init();});
const handling=prepareHandling(readHandling('TEST 2000 4000 0 0 0 0 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 1 12345 0 0 1 2 3').records[0],0);
const zero={x:0,y:0,z:0};

// Two 2000 kg hulls with a centred vertical contact. The carrier rises
// at 1 m/s and the powered surface adds 2 m/s, invisible to Rapier.
function pair(kind:'bike'|'boat',speed=1){
 const world=new RAPIER.World(zero);
 onTestFinished(()=>world.free());
 const col=readCol(new Uint8Array(readFileSync('tests/fixtures/dragonff-collision-v3.col')))[0];
 col.boxes=[];col.mesh.indices=new Uint32Array();
 const hull=(y:number,material:number)=>{
  col.spheres=[{center:[0,0,0],radius:.5,surface:{...col.spheres[0].surface,material}}];
  return installNativeVehicleBody(world,col,handling,{position:{x:0,y,z:0},rotation:{...zero,w:1}},{friction:0,restitution:0});
 };
 const car=hull(0,65),body=hull(1,63).body;
 car.body.setLinvel({...zero,y:speed},true);
 const frame=new AircraftImpactFrame();
 const common={aircraftImpacts:frame,sim:{world,playerCollider:{handle:-1}},assets:{handling,vehicle:{type:kind}},
  recordingSlot:-1,stepTurn:zero};
 const target={...common,body,health:1000,stepPairs:[],stepVelocity:body.linvel(),lastWeaponDamage:22};
 const bike:WorldBike=Object.assign(Object.create(WorldBike.prototype),target,{modelId:461,solidWheels:[]});
 const boat:WorldBoat=Object.assign(Object.create(WorldBoat.prototype),target,{modelId:473,handling,burnTimer:0,
  lastDamagedBy:{player:true},ambient:nativePhysicalAmbientState()});
 const truck:WorldCar=Object.assign(Object.create(WorldCar.prototype),common,{
  car,modelId:530,input:{suspension:{}},stepPairs:[],stepVelocity:car.body.linvel(),
  audio:{contactWheels:0},stepBodyContacts:new Set(),touchedScratch:new Set(),
  alarmArmed:true,alarm:0,otherVehicle:(handle:number)=>handle===body.handle?(kind==='bike'?bike:boat):undefined,
  movingContactFrame:()=>({sources:car.sources,velocityAt:()=>({...zero,y:2})}),
 });
 const lookup=WorldBike.vehicleByBody;
 WorldBike.vehicleByBody=h=>h===car.body.handle?truck:undefined;
 onTestFinished(()=>{WorldBike.vehicleByBody=lookup;});
 frame.capture({cars:new Set([truck]),bikes:new Set(kind==='bike'?[bike]:[]),boats:new Set(kind==='boat'?[boat]:[]),
  planes:new Set(),trains:new Set()},undefined,world);
 world.step();
 frame.collect();
 readVehiclePairs(world,car.body,truck['stepPairs']);
 truck['collisions'](undefined);
 return {world,truck,bike,boat};
}

test('the bike records the powered vehicle hit instead of the weaker solver impulse',()=>{
 const {bike,truck}=pair('bike');
 bike['collisionKnockOff'](undefined);
 // 3/50 × 1000 × 1.05 = 63. The chassis alone would be below 25.
 expect(bike.health).toBeCloseTo(1000-(63-25)/4);
 expect(bike.lastWeaponDamage).toBe(49);
 expect(bike.lastDamagedBy?.car).toBe(truck);
});

test('a powered car sets the signed boat impact without replacing the last shooter',()=>{
 const {boat}=pair('boat');
 boat['collisionDamage']();
 expect(boat['postCollision']).toBe(true);
 expect(boat.health).toBeCloseTo(1000-(64.5-25)/4);
 expect(boat.lastWeaponDamage).toBe(22);
 expect(boat.lastDamagedBy).toEqual({player:true});
});

test.each(['bike','boat'] as const)('an armed car records contact with the %s',kind=>{
 const {truck}=pair(kind);
 expect(truck.alarm).toBe(15);
 expect(truck.alarmArmed).toBe(false);
});

test.each([false,true])('a lethal powered hit credits the player vehicle only while it exists (removed %s)',removed=>{
 const {world,boat,truck}=pair('boat',48);
 const previous=carDamageHost.playerVehicleBody;
 carDamageHost.playerVehicleBody=()=>truck.body.handle;
 onTestFinished(()=>{carDamageHost.playerVehicleBody=previous;});
 boat.health=250;
 boat['collisionDamage']();
 expect(boat.health).toBe(1);
 if(removed)world.removeRigidBody(truck.body);
 boat['processFire'](5.01,boat.body.translation());
 expect(boat.wrecked).toBe(true);
 expect(boat.explosionByPlayer).toBe(!removed);
});
