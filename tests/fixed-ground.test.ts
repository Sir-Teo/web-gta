import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {fixedGroundDistance,glassGroundZ} from '../src/simulation/fixedGround';

beforeAll(async()=>{await RAPIER.init();});

test('paused terrain replacement is queryable without advancing dynamic bodies',()=>{
 const world=new RAPIER.World({x:0,y:-9.81,z:0});
 try{
  const old=world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10));
  const moving=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(150,100,-2500));
  world.createCollider(RAPIER.ColliderDesc.ball(1),moving);
  world.step();
  world.removeCollider(old,true);
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10).setTranslation(150,20,-2500));
  const before={...moving.translation()};
  expect(fixedGroundDistance(world,150,-2500)).toBeCloseTo(979,5);
  expect(fixedGroundDistance(world,0,0)).toBeUndefined();
  expect({...moving.translation()}).toEqual(before);
 }finally{world.free();}
});

test('spawn support excludes disabled colliders, sensors and moving bodies',()=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10).setTranslation(0,20,0).setSensor(true));
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10).setTranslation(0,15,0)).setEnabled(false);
  const disabled=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,10,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10),disabled);disabled.setEnabled(false);
  const moving=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,5,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10),moving);
  expect(fixedGroundDistance(world,0,0)).toBeUndefined();
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10));
  expect(fixedGroundDistance(world,0,0)).toBeCloseTo(999,5);
 }finally{world.free();}
});

test('glass falls from the native lower corner past the sill and fixed props to the building below',()=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const layer=(height:number)=>world.createCollider(RAPIER.ColliderDesc.trimesh(
   new Float32Array([-2,0,-2,-2,0,2,2,0,2,2,0,-2]),new Uint32Array([0,1,2,0,2,3])
  ).setTranslation(-1959.375,height,-284.2734375));
  const sill=layer(40.046875),ramp=layer(38.46906),dummy=layer(39.5);
  layer(39.75).setSensor(true);
  const deep=layer(-950);
  layer(-1001);
  const ground=()=>glassGroundZ(world,[-1959.375,284.2734375,40.0390625],c=>c.handle!==dummy.handle);
  world.step();
  expect(ground()).toBeCloseTo(38.46906,4);
  expect(glassGroundZ(world,[-1959.375,284.2734375,40.5],c=>c.handle===sill.handle)).toBe(40.046875);
  ramp.setEnabled(false);world.step();
  expect(ground()).toBeCloseTo(-950,3);
  deep.setEnabled(false);world.step();
  expect(ground()).toBe(38.0390625);
 }finally{world.free();}
});
