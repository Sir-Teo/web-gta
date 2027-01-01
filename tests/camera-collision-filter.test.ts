import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {currentShapeCast} from '../src/simulation/currentShapeCast';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {Simulation} from '../src/simulation/Simulation';
import {installRapierTombstones} from '../src/simulation/rapierTombstones';

beforeAll(()=>RAPIER.init());
test('the camera cast can pass through chosen bodies and fixed colliders',()=>{
 const world=new RAPIER.World({x:0,y:-9.81,z:0});
 const wall=world.createCollider(RAPIER.ColliderDesc.cuboid(1,5,.2).setTranslation(0,0,-8));
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,0,-4));world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.2),body);
 world.step();
 const ball=new RAPIER.Ball(.2),cast=(ignore?:Parameters<typeof currentShapeCast>[10])=>currentShapeCast(world,{x:0,y:0,z:0},{x:0,y:0,z:0,w:1},{x:0,y:0,z:-1},ball,.03,12,undefined,undefined,undefined,ignore);
 expect(cast()).toBeCloseTo(3.6,1);
 expect(cast({body:b=>b.handle===body.handle})).toBeCloseTo(7.6,1);
 expect(cast({body:()=>true,fixed:c=>c.handle===wall.handle})).toBeUndefined();
 world.free();
});
test('the gameplay camera finds sleeping and teleported actors without scanning the fixed body set',()=>{
 installRapierTombstones(RAPIER);
 const simulation=new Simulation(),world=simulation.world;
 world.gravity={x:0,y:0,z:0};
 try{
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.2).setTranslation(0,0,-8));
  const prop=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(20,0,-4));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.2),prop);
  world.step();
  const cast=()=>simulation.cameraDistance({x:0,y:0,z:0},{x:0,y:0,z:-1},12);
  const scan=vi.spyOn(world.bodies,'forEach');
  const wall=cast();expect(wall).toBeGreaterThan(7);expect(wall).toBeLessThan(8);
  prop.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  prop.setTranslation({x:0,y:0,z:-4},true);prop.sleep();
  world.propagateModifiedBodyPositionsToColliders();
  expect(prop.isSleeping()).toBe(true);
  expect(cast()).toBeCloseTo(wall-4,4);
  prop.setEnabled(false);expect(cast()).toBeCloseTo(wall,4);
  prop.setEnabled(true);
  prop.setBodyType(RAPIER.RigidBodyType.Fixed,true);world.step();
  expect(cast()).toBeCloseTo(wall-4,4);
  prop.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  prop.setTranslation({x:0,y:0,z:-2},true);world.propagateModifiedBodyPositionsToColliders();
  expect(cast()).toBeCloseTo(wall-6,4);
  world.removeRigidBody(prop);world.step();
  expect(cast()).toBeCloseTo(wall,4);
  expect(scan).not.toHaveBeenCalled();
 }finally{simulation.dispose();}
});
test('a lane divider limits the shoulder offset without collapsing the follow arm',()=>{
 const simulation=new Simulation(),world=simulation.world;
 try{
  const eye={x:0,y:1.3,z:0},right={x:1,y:0,z:0},back={x:0,y:0,z:1};
  const divider=world.createCollider(RAPIER.ColliderDesc.cuboid(.05,1,2).setTranslation(.75,1.3,0));
  world.step();
  const behind=(x:number)=>simulation.cameraDistance({...eye,x},back,2.4);
  expect(behind(.55)).toBe(.45);
  const shift=simulation.cameraDistance(eye,right,.55,undefined,0);
  expect(shift).toBeCloseTo(.7-.2-.03-.1,3);
  expect(behind(shift)).toBe(2.4);
  expect(simulation.cameraDistance(eye,right,.55,{fixed:c=>c.handle===divider.handle},0)).toBe(.55);
  expect(simulation.cameraDistance({...eye,x:.48},right,.55,undefined,0)).toBe(0);
 }finally{simulation.dispose();}
});
test('a moving ceiling can block standing as soon as its pose reaches the player',()=>{
 const simulation=new Simulation(),world=simulation.world;
 try{
  expect(simulation.setCrouched(true)).toBe(true);
  const center=simulation.playerBody.translation();
  const ceiling=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
   .setTranslation(center.x+5,center.y+1,center.z));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,.1,1),ceiling);
  world.step();
  ceiling.setTranslation({...center,y:center.y+1},true);
  world.propagateModifiedBodyPositionsToColliders();
  expect(simulation.setCrouched(false)).toBe(false);
  expect(simulation.player.crouched).toBe(true);
  world.removeRigidBody(ceiling);
  expect(simulation.setCrouched(false)).toBe(true);
 }finally{simulation.dispose();}
});
test('CheckCameraCollisionPeds hides a ped within 1 unit of the camera that reaches its near clip, for the frame',()=>{
 const ped=(x:number,z:number)=>({view:{root:{visible:true}},actor:{player:{position:{x,y:0,z}}}});
 const close=ped(.3,-.2),behind=ped(3,0);
 const fake={people:[close,behind],cameraHidden:[] as unknown[]};
 // Camera at head height looking along -z; the close ped's spheres straddle the near plane.
 (WorldPedestrians.prototype as any).hideNearCamera.call(fake,{x:0,y:1.4,z:0},{x:0,y:0,z:-1},.08);
 expect(close.view.root.visible).toBe(false);expect(behind.view.root.visible).toBe(true);
 (WorldPedestrians.prototype as any).restoreCameraHidden.call(fake);
 expect(close.view.root.visible).toBe(true);
 // A ped a little ahead of the near clip stays drawn.
 const ahead=ped(0,-.9),f2={people:[ahead],cameraHidden:[] as unknown[]};
 (WorldPedestrians.prototype as any).hideNearCamera.call(f2,{x:0,y:1.4,z:0},{x:0,y:0,z:-1},.08);
 expect(ahead.view.root.visible).toBe(true);
});

test('a fitting room camera hides only intervening customers for one draw',()=>{
 const ped=(x:number,z:number,y=0)=>({view:{root:{visible:true}},actor:{player:{position:{x,y,z}}},interiorWander:{retryAt:0}});
 const customer=ped(3,2),side=ped(1,2),behind=ped(3,5),upstairs=ped(3,2,4);
 const cashier={...ped(3,2),mission:true},hidden=ped(3,2);
 hidden.view.root.visible=false;
 const people=[customer,side,behind,upstairs,cashier,hidden];
 const world={people,cameraHidden:[]} as unknown as WorldPedestrians;
 WorldPedestrians.prototype.hideFittingRoomObstructions.call(world,{x:3,y:1.6,z:0},{x:3,y:0,z:4});
 expect(people.map(p=>p.view.root.visible)).toEqual([false,true,true,true,true,false]);
 WorldPedestrians.prototype.restoreCameraHidden.call(world);
 expect(people.map(p=>p.view.root.visible)).toEqual([true,true,true,true,true,false]);
});
