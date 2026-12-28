import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {EXPLOSION,explosionParams} from '../src/combat/nativeExplosion';
import {Simulation} from '../src/simulation/Simulation';
import {PED_SOLVER_GROUPS} from '../src/simulation/solverGroups';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

beforeAll(async()=>{await RAPIER.init();});
const origin={x:0,y:100,z:0},direction={x:1,y:0,z:0};
function fixture(){
 const sim=new Simulation(),world=sim.world;
 const vehicleDetonator=vi.fn();
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:new Set(),boats:new Set(),useDetonator:vehicleDetonator}));
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,100,0));
 world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setSolverGroups(PED_SOLVER_GROUPS),body);
 const launch=(id:number,point?:typeof origin,y=100.2)=>{
  const from={x:.1,y,z:-.4};
  expect(weapons.pedProjectileShot(id,from,direction,body.handle,0,(c,short)=>short&&c.solverGroups()!==PED_SOLVER_GROUPS,{origin,point})).toBe(true);
  expect(from.z).toBeCloseTo(.3);
  return from;
 };
 const wall=(z:number)=>world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.05).setTranslation(0,100,z+.05));
 return {weapons,body,world,launch,wall,vehicleDetonator,dispose(){weapons.dispose();sim.dispose();}};
}

test('NPC releases along its heading with force set by full distance from the ped, independent of hand and aim',()=>{
 const f=fixture();
 try{
  const crime=f.weapons.onCrime=vi.fn();
  f.world.step();
  for(const [point,forward,lift] of [
   [{x:0,y:100,z:3},9.7,4.656], // clamp to .2
   [{x:9,y:112,z:0},13,7.8], // 15 in 3D, force .5
   [{x:30,y:100,z:0},18.5,14.8], // clamp to 1
   [{x:0,y:0,z:0},10.8,5.616], // zero point is absent
   [undefined,10.8,5.616],
  ] as const){
   const hand=f.launch(16,point);
   const p=f.weapons.projectiles.at(-1)!;
   expect(p).toMatchObject({byPlayer:false,owner:f.body.handle,position:hand,weapon:16,fuse:2});
   expect(p.velocity.x).toBe(0);
   expect(p.velocity.z).toBeCloseTo(forward,5);
   expect(p.velocity.y).toBeCloseTo(lift,5);
  }
  expect(crime).not.toHaveBeenCalled();
 }finally{f.dispose();}
});

test('only a high release checks past the hand, ignoring the shooter and sensors',()=>{
 const f=fixture();
 try{
  f.wall(.1).setSensor(true);f.wall(.8);
  f.world.step();
  f.launch(17,undefined,100);
  f.launch(17,undefined,100.01);
  expect(f.weapons.projectiles).toHaveLength(1);
  expect(f.weapons.projectiles[0].position.y).toBe(100);
  expect(f.weapons.explosions).toBe(0);
 }finally{f.dispose();}
});

test('a Molotov can strike the new body occupying its deleted thrower’s Rapier slot',()=>{
 const f=fixture();
 try{
  f.world.step();
  f.launch(18);
  const owner=f.body.handle;
  f.world.removeRigidBody(f.body);
  const replacement=f.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,100,.7));
  f.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.05),replacement);
  f.world.step();
  expect(replacement.handle).not.toBe(owner);
  // The replacement is inside the arming radius. It must neither delay
  // arming (projectileThrower) nor be excluded from the ray (projectileOwner).
  f.weapons.tick(.05);
  expect(f.weapons.projectiles).toHaveLength(0);
  expect(f.weapons.explosions).toBe(1);
 }finally{f.dispose();}
});

for(const id of [16,39])test('blocked '+id+' falls behind a free thrower or bursts if another ped occupies that space',()=>{
 const f=fixture();
 try{
  const blast=f.weapons.onExplosion=vi.fn();
  f.wall(.2);
  f.world.createCollider(RAPIER.ColliderDesc.ball(.2).setTranslation(0,99.6,-1)); // scenery is ignored behind
  f.world.step();
  f.launch(id);
  expect(f.weapons.projectiles).toMatchObject([{position:{x:0,y:99.6,z:-1},velocity:{x:0,y:0,z:0}}]);
  f.world.createCollider(RAPIER.ColliderDesc.ball(.2).setTranslation(0,99.6,-1).setSolverGroups(PED_SOLVER_GROUPS));
  f.world.step();
  const hand=f.launch(id);
  expect(blast).toHaveBeenCalledExactlyOnceWith(hand,explosionParams(EXPLOSION.grenade),false);
  expect(f.weapons.projectiles).toHaveLength(1);
 }finally{f.dispose();}
});

test('blocked gas disappears and a blocked Molotov bursts at the advanced hand without player attribution',()=>{
 const f=fixture();
 try{
  const crime=f.weapons.onCrime=vi.fn();
  f.wall(.2);f.world.step();
  f.launch(17);
  expect(f.weapons.explosions).toBe(0);
  const hand=f.launch(18);
  const at={x:hand.x,y:-hand.z,z:hand.y};
  expect(f.weapons.explosionSlots.inArea(EXPLOSION.molotov,at,at)).toBe(true);
  expect(crime).not.toHaveBeenCalled();
  expect(f.weapons.projectiles).toHaveLength(0);
 }finally{f.dispose();}
});

test('a full pool accepts the throw without replacing a projectile',()=>{
 const f=fixture();
 try{
  f.world.step();
  for(let i=0;i<32;i++)f.launch(16);
  const old=f.weapons.projectiles.slice();
  f.launch(39);
  expect(f.weapons.projectiles).toEqual(old);
  expect(old).toHaveLength(32);
 }finally{f.dispose();}
});

test('an NPC detonator triggers every satchel with its own creator, leaving CJ’s vehicle bomb alone',()=>{
 const f=fixture();
 try{
  const blast=f.weapons.onExplosion=vi.fn();
  f.world.step();
  f.launch(39);f.launch(39);f.launch(16);
  f.weapons.projectiles[1].byPlayer=true;
  f.weapons.projectiles[1].owner=undefined;
  f.weapons.projectiles[1].position.x=80;
  f.weapons.useDetonator(false);
  expect(f.vehicleDetonator).not.toHaveBeenCalled();
  expect(f.weapons.projectiles.map(p=>p.weapon)).toEqual([16]);
  expect(blast.mock.calls.map(args=>args[2])).toEqual([false,true]);
  f.weapons.useDetonator();
  expect(f.vehicleDetonator).toHaveBeenCalledTimes(1);
 }finally{f.dispose();}
});
