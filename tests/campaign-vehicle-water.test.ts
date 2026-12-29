import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {Simulation} from '../src/simulation/Simulation';
import {aircraftAssets} from './impactAircraft';
import {parkedCarEntry} from './carEntryFixture';

async function baron(){
 const sim=new Simulation(),assets=await aircraftAssets(464);
 const plane=new WorldPlane(sim,new Scene(),assets,{x:0,y:1,z:0});
 onTestFinished(()=>{plane.dispose();sim.dispose();});
 return plane;
}

test('dry and shallow-water saves preserve the actual buoyancy on a heavy vehicle',async()=>{
 const {car}=await parkedCarEntry(406,2),plane=await baron();
 for(const [v,water,step] of [
  [car,car['water'],()=>car['floatOnWater'](1/50)],
  [plane,plane['water'],()=>plane['floatOnWater'](1/50)]
 ] as const){
  v.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  v.heavy=false;const base=water.buoyancy;
  v.heavy=true;
  v.waterLevel=()=>undefined;
  step();
  const dry=v.saveWater?.();
  expect(dry).toEqual({touching:false,scale:1});
  v.heavy=true;v.restoreWater(dry!);
  expect(water.buoyancy).toBe(base);
  const b=v.collisionBounds,y=v.body.translation().y;
  v.waterLevel=()=>y+b.min[2]+(b.max[2]-b.min[2])*.12;
  step();
  expect(v.inWater).toBe(true);expect(v.drowning).toBe(false);
  const saved=v.saveWater();
  expect(saved).toEqual({touching:true,scale:1});
  v.heavy=true;v.restoreWater(saved!);
  expect(water.buoyancy).toBe(base);expect(v.inWater).toBe(true);
 }
});

test('a vehicle that returns to shallow water retains its reduced buoyancy on reload',async()=>{
 const {car}=await parkedCarEntry(492,2),b=car.collisionBounds,y=car.body.translation().y;
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 const water=car['water'],base=car.assets.handling.buoyancy;
 const step=(immersion:number)=>{
  car.waterLevel=()=>y+b.min[2]+(b.max[2]-b.min[2])*immersion;
  car.body.setLinvel({x:0,y:0,z:0},true);
  car['floatOnWater'](1/50);
 };
 step(.95);
 expect(car.drowning).toBe(true);
 const reduced=water.buoyancy;
 expect(reduced).toBeLessThan(base);
 step(.15);
 expect(car.inWater).toBe(true);expect(car.drowning).toBe(false);
 const saved=car.saveWater?.();
 expect(saved?.scale).toBeLessThan(1);
 car.waterLevel=()=>undefined;car['floatOnWater'](1/50);
 expect(car.saveWater()).toBeUndefined();
 car.restoreWater(JSON.parse(JSON.stringify(saved)));
 expect(car.inWater).toBe(true);expect(water.buoyancy).toBe(reduced);
 step(.15);
 expect(water.buoyancy).toBe(reduced);
});

test('clamp a corrupted scale to the final sinking step or the lower dry heavy default',async()=>{
 const {car}=await parkedCarEntry(492,2),water=car['water'];
 car.restoreWater({touching:true,scale:1e-12});
 expect(water.buoyancy).toBe(Math.fround(car.nativeBody.mass*(8-.01)/1250));
 car.heavy=true;
 car.restoreWater({touching:true,scale:1e-12});
 expect(water.buoyancy).toBe(car.assets.handling.buoyancy);
});
