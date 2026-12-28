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
import {WorldBoat} from '../src/simulation/WorldBoat';
import type {WorldPlane} from '../src/simulation/WorldPlane';

beforeAll(async()=>{await RAPIER.init();});

function collision(options:{speed?:number;wheel?:boolean;below?:boolean;wall?:boolean;second?:boolean;stopped?:boolean}={}){
 const world=new RAPIER.World({x:0,y:0,z:0});
 onTestFinished(()=>world.free());
 const handling=readHandling('TEST 2000 4000 0 0 0 0 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 1 12345 0 0 1 2 3').records[0];
 const col=readCol(new Uint8Array(readFileSync('tests/fixtures/dragonff-collision-v3.col')))[0];
 col.spheres=[{center:[0,0,0],radius:1,surface:col.spheres[0].surface}];
 col.boxes=[];col.mesh.indices=new Uint32Array();
 const hull=(x:number,y=0)=>installNativeVehicleBody(world,col,prepareHandling(handling,0),{position:{x,y,z:0},rotation:{x:0,y:0,z:0,w:1}},{friction:0,restitution:0}).body;
 const aircraftImpacts=new AircraftImpactFrame(),body=hull(0),assets={handling};
 const boat:WorldBoat=Object.assign(Object.create(WorldBoat.prototype),{body,aircraftImpacts,assets,modelId:473,sim:{world},
  health:1000,burnTimer:0,wrecked:false,occupied:false,ambient:nativePhysicalAmbientState(),hitWall:!!options.wall,
  lastWeaponDamage:22,lastDamagedBy:{player:true},stepVelocity:body.linvel(),handling:prepareHandling(handling,0)});
 const d=options.stopped?2:1.98,speed=options.speed??20;
 const plane={body:options.below?hull(0,-d):hull(d),assets} as WorldPlane;
 if(options.wheel){
  plane.body.collider(0).setEnabled(false);
  world.createCollider(RAPIER.ColliderDesc.ball(1).setDensity(0),plane.body);
 }
 plane.body.setLinvel(options.below?{x:0,y:speed,z:0}:{x:-speed,y:0,z:0},true);
 const planes=new Set([plane]);
 if(options.second){
  const extra={body:hull(-d),assets} as WorldPlane;
  extra.body.setLinvel({x:10,y:0,z:0},true);
  planes.add(extra);
 }
 const previous=carDamageHost.playerVehicleBody;
 carDamageHost.playerVehicleBody=()=>boat.occupied?body.handle:plane.body.handle;
 onTestFinished(()=>{carDamageHost.playerVehicleBody=previous;});
 aircraftImpacts.capture({planes,boats:new Set([boat]),cars:new Set(),bikes:new Set(),trains:new Set()});
 if(options.stopped)plane.body.setLinvel({x:0,y:0,z:0},true);
 world.step();
 return {boat,plane,world,hit:()=>boat['collisionDamage'](),burn:(dt:number)=>boat['processFire'](dt,body.translation())};
}

// Closing speed 20 / 50, reduced mass 1000 and mean elasticity (.1+.05)/2.
// CBoat::ProcessControl uses 430 power, not the solver's delta-v estimate.
test.each([
 {occupied:false,strong:false,divisor:4},
 {occupied:false,strong:true,divisor:12},
 {occupied:true,strong:false,divisor:2},
 {occupied:true,strong:true,divisor:6},
])('aircraft hull hits a boat (driver $occupied, strong $strong)',({occupied,strong,divisor})=>{
 const {boat,hit}=collision();
 boat.occupied=occupied;boat.takeLessDamage=strong;
 hit();
 expect(boat.health).toBeCloseTo(1000-((occupied?430*.95:430)-25)/divisor,5);
 expect(boat.lastWeaponDamage).toBe(22);expect(boat.lastDamagedBy).toEqual({player:true});
});

test('two aircraft contribute only the strongest hull contact, without rebound after a wall hit',()=>{
 const {boat,hit}=collision({second:true,wall:true});
 hit();
 expect(boat.health).toBeCloseTo(1000-(400-25)/4);
});

test('an upward impact uses the signed contact normal even at low speed',()=>{
 const {boat,hit}=collision({below:true,speed:2});
 expect(boat.body.linvel().y).toBeLessThan(5);
 hit();
 expect(boat['postCollision']).toBe(true);
 expect(boat.health).toBeCloseTo(1000-(43-25)/4);
});

test.each([25,26])('the 25 power gate uses the handling multiplier before player reduction (%i)',power=>{
 const {boat,hit}=collision();
 boat.occupied=true;
 boat['handling'].values.collisionDamageMultiplier=power/430;
 hit();
 expect(boat.health).toBeCloseTo(power===25?1000:1000-(26*.95-25)/2,5);
});

test.each([{wheel:true},{stopped:true}])('wheel-only or unsolved aircraft contacts cause no damage %j',options=>{
 const {boat,hit}=collision(options);
 hit();expect(boat.health).toBe(1000);
});

test.each([249,250,400])('boat at %i health only saves the aircraft if the impact would be lethal',health=>{
 const {boat,hit,burn}=collision({speed:50});
 boat.health=health;hit();
 expect(boat.health).toBe(health===249?249:health===250?1:137.5);
 expect(boat.lastWeaponDamage).toBe(22);
 burn(5);expect(boat.wrecked).toBe(false);
 burn(.01);expect(boat.wrecked).toBe(true);
 expect(boat.explosionByPlayer).toBe(health===250);
 expect(boat.afterStep()).toBe(true);expect(boat.afterStep()).toBe(false);
});

test('a removed aircraft cannot receive credit after a later burn-out',()=>{
 const {boat,plane,world,hit,burn}=collision({speed:50});
 boat.health=250;hit();world.removeRigidBody(plane.body);burn(6);
 expect(boat.wrecked).toBe(true);expect(boat.explosionByPlayer).toBe(false);
});

test('repairing the hull above 460 clears the ignition source before a later fire',()=>{
 const {boat,hit,burn}=collision({speed:50});
 boat.health=250;hit();burn(4);
 boat.health=461;burn(.1);
 boat.health=100;burn(2);expect(boat.wrecked).toBe(false);
 burn(4);expect(boat.wrecked).toBe(true);expect(boat.explosionByPlayer).toBe(false);
});
