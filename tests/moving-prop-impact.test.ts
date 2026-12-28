import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test} from 'vitest';
import type {NativeCollisionSource} from '../src/simulation/nativeCollision';
import {newObjectState} from '../src/simulation/nativeObjectDamage';
import {resolveVehicleProps,type VehicleProp} from '../src/simulation/vehiclePropContacts';

beforeAll(async()=>{await RAPIER.init();});

// A ball rests on a moving surface. An optional chassis sphere strikes the
// same ball from the left without shifting the vehicle's centre of mass.
function lift(speed:number,propY=0,chassisX=0){
 const zero={x:0,y:0,z:0},world=new RAPIER.World(zero);
 try{
  const car=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
  const sphere=()=>RAPIER.ColliderDesc.ball(.5).setFriction(0);
  const base=world.createCollider(sphere().setMass(1500),car);
  const side=chassisX?world.createCollider(sphere().setMass(0).setTranslation(-1,1,0),car):undefined;
  const ball=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,1,0));
  const face=world.createCollider(sphere().setMass(100),ball);
  const sources=new Map<number,NativeCollisionSource>();
  const surface={material:65,flags:0,brightness:0,light:0};
  sources.set(base.handle,{kind:'sphere',index:0,surface});
  if(side)sources.set(side.handle,{kind:'sphere',index:1,surface:{...surface,material:0}});
  const pre={x:chassisX,y:0,z:0},move={x:0,y:propY,z:0};
  car.setLinvel(pre,true);ball.setLinvel(move,true);
  world.step();
  for(const c of side?[base,side]:[base]){
   let contacts=0;
   world.contactPair(c,face,m=>contacts+=m.numSolverContacts());
   expect(contacts).toBeGreaterThan(0);
  }
  const prop:VehicleProp={effect:0,colDamageMultiplier:1,uprootLimit:0,mass:100,turnMass:100,elasticity:.05,
   state:newObjectState(),motion:{move,turn:zero},damaged:()=>{},uproot:()=>false};
  const result=resolveVehicleProps({world,body:car,playerColliderHandle:-1,pre,preTurn:zero,
   mass:1500,turnMass:3000,occupied:false,wrecked:false,propFor:c=>c.handle===face.handle?prop:undefined,
   component:{sources,velocityAt:()=>({x:0,y:speed,z:0})}});
  const hit=result.impactOverrides?.get(ball.handle);
  return {intensity:hit?.intensity,normal:hit?.normal,carY:car.linvel().y,ballY:ball.linvel().y};
 }finally{world.free();}
}

test('a powered surface alone pushes a loose prop up and recoils against the dynamic chassis',()=>{
 const hit=lift(12);
 // Centred impact, reduced mass 93.75 kg and mean elasticity 0.05.
 expect(hit.intensity).toBeCloseTo(93.75*1.05*12/50,4);
 expect(hit.carY).toBeLessThan(0);
 expect(hit.ballY).toBeGreaterThan(0);
});

test('matching prop motion cancels the surface speed and opposite incoming motion adds to it',()=>{
 const matched=lift(12,12);
 expect(matched.intensity).toBeUndefined();
 expect(matched.carY).toBeCloseTo(0,5);
 expect(matched.ballY).toBeCloseTo(12,5);
 expect(lift(12,-12).intensity).toBeCloseTo(93.75*1.05*24/50,4);
});

test('the strongest hit wins between the moving surface and the chassis on the same prop',()=>{
 const ram=lift(2,0,20),raise=lift(20,0,2);
 expect(ram.normal?.x).toBeCloseTo(-1,5);
 expect(ram.intensity).toBeGreaterThan(30);
 expect(raise.normal?.y).toBeCloseTo(-1,5);
 expect(raise.intensity).toBeGreaterThan(30);
});
