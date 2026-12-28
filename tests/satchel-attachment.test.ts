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

// CPhysical::PositionAttachedEntity (4aad0c, 4aadb8–4aae0c, 4ab05c–78)
// updates the pose before checking collision, and speeds only on the supported path.
test.each([false,true])('a released charge keeps the last contact speed unless force was disabled at planting (%s)',disabled=>{
 const {sim,weapons,surface,launch}=setup();
 try{
  surface.setBodyType(RAPIER.RigidBodyType.KinematicVelocityBased,true);
  surface.setLinvel({x:2,y:0,z:0},true);
  surface.setAngvel({x:0,y:0,z:1},true);
  let solid=true,forceDisabled=disabled;
  weapons.satchelObject=()=>({usesCollision:()=>solid,collisionForceDisabled:forceDisabled});
  const p=launch(1,.5);
  weapons.projectiles.push(p);weapons.tick(.1);
  expect(p.stuck).toBe(true);
  expect(p.velocity.x).toBeCloseTo(2-(p.position.y-100));
  expect(p.velocity.y).toBeCloseTo(.5);
  const speed={...p.velocity},fuse=p.fuse;
  // A script may suppress contacts to avoid pushing a carrier. That alone
  // does not turn off bUsesCollision on the attached object.
  surface.collider(0).setEnabled(false);
  weapons.syncAttachedProjectiles();
  expect(p.attachment?.handle).toBe(surface.handle);
  solid=false;forceDisabled=!disabled;
  surface.setLinvel({x:27,y:6,z:9},true);
  surface.setAngvel({x:1,y:2,z:3},true);
  const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI/2);
  surface.setRotation(turn,true);surface.setTranslation({x:4,y:105,z:3},true);
  weapons.syncAttachedProjectiles();
  expect(p.position.z).toBeCloseTo(2.5);
  expect(p.rotation!.angleTo(turn)).toBeLessThan(.001);
  expect(p.stuck).toBe(false);expect(p.attachment).toBeUndefined();
  expect(p.fuse).toBe(fuse);
  expect(p.velocity).toEqual(disabled?{x:0,y:0,z:0}:speed);
  expect(p.turnSpeed).toEqual(disabled?undefined:{x:0,y:0,z:1});
  const release={...p.position};
  weapons.tick(.05);
  expect(p.position.y).toBeLessThan(release.y);
  expect(p.position.x-release.x).toBeCloseTo(disabled?0:speed.x*.05,4);
  expect(p.rotation!.angleTo(turn)).toBeCloseTo(disabled?0:.05,3);
  expect(p.elasticity).toBeCloseTo(.1);
  expect(weapons.explosions).toBe(0);
 }finally{weapons.dispose();sim.dispose();}
});

test.each([false,true])('losing a smashed prop preserves the original attachment deadline (overdue %s)',overdue=>{
 const {sim,weapons,surface,launch}=setup();
 try{
  weapons.inventory.give(40,1,false);
  const floor=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,98,0));
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(5,.1,5),floor);
  sim.world.step();
  weapons.satchelObject=c=>c.parent()===surface?{usesCollision:()=>surface.isEnabled(),collisionForceDisabled:false}:undefined;
  const p=launch(1,0);weapons.projectiles.push(p);weapons.tick(.1);
  expect(p.attachment?.handle).toBe(surface.handle);
  if(overdue)for(let i=0;i<20;i++)weapons.tick(.1);
  const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.7);
  surface.setRotation(turn,true);surface.setEnabled(false);
  weapons.syncAttachedProjectiles();
  expect(p.stuck).toBe(false);
  for(let i=0;i<36;i++)weapons.tick(1/60);
  expect(p.position.y).toBeCloseTo(98.1,0);
  expect(p.attachment?.handle).toBe(overdue?undefined:floor.handle);
  expect(p.stuck).toBe(!overdue);
  expect(p.rotation!.angleTo(turn)).toBeLessThan(.001);
  expect(weapons.explosions).toBe(0);
  const at={...p.position},explode=vi.fn();weapons.onExplosion=explode;
  weapons.useDetonator();
  expect(explode).toHaveBeenCalledTimes(1);expect(explode.mock.calls[0][0]).toEqual(at);
 }finally{weapons.dispose();sim.dispose();}
});

// weapons.col model 363 has a single off-centre sphere. Its solid physical
// contacts are independent of the gun's shoot-through material filter.
test('a satchel can catch a shoot-through edge even when the centre line misses',()=>{
 const {sim,weapons,surface,launch}=setup();
 try{
  const shootThrough=vi.fn(()=>true);
  weapons.fx={isShootThrough:shootThrough} as unknown as NonNullable<WeaponSystem['fx']>;
  const edge=launch(1,1.15),miss=launch(2,1.21),face=launch(3,0);
  weapons.projectiles.push(edge,miss,face);weapons.tick(.1);
  expect(edge.attachment?.handle).toBe(surface.handle);
  expect(edge.position.z).toBeCloseTo(1+Math.sqrt(.201**2-.15**2),3);
  expect(miss.stuck).toBe(false);
  expect(face.position.z).toBeCloseTo(1.201,3);
  expect(shootThrough).not.toHaveBeenCalled();
 }finally{weapons.dispose();sim.dispose();}
});

test('the contact sphere follows a rotating charge and leaves the model origin above a flat roof',()=>{
 const {sim,weapons,launch}=setup();
 try{
  const upright=launch(1,-.5),upsideDown=launch(2,.5);
  upsideDown.rotation=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI);
  for(const charge of [upright,upsideDown]){
   charge.position={x:charge.position.x,y:102,z:0};charge.velocity={x:0,y:-10,z:0};
   weapons.projectiles.push(charge);
  }
  weapons.tick(.1);
  expect(upright.position.y).toBeCloseTo(101+.201+.05451876,3);
  expect(upsideDown.position.y).toBeCloseTo(101+.201-.05451876,3);
 }finally{weapons.dispose();sim.dispose();}
});

test('a bike binds a charge against the chassis, then places it with its lean even on the hit frame',()=>{
 const {sim,weapons,launch}=setup();
 try{
  const q=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2);
  weapons.satchelVehicleFrame=()=>initial=>initial?undefined:{position:{x:2,y:100,z:0},rotation:q};
  const p=launch(1,.5);weapons.projectiles.push(p);weapons.tick(.1);
  expect(p.position.y).toBeCloseTo(100.5);
  expect(p.rotation!.angleTo(q)).toBeLessThan(.001);
  q.identity();weapons.syncAttachedProjectiles();
  expect(p.position.x).toBeCloseTo(2.5);
  expect(p.rotation!.angleTo(q)).toBeLessThan(.001);
 }finally{weapons.dispose();sim.dispose();}
});

test('a fork binds at its current height and ejects without restoring projectile collision',()=>{
 const {sim,weapons,launch}=setup();
 try{
  const position={x:0,y:100.5,z:0},rotation=new Quaternion();
  let ejected=false;
  weapons.satchelVehicleFrame=()=>()=>({position,rotation,ejected});
  const p=launch(1,.5);weapons.projectiles.push(p);weapons.tick(.1);
  const planted=p.position.y;
  expect(planted).toBeLessThan(100);
  position.y+=.75;weapons.syncAttachedProjectiles();
  expect(p.position.y).toBeCloseTo(planted+.75);
  position.y=100;ejected=true;weapons.syncAttachedProjectiles();
  expect(p.attachment).toBeUndefined();expect(p.stuck).toBe(true);
  position.y=101;weapons.tick(.1);
  expect(p.position.y).toBeCloseTo(planted-.5);
  expect(weapons.explosions).toBe(0);
 }finally{weapons.dispose();sim.dispose();}
});
