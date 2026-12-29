import RAPIER from '@dimforge/rapier3d-compat';
import {readFileSync} from 'node:fs';
import {Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {readHandling} from '../src/assets/handling';
import {scriptVehicleInWater} from '../src/simulation/nativeBuoyancy';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {parkedCarEntry} from './carEntryFixture';
import {aircraftAssets} from './impactAircraft';

const {supplements}=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8'));

// QUARRY's police motorcycle, DESERT5's Rustler and a Dinghy.
test.each([523,476,473])('IS_CAR_IN_WATER distinguishes spray from submersion on model %i',async id=>{
 const a=await aircraftAssets(id),sim=new Simulation(),scene=new Scene(),at={x:0,y:2,z:0};
 const v=id===523?new WorldBike(sim,scene,{...a,
  handling:prepareHandling(a.handling,FIXED_BIKE_HANDLING_IDS[a.handling.name]),
  wheelFrames:resolveBikeWheelFrames(a.model),bike:readBikeHandling(supplements).get(a.handling.name)!},at)
  :id===476?new WorldPlane(sim,scene,a,at):new WorldBoat(sim,scene,{...a,supplements},at);
 onTestFinished(()=>{v.dispose();sim.dispose();});
 const b=a.collision.bounds;
 const step=(depth:number)=>{
  v.waterLevel=()=>at.y+b.min[2]+depth*(b.max[2]-b.min[2]);
  if(v instanceof WorldBoat)v['floatOnWater'](1/50,true);
  else if(v instanceof WorldBike)v['floatOnWater'](1/50);
  else v['floatOnWater'](1/50);
  return [v.inWater,scriptVehicleInWater(v)];
 };
 expect(step(.035)).toEqual([true,false]);
 expect(step(1)).toEqual([true,true]);
 expect(step(-1)).toEqual([false,false]);
});

test.each([539,492])('only the Vortex counts front-left contact on a shallow water surface (%i)',async id=>{
 const {car}=await parkedCarEntry(id,2);
 const point={x:0,y:0,z:0,material:39};
 car['lastCompression']={frontLeft:1,rearLeft:.5,frontRight:.5,rearRight:.5};
 car.wheelGround.fill(point);
 expect(scriptVehicleInWater(car)).toBe(false);
 car['lastCompression'].frontLeft=.99999;
 expect(scriptVehicleInWater(car)).toBe(id===539);
 car.wheelGround[0]={...point,material:38};
 expect(scriptVehicleInWater(car)).toBe(false);
 car.inWater=true;
 expect(scriptVehicleInWater(car)).toBe(false);
 car.drowning=true;
 expect(scriptVehicleInWater(car)).toBe(true);
});

test('a Vortex loses its shallow-water contact as soon as it teleports',async()=>{
 const {sim,car}=await parkedCarEntry(539,.6);
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.waterLevel=x=>x<5?0:undefined;
 const step=()=>car.beforeStep(sim.world.timestep,{x:0,y:0},false);
 step();
 const previous=car.suspensionCompression;
 expect(previous[0]).toBeLessThan(1);
 expect(scriptVehicleInWater(car)).toBe(true);
 car.resetAfterTeleport();
 car.body.setTranslation({x:10,y:2,z:0},true);
 expect(car.suspensionCompression).toEqual(previous);
 expect(scriptVehicleInWater(car)).toBe(false);
 step();
 expect(scriptVehicleInWater(car)).toBe(false);
 car.resetAfterTeleport();
 car.body.setTranslation({x:-10,y:.6,z:0},true);
 step();
 expect(scriptVehicleInWater(car)).toBe(true);
});
