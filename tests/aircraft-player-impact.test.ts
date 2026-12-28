import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {AircraftBailout} from '../src/simulation/aircraftBailout';
import {carsStrikePlayer} from '../src/simulation/playerCarHit';
import {aircraftAssets,nose} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});

async function aircraft(id=476){
 const assets=await aircraftAssets(id);
 const sim=new Simulation();
 const plane=new WorldPlane(sim,new Scene(),assets,{x:0,y:0,z:0});
 onTestFinished(()=>{plane.dispose();sim.dispose();});
 sim.player.grounded=true;sim.player.health=100;sim.player.armour=0;
 return {sim,plane,body:plane.body};
}

const forward={x:0,y:0,z:-12};

test.each([
 {id:476,ride:'none',hurt:true},
 {id:476,ride:'same',hurt:false},
 {id:476,ride:'other',hurt:true},
 {id:487,ride:'same',hurt:true},
])('aircraft $id, last ride $ride, transfers momentum and hurt = $hurt',async({id,ride,hurt})=>{
 const {sim,plane,body}=await aircraft(id);
 const p=nose(id);
 if(ride!=='none'){
  const previous=ride==='same'?plane:new WorldPlane(sim,new Scene(),plane.assets,{x:25,y:0,z:0});
  if(previous!==plane)onTestFinished(()=>previous.dispose());
  previous.finishEnter();
  previous.finishExit(p);
  expect(sim.lastVehicleBody).toBe(previous.body);
 }else sim.placePlayerFeet(p.x,p.y,p.z);
 body.setLinvel(forward,true);
 const [hit]=carsStrikePlayer(sim,[plane]);
 expect(hit.response.event.kind).toBe('hit');
 expect(sim.collisionPush.z).toBeLessThan(-5);
 expect(hit.hurt).toBe(hurt);
 expect(sim.damageEvents).toHaveLength(hurt?1:0);
 if(hurt)expect(sim.lastDamageSource?.car).toBe(plane);
});

test.each([
 {kind:'vehicle',kinematic:false},
 {kind:'object',kinematic:false},
 {kind:'vehicle',kinematic:true},
 {kind:'object',kinematic:true},
])('standing on a $kind (kinematic $kinematic) changes only the injury check',async({kind,kinematic})=>{
 const {sim,plane,body}=await aircraft();
 const p=nose(476);
 sim.placePlayerFeet(p.x,p.y,p.z);
 // Use a second Rustler as the platform, or a stationary physical object.
 body.setTranslation({x:50,y:0,z:0},true);
 let support:RAPIER.RigidBody;
 if(kind==='vehicle'){
  const platform=new WorldPlane(sim,new Scene(),plane.assets,{x:0,y:p.y-.95,z:p.z});
  support=platform.body;
  onTestFinished(()=>platform.dispose());
 }else{
  support=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,p.y-.5,p.z));
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,.5,1),support);
 }
 support.setGravityScale(0,true);
 if(kinematic)support.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 sim.world.step();
 expect(sim.standingOnBody()?.body).toBe(kinematic&&kind==='object'?undefined:support);
 expect(sim.playerStandingOnEntity).toBe(!kinematic);
 body.setTranslation({x:0,y:0,z:0},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 body.setLinvel(forward,true);
 const [hit]=carsStrikePlayer(sim,[plane]);
 expect(hit.response.event.kind).toBe('hit');
 expect(sim.collisionPush.z).toBeLessThan(-5);
 expect(hit.hurt).toBe(kind==='object');
});

test('entry and ignored exit contacts do not shove CJ while he overlaps the hull',async()=>{
 const {sim,plane,body}=await aircraft();
 const p=nose(476);
 sim.placePlayerFeet(p.x,p.y,p.z);
 body.setLinvel(forward,true);
 expect(carsStrikePlayer(sim,[plane],{excluded:plane})).toHaveLength(0);
 sim.ignoreVehicleOnExit(body);
 expect(carsStrikePlayer(sim,[plane])).toHaveLength(0);
 expect(sim.collisionPush).toEqual({x:0,z:0});
 expect(sim.collisionShift).toEqual({x:0,z:0});
 expect(body.linvel().z).toBe(-12);
});

test('the right wing strikes CJ while landing gear alone cannot',async()=>{
 const {sim,plane,body}=await aircraft();
 body.setLinvel(forward,true);
 const gear=plane['wheels'].find(c=>c.translation().x>0)!;
 const wheel=gear.translation();
 sim.placePlayerFeet(wheel.x,wheel.y-1.4,wheel.z-.5);
 expect(gear.contactCollider(sim.playerCollider,0)?.distance).toBeLessThan(0);
 expect(carsStrikePlayer(sim,[plane])).toHaveLength(0);
 expect(sim.collisionShift).toEqual({x:0,z:0});
 // Outside the fuselage, 20 cm in front of the right wing's tip sphere.
 sim.placePlayerFeet(4.84,-1.4,-1.35);
 const [hit]=carsStrikePlayer(sim,[plane]);
 expect(hit.car).toBe(plane);
 expect(sim.collisionPush.z).toBeLessThan(-5);
});

const pad={throttle:0,pitch:0,roll:0,rudder:0,brake:false};

test.each([
 {id:476,proof:false,hurt:false},
 {id:487,proof:false,hurt:true},
 {id:487,proof:true,hurt:false},
])('aircraft $id stores a pedestrian hit before damage, collision proof = $proof',async({id,proof,hurt})=>{
 const {sim,plane,body}=await aircraft(id);
 const p=nose(id);
 sim.placePlayerFeet(p.x,p.y,p.z);
 plane.startsInAir();
 plane.onlyDamagedByPlayer=true;
 plane.proofs={collision:proof,fire:false,bullet:false,explosion:false,melee:false};
 const health=plane.health;
 body.setLinvel({x:0,y:0,z:-85},true);
 expect(carsStrikePlayer(sim,[plane])).toHaveLength(1);
 plane.beforeStep(1/60,pad,undefined,true);
 const record=plane.rotorDamageRecord!;
 expect(record?.other).toBe(sim.playerCollider);
 const {mass,collisionDamageMultiplier}=plane['handling'].values;
 expect(record.intensity).toBeGreaterThan(mass/1500*25);
 expect(plane.health).toBe(health);
 plane.beforeStep(1/60,pad,undefined,false);
 expect(plane.rotorDamageRecord).toBe(record);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.rotorDamageRecord).toBeUndefined();
 const loss=(record.intensity-mass/1500*25)*collisionDamageMultiplier*.6/4;
 expect(plane.health).toBeCloseTo(hurt?health-loss:health,4);
 expect(plane.lastWeaponDamage).toBe(-1);
 expect(plane.lastDamagedBy).toBeUndefined();
});

test.each([
 {grounded:true,heading:Math.PI,shift:-6},
 {grounded:false,heading:Math.PI,shift:0},
 {grounded:true,heading:Math.PI/2,shift:0},
])('helicopter corrects the signed forward step for standing CJ ($grounded, heading $heading)',async({grounded,heading,shift})=>{
 const {sim,plane,body}=await aircraft(487);
 const p=nose(487);
 sim.placePlayerFeet(p.x,p.y,p.z);
 plane.startsInAir();
 sim.player.grounded=grounded;sim.player.heading=heading;
 sim.lastMove.walk={x:0,z:-6};
 const health=plane.health;
 body.setLinvel({x:0,y:0,z:-85},true);
 expect(carsStrikePlayer(sim,[plane])).toHaveLength(1);
 plane.beforeStep(1/60,pad,undefined,true);
 const record=plane.rotorDamageRecord!;
 expect(record?.other).toBe(sim.playerCollider);
 const {mass,collisionDamageMultiplier}=plane['handling'].values;
 const corrected=record.intensity+shift*record.normal.z*70/60;
 expect(corrected).toBeGreaterThan(mass/1500*25);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.health).toBeCloseTo(health-(corrected-mass/1500*25)*collisionDamageMultiplier*.6/4,4);
});

test.each([99,100,101])('a pedestrian impact of 100 competes with a prior solid hit of %i before walking correction',async prior=>{
 const {sim,plane}=await aircraft(487);
 plane.startsInAir();
 const other=sim.world.createCollider(RAPIER.ColliderDesc.ball(1));
 const point=nose(487),normal={x:0,y:0,z:1};
 plane.rotorDamageRecord={point,normal,intensity:prior,piece:0,other};
 // The pedestrian hit would lose to every solid here if corrected first.
 const contact={point,normal,impact:{vehicleIntensity:100}};
 plane.recordPedestrianImpact(sim.playerCollider,contact,Math.PI,6/60);
 plane.recordPedestrianImpact(other,{...contact,impact:{vehicleIntensity:98}},0,0);
 plane.beforeStep(1/60,pad,undefined,false);
 expect(plane.rotorDamageRecord?.other).toBe(prior<100?sim.playerCollider:other);
 expect(plane.rotorDamageRecord?.intensity).toBe(Math.max(100,prior));
 const health=plane.health;
 plane.beforeStep(1/60,pad,undefined,true);
 const {mass,collisionDamageMultiplier}=plane['handling'].values;
 const expected=prior<100?93:prior;
 expect(plane.health).toBeCloseTo(health-(expected-mass/1500*25)*collisionDamageMultiplier*.6/4,4);
});

test('an outgoing forward step can move a helicopter impact below the damage threshold',async()=>{
 const {sim,plane}=await aircraft(487);
 plane.startsInAir();
 const point=nose(487),normal={x:0,y:0,z:1};
 const health=plane.health;
 const threshold=plane['handling'].values.mass/1500*25;
 plane.recordPedestrianImpact(sim.playerCollider,{point,normal,impact:{vehicleIntensity:threshold+4}},Math.PI,6/60);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.rotorDamageRecord?.intensity).toBeGreaterThan(threshold);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.health).toBe(health);
 expect(plane.rotorDamageRecord).toBeUndefined();
});

test.each(['ground jump','pilot bailout','passenger bailout','step out'])('only jumps ignore the former helicopter through flight until landing (%s)',async mode=>{
 const {sim,plane,body}=await aircraft(487);
 const p=nose(487);
 if(mode==='passenger bailout')plane.setPlayerInAsPassenger(1);
 else plane.finishEnter();
 body.setLinvel({x:0,y:0,z:-20},true);
 if(mode==='ground jump')plane.jumpOutOnGround(p);
 else if(mode==='step out')plane.exitAir();
 else{
  const task=new AircraftBailout();
  task.start(plane,0);
  task.step(plane,70,false);
  expect(sim.ignoresPair(sim.playerBody,body)).toBe(false);
  expect(task.step(plane,71,false)).toBe(plane);
 }
 const jumped=mode!=='step out';
 expect(sim.ignoresPair(sim.playerBody,body)).toBe(jumped);
 if(!jumped)return;
 // Even if the nose sweeps into CJ before his first free step, the
 // jumping task suppresses contact with this aircraft.
 sim.placePlayerFeet(p.x,p.y,p.z);
 expect(carsStrikePlayer(sim,[plane])).toHaveLength(0);
 // Separation drops +180, but the retained ride still cannot hit an
 // airborne rider. The player lands on a separate stretch of ground.
 const pose=body.translation(),rotation=body.rotation();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,15).setTranslation(20,-.5,20));
 sim.placePlayerFeet(20,.3,20);
 sim.player.verticalSpeed=-2;sim.player.grounded=false;
 const tick=()=>sim.step(1/60,{x:0,y:0,cameraYaw:0,sprint:false,jump:false});
 tick();
 expect(sim.ignoredExitVehicle).toBeUndefined();
 expect(sim.player.grounded).toBe(false);
 expect(sim.ignoresPair(sim.playerBody,body)).toBe(true);
 for(let i=0;i<60&&sim.ignoresPair(sim.playerBody,body);i++)tick();
 expect(sim.player.grounded).toBe(true);
 expect(sim.ignoresPair(sim.playerBody,body)).toBe(false);
 body.setTranslation(pose,true);body.setRotation(rotation,true);
 body.setLinvel({x:0,y:0,z:-20},true);body.setAngvel({x:0,y:0,z:0},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 sim.placePlayerFeet(p.x,p.y,p.z);
 sim.lastMove={hits:[],velocity:{x:0,z:0}};
 expect(carsStrikePlayer(sim,[plane])).toHaveLength(1);
});

test('SET_CHAR_COLLISION disables both sides of CJ’s helicopter impact until restored',async()=>{
 const {sim,plane,body}=await aircraft(487);
 const p=nose(487),health=plane.health,velocity={x:0,y:0,z:-85};
 sim.placePlayerFeet(p.x,p.y,p.z);
 plane.startsInAir();
 body.setLinvel(velocity,true);
 sim.setPlayerUsesCollision(false);
 expect(sim.playerCollider.isEnabled()).toBe(true);
 expect(carsStrikePlayer(sim,[plane])).toHaveLength(0);
 expect(sim.player.health).toBe(100);
 expect(sim.collisionPush).toEqual({x:0,z:0});
 expect(body.linvel().z).toBe(-85);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.rotorDamageRecord).toBeUndefined();
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.health).toBe(health);
 sim.setPlayerUsesCollision(true);
 body.setLinvel(velocity,true);
 expect(carsStrikePlayer(sim,[plane])[0]?.hurt).toBe(true);
 expect(sim.player.health).toBeLessThan(100);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.rotorDamageRecord?.other).toBe(sim.playerCollider);
 plane.beforeStep(1/60,pad,undefined,true);
 expect(plane.health).toBeLessThan(health);
});

test.each(['ground jump','pilot bailout','passenger bailout'])('%s copies upward aircraft speed together with horizontal momentum',async mode=>{
 const {sim,plane,body}=await aircraft(487);
 if(mode==='passenger bailout')plane.setPlayerInAsPassenger(1);
 else plane.finishEnter();
 body.setLinvel({x:8,y:7,z:-20},true);
 if(mode==='ground jump')plane.jumpOutOnGround(nose(487));
 else plane.exitAir('jump');
 expect(sim.player.verticalSpeed).toBe(7);
 expect(sim.player.jumpMomentum).toEqual({x:8,z:-20});
 expect(sim.player.grounded).toBe(false);
});
