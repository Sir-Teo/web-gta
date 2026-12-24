import {expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {PerspectiveCamera,Vector3} from 'three';
import {inPhotograph,photographClear} from '../src/weapons/nativePhotograph';

test('a photo catches what is within 125 units and inside the middle 80% of the frame (TakePhotograph)',()=>{
 const camera=new PerspectiveCamera(70,16/9,.1,1000);camera.position.set(0,0,0);camera.lookAt(0,0,-1);
 expect(inPhotograph(camera,{x:0,y:0,z:-20})).toBe(true);
 // Too far, behind, and near the frame's edge.
 expect(inPhotograph(camera,{x:0,y:0,z:-130})).toBe(false);
 expect(inPhotograph(camera,{x:0,y:0,z:20})).toBe(false);
 const edge=Math.tan(35*Math.PI/180)*.85*20;
 expect(inPhotograph(camera,{x:0,y:edge,z:-20})).toBe(false);
 expect(inPhotograph(camera,{x:0,y:edge*.5,z:-20})).toBe(true);
});

test('the camera measures a ped at the origin and frames the head',()=>{
 const camera=new PerspectiveCamera(70,16/9,.1,1000);
 const near={x:0,y:0,z:-124.9},far={...near,z:-125};
 expect(inPhotograph(camera,near,far)).toBe(false);
 expect(inPhotograph(camera,far,near)).toBe(true);
 expect(inPhotograph(camera,{x:0,y:0,z:1},near)).toBe(false);
});

test('photographs accept the subject as the first hit but reject a solid obstruction even behind a transparent surface',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const start=new Vector3(0,0,-2),end=new Vector3(0,0,-15);
  const place=(z:number)=>world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.3),world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,0,z)));
  const sensor=place(-3),fence=place(-6),car=place(-9),subject=place(-15);
  sensor.setSensor(true);
  const clear=()=>photographClear(world,start,end,h=>h===subject.handle,hit=>hit.collider.handle===fence.handle);
  world.step();
  expect(clear()).toBe(false);
  car.parent()!.setTranslation({x:8,y:0,z:-9},true);world.step();
  expect(clear()).toBe(true);
  expect(photographClear(world,start,end,()=>false,hit=>hit.collider.handle===fence.handle)).toBe(false);
 }finally{world.free();}
});
