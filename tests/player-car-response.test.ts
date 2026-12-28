import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {carsStrikePlayer} from '../src/simulation/playerCarHit';
import {configureVehicleCollider} from '../src/simulation/solverGroups';
import type {WorldCar} from '../src/simulation/WorldCar';

beforeAll(async()=>{await RAPIER.init();});
const idle={x:0,y:0,cameraYaw:0,sprint:false,jump:false,handbrake:false};

function fixture(wall=false){
 const sim=new Simulation();
 sim.placePlayerFeet(0,.025,0);
 sim.player.grounded=true;sim.player.armour=0;sim.player.health=100;
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-.5,0));
 if(wall)sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,2,10).setTranslation(.826,1,0));
 sim.world.step();
 return sim;
}

function vehicle(sim:Simulation,corner=false){
 const p=sim.playerBody.translation();
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
  .setTranslation(p.x-(corner?1.2:0),p.y,p.z+(corner?2.14:2.2)).setLinvel(0,0,corner?-20:-12));
 configureVehicleCollider(sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,.5,2).setMass(1600),body));
 const nativeBody={mass:1600,turnMass:4000,boundsMin:{x:-1,y:-2,z:-.5},boundsMax:{x:1,y:2,z:.5}};
 const car={car:{body},nativeBody,boundRadius:2.3,occupied:false} as WorldCar;
 return {body,car,strike:()=>carsStrikePlayer(sim,[car])};
}

test.each([[539,true,false],[539,false,true],[400,true,true]] as const)('model %i retained ride = %s, injury = %s',(modelId,same,hurt)=>{
 const sim=fixture();
 try{
  const {body,car,strike}=vehicle(sim);
  Object.assign(car,{modelId});
  // The Vortex has an automobile host with aircraft subtype 4.
  sim.lastVehicleBody=same?body:vehicle(sim).body;
  const [hit]=strike();
  expect(hit.hurt).toBe(hurt);
  expect(sim.collisionPush.z).toBeLessThan(0);
  expect(sim.player.health).toBeCloseTo(hurt?90.1:100,4);
 }finally{sim.dispose();}
});

test('CJ inherits three quarters of pre-recoil speed and the car pitches from its quarter arm',()=>{
 const sim=fixture();
 try{
  const {body,car,strike}=vehicle(sim);
  const [hit]=strike();
  expect(hit.hurt).toBe(true);expect(hit.response.killWithCar).toBeUndefined();
  expect(sim.lastWeaponDamage).toBe(49);expect(sim.lastDamageSource?.car).toBe(car);
  expect(sim.damageEvents).toHaveLength(1);expect(sim.player.health).toBeCloseTo(90.1,4);
  // At mass 1600 the second impulse halves the remaining forward speed,
  // with an upward bias of 0.2 and a lever arm of 2.2 / 4 metres.
  const speed=-body.linvel().z;
  expect(speed).toBeCloseTo(5.97,2);
  expect(sim.collisionPush.z).toBeCloseTo(-1.5*speed,4);
  expect(body.linvel().y).toBeCloseTo(.2*speed,4);
  expect(body.angvel().x).toBeCloseTo(.55*.2*speed*1600/4000,4);
  expect(strike()).toHaveLength(0);
  expect(sim.damageEvents).toHaveLength(1);
 }finally{sim.dispose();}
});

test.each([false,true])('glancing front corner, player pinned by a wall = %s',wall=>{
 const sim=fixture(wall);
 try{
  // The character sweep itself determines whether the preceding shove was blocked.
  sim.collisionPush.x=2;
  sim.step(1/60,idle);
  expect(sim.playerStuck).toBe(wall);
  // A corner 20 cm across and 14 cm ahead yields a closing impulse,
  // but linear motion along the side has no projection into CJ.
  const {strike,body}=vehicle(sim,true);
  const [hit]=strike();
  expect(sim.collisionShift.x).toBeGreaterThan(0);
  expect(hit.hurt).toBe(wall);
  if(wall){
   expect(hit.response.killWithCar).toBeGreaterThan(10);
   expect(sim.player.health).toBeCloseTo(90.1,4);
   expect(body.linvel().y).toBeGreaterThan(0);
  }else{
   expect(hit.response.event.kind).toBe('none');
   expect(sim.player.health).toBe(100);
   expect(body.linvel().y).toBeCloseTo(0,4);
  }
 }finally{sim.dispose();}
});

test('opposing cars both make contact but only the stronger one injures CJ',()=>{
 const sim=fixture();
 try{
  const weak=vehicle(sim),strong=vehicle(sim);
  weak.body.setLinvel({x:0,y:0,z:-9},true);
  strong.body.setTranslation({...weak.body.translation(),z:-2.2},true);
  strong.body.setLinvel({x:0,y:0,z:15},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  const hits=carsStrikePlayer(sim,[weak.car,strong.car]);
  expect(hits).toHaveLength(2);
  expect(sim.pushingBodies.size).toBe(2);
  expect(hits.filter(h=>h.hurt)).toHaveLength(1);
  expect(hits.find(h=>h.hurt)?.car).toBe(strong.car);
  expect(sim.damageEvents).toHaveLength(1);
  expect(sim.lastDamageSource?.car).toBe(strong.car);
  expect(sim.player.health).toBeCloseTo(90.1,4);
  expect(weak.body.linvel().y).toBeCloseTo(0,4);
  expect(strong.body.linvel().y).toBeGreaterThan(0);
 }finally{sim.dispose();}
});

test.each([false,true])('scanner projects from the same native origin when crouching = %s',crouched=>{
 const sim=fixture();
 try{
  const {body,strike}=vehicle(sim);
  expect(sim.setCrouched(crouched)).toBe(true);
  // CJ's origin is 0.5 m above the chassis and 2.2 m in front.
  // 5.1 m/s projects below 5. Using the lowered capsule as CJ's
  // origin instead would wrongly accept this contact while crouched.
  body.setTranslation({x:0,y:.525,z:2.2},true);
  body.setLinvel({x:0,y:0,z:-5.1},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  const [hit]=strike();
  expect(hit.response.event.kind).toBe('none');
  expect(sim.collisionPush.z).toBeLessThan(0);
 }finally{sim.dispose();}
});

test('disabled contacts are skipped and a frozen CJ stores no shove for release',()=>{
 const sim=fixture();
 try{
  const {strike,body}=vehicle(sim);
  body.setEnabled(false);expect(strike()).toHaveLength(0);
  body.setEnabled(true);sim.playerCollider.setEnabled(false);expect(strike()).toHaveLength(0);
  sim.playerCollider.setEnabled(true);
  expect(body.linvel().z).toBe(-12);expect(sim.damageEvents).toHaveLength(0);
  sim.playerFrozen=true;
  expect(strike()[0].hurt).toBe(true);
  sim.step(1/60,idle);
  expect(sim.collisionPush).toEqual({x:0,z:0});
  expect(sim.collisionShift).toEqual({x:0,z:0});
  body.setEnabled(false);sim.playerFrozen=false;
  sim.step(1/60,idle);
  expect(sim.playerBody.translation().z).toBe(0);
 }finally{sim.dispose();}
});

test.each([
 {gap:.39,held:false,closing:true,promote:false,contact:false},
 {gap:.34,held:false,closing:false,promote:true,contact:false},
 {gap:.34,held:false,closing:true,promote:true,contact:true},
 {gap:.34,held:true,closing:true,promote:false,contact:true},
])('pedestrian-first SIMPLE scan at gap $gap, fixed $held, moving $closing',({gap,held,closing,promote,contact})=>{
 const sim=fixture();
 try{
  const {body,car,strike}=vehicle(sim),p=sim.playerBody.translation();
  body.setTranslation({x:p.x,y:p.y,z:p.z+2+gap},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  body.setLinvel({x:0,y:0,z:closing?-1:0},true);
  let promoted=0;
  Object.assign(car,{scriptStatus:2,fixedPedCollision:held,promoteSimpleContact(){promoted++;}});
  const hits=strike();
  expect(promoted).toBe(Number(promote));
  expect(hits).toHaveLength(Number(contact));
  if(contact&&!held)expect(body.linvel().z).toBeGreaterThan(-1);
  else expect(body.linvel().z).toBe(closing?-1:0);
 }finally{sim.dispose();}
});
