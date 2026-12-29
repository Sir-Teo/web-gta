import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {readDff} from '../src/assets/dff';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {handlingForWorldVehicle,readHandling} from '../src/assets/handling';
import {readVehicleAnimGroups} from '../src/assets/vehicleAnimGroups';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {syncFrozenVehicle,vehicleLinearVelocity,vehicleAngularVelocity} from '../src/simulation/nativeFrozenVehicle';
import {NativePlayerWheelStats} from '../src/simulation/nativeWheelStats';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});

async function rider(id=461){
 const data=(name:string)=>readFileSync('public/play/world/files/vehicles/'+name,'utf8');
 const cfg=readHandling(data('handling.cfg'));
 const vehicle=readVehicleIde(data('vehicles.ide')).records.find(v=>v.id===id)!;
 const model=readDff(await publishedArchiveEntry(vehicle.model.toLowerCase()+'.dff'));
 const row=handlingForWorldVehicle(cfg.records.find(r=>r.name===vehicle.handling)!);
 const handling=prepareHandling(row,FIXED_BIKE_HANDLING_IDS[row.name]);
 const animGroup=readVehicleAnimGroups(cfg.supplements).get(handling.values.animationGroup)!;
 const sim=new Simulation();
 const bike=new WorldBike(sim,new Scene(),{vehicle,model,collision:model.embeddedCollisions![0],
  wheelFrames:resolveBikeWheelFrames(model),handling,bike:readBikeHandling(cfg.supplements).get(row.name)!,animGroup},{x:0,y:1,z:0});
 const original={onKnockedOff:WorldBike.onKnockedOff,scriptDriver:WorldBike.scriptDriver,
  onScriptRiderKnockedOff:WorldBike.onScriptRiderKnockedOff,hasDriverPed:WorldBike.hasDriverPed};
 onTestFinished(()=>{Object.assign(WorldBike,original);bike.dispose();sim.dispose();});
 const clips:string[]=[];
 WorldBike.onKnockedOff=clip=>clips.push(clip);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-5,0));
 const ped=sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setTranslation(5,1,0));
 sim.world.step();
 bike.finishEnter();
 const before=(due:boolean)=>bike.beforeStep(1/60,undefined,undefined,due);
 const step=(due:boolean,spin:boolean,intensity=0)=>{
  if(intensity)bike.recordPedestrianImpact(ped,{impact:{vehicleIntensity:intensity},point:bike.body.translation(),normal:{x:0,y:0,z:1}},0,0);
  before(due);
  sim.world.step();
  // Isolate one post-solver spin sample above the 0.3 rad/native step limit.
  bike.body.setAngvel({x:0,y:spin?20:0,z:0},true);
  bike.afterStep();
  bike.body.setAngvel({x:0,y:0,z:0},true);
 };
 return {bike,sim,clips,step,before};
}

test.each([0,1])('impact beats spin in physics substep %i before the next 30 Hz rider response',async spinAt=>{
 const {sim,bike,clips,step,before}=await rider();
 step(true,spinAt===0,240);
 step(false,spinAt===1);
 expect(clips).toEqual([]);
 expect(bike.occupied).toBe(true);
 expect(sim.damageEvents).toHaveLength(0);
 before(true);
 expect(bike.occupied).toBe(false);
 expect(clips).toEqual(['ko_skid_back']);
 expect(sim.damageEvents).toMatchObject([{weapon:54,piece:3}]);
 expect(sim.lastDamageSource?.car).toBe(bike);
});

test('a pending impact below the ejection threshold still allows the spin fall',async()=>{
 const {sim,bike,clips,step,before}=await rider();
 step(true,true,60);
 step(false,false);
 expect(clips).toEqual([]);
 before(true);
 expect(bike.health).toBeLessThan(1000);
 expect(bike.occupied).toBe(false);
 expect(clips).toEqual(['bike_fallr']);
 expect(sim.damageEvents).toHaveLength(0);
});

test.each([461,471,481])('a final-step hit on %i vetoes only one wheel frame while the rider response is queued',async id=>{
 const {bike,step}=await rider(id);
 const stats=new NativePlayerWheelStats(()=>{});
 step(false,false);
 stats.sampleImpact(bike,false);
 step(true,false,8);
 expect(stats.sampleImpact(bike,true)).toBe(8);
 step(false,false);
 expect(bike['pendingImpact']?.intensity).toBe(8);
 stats.sampleImpact(bike,false);
 step(true,false);
 expect(stats.sampleImpact(bike,true)).toBe(0);
});

test.each([461,471,481])('model %i retains the strongest hit for the rider separately from the new wheel sample',async id=>{
 const {bike,step,before}=await rider(id);
 expect(bike.collisionIntensity).toBe(0);
 step(true,false,240);
 expect(bike.collisionIntensity).toBe(240);
 step(false,false,60);
 expect(bike['pendingImpact']?.intensity).toBe(240);
 expect(bike.collisionIntensity).toBe(60);
 before(true);
 expect(bike['pendingImpact']).toBeUndefined();
});

test.each([2,3])('0519 clears the previous collision and queued rider response except in SIMPLE (status %i)',async status=>{
 const {bike,clips,step,before}=await rider();
 bike.scriptStatus=status;
 bike.lastWeaponDamage=22;
 step(true,true,240);
 expect(bike.collisionIntensity).toBe(240);
 expect(bike['pendingSpin']).toBe('player');
 const velocity=bike.body.linvel();
 bike.skipScriptPhysics();
 expect(bike.collisionIntensity).toBe(status===2?240:0);
 expect(bike.body.linvel()).toEqual(velocity);
 expect(bike.lastCollisionSeconds).toBe(0);
 expect(bike.lastWeaponDamage).toBe(22);
 if(status!==2)expect(bike['pendingSpin']).toBeUndefined();
 before(true);
 expect(clips).toEqual(status===2?['ko_skid_back']:[]);
 expect(bike.occupied).toBe(status!==2);
});

test('0519 clears bike contact queries only until the next collision pass',async()=>{
 const {bike,sim}=await rider();
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,0));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1),body);
 sim.world.step();
 const other={car:{body}};
 expect(bike.hasBodyContact(other)).toBe(true);
 expect(bike.entitiesCollided()).toBeGreaterThan(0);
 bike.skipScriptPhysics();
 expect(bike.hasBodyContact(other)).toBe(false);
 expect(bike.entitiesCollided()).toBe(0);
 bike.afterStep();
 expect(bike.hasBodyContact(other)).toBe(true);
 expect(bike.entitiesCollided()).toBeGreaterThan(0);
});

test('a bike placed during 0574 loses its old movement before release in the same frame',async()=>{
 const {bike}=await rider();
 const body=bike.body,rest={x:0,y:0,z:0};
 body.setLinvel({x:11,y:2,z:-8},true);body.setAngvel({x:1,y:2,z:-3},true);
 syncFrozenVehicle(body,true,false,true);
 bike.place({x:1,y:3,z:2},body.rotation());
 expect(vehicleLinearVelocity(body)).toMatchObject(rest);
 expect(vehicleAngularVelocity(body)).toMatchObject(rest);
 syncFrozenVehicle(body,false);
 expect(body.linvel()).toMatchObject(rest);
 expect(body.angvel()).toMatchObject(rest);
 expect(body.translation()).toMatchObject({x:1,y:3,z:2});
});

test('0574 off wakes a resting bike while retaining its queued impact',async()=>{
 const {bike,step,clips,before}=await rider();
 step(true,false,240);
 bike['fakeFrames']=10;
 bike.body.sleep();
 const force={...bike['fakeForce']};
 bike.resetFakePhysicsCounter();
 expect(bike.body.isSleeping()).toBe(false);
 expect(bike['fakeFrames']).toBe(0);
 expect(bike['fakeForce']).toEqual(force);
 before(true);
 expect(clips).toEqual(['ko_skid_back']);
});

test('the damage veto at 0x4f8400 still proceeds to the impact ejection',async()=>{
 const {sim,bike,clips,step,before}=await rider();
 sim.playerProofs={bullet:false,fire:false,explosion:false,collision:true,melee:false};
 step(true,true,240);
 step(false,false);
 before(true);
 expect(bike.occupied).toBe(false);
 expect(clips).toEqual(['ko_skid_back']);
 expect(sim.damageEvents).toHaveLength(0);
});

test.each([
 {original:'player',swap:true},
 {original:'script',swap:true},
 {original:'script',swap:false},
])('a deferred spin stays with the original $original driver (swap $swap)',async({original,swap})=>{
 const {bike,clips,step,before}=await rider();
 let identity:object|undefined;
 const replace=()=>{
  if(bike.occupied)bike.finishExit({x:3,y:0,z:0});
  identity={};
 };
 WorldBike.scriptDriver=()=>identity&&{identity,skill:0,mode:0,gangDriveBy:false};
 WorldBike.hasDriverPed=()=>!!identity;
 WorldBike.onScriptRiderKnockedOff=(_,seat,clip)=>{if(seat==='driver')clips.push(clip);};
 if(original==='script')replace();
 step(true,true,30);
 expect(clips).toEqual([]);
 if(swap)replace();
 step(false,false);
 before(true);
 expect(clips).toEqual(swap?[]:['bike_fallr']);
});

test.each([[Math.PI/2,0],[-Math.PI/2,0],[Math.PI/4,0],[Math.PI/2,4]])(
 'a tumbling empty police bike counts yaw once at roll %f and rear contact timer %i',async(roll,rear)=>{
 const {bike,before}=await rider(523);
 bike.finishExit({x:3,y:0,z:0});bike.mountTimer=0;
 // A dozer can tip the bike over in QUARRY. With both wheels off
 // the ground the world yaw axis can coincide with the pitch axis.
 // The rear contact timer can outlive the last hit by several frames.
 bike['suspensionTimers'][2]=rear;
 bike.body.setRotation({x:0,y:0,z:Math.sin(roll/2),w:Math.cos(roll/2)},true);
 bike.body.setAngvel({x:0,y:2,z:0},true);
 before(false);
 const turn=bike.body.angvel();
 expect(bike.wheelSuspensionRatios).toEqual([1,1,1,1]);
 expect(turn.y).toBeGreaterThan(1.9);
 expect(Math.hypot(turn.x,turn.y,turn.z)).toBeLessThanOrEqual(2);
 expect(Math.abs(turn.x)).toBeLessThan(.001);
});

test('a crane can lower or release a police bike more than 40 m above a loaded quarry floor',async()=>{
 const {bike,before,sim}=await rider(523);
 bike.finishExit({x:3,y:0,z:0});
 const body=bike.body,top={x:0,y:52,z:0};
 sim.collisionLoaded=()=>true;
 body.setTranslation(top,true);
 before(false);
 expect(body.isEnabled()).toBe(false);
 bike.carriedByRope=true;
 before(false);
 expect(body.isEnabled()).toBe(true);
 bike.carriedByRope=false;
 for(let i=0;i<100;i++){before(false);sim.world.step();}
 expect(body.translation().y).toBeLessThan(30);
 // Once the bike gets near the ground, later jumps use the short ray again.
 body.setTranslation(top,true);
 for(let i=0;i<35;i++)before(false);
 expect(body.isEnabled()).toBe(false);
});

test('a crane lift does not bypass unloaded terrain or survive teleport',async()=>{
 const {bike,before,sim}=await rider(523);
 bike.finishExit({x:3,y:0,z:0});
 const body=bike.body;
 body.setTranslation({x:0,y:52,z:0},true);
 sim.collisionLoaded=()=>false;
 bike.carriedByRope=true;
 before(false);
 expect(body.isEnabled()).toBe(false);
 sim.collisionLoaded=()=>true;
 for(let i=0;i<35;i++)before(false);
 expect(body.isEnabled()).toBe(true);
 bike.carriedByRope=false;
 bike.resetAfterTeleport();
 before(false);
 expect(body.isEnabled()).toBe(false);
});
