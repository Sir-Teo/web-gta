import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Vector3} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {vehicleDestroyed} from '../src/simulation/vehicleDestroyed';

beforeAll(async()=>{await RAPIER.init();});

function aircraft(modelId=497){
 const sim=new Simulation(),report=vi.fn(),previous=vehicleDestroyed.report;
 vehicleDestroyed.report=report;
 onTestFinished(()=>{vehicleDestroyed.report=previous;sim.dispose();});
 // Real contacts and velocities, with the aircraft mesh and renderer omitted.
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(100,50,0));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(2,1,3).setRestitution(.8),body);
 const plane=Object.assign(Object.create(WorldPlane.prototype),{
  sim,body,modelId,assets:{vehicle:{type:[464,520].includes(modelId)?'plane':'heli'},collision:{bounds:{min:[-2,-3,-1]}}},
  handling:{values:{mass:5000,collisionDamageMultiplier:.25,centerOfMassX:0,centerOfMassY:0,centerOfMassZ:0}},planeClockMs:0,
  health:1000,occupied:false,playerPassengerSeat:0,remoteControlled:false,grounded:false,
  bombTimerMs:0,bombDetonatedByPlayer:false,explosionByPlayer:false,canBeDamaged:true,
  impactVelocity:new Vector3(),stepDt:.02,pendingExplosion:false,burnTimer:0,fireCounter:0,
  random:()=>1,heliSeed:1,crashYaw:4,throttle:1,fireByPlayer:false,
 }) as WorldPlane;
 if(modelId===497||modelId===488)plane.setResponseHeliMission(modelId===497?40:41,()=>[100,0,10]);
 return {sim,plane,report};
}

test('lethal gunfire starts mission 58 and the first fixed contact wrecks the descending helicopter',()=>{
 const {sim,plane,report}=aircraft(),pilot=plane.heliPilot;
 expect(plane.damage(3000,31,true)).toBe(false);
 expect(plane.heliPilot).toBe(pilot);
 expect(plane.heliPilot?.mission).toBe(58);
 expect(plane).toMatchObject({health:0,crashing:true,wrecked:false});
 plane['steerAIHeli'](.02);
 expect(plane.autopilot).toMatchObject({throttle:-.5,pitch:-.3,roll:-1,rudder:4});
 expect(plane.afterStep()).toBe(false);
 expect(report).not.toHaveBeenCalled();

 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,1,20).setTranslation(100,-1,0));
 plane.body.setTranslation({x:100,y:1,z:0},true);
 plane['impactVelocity'].set(0,-20,0);
 plane.body.setLinvel(plane['impactVelocity'],true);
 sim.world.step();
 expect(plane.body.linvel().y).toBeGreaterThan(0);
 expect(plane.afterStep()).toBe(true);
 expect(plane).toMatchObject({crashing:false,wrecked:true,explosionByPlayer:false,engineOn:false});
 expect(plane.afterStep()).toBe(false);
 expect(report).toHaveBeenCalledExactlyOnceWith('aircraft',plane);
});

test('further weapon hits leave the crash intact, but a second direct BlowUpCar wrecks exactly once',()=>{
 const {plane,report}=aircraft();
 expect(plane.damage(plane.health,undefined,true)).toBe(false);
 expect(plane.damage(1000,31,false)).toBe(false);
 expect(plane.damage(1000,51,false)).toBe(false);
 expect(plane).toMatchObject({crashing:true,wrecked:false,bombTimerMs:0});
 expect(report).not.toHaveBeenCalled();
 expect(plane.damage(0)).toBe(true);
 expect(plane.damage(0)).toBe(false);
 expect(plane).toMatchObject({crashing:false,wrecked:true,explosionByPlayer:true});
 expect(report).toHaveBeenCalledTimes(1);
});

test('a lethal blast starts the news helicopter descent only when the timer expires',()=>{
 const {plane,report}=aircraft(488);
 expect(plane.damage(2000,51,true)).toBe(true);
 expect(plane.bombTimerMs).toBeGreaterThanOrEqual(1000);
 expect(plane.bombTimerMs).toBeLessThanOrEqual(3047);
 // ProcessDelayedExplosion subtracts 16 ms for this 50 Hz step.
 plane.bombTimerMs=17;
 expect(plane.afterStep()).toBe(false);
 expect(plane).toMatchObject({health:0,bombTimerMs:1,crashing:false,wrecked:false,burning:false});
 expect(plane.heliPilot?.mission).toBe(41);
 expect(plane.afterStep()).toBe(false);
 expect(plane).toMatchObject({bombTimerMs:0,crashing:true,wrecked:false,burning:true,explosionByPlayer:true});
 expect(plane.heliPilot?.mission).toBe(58);
 expect(report).not.toHaveBeenCalled();
 expect(plane.damage(0)).toBe(true);
 expect(report).toHaveBeenCalledTimes(1);
});

test('a direct pilot hit starts the crash before a pending blast, whose timer then finishes the wreck',()=>{
 const {plane,report}=aircraft();
 expect(plane.damage(2000,51,false)).toBe(true);
 plane.bombTimerMs=17;
 expect(plane.damage(plane.health,undefined,true)).toBe(false);
 expect(plane).toMatchObject({crashing:true,wrecked:false,bombTimerMs:17});
 expect(plane.afterStep()).toBe(false);
 expect(plane.bombTimerMs).toBe(1);
 expect(report).not.toHaveBeenCalled();
 expect(plane.afterStep()).toBe(true);
 expect(plane).toMatchObject({crashing:false,wrecked:true,bombTimerMs:0});
 expect(report).toHaveBeenCalledTimes(1);
});

test('a Hydra enters mission 57, keeps flying and reports destruction only on contact',()=>{
 const {sim,plane,report}=aircraft(520);
 plane.setScriptDriverPresent(true);
 plane.body.setLinvel({x:0,y:-20,z:0},true);
 expect(plane.damage(plane.health,undefined,true)).toBe(false);
 expect(plane.planePilot?.mission).toBe(57);
 expect(plane).toMatchObject({health:0,crashing:true,burning:true,wrecked:false,engineOn:true});
 plane['steerAIPlane'](.02);
 expect(plane.autopilot).toMatchObject({throttle:-0,pitch:-.3,roll:1,rudder:1});
 expect(plane.afterStep()).toBe(false);
 expect(report).not.toHaveBeenCalled();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,1,20).setTranslation(100,-1,0));
 plane.body.setTranslation({x:100,y:1,z:0},true);
 plane['impactVelocity'].set(0,-20,0);
 sim.world.step();
 expect(plane.body.linvel().y).toBeGreaterThan(0);
 expect(plane.afterStep()).toBe(true);
 expect(plane).toMatchObject({wrecked:true,crashing:false,engineOn:false,explosionByPlayer:false});
 expect(plane.afterStep()).toBe(false);
 expect(report).toHaveBeenCalledExactlyOnceWith('aircraft',plane);
});

test.each([0,3,4])('BlowUpCar follows fixed-wing status %i independently of seat occupancy',status=>{
 const {sim,plane,report}=aircraft(520);
 plane.occupied=status===3;
 if(status!==4)plane.scriptStatus=status;
 expect(plane.damage(plane.health)).toBe(status===0);
 if(status!==0){
  expect(plane).toMatchObject({crashing:true,wrecked:false,scriptStatus:status,engineRunning:status===3,planePilot:{mission:57}});
  plane['steerAIPlane'](.02);
  expect(plane.autopilot?.roll).toBe(status===3?1:0);
  expect(report).not.toHaveBeenCalled();
  expect(sim.player.health).toBeGreaterThan(0);
  expect(plane.damage(0)).toBe(true);
 }
 expect(plane).toMatchObject({wrecked:true,scriptStatus:5,engineRunning:false});
 expect(sim.player.health===0).toBe(status===3);
 expect(report).toHaveBeenCalledTimes(1);
});

test('a lethal fixed-wing collision starts a descent while a second BlowUpCar ends it',()=>{
 const {sim,plane,report}=aircraft(520);
 const other=sim.world.createCollider(RAPIER.ColliderDesc.ball(1));
 plane.rotorDamageRecord={other,point:{x:0,y:0,z:0},normal:{x:0,y:1,z:0},piece:0,intensity:2501};
 plane['consumeAircraftDamage']();
 expect(plane).toMatchObject({health:0,crashing:true,wrecked:false});
 expect(plane.planePilot?.mission).toBe(57);
 expect(plane.damage(1,31,true)).toBe(false);
 expect(report).not.toHaveBeenCalled();
 expect(plane.damage(0)).toBe(true);
 expect(plane.damage(0)).toBe(false);
 expect(report).toHaveBeenCalledTimes(1);
});

test.each([465,501,464])('RC model %i wrecks immediately',model=>{
 const {plane,report}=aircraft(model);
 expect(plane.damage(plane.health)).toBe(true);
 expect(plane).toMatchObject({crashing:false,wrecked:true});
 expect(report).toHaveBeenCalledTimes(1);
});

test.each([497,520])('a player flying model %i dies on its first accepted BlowUpCar',model=>{
 const {sim,plane,report}=aircraft(model);
 plane.occupied=true;
 sim.playerCollider.setEnabled(false);
 expect(plane.damage(plane.health)).toBe(true);
 expect(plane).toMatchObject({occupied:false,crashing:false,wrecked:true});
 expect(sim.playerCollider.isEnabled()).toBe(true);
 expect(sim.player.health).toBe(0);
 expect(report).toHaveBeenCalledTimes(1);
});

test('damage protection blocks both the initial crash and destruction during descent',()=>{
 const {plane,report}=aircraft();
 plane.canBeDamaged=false;
 expect(plane.damage(1000)).toBe(false);
 expect(plane.damage(2000,51)).toBe(false);
 expect(plane).toMatchObject({health:1000,bombTimerMs:0,crashing:false,wrecked:false});
 expect(plane.heliPilot?.mission).toBe(40);
 plane.canBeDamaged=true;
 expect(plane.damage(1000)).toBe(false);
 plane.canBeDamaged=false;
 expect(plane.damage(0)).toBe(false);
 expect(plane).toMatchObject({health:0,crashing:true,wrecked:false});
 expect(report).not.toHaveBeenCalled();
});

test('a refused bomb expires without starting mission 58 or reporting a wreck',()=>{
 const {plane,report}=aircraft();
 expect(plane.damage(2000,51)).toBe(true);
 plane.canBeDamaged=false;plane.bombTimerMs=16;
 expect(plane.afterStep()).toBe(false);
 expect(plane).toMatchObject({health:0,bombTimerMs:0,crashing:false,wrecked:false});
 expect(plane.heliPilot?.mission).toBe(40);
 expect(report).not.toHaveBeenCalled();
});

test.each([true,false])('a fire started by a nonlethal shot retains its own credit on rockets and impact (%s)',byPlayer=>{
 const {plane}=aircraft(520),rocket=vi.fn();
 plane.health=300;plane.onBurnExplosion=rocket;
 expect(plane.damage(200,31,byPlayer)).toBe(false);
 expect(plane.health).toBeCloseTo(220);
 plane.random=()=>0;
 expect(plane.afterStep()).toBe(false);
 expect(rocket).toHaveBeenCalledExactlyOnceWith(plane.body.translation(),byPlayer);
 plane.random=()=>1;
 expect(plane.damage(1000,31,!byPlayer)).toBe(false);
 expect(plane.crashing).toBe(true);
 plane.grounded=true;
 expect(plane.afterStep()).toBe(true);
 expect(plane.explosionByPlayer).toBe(byPlayer);
});

test.each([497,520])('a timer and subsequent ground impact have independent sources for model %i',model=>{
 const {plane}=aircraft(model);
 expect(plane.damage(2000,51,true)).toBe(true);
 plane.bombTimerMs=16;
 plane.body.setLinvel({x:0,y:-5,z:0},true);
 expect(plane.afterStep()).toBe(false);
 expect(plane).toMatchObject({crashing:true,explosionByPlayer:true});
 plane.grounded=true;plane.body.setLinvel({x:0,y:0,z:0},true);
 expect(plane.afterStep()).toBe(true);
 expect(plane.explosionByPlayer).toBe(false);
});

test('a second hard sideways hit can finish mission 57 while the plane is still descending',()=>{
 const {plane,sim,report}=aircraft(520);
 expect(plane.damage(1000)).toBe(false);
 const other=sim.world.createCollider(RAPIER.ColliderDesc.ball(1));
 plane.body.setLinvel({x:0,y:-5,z:0},true);
 const hit=(intensity:number)=>{
  plane.rotorDamageRecord={other,point:{x:0,y:0,z:0},normal:{x:1,y:0,z:0},piece:0,intensity};
  plane['consumeAircraftDamage']();
  return plane.afterStep();
 };
 expect(hit(2500)).toBe(false);expect(plane.crashing).toBe(true);
 expect(hit(2501)).toBe(true);expect(plane.wrecked).toBe(true);
 expect(plane.afterStep()).toBe(false);expect(report).toHaveBeenCalledTimes(1);
});
