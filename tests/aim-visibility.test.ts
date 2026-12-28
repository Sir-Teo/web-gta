import {expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {aimVisible} from '../src/input/aimVisibility';
import {pickAimTarget} from '../src/input/aimAssist';

test('touch aim releases a pedestrian behind a car but preserves the seat and wall checks',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const car=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,1,4));
  world.createCollider(RAPIER.ColliderDesc.cuboid(.65,1,1),car);
  const origin={x:0,y:1,z:0},ray={origin,direction:{x:0,y:0,z:1}};
  const blocked={handle:1,position:{x:0,y:1,z:10}},clear={handle:2,position:{x:2.8,y:1,z:10}};
  const vehicle=(h:number)=>h===car.handle;
  world.step();
  expect(pickAimTarget([blocked,clear],ray,origin,40,1,c=>aimVisible(world,origin,c,vehicle))).toBe(clear);
  const seated={...blocked,vehicleBody:car.handle,position:{x:0,y:1,z:4}};
  expect(aimVisible(world,origin,seated,vehicle)).toBe(true);
  world.createCollider(RAPIER.ColliderDesc.cuboid(2,2,.1).setTranslation(0,1,2));
  world.step();
  expect(aimVisible(world,origin,seated,vehicle)).toBe(false);
 }finally{world.free();}
});

test('the first surface of a targetable object counts as a sighting even on a different collider',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const prop=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,6));
  const first=world.createCollider(RAPIER.ColliderDesc.cuboid(.3,.3,.3).setTranslation(1,0,0),prop);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.6).setTranslation(0,0,-1),prop);
  const target={handle:first.handle,objectBody:prop.handle,position:{x:0,y:1,z:6}};
  const visible=()=>aimVisible(world,{x:0,y:1,z:0},target,()=>false);
  // A wall behind the target's front face must not occlude that face.
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.1).setTranslation(0,1,5.5));
  world.step();
  expect(visible()).toBe(true);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.1).setTranslation(0,1,3));
  world.step();
  expect(visible()).toBe(false);
 }finally{world.free();}
});

test('a moving script prop blocks line of sight while a sensor or unrelated kinematic body does not',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const cover=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,5));
  const panel=world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.25),cover);
  const target={handle:99,position:{x:0,y:1,z:9}};
  const visible=(scripted:boolean)=>aimVisible(world,{x:0,y:1,z:0},target,()=>false,c=>scripted&&c===panel.handle);
  world.step();
  expect(visible(false)).toBe(true);
  expect(visible(true)).toBe(false);
  panel.setSensor(true);
  world.step();
  expect(visible(true)).toBe(true);
 }finally{world.free();}
});

test('a wall hidden below the camera blocks the neck line until the ducking source gets its 35 cm lift',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const camera={x:0,y:3,z:-2},neck={x:0,y:1,z:0};
  const target={handle:1,position:{x:0,y:2,z:10},neck:{x:0,y:1,z:10}};
  // At one metre the lifted line is 1.315 m high. Raising the target instead would still hit.
  world.createCollider(RAPIER.ColliderDesc.cuboid(2,.65,.01).setTranslation(0,.65,1));
  world.step();
  const visible=(ducking:boolean)=>aimVisible(world,camera,target,()=>false,undefined,{neck,ducking});
  expect(aimVisible(world,camera,target,()=>false)).toBe(true);
  expect(visible(false)).toBe(false);
  expect(visible(true)).toBe(true);
  expect(neck.y).toBe(1);
  world.createCollider(RAPIER.ColliderDesc.cuboid(2,.06,.01).setTranslation(0,1.32,1));
  world.step();
  expect(visible(true)).toBe(false);
 }finally{world.free();}
});

test('the full neck line ends on the target neck and excludes vehicles while the camera still checks cars',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const camera={x:0,y:3,z:-2},neck={x:0,y:1,z:0};
  const target={handle:1,position:{x:0,y:2,z:10},neck:{x:0,y:1,z:10}};
  const car=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,5));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,.25,.6),car);
  const visible=()=>aimVisible(world,camera,target,h=>h===car.handle,undefined,{neck});
  world.step();
  expect(visible()).toBe(true);
  car.setNextKinematicTranslation({x:0,y:2.4,z:5});
  world.step();
  expect(visible()).toBe(false);
  car.setNextKinematicTranslation({x:0,y:1,z:5});
  // The camera can see the target head. Shield its neck within 30 cm of the endpoint.
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,.05,.01).setTranslation(0,1,9.9));
  world.step();
  expect(visible()).toBe(false);
 }finally{world.free();}
});

test('shoot-through faces and dummies let both rays continue to the next solid surface',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const camera={x:0,y:2,z:-2},neck={x:0,y:1,z:0};
  const target={handle:1,position:{x:0,y:1,z:10}};
  const dummy=world.createCollider(RAPIER.ColliderDesc.cuboid(1,2,.15).setTranslation(0,1,2));
  const fence=world.createCollider(RAPIER.ColliderDesc.cuboid(1,2,.15).setTranslation(0,1,4));
  const visible=(ignoreDummy=true,passFence=true)=>aimVisible(world,camera,target,()=>false,undefined,{
   neck,isDummy:h=>ignoreDummy&&h===dummy.handle,isShootThrough:h=>passFence&&h.collider.handle===fence.handle,
  });
  world.step();
  expect(visible(false)).toBe(false);
  expect(visible(true,false)).toBe(false);
  expect(visible()).toBe(true);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,2,.1).setTranslation(0,1,6));
  world.step();
  expect(visible()).toBe(false);
 }finally{world.free();}
});

test('the player line to a prop uses its origin and accepts that prop as first hit',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const camera={x:0,y:3,z:-2},neck={x:0,y:1,z:0};
  const prop=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,8));
  const front=world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.25),prop);
  const target={handle:front.handle,objectBody:prop.handle,position:{x:0,y:2,z:8},origin:{x:0,y:1,z:8}};
  const cover=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,7.9));
  const wall=world.createCollider(RAPIER.ColliderDesc.cuboid(1,.1,.05),cover);
  const visible=()=>aimVisible(world,camera,target,()=>false,c=>c===wall.handle,{neck});
  world.step();
  expect(visible()).toBe(true);
  cover.setNextKinematicTranslation({x:0,y:1,z:5});
  world.step();
  expect(visible()).toBe(false);
 }finally{world.free();}
});
