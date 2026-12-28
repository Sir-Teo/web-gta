import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {EXPLOSION,explosionParams} from '../src/combat/nativeExplosion';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

beforeAll(async()=>{await RAPIER.init();});
const muzzle={x:0,y:100,z:0},aim={x:0,y:0,z:-12};
const building=()=>true;
function setup(){
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 const owner=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()).handle;
 const wall=(distance:number)=>RAPIER.ColliderDesc.cuboid(1,1,.25).setTranslation(0,100,-distance-.25);
 return {world:sim.world,weapons,owner,wall,dispose(){weapons.dispose();sim.dispose();}};
}

for(const weapon of [35,36])test(`NPC launcher ${weapon} checks the full eight metres from its muzzle`,()=>{
 const f=setup(),{world,weapons,owner,wall}=f;
 try{
  const end=world.createCollider(wall(8)),origin={...muzzle};
  world.step();
  // TestLineTriangle accepts a plane at the end of the segment (0x3ba75c–76c).
  expect(weapons.pedProjectileShot(weapon,origin,aim,owner,Math.PI,building)).toBe(false);
  expect(origin).toEqual(muzzle);
  expect(weapons.explosions).toBe(0);
  expect(weapons.projectiles).toHaveLength(0);
  end.setTranslation({x:0,y:100,z:-8.26});
  world.step();
  expect(weapons.pedProjectileShot(weapon,origin,aim,owner,Math.PI,building)).toBe(true);
  expect(origin.z).toBe(-1);
  const kind=weapon===36?'guided':'rocket';
  expect(weapons.projectiles).toMatchObject([{weapon,owner,kind,slot:0,byPlayer:false}]);
  if(weapon===36)expect(weapons.projectiles[0].position).toEqual({...world.getRigidBody(owner).translation()});
 }finally{f.dispose();}
});

test('the launcher skips actors, sensors and fixed objects while still detecting a building behind them',()=>{
 const f=setup(),{world,weapons,owner,wall}=f;
 try{
  world.createCollider(wall(.5),world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()));
  world.createCollider(wall(1),world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()));
  world.createCollider(wall(1.5).setSensor(true));
  const prop=world.createCollider(wall(2)),obstacle=(c:RAPIER.Collider,short:boolean)=>short||c.handle!==prop.handle;
  world.step();
  expect(weapons.pedProjectileShot(35,{...muzzle},aim,owner,0,obstacle)).toBe(true);
  world.createCollider(wall(6));
  world.step();
  expect(weapons.pedProjectileShot(35,{...muzzle},aim,owner,0,obstacle)).toBe(false);
  const thrown={...muzzle};
  expect(weapons.pedProjectileShot(16,thrown,aim,owner,0,obstacle)).toBe(true);
  expect(thrown).toEqual({...muzzle,z:.3});
  expect(weapons.projectiles.map(p=>p.weapon)).toEqual([35,16]);
 }finally{f.dispose();}
});

test('a full projectile pool still accepts a clear NPC shot without replacing any projectile',()=>{
 const f=setup(),{world,weapons,owner,wall}=f;
 try{
  for(let i=0;i<32;i++)expect(weapons.launchHeatSeeker(muzzle,aim,undefined)).toBe(true);
  const original=weapons.projectiles.slice();
  const origin={...muzzle};
  expect(weapons.pedProjectileShot(35,origin,aim,owner,0,building)).toBe(true);
  expect(origin.z).toBe(1);
  world.createCollider(wall(4));
  world.step();
  expect(weapons.pedProjectileShot(35,{...muzzle},aim,owner,0,building)).toBe(false);
  expect(weapons.projectiles).toHaveLength(original.length);
  original.forEach((p,i)=>expect(weapons.projectiles[i]).toBe(p));
 }finally{f.dispose();}
});

test('the short path follows the shooter while the rocket keeps the aim from the muzzle',()=>{
 const f=setup(),{world,weapons,owner}=f,origin={...muzzle};
 try{
  const obstacle=(x:number)=>RAPIER.ColliderDesc.cuboid(.125,.125,.125).setTranslation(x,100,0);
  world.createCollider(obstacle(.25),world.getRigidBody(owner));
  world.createCollider(obstacle(.5).setSensor(true));
  const ped=world.createCollider(obstacle(.75),world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()));
  world.createCollider(obstacle(1.13)); // near face is just beyond the short probe
  world.step();
  expect(weapons.pedProjectileShot(35,origin,aim,owner,Math.PI/2,c=>c.handle!==ped.handle)).toBe(true);
  expect(origin.x).toBe(1);
  expect(origin.z).toBeCloseTo(0);
  expect(weapons.projectiles).toMatchObject([{position:origin,forward:{x:0,y:0,z:-1}}]);
  expect(weapons.explosions).toBe(0);
 }finally{f.dispose();}
});

for(const weapon of [35,36])test(`launcher ${weapon} bursts at the shifted origin on short obstruction and spends the shot`,()=>{
 const f=setup(),{world,weapons,owner,wall}=f,origin={...muzzle},blast=vi.fn();
 try{
  // A fixed object or vehicle can pass the building check and still block the short path.
  const vehicle=weapon===36?world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0)):undefined;
  world.createCollider(wall(1),vehicle);
  world.step();
  if(vehicle)for(let i=0;i<32;i++)weapons.launchHeatSeeker(muzzle,aim,undefined);
  weapons.onExplosion=blast;
  expect(weapons.pedProjectileShot(weapon,origin,aim,owner,Math.PI,(_,short)=>short)).toBe(true);
  expect(origin.z).toBe(-1);
  expect(blast).toHaveBeenCalledExactlyOnceWith(origin,explosionParams(EXPLOSION.rocket),false);
  expect(weapons.projectiles).toHaveLength(vehicle?32:0);
 }finally{f.dispose();}
});
