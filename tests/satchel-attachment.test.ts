import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem,type Projectile} from '../src/weapons/WeaponSystem';
import {projectileTuning} from '../src/weapons/nativeProjectile';

beforeAll(async()=>{await RAPIER.init();});

function setup(){
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 const surface=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,100,0));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1),surface);
 sim.world.step();
 const launch=(id:number,x:number):Projectile=>({
  id,weapon:39,position:{x,y:100,z:1.3},velocity:{x:0,y:0,z:-4},byPlayer:true,fuse:projectileTuning('satchel').fuse,stuck:false
 });
 return {sim,weapons,surface,launch};
}

function fixture(){
 const {sim,weapons,surface,launch}=setup();
 const left=launch(1,-.5),right=launch(2,.5);
 weapons.projectiles.push(left,right);
 weapons.tick(.1);
 return {sim,weapons,surface,left,right};
}

// ARM64 Update 0x6f8508–8588 checks the detonator's slot and total ammo
// only after the 2000 ms deadline. That branch always skips this frame's
// attachment test, even if it clears the deadline for subsequent frames.
test.each(['missing','empty','reserve'] as const)('satchel attachment before and after timeout with detonator state %s',state=>{
 const {sim,weapons,surface,launch}=setup();
 try{
  const inv=weapons.inventory;
  if(state!=='missing')inv.give(40,0,false);
  if(state==='reserve'){
   inv.grantAmmo(40,1);
   expect(inv.ammo.get(40)).toEqual({clip:0,reserve:1});
  }
  expect(inv.selected).toBe(0);
  const atDeadline=launch(1,-.5),late=launch(2,.5);
  atDeadline.position.y=late.position.y=200;
  weapons.projectiles.push(atDeadline,late);
  const approach=(charge:Projectile)=>{
   charge.position={x:charge.position.x,y:100,z:1.3};
   charge.velocity={x:0,y:0,z:-4};
  };
  for(let i=0;i<15;i++)weapons.tick(.125);
  approach(atDeadline);
  weapons.tick(.125);
  expect(atDeadline.attachment?.handle).toBe(surface.handle);
  approach(late);
  weapons.tick(.1);
  expect(late.attachment).toBeUndefined();
  expect(late.velocity.z).toBeGreaterThan(0);
  // Replacing an empty or missing detonator cannot re-arm a cleared deadline.
  if(state!=='reserve')inv.give(40,1,false);
  approach(late);
  weapons.tick(.1);
  expect(late.attachment?.handle).toBe(state==='reserve'?undefined:surface.handle);
  expect(weapons.explosions).toBe(0);
  expect(weapons.projectiles).toHaveLength(2);
  surface.setTranslation({x:10,y:100,z:0},true);
  weapons.syncAttachedProjectiles();
  expect(atDeadline.position.x).toBeCloseTo(9.5);
  weapons.useDetonator();
  expect(weapons.explosions).toBe(2);
  expect(weapons.projectiles).toHaveLength(0);
 }finally{weapons.dispose();sim.dispose();}
});

test('charges turn with the hit body and both use its pose at the instant of detonation',()=>{
 const {sim,weapons,surface,left,right}=fixture();
 try{
  expect(left.stuck&&right.stuck).toBe(true);
  const a={...left.position},b={...right.position};
  const turn=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2);
  surface.setRotation(turn,true);
  surface.setTranslation({x:4,y:105,z:8},true);
  weapons.tick(.01);
  expect(left.position.x).toBeCloseTo(4-(a.y-100));
  expect(left.position.y).toBeCloseTo(105+a.x);
  expect(left.position.z).toBeCloseTo(8+a.z);
  expect(left.rotation!.angleTo(turn)).toBeLessThan(.001);
  // Neither charge gets another update before the button is pressed.
  surface.setTranslation({x:17,y:115,z:21},true);
  const explosion=vi.fn();weapons.onExplosion=explosion;
  weapons.useDetonator();
  expect(weapons.projectiles).toHaveLength(0);
  expect(explosion).toHaveBeenCalledTimes(2);
  for(const [i,p] of [a,b].entries()){
   const [at,,byPlayer]=explosion.mock.calls[i];
   expect(at.x).toBeCloseTo(17-(p.y-100));expect(at.y).toBeCloseTo(115+p.x);expect(at.z).toBeCloseTo(21+p.z);
   expect(byPlayer).toBe(true);
  }
 }finally{weapons.dispose();sim.dispose();}
});

for(const removal of ['removed','disabled'])test('a charge keeps its last position when the surface is '+removal,()=>{
 const {sim,weapons,surface,left}=fixture();
 try{
  surface.setTranslation({x:9,y:102,z:1},true);weapons.tick(.02);
  const last={...left.position};expect(last.x).toBeCloseTo(8.5);
  if(removal==='removed'){
   sim.world.removeRigidBody(surface);
   sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(40,50,60));
  }else{
   surface.setEnabled(false);surface.setTranslation({x:40,y:50,z:60},true);
  }
  weapons.tick(.02);
  expect(left.position).toEqual(last);expect(left.attachment).toBeUndefined();
  const explosion=vi.fn();weapons.onExplosion=explosion;
  weapons.useDetonator();expect(explosion.mock.calls[0][0]).toEqual(last);
 }finally{weapons.dispose();sim.dispose();}
});
