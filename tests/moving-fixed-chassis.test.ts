import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test} from 'vitest';
import {WorldCar} from '../src/simulation/WorldCar';
import type {NativeCollisionSource} from '../src/simulation/nativeCollision';
import {readVehiclePairs} from '../src/simulation/vehiclePropContacts';

beforeAll(async()=>{await RAPIER.init();});
const zero={x:0,y:0,z:0};

function strike({material=65,piece=0,mesh=false,disabled=false,speed=2,approach=0,ccdGap=0,
 arm=0,duplicate=false,tangent=0}={}){
 const world=new RAPIER.World(zero);
 try{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setLinvel(tangent,0,approach)
   .setAdditionalMassProperties(1500,zero,{x:3000,y:3000,z:3000},{...zero,w:1}));
  if(ccdGap){
   // Tangential motion with soft CCD retains a nearby triangle in the
   // manifold without submitting the separated point to the solver.
   world.integrationParameters.normalizedPredictionDistance=.001;
   body.setSoftCcdPrediction(.5);
   body.setLinvel({x:2,y:0,z:0},true);
   body.setRotation({x:Math.sin(Math.PI/8),y:0,z:0,w:Math.cos(Math.PI/8)},true);
  }
  // Only triangle 1 touches the solid. The other triangle has the opposite
  // material so the test requires the vehicle-side subshape index.
  const positions=new Float32Array([6,-2,0,10,-2,0,8,2,0,-2,-2,0,2,-2,0,0,2,0]);
  const indices=new Uint32Array([0,1,2,3,4,5]);
  const source:NativeCollisionSource=mesh?{kind:'mesh',mesh:{positions,indices,
   materials:new Uint8Array([material===65?0:65,material]),lights:new Uint8Array(2)}}:
   {kind:'sphere',index:0,surface:{material,flags:piece,brightness:0,light:0}};
  const desc=mesh?RAPIER.ColliderDesc.trimesh(positions,indices):RAPIER.ColliderDesc.ball(.5);
  const part=world.createCollider(desc.setMass(0).setTranslation(arm,0,0),body);
  const distance=mesh ? .5+ccdGap : 1;
  const y=ccdGap?-Math.SQRT1_2:0,z=ccdGap?Math.SQRT1_2:1;
  const wall=tangent?RAPIER.ColliderDesc.cuboid(5,2,.5):RAPIER.ColliderDesc.ball(.5);
  const solid=world.createCollider(wall.setTranslation(arm,distance*y,distance*z));
  if(disabled)solid.setSolverGroups(0);
  const sources=new Map([[part.handle,source]]);
  if(duplicate)sources.set(world.createCollider(desc,body).handle,source);
  const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),{
   sim:{world,playerCollider:{handle:-1}},car:{body,sources},modelId:486,mass:1500,turnMass:3000,
   health:1000,canBeDamaged:true,canBeVisiblyDamaged:false,collisionDamageMultiplier:1,boundsMaxX:1,
   stepVelocity:body.linvel(),stepTurn:body.angvel(),stepPairs:[],touchedScratch:new Set(),
   stepBodyContacts:new Set(),audio:{contactWheels:0},
  });
  world.step();
  readVehiclePairs(world,body,car['stepPairs']);
  let contacts=0,impulse=0;
  world.contactPair(part,solid,m=>{
   if(ccdGap)expect(m.numSolverContacts()).toBe(0);
   for(let i=0;i<m.numContacts();i++){contacts++;impulse+=m.contactImpulse(i);}
  });
  expect(contacts).toBe(1);
  if(duplicate)expect(car['stepPairs'].filter(([,other])=>other===solid)).toHaveLength(2);
  if(!approach)expect(impulse).toBe(0);
  const before=body.linvel(),turn=body.angvel();
  const hit=car['collisions'](undefined,{sources,velocityAt:()=>({x:0,y:y*speed,z:z*speed})});
  const recoil=body.linvel().z-before.z,yaw=body.angvel().y-turn.y;
  car['collisionDamage'](hit);
  return {intensity:car.collisionIntensity,health:car.health,recoil,yaw};
 }finally{world.free();}
}

test.each([false,true])('an advancing component damages the stationary chassis at a fixed solid (mesh %s)',mesh=>{
 const hit=strike({mesh});
 expect(hit.intensity).toBeCloseTo(63,4);
 expect(hit.health).toBeCloseTo(1000-(63-25)*.6/4,4);
 expect(hit.recoil).toBeCloseTo(-2.52,4);
 expect(hit.yaw).toBeCloseTo(0,4);
 expect(strike({mesh,material:0})).toMatchObject({intensity:0,recoil:0,yaw:0});
 expect(strike({mesh,disabled:true})).toMatchObject({intensity:0,recoil:0,yaw:0});
});

test.each([false,true])('a metre of offset produces independent linear and angular recoil (duplicate %s)',duplicate=>{
 // ApplyCollisionAlt scales translation by 1.2 and torque by .8. The
 // sector loop averages successful contacts against the same building.
 const hit=strike({arm:1,duplicate,speed:1});
 expect(hit.intensity).toBeCloseTo(21,4);
 expect(hit.recoil).toBeCloseTo(-.84,4);
 expect(hit.yaw).toBeCloseTo(.28,4);
});

test.each([[15.8,1.2],[15.82,1]])('wall recoil uses chassis speed squared at %s m/s', (tangent,k)=>{
 const hit=strike({tangent});
 expect(hit.intensity).toBeCloseTo(63,4);
 expect(hit.recoil).toBeCloseTo(-2.1*k,4);
});

test('the extra push excludes the chassis approach already stopped by Rapier',()=>{
 const hit=strike({approach:2,speed:1});
 expect(hit.intensity).toBeCloseTo(94.5,4);
 expect(hit.recoil).toBeCloseTo(-1.26,4);
});

test('soft vehicle pieces exclude only their own component contribution',()=>{
 for(const piece of [13,14,15,16])expect(strike({piece}).intensity).toBe(0);
 for(const piece of [12,17])expect(strike({piece}).intensity).toBeCloseTo(63,4);
});

test('retraction cancels an ordinary chassis approach only at the moving surface',()=>{
 expect(strike({speed:-2,approach:2})).toEqual({intensity:0,health:1000,recoil:0,yaw:0});
 expect(strike({speed:-2,arm:1})).toMatchObject({intensity:0,recoil:0,yaw:0});
 expect(strike({speed:-2,approach:2,material:0}).intensity).toBeCloseTo(63,4);
});

test('a moving triangle can reach a nearby raw CCD point without a solver contact',()=>{
 const near={mesh:true,ccdGap:.01};
 const contact=strike(near);
 expect(contact.intensity).toBeGreaterThan(60);
 expect(contact.recoil).toBeCloseTo(-2.52*Math.SQRT1_2,3);
 expect(strike({...near,material:0}).intensity).toBe(0);
 expect(strike({...near,disabled:true}).intensity).toBe(0);
 expect(strike({...near,ccdGap:.025}).intensity).toBe(0);
});
