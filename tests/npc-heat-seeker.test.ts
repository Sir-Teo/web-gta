import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {EXPLOSION,explosionParams} from '../src/combat/nativeExplosion';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldCar} from '../src/simulation/WorldCar';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

beforeAll(async()=>{await RAPIER.init();});

function setup(){
 const sim=new Simulation(),world=sim.world,cars=new Set<WorldCar>();
 const owner=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,99.9,0));
 const origins=new Map<number,{x:number;y:number;z:number}>(),bodyHandles=new Set<number>();
 const crowd={bodyHandles,projectilePedOrigin:(body:number)=>origins.get(body),
  targets:()=>[],damageCollider:()=>false,frighten:()=>{}};
 const weapons=new WeaponSystem(sim,()=>crowd,()=>({cars,boats:new Set()}));
 const warning=vi.fn();weapons.onMissileLock=warning;
 const root={x:0,y:100,z:0},muzzle={x:.15,y:100.4,z:.5};
 function fire(target?:number){
  world.step();
  expect(weapons.pedProjectileShot(36,muzzle,{x:1,y:.3,z:1},owner.handle,0,()=>true,{origin:root,target})).toBe(true);
  return weapons.projectiles[0];
 }
 return {sim,world,weapons,origins,bodyHandles,cars,warning,root,muzzle,fire,dispose(){weapons.dispose();sim.dispose();}};
}

test('a coordinate-only NPC heat-seeker leaves the shooter root on its heading and coasts until the weak burst',()=>{
 const f=setup(),{weapons,fire,root,muzzle}=f,blast=vi.fn();
 try{
  weapons.onExplosion=blast;
  const missile=fire();
  expect(muzzle).toEqual({x:.15,y:100.4,z:1.5});
  expect(missile).toMatchObject({position:root,kind:'guided',forward:{x:0,y:0,z:1},velocity:{x:0,y:0,z:10},fuse:10,byPlayer:false});
  expect(missile.target).toBeUndefined();
  root.x=3;
  expect(weapons.missileBlips(100)).toEqual([{x:0,z:0,dz:0,size:1,colour:'#f00'}]);
  // No entity at 0x6f85b0 skips steering and ordinary rocket thrust alike.
  weapons.tick(.02);
  expect(missile.velocity.z).toBeCloseTo(10*.99999,7);
  expect(missile.position.x).toBe(0);
  weapons.tick(9.98);
  expect(blast).not.toHaveBeenCalled();
  weapons.tick(.001);
  expect(blast).toHaveBeenCalledExactlyOnceWith(missile.position,explosionParams(EXPLOSION.weakRocket),false);
  expect(weapons.projectiles).toHaveLength(0);
 }finally{f.dispose();}
});

test('an NPC heat-seeker leads another ped using the actor origin and body velocity until removal',()=>{
 const f=setup(),{world,weapons,origins,bodyHandles,fire}=f;
 try{
  const target=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,98,40).setGravityScale(0).setLinvel(5,0,0));
  bodyHandles.add(target.handle);
  origins.set(target.handle,{x:0,y:100,z:40});
  const missile=fire(target.handle);
  weapons.tick(.02);
  // A 40-frame lead adds 4 metres across. The rocket looks ahead 100 frames (20 metres).
  expect(missile.velocity.x).toBeCloseTo(.009*50*4/Math.hypot(4,20)*.99999,6);
  expect(missile.velocity.y).toBe(0);
  const vx=missile.velocity.x;
  bodyHandles.delete(target.handle);origins.delete(target.handle);
  world.removeRigidBody(target);
  world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(-10,100,40));
  weapons.tick(.02);
  expect(missile.velocity.x).toBeCloseTo(vx*.99999,7);
 }finally{f.dispose();}
});

for(const target of ['car','rider'] as const)test(`an assigned ${target} keeps its own target when CJ is in a vehicle`,()=>{
 const f=setup(),{sim,world,cars,weapons,origins,fire,warning}=f;
 try{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(4,100,40));
  cars.add({car:{body},occupied:true} as WorldCar);
  sim.playerBody.setEnabled(false);
  origins.set(sim.playerBody.handle,{x:-4,y:100,z:40});
  const missile=fire(target==='car'?body.handle:sim.playerBody.handle);
  weapons.tick(.02);
  expect(Math.sign(missile.velocity.x)).toBe(target==='car'?1:-1);
  expect(warning).toHaveBeenCalledTimes(target==='car'?1:0);
 }finally{f.dispose();}
});
