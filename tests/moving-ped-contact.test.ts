import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {vehiclePedContact} from '../src/simulation/vehiclePedContact';
import {carsStrikePlayer} from '../src/simulation/playerCarHit';
import {WorldCar} from '../src/simulation/WorldCar';
import {carHitsPed} from '../src/combat/nativeCarPedHit';
import {VEHICLE_ELASTICITY} from '../src/simulation/nativeObjectDamage';
import type {MovingContactFrame} from '../src/simulation/movingContact';
import type {Simulation} from '../src/simulation/Simulation';

beforeAll(async()=>{await RAPIER.init();});
const zero={x:0,y:0,z:0},q={...zero,w:1},physics={mass:1500,turnMass:4000};
function ramp(){
 const world=new RAPIER.World(zero),body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
 const col=world.createCollider(RAPIER.ColliderDesc.cuboid(1,.1,1).setMass(1500),body);
 const at={x:0,y:1.1,z:0};
 function frame(speed:number):MovingContactFrame{
  return {sources:new Map([[col.handle,{kind:'box',index:0,surface:{material:65,flags:0,light:0,brightness:0}}]]),velocityAt:()=>({x:0,y:speed,z:0})};
 }
 return {world,body,col,at,frame};
}

test('a rising contact pushes upwards without making a stationary chassis a moving vehicle',()=>{
 const {world,body,at,frame}=ramp();
 try{
  const sample=vehiclePedContact(body,physics,at,q,zero,frame(6));
  expect(sample).toBeDefined();
  expect(Math.hypot(...Object.values(sample!.moveSpeed))).toBe(0);
  expect(sample?.linear).toMatchObject(zero);
  expect(sample!.impact.pedForce.z).toBeGreaterThan(8);
  expect(sample!.impact.pedIntensity).toBeCloseTo(carHitsPed({...physics,moveSpeed:{...zero,z:6/50},
   turnSpeed:zero,offset:{...zero,z:.1},elasticity:VEHICLE_ELASTICITY},zero,{x:0,y:0,z:-1})!.pedIntensity,4);
  expect(vehiclePedContact(body,physics,at,q,zero)).toBeUndefined();
  expect(vehiclePedContact(body,physics,at,q,{...zero,y:7},frame(6))).toBeUndefined();
 }finally{world.free();}
});

test('component motion can cancel a rigid approach, while an ordinary collider can still win',()=>{
 const {world,body,at,frame}=ramp();
 try{
  body.setLinvel({...zero,y:4},true);
  const rigid=vehiclePedContact(body,physics,at,q,zero)!;
  expect(rigid.impact.pedIntensity).toBeGreaterThan(5);
  expect(vehiclePedContact(body,physics,at,q,zero,frame(-5))).toBeUndefined();
  world.createCollider(RAPIER.ColliderDesc.cuboid(1,.093,1),body);
  const stronger=vehiclePedContact(body,physics,at,q,zero,frame(-3))!;
  expect(stronger.impact.pedIntensity).toBeCloseTo(rigid.impact.pedIntensity,4);
  expect(stronger.point.y).toBeCloseTo(.093,4);
 }finally{world.free();}
});

test('CJ receives lift from a stationary mission forklift without a chassis-speed injury',()=>{
 const {world,body,at,frame}=ramp();
 try{
  const playerBody=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x,at.y,at.z));
  const playerCollider=world.createCollider(RAPIER.ColliderDesc.capsule(.6,.42),playerBody);
  const sim={playerBody,playerCollider,player:{health:100,grounded:true,heading:0,speed:0,moveBlend:0,verticalSpeed:0},
   lastMove:{velocity:zero},collisionPush:{x:0,z:0},collisionShift:{x:0,z:0},knockdown:0,pushingBodies:new Set()} as unknown as Simulation;
  const car={car:{body},nativeBody:physics,boundRadius:2,occupied:false,pedestrianContactFrame:()=>frame(7.2)} as unknown as WorldCar;
  const hits=carsStrikePlayer(sim,[car]);
  expect(hits).toHaveLength(1);
  expect(hits[0].hurt).toBe(false);
  expect(sim.player.verticalSpeed).toBeGreaterThan(7);
  expect(sim.player.health).toBe(100);
  expect(body.linvel().y).toBeCloseTo(0);
 }finally{world.free();}
});

test('landing on a fixed roof keeps the regular controller sweep while a distant part moves',()=>{
 const {world,body,at}=ramp();
 try{
  const other=world.createCollider(RAPIER.ColliderDesc.ball(.5).setTranslation(0,0,4).setMass(0),body);
  const frame:MovingContactFrame={sources:new Map([[other.handle,{kind:'sphere',index:0,
   surface:{material:65,flags:0,light:0,brightness:0}}]]),velocityAt:()=>({x:0,y:5,z:0})};
  // Only the powered part can supply vertical feedback. The fixed roof
  // must stay in the character controller's grounding sweep.
  expect(vehiclePedContact(body,physics,at,q,{...zero,y:-4},frame)).toBeUndefined();
 }finally{world.free();}
});
