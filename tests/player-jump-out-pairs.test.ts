import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldCar} from '../src/simulation/WorldCar';
import {canReleaseJumpOut} from '../src/simulation/jumpOutCollision';
import {carsStrikePlayer} from '../src/simulation/playerCarHit';

beforeAll(async()=>{await RAPIER.init();});
const idle={x:0,y:0,cameraYaw:0,sprint:false,jump:false};
const still={x:0,y:0,z:0};
function setup(){
 const sim=new Simulation(),{world}=sim;
 onTestFinished(()=>sim.dispose());
 sim.placePlayerFeet(0,0,0);
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(2,1,0));
 const hull=world.createCollider(RAPIER.ColliderDesc.ball(.5),body);
 const model={bounds:{center:[0,0,0],radius:3},spheres:[{center:[0,0,0],radius:.5}],boxes:[],mesh:{positions:[],indices:[]}};
 const ride={car:{body},body,assets:{collision:model},isTrailer:false,modelFlags:0,boundRadius:3,modelId:400,
  nativeBody:{mass:1500,turnMass:3500,boundsMin:{x:-1,y:-1,z:-1},boundsMax:{x:1,y:1,z:1}}} as unknown as WorldCar;
 world.step();
 const tick=()=>sim.step(1/60,idle);
 const pair=()=>sim.ignoresPair(body,sim.playerBody);
 const canRelease=(velocity=still)=>canReleaseJumpOut(world,ride,{feet:sim.player.position,velocity,standing:true,water:false,player:true});
 return {sim,world,body,hull,ride,tick,pair,canRelease};
}

test('an airborne rider can clear the bound and the get-up pointer but retains the old physical pair',()=>{
 const {sim,body,ride,tick,pair}=setup();
 sim.ignoreVehicleOnJump(ride);
 sim.player.grounded=false;
 tick();
 expect(sim.ignoredExitVehicle===body).toBe(true);
 body.setTranslation({x:8,y:1,z:0},true);
 tick();
 expect(sim.ignoredExitVehicle).toBeUndefined();
 expect(pair()).toBe(true);
 sim.finishGetUpPlacement();
 expect(pair()).toBe(true);
 body.setTranslation({x:.4,y:.9,z:0},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 expect(carsStrikePlayer(sim,[ride])).toHaveLength(0);
 expect(sim.ignoredBodyPairs.size).toBe(1);
 body.setTranslation({x:8,y:1,z:0},true);
 sim.placePlayerFeet(0,0,0);
 sim.player.grounded=true;
 tick();
 expect(pair()).toBe(false);
 expect(sim.lastVehicleBody===body).toBe(true);
 expect(sim.playerCollider.activeHooks()).toBe(RAPIER.ActiveHooks.NONE);
});

test('successful get-up alone leaves the jump pair intact inside the bounds',()=>{
 const {sim,ride,body,tick,pair}=setup();
 sim.ignoreVehicleOnJump(ride);
 sim.finishGetUpPlacement();
 expect(sim.ignoredExitVehicle).toBeUndefined();
 expect(pair()).toBe(true);
 sim.player.grounded=true;
 sim.player.previous.z=-.2;
 tick();
 expect(pair()).toBe(true);
 body.setTranslation({x:.5,y:1,z:0},true);
 sim.player.grounded=true;
 sim.placePlayerFeet(0,0,0);
 tick();
 expect(pair()).toBe(true);
});

test('the velocity boundary uses the whole motion vector in float32, including height',()=>{
 const {canRelease}=setup();
 expect(canRelease({x:4.9999,y:0,z:0})).toBe(true);
 expect(canRelease({x:5,y:0,z:0})).toBe(false);
 expect(canRelease({x:0,y:-5,z:0})).toBe(false);
 expect(canRelease({x:3,y:0,z:4})).toBe(false);
 expect(canRelease({x:3,y:0,z:3.99})).toBe(true);
});

test('the base pedestrian volume controls release in water and on land even with a disabled live hull',()=>{
 const {world,ride,body,hull,canRelease}=setup();
 expect(canReleaseJumpOut(world,ride,{feet:still,velocity:still,standing:false,water:false,player:true})).toBe(false);
 expect(canReleaseJumpOut(world,ride,{feet:still,velocity:still,standing:false,water:true,player:true})).toBe(true);
 hull.setEnabled(false);
 body.setTranslation({x:.65,y:1,z:0},true);
 expect(canRelease()).toBe(false);
 expect(canReleaseJumpOut(world,ride,{feet:still,velocity:still,standing:false,water:true,player:true})).toBe(false);
 body.setTranslation({x:1,y:1,z:0},true);
 expect(canRelease()).toBe(true);
});

test('a fixed ceiling or physical support postpones release but a sensor does not',()=>{
 const {world,canRelease}=setup();
 const ceiling=world.createCollider(RAPIER.ColliderDesc.cuboid(2,.05,2).setTranslation(0,2,0));
 world.step();
 expect(canRelease()).toBe(false);
 ceiling.setSensor(true);
 world.step();
 expect(canRelease()).toBe(true);
 const platform=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,-.2,0).setGravityScale(0));
 world.createCollider(RAPIER.ColliderDesc.cuboid(1,.2,1),platform);
 world.step();
 expect(canRelease()).toBe(false);
});

test('a new ignored contact does not drop the retained jump pair and both release on a slow landing',()=>{
 const {sim,world,ride,tick,pair}=setup();
 const other=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,.9,0));
 world.createCollider(RAPIER.ColliderDesc.ball(.4),other);world.step();
 sim.ignoreVehicleOnJump(ride);
 sim.ignoreVehicleOnExit(other);
 expect(sim.ignoredBodyPairs.size).toBe(2);
 expect(pair()).toBe(true);
 expect(sim.ignoresPair(sim.playerBody,other)).toBe(true);
 sim.player.grounded=true;
 tick();
 expect(sim.ignoredBodyPairs.size).toBe(0);
 expect(sim.ignoredExitVehicle).toBeUndefined();
});

test.each(['reboard','reset','removed'])('jump pair ends on %s without leaving an active hook',how=>{
 const {sim,world,ride,body,tick,pair}=setup();
 sim.ignoreVehicleOnJump(ride);
 expect(pair()).toBe(true);
 if(how==='reboard')sim.seatPlayer(body);
 else if(how==='reset')sim.resetPlayer();
 else {world.removeRigidBody(body);tick();}
 expect(sim.ignoredBodyPairs.size).toBe(0);
 expect(sim.ignoredExitVehicle).toBeUndefined();
 expect(sim.playerCollider.activeHooks()).toBe(RAPIER.ActiveHooks.NONE);
});

test('independently filtered body pairs and intersection hooks survive jump release',()=>{
 const {sim,ride,body,tick,pair}=setup();
 const x=sim.playerBody.handle,y=body.handle;
 sim.ignoredBodyPairs.add(x<y?`${x}:${y}`:`${y}:${x}`);
 sim.playerCollider.setActiveHooks(RAPIER.ActiveHooks.FILTER_INTERSECTION_PAIRS);
 sim.ignoreVehicleOnJump(ride);
 sim.player.grounded=true;
 tick();
 expect(sim.ignoredExitVehicle).toBeUndefined();
 expect(pair()).toBe(true);
 expect(sim.playerCollider.activeHooks()).toBe(RAPIER.ActiveHooks.FILTER_INTERSECTION_PAIRS);
});
