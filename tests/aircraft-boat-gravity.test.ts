import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readHandling} from '../src/assets/handling';
import {applyGravityAndAirResistance,type FlyingBody} from '../src/simulation/nativeFlyingControl';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});

test('099A off removes the aircraft gravity term before drag but still damps motion and spin',()=>{
 const body:FlyingBody={position:[0,0,100],right:[1,0,0],forward:[0,1,0],up:[0,0,1],comWorld:[0,0,0],
  tailY:-5,allWheelsInAir:true,gearStatus:1,moveSpeed:[.3,0,-.4],turnSpeed:[0,.1,0]};
 applyGravityAndAirResistance(body,.01,1,false);
 expect(body.moveSpeed).toEqual([.3*.995,0,-.4*.995]);
 expect(body.turnSpeed[1]).toBeCloseTo(.099,8);
 applyGravityAndAirResistance(body,.01,1,true);
 expect(body.moveSpeed[2]).toBeLessThan(-.4);
});

test.each([undefined,0])('099A off preserves Dinghy buoyancy and playback velocity at water level %s',async level=>{
 const assets=await aircraftAssets(473);
 const {supplements}=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8'));
 const sim=new Simulation(),scene=new Scene();
 onTestFinished(()=>sim.dispose());
 const sample=(gravity:boolean,recorded=false)=>{
  const boat=new WorldBoat(sim,scene,{...assets,supplements},{x:0,y:0,z:0});
  try{
   boat.waterLevel=()=>level;
   boat.setScriptCollisionGravity(gravity);
   boat['floatOnWater'](1/50,recorded);
   return boat.body.linvel().y;
  }finally{boat.dispose();}
 };
 const unweighted=sample(false);
 if(level===undefined)expect(unweighted).toBe(0);
 else expect(unweighted).toBeGreaterThan(0);
 expect(unweighted-sample(true)).toBeCloseTo(.4,6);
 expect(sample(false,true)).toBe(0);
 expect(sample(true,true)).toBe(0);
});
