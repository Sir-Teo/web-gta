import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldPlane} from '../src/simulation/WorldPlane';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {WEAPON_FLARE} from '../src/weapons/nativeProjectile';

beforeAll(async()=>{await RAPIER.init();});

function setup(){
 const sim=new Simulation(),warning=vi.fn();
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,100,0));
 const plane={modelId:520,occupied:true,health:1000,body} as WorldPlane;
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:new Set(),boats:new Set(),planes:new Set([plane])}));
 weapons.onMissileLock=warning;
 sim.world.step();
 weapons.tick(3);
 const incoming=(distance:number)=>{
  expect(weapons.launchHeatSeeker({x:0,y:100,z:distance},{x:0,y:0,z:-1},body.handle)).toBe(true);
  return weapons.projectiles.at(-1)!;
 };
 return {plane,weapons,warning,incoming,dispose(){weapons.dispose();sim.dispose();}};
}

// Update 0x6f85ac warns for the original target. The automatic flare flag
// at 0x6f8a18 uses the effective target and the distance before movement.
test('Hydra warns at 42 metres and automatically releases one flare strictly inside',()=>{
 const f=setup(),{plane,weapons,warning}=f;
 try{
  const missile=f.incoming(42);
  weapons.tick(.02);
  expect(warning).toHaveBeenCalledTimes(1);
  expect(missile.position.z).toBeLessThan(42);
  expect(weapons.updateAircraftFlare(plane,false)).toBe(false);
  f.incoming(40);
  weapons.tick(.02);
  expect(warning).toHaveBeenCalledTimes(3);
  expect(weapons.updateAircraftFlare(plane,false)).toBe(true);
  expect(weapons.projectiles.filter(p=>p.weapon===WEAPON_FLARE)).toHaveLength(1);
 }finally{f.dispose();}
});

// Android runs CProjectileInfo::Update (0x6f99d4) before CWorld::Process
// (0x496268). Every missile sees the flare's position before this step's motion.
for(const first of ['flare','missile'] as const)test(`a flare entering the cone takes effect next frame with the ${first} in the first slot`,()=>{
 const f=setup(),{plane,weapons}=f;
 try{
  const early=first==='missile'?f.incoming(200):undefined;
  expect(weapons.updateAircraftFlare(plane,true)).toBe(true);
  const flare=weapons.projectiles.at(-1)!;
  const missile=early??f.incoming(200);
  weapons.tick(2.1); // Let the gun cooldown elapse before the close approach.
  missile.position={x:0,y:100,z:40};
  missile.velocity={x:0,y:0,z:-10};
  // From z=39 the cone edge at z=10 lies at x=43.72. The flare
  // starts outside it, then crosses the edge during the physics step.
  flare.position={x:44,y:100,z:10};
  flare.velocity={x:-80,y:0,z:0};
  weapons.tick(.02);
  expect(flare.position.x).toBeCloseTo(42.56,4);
  expect(missile.velocity.x).toBeCloseTo(0,6);
  expect(weapons.updateAircraftFlare(plane,false)).toBe(true);
  weapons.tick(.02);
  expect(missile.velocity.x).toBeLessThan(0);
 }finally{f.dispose();}
});

test('a winning decoy prevents a second flare while the original vehicle still gets lock warnings',()=>{
 const f=setup(),{plane,weapons,warning}=f;
 try{
  expect(weapons.updateAircraftFlare(plane,true)).toBe(true);
  weapons.tick(2.1);
  const flare=weapons.projectiles[0];
  flare.position={x:4,y:100,z:10};
  const missile=f.incoming(35);
  weapons.tick(.02);
  expect(missile.velocity.x).toBeGreaterThan(0);
  expect(missile.target).toBe(plane.body.handle);
  expect(warning).toHaveBeenCalledTimes(1);
  expect(weapons.updateAircraftFlare(plane,false)).toBe(false);
  // Once the decoy is behind the missile the same incoming round can
  // request a flare again. The previous rejection was outside cooldown.
  flare.position.z=50;
  weapons.tick(.02);
  expect(warning).toHaveBeenCalledTimes(2);
  expect(weapons.updateAircraftFlare(plane,false)).toBe(true);
 }finally{f.dispose();}
});

// GetPlaneWeaponFiringStatus 0x6e6bc4–6c5c clears the flag even when
// the shared gun timer prevents the attempted flare release.
test('a warning at exactly 2000 ms consumes the request without queuing a late flare',()=>{
 const f=setup(),{plane,weapons}=f;
 try{
  expect(weapons.updateAircraftFlare(plane,true)).toBe(true);
  weapons.removeAllProjectiles();
  weapons.tick(1.98);
  f.incoming(20);
  weapons.tick(.02);
  expect(weapons.updateAircraftFlare(plane,false)).toBe(false);
  weapons.removeAllProjectiles();
  weapons.tick(.001);
  expect(weapons.updateAircraftFlare(plane,false)).toBe(false);
  expect(weapons.updateAircraftFlare(plane,true)).toBe(true);
 }finally{f.dispose();}
});

test('a missile chasing a vacated plane stops warning CJ and requesting flares',()=>{
 const f=setup(),{plane,weapons,warning}=f;
 try{
  f.incoming(43);
  weapons.tick(.02);
  expect(warning).toHaveBeenCalledTimes(1);
  plane.occupied=false;
  weapons.tick(.2);
  weapons.tick(.02);
  expect(warning).toHaveBeenCalledTimes(1);
  plane.occupied=true;
  expect(weapons.updateAircraftFlare(plane,false)).toBe(false);
  weapons.tick(.02);
  expect(warning).toHaveBeenCalledTimes(2);
  expect(weapons.updateAircraftFlare(plane,false)).toBe(true);
 }finally{f.dispose();}
});
