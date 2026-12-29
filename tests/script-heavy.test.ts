import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {AircraftImpactFrame} from '../src/simulation/AircraftImpactFrame';
import {vehicleImpactBody} from '../src/simulation/nativeAircraftImpact';
import {Simulation} from '../src/simulation/Simulation';
import {aircraftAssets} from './impactAircraft';
import {parkedCarEntry} from './carEntryFixture';

async function baron(){
 const sim=new Simulation(),assets=await aircraftAssets(464);
 const plane=new WorldPlane(sim,new Scene(),assets,{x:0,y:1,z:0});
 onTestFinished(()=>{plane.dispose();sim.dispose();});
 return plane;
}

// QUARRY (+3880), WUZI1 (+18343 then +18914) and ZERO2 (+3794).
for(const model of [406,405,419,464])test('SET_CAR_HEAVY applies and restores physical mass for '+model,async()=>{
 const v=model===464?await baron():(await parkedCarEntry(model,2)).car;
 const body=v.body;
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 const base=v.assets.handling.values,old={mass:base.mass,turnMass:base.turnMass};
 const expected={mass:Math.fround(3*old.mass),turnMass:Math.fround(5*old.turnMass)};
 const pose=body.translation(),com=body.localCom(),prior=v.nativeBody;
 for(const heavy of [true,true,false,true,false]){
  // Scripted vehicles can be held during playback when the opcode runs.
  if(heavy)body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  v.heavy=heavy;
  if(heavy)body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  const result=heavy?expected:old;
  expect(v.heavy).toBe(heavy);
  expect(v.nativeBody).toMatchObject(result);
  expect(prior).toMatchObject(result);
  expect(body.mass()/result.mass).toBeCloseTo(1,5);
  expect(body.principalInertia().x/result.turnMass).toBeCloseTo(1,5);
  expect(body.principalInertia().y/result.turnMass).toBeCloseTo(1,5);
  expect(body.principalInertia().z/result.turnMass).toBeCloseTo(1,5);
  for(const axis of ['x','y','z'] as const)expect(body.localCom()[axis]).toBeCloseTo(com[axis],6);
  expect(body.translation()).toEqual(pose);
  expect(base).toMatchObject(old);
  body.setLinvel({x:0,y:0,z:0},true);
  body.setAngvel({x:0,y:0,z:0},true);
  v.applyScriptForce({x:.02,y:0,z:0},{x:0,y:1,z:0});
  const total=result.turnMass+result.mass;
  expect(body.linvel().x).toBeCloseTo(result.turnMass/total,5);
  expect(Math.abs(body.angvel().y)).toBeCloseTo(result.mass/total,5);
 }
});

test('the impact multiplier acts on the physical mass without a second script adjustment',async()=>{
 const {car}=await parkedCarEntry(405,2),plane=await baron();
 const frame=new AircraftImpactFrame();
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 const fleet={planes:new Set([plane]),cars:new Set([car]),boats:new Set<never>(),bikes:new Set<never>(),trains:new Set<never>()};
 for(const heavy of [true,false]){
  car.heavy=plane.heavy=heavy;
  frame.capture(fleet);
  for(const v of [car,plane]){
   const {mass,turnMass}=v.assets.handling.values;
   const motion=frame.motion(v.body)!;
   expect(motion).toMatchObject({heavy,mass:mass*(heavy?3:1),turnMass:turnMass*(heavy?5:1)});
   const contact=vehicleImpactBody(motion,motion.center);
   expect(contact.mass).toBe(motion.mass*(heavy?2:1));
   expect(contact.turnMass).toBe(motion.turnMass*(heavy?2:1));
   expect(v.body.mass()/motion.mass).toBeCloseTo(1,5);
  }
 }
});

test('a dry frame resets buoyancy without clearing the heavy flag or restoring the original mass',async()=>{
 const {car}=await parkedCarEntry(406,2),plane=await baron();
 for(const [v,water,step] of [
  [car,car['water'],()=>car['floatOnWater'](1/50)],
  [plane,plane['water'],()=>plane['floatOnWater'](1/50)]
 ] as const){
  const {mass}=v.assets.handling.values;
  v.waterLevel=()=>undefined;
  v.heavy=false;
  const base=water.buoyancy;
  expect(base).toBeGreaterThan(0);
  v.heavy=true;
  expect(water.buoyancy).toBe(Math.fround(base*2));
  step();
  expect(water.buoyancy).toBe(base);
  expect(v.heavy).toBe(true);
  expect(v.nativeBody.mass).toBe(mass*3);
  v.heavy=true;
  expect(water.buoyancy).toBe(Math.fround(base*2));
  v.heavy=false;
  expect(water.buoyancy).toBe(base);
 }
});
