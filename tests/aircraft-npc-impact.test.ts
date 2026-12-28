import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {scriptVehicleAttackTarget} from '../src/simulation/scriptVehicleAttackTarget';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {readFileSync} from 'node:fs';
import {readDff} from '../src/assets/dff';
import {publishedArchiveEntry} from './publishedArchiveEntry';
import {aircraftAssets,nose} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});

async function aircraft(id=476){
 const assets=await aircraftAssets(id);
 const sim=new Simulation();
 const scene=new Scene(),plane=new WorldPlane(sim,scene,assets,{x:0,y:0,z:0});
 const crowd=new WorldPedestrians(sim,scene,'',()=>undefined);
 onTestFinished(()=>{crowd.dispose();plane.dispose();sim.dispose();});
 crowd.planes=()=>[plane];
 const ped=(await crowd.spawnScripted('MALE01',nose(id),0))!;
 ped.collisionWait=undefined;
 const {body}=plane;
 body.setLinvel({x:0,y:0,z:-7},true);
 const contact=vi.fn();
 crowd.onCarPedCollision=contact;
 const tick=()=>{
  crowd.beforeStep(1/60,[]);
  sim.world.step();
  crowd.afterStep();
 };
 return {sim,crowd,plane,body,ped,contact,tick};
}

// Supply only the civilian catalogue used for this scripted actor. The
// animated character and the aircraft use the published model files.
vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>{
 const model=readDff(await publishedArchiveEntry('male01.dff'));
 const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('man')!);
 return {
  character:()=>({model,textures:[],convention:'san-andreas-ped',clip:loco.walk.clip,track:loco.walk.track!,...loco}),
  characterSpeeds:()=>({walk:1,run:3,sprint:5}),
  characterStats:()=>({attack:1,defend:1,pedType:'CIVMALE'}),
  animations:Object.fromEntries(pack.animations.map(c=>[c.name.toLowerCase(),c])),
  stealth:{},decisionMakers:[],acquaintances:new Map(),
 };
}}));

test.each([
 {id:476,former:false,hurt:true},
 {id:476,former:true,hurt:false},
 {id:487,former:true,hurt:true},
])('NPC meets aircraft $id, former ride = $former',async({id,former,hurt})=>{
 const {sim,plane,body,ped,contact,tick}=await aircraft(id);
 if(former)ped.lastVehicle=plane;
 tick();
 expect(contact).toHaveBeenCalledTimes(1);
 expect(contact.mock.calls[0][0]).toBe(plane);
 expect(contact.mock.calls[0][1]).toBe(ped.collider.handle);
 expect(ped.impulse.z).toBeLessThan(-3);
 if(hurt){
  expect(ped.health).toBe(70);
  expect(ped.down).toBeGreaterThan(0);
  expect(ped.lastWeaponDamage).toBe(49);
  expect(ped.lastDamagedBy?.car).toBe(plane);
 }else{
  expect(ped.health).toBe(100);
  expect(ped.down).toBe(0);
  expect(ped.lastDamagedBy).toBeUndefined();
 }
 const health=ped.health;
 body.setTranslation({x:20,y:0,z:0},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 tick();
 expect(contact).toHaveBeenCalledTimes(1);
 expect(ped.health).toBe(health);
});

test('ignored aircraft and pedestrian body pairs do not produce a strike',async()=>{
 const {sim,body,ped,contact,tick}=await aircraft();
 const a=body.handle,b=ped.body.handle;
 const key=a<b?`${a}:${b}`:`${b}:${a}`;
 sim.ignoredBodyPairs.add(key);
 tick();
 expect(contact).not.toHaveBeenCalled();
 expect(ped.health).toBe(100);
 expect(ped.impulse).toEqual({x:0,z:0});
 sim.ignoredBodyPairs.delete(key);
 tick();
 expect(contact).toHaveBeenCalledTimes(1);
 expect(ped.health).toBe(70);
});

test.each([false,true])('Maverick consumes a hard pedestrian contact once, player damage only = %s',async onlyDamagedByPlayer=>{
 const {plane,ped,body,tick}=await aircraft(487);
 const pad={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
 plane.startsInAir();
 plane.onlyDamagedByPlayer=onlyDamagedByPlayer;
 const health=plane.health;
 body.setLinvel({x:0,y:0,z:-85},true);
 tick();
 plane.beforeStep(1/60,pad,undefined,true);
 const record=plane.rotorDamageRecord;
 expect(record).toBeDefined();
 expect(record!.other).toBe(ped.collider);
 expect(record!.pedestrian?.player).toBe(false);
 const {mass,collisionDamageMultiplier}=plane['handling'].values;
 const loss=(record!.intensity-mass/1500*25)*collisionDamageMultiplier*.6/4;
 expect(loss).toBeGreaterThan(0);
 expect(plane.health).toBe(health);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.rotorDamageRecord).toBeUndefined();
 expect(plane.health).toBeCloseTo(onlyDamagedByPlayer?health:health-loss,4);
 expect(plane.lastWeaponDamage).toBe(-1);
 expect(plane.lastDamagedBy).toBeUndefined();
});

test.each([
 {speed:7.49,melee:true,same:true,hurt:false},
 {speed:7.5,melee:true,same:true,hurt:true},
 {speed:7.49,melee:false,same:true,hurt:true},
 {speed:7.49,melee:true,same:false,hurt:true},
])('destroyCar at $speed m/s, melee = $melee, same target = $same',async({speed,melee,same,hurt})=>{
 const {sim,crowd,plane,body,ped,contact,tick}=await aircraft();
 const target=same?plane:new WorldPlane(sim,new Scene(),plane.assets,{x:25,y:0,z:0});
 if(target!==plane)onTestFinished(()=>target.dispose());
 // Script target wrappers are distinct from the aircraft. Only the body is shared.
 crowd.resolveScriptVehicle=handle=>handle===1?{
  alive:()=>true,entity:()=>scriptVehicleAttackTarget(target),
  seatFor:()=>undefined,doorPoint:()=>undefined,board:()=>false,
 }:undefined;
 ped.weaponType=melee?0:22;
 crowd.giveOrder(ped,{kind:'destroyCar',vehicle:1});
 expect(ped.order).toMatchObject({kind:'destroyCar',melee});
 body.setLinvel({x:0,y:0,z:-speed},true);
 tick();
 expect(contact).toHaveBeenCalledTimes(1);
 expect(ped.impulse.z).toBeLessThan(-3);
 expect(ped.health).toBe(hurt?70:100);
 expect(ped.down>0).toBe(hurt);
 expect(ped.lastDamagedBy?.car).toBe(hurt?plane:undefined);
});

test('SET_CHAR_COLLISION disables both sides of an NPC helicopter impact until restored',async()=>{
 const {sim,plane,ped,body,tick,contact}=await aircraft(487);
 const pad={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
 const health=plane.health,velocity={x:0,y:0,z:-85},origin=body.translation();
 plane.startsInAir();
 body.setLinvel(velocity,true);
 ped.collider.setEnabled(false);
 tick();
 expect(contact).not.toHaveBeenCalled();
 expect(ped.health).toBe(100);
 expect(ped.impulse).toEqual({x:0,z:0});
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.rotorDamageRecord).toBeUndefined();
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.health).toBe(health);
 // The first world step carried the helicopter through the disabled actor.
 body.setTranslation(origin,true);
 body.setLinvel(velocity,true);
 ped.collider.setEnabled(true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 tick();
 expect(contact).toHaveBeenCalledTimes(1);
 expect(ped.health).toBeLessThan(100);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.rotorDamageRecord?.other).toBe(ped.collider);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.health).toBeLessThan(health);
});

test('Maverick damage uses the last grounded NPC stride in the direction of impact',async()=>{
 const {sim,crowd,plane,body,ped,tick}=await aircraft(487);
 const pad={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
 plane.startsInAir();
 body.setTranslation({x:40,y:0,z:0},true);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(4,.5,20).setTranslation(0,-1.425,0));
 sim.world.step();
 ped.actor.player.heading=Math.PI;
 crowd.giveOrder(ped,{kind:'goToPoint',x:0,y:18,z:-.9,moveState:6,radius:.5,moveStateRadius:2,seconds:10});
 for(let i=0;i<5;i++)tick();
 const before=ped.body.translation();
 tick();
 const at=ped.body.translation(),stride=before.z-at.z;
 expect(stride).toBeGreaterThan(0);
 expect(ped.forwardShift).toBeCloseTo(stride,4);
 // Return the nose to the walking actor, travelling in the same direction.
 body.setTranslation({x:at.x,y:at.y,z:at.z-nose(487).z},true);
 body.setLinvel({x:0,y:0,z:-85},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 tick();
 plane.beforeStep(1/60,pad,undefined,true);
 const record=plane.rotorDamageRecord!;
 const correction=-stride*record.normal.z;
 expect(correction).toBeLessThan(0);
 expect(record.pedestrian?.normalShift).toBeCloseTo(correction,4);
 const {mass,collisionDamageMultiplier}=plane['handling'].values;
 const health=plane.health,loss=(record.intensity+correction*70-mass/1500*25)*collisionDamageMultiplier*.6/4;
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.health).toBeCloseTo(health-loss,4);
});

test('a successful JumpOut get-up clears the ignored Maverick inside its bounds',async()=>{
 const {sim,crowd,plane,body,ped,tick,contact}=await aircraft(487);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(15,.5,15).setTranslation(0,-1.425,0));
 // Allow a real rollout and get-up beside the aircraft, inside its bounds.
 body.setGravityScale(0,true);
 body.setLinvel({x:0,y:0,z:0},true);
 body.setTranslation({x:0,y:.5,z:1},true);
 sim.world.step();
 ped.lastVehicle=plane;
 crowd.rollOut(ped,{x:0,z:-3},'car_rollout_lhs');
 expect(ped.down).toBeGreaterThan(0);
 expect(ped.ignoredVehicle?.body===body).toBe(true);
 for(let i=0;i<240&&ped.down>0;i++)tick();
 expect(ped.down).toBe(0);
 expect(contact).not.toHaveBeenCalled();
 expect(ped.ignoredVehicle).toBeUndefined();
 const a=body.translation(),b=ped.body.translation();
 expect(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)).toBeLessThan(plane.boundRadius);
 // StartAnim's 0x679838 clears +180. The retained +708 ride is
 // separate, and a helicopter has no former-rider exemption.
 body.setTranslation({x:b.x,y:b.y,z:b.z-nose(487).z},true);
 body.setLinvel({x:0,y:0,z:-7},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 tick();
 expect(contact).toHaveBeenCalledTimes(1);
 expect(ped.health).toBe(70);
});

test('without a get-up, separation still releases the ignored Maverick',async()=>{
 const {sim,crowd,plane,body,ped,tick,contact}=await aircraft(487);
 crowd.ignoreVehicleUntilSeparated(ped,plane);
 const approach=()=>{
  const p=ped.body.translation();
  body.setTranslation({x:p.x,y:p.y,z:p.z-nose(487).z},true);
  body.setLinvel({x:0,y:0,z:-7},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  tick();
 };
 approach();
 expect(contact).not.toHaveBeenCalled();
 expect(ped.health).toBe(100);
 body.setTranslation({x:30,y:0,z:0},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 tick();
 approach();
 expect(contact).toHaveBeenCalledTimes(1);
 expect(ped.health).toBe(70);
});

test('a second moving hull during SimpleFall can set the ignored vehicle without a second injury',async()=>{
 const {crowd,plane,body,ped,tick}=await aircraft(487);
 crowd.giveOrder(ped,{kind:'fallAndGetUp',clip:'ko_skid_front',lieMs:1000});
 expect(ped.ignoredVehicle).toBeUndefined();
 tick();
 expect(ped.down).toBeGreaterThan(1.5);
 expect(ped.health).toBe(100);
 expect(ped.lastDamagedBy).toBeUndefined();
 expect(ped.ignoredVehicle?.body===body).toBe(true);
 expect(ped.ignoredVehicle?.vehicle===plane).toBe(true);
});
