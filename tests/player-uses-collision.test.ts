import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import {PED_SOLVER_GROUPS} from '../src/simulation/solverGroups';

beforeAll(async()=>{await RAPIER.init();});

test('SET_CHAR_COLLISION on the player takes the capsule out of every contact and puts it back, still on foot',()=>{
 const sim=new Simulation();
 sim.setPlayerUsesCollision(false);
 expect(sim.playerCollider.collisionGroups()).toBe(0);expect(sim.playerCollider.solverGroups()).toBe(0);
 // The capsule stays enabled: the game reads an enabled capsule as the player being on foot.
 expect(sim.playerCollider.isEnabled()).toBe(true);
 sim.setPlayerUsesCollision(true);
 expect(sim.playerCollider.collisionGroups()).toBe(0xffffffff);expect(sim.playerCollider.solverGroups()).toBe(PED_SOLVER_GROUPS);
});

test('the player can walk through a pedestrian with collision off and keeps the ground underfoot',()=>{
 const sim=new Simulation();
 try{
  const world=sim.world;
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-.5,0));
  const ped=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,.925,0));
  const collider=world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setSolverGroups(PED_SOLVER_GROUPS),ped);
  const pedBodies=new Set([ped.handle]);
  const approach=(enabled:boolean)=>{
   sim.placePlayerFeet(0,.025,.625);sim.player.grounded=true;
   sim.setPlayerUsesCollision(enabled);world.step();
   sim.step(1/60,{x:0,y:0,jump:false,sprint:false,cameraYaw:0,pedBodies,animationMotion:{x:0,z:-.08},animationMotionSpace:'world'});
   return {contact:sim.lastMove.hits.includes(collider.handle),grounded:sim.player.grounded};
  };
  expect(approach(true)).toEqual({contact:true,grounded:true});
  expect(approach(false)).toEqual({contact:false,grounded:true});
  expect(sim.player.position.z).toBeLessThan(.56);
  expect(approach(true)).toEqual({contact:true,grounded:true});
 }finally{sim.dispose();}
});

test('a dropped object blocks movement again after the ignored holder pair separates',()=>{
 const sim=new Simulation();
 try{
  const world=sim.world;
  world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-.5,0));
  const box=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,.925,0));
  const collider=world.createCollider(RAPIER.ColliderDesc.cuboid(.3,.45,.3),box);
  const approach=()=>{
   sim.placePlayerFeet(0,.025,.625);sim.player.grounded=true;
   world.step();
   sim.step(1/60,{x:0,y:0,jump:false,sprint:false,cameraYaw:0,animationMotion:{x:0,z:-.08},animationMotionSpace:'world'});
   return sim.lastMove.hits.includes(collider.handle);
  };
  expect(approach()).toBe(true);
  const release=sim.ignoreBodyPair(box.handle,sim.playerBody.handle);
  expect(approach()).toBe(false);
  expect(sim.player.grounded).toBe(true);
  release();
  expect(approach()).toBe(true);
 }finally{sim.dispose();}
});
