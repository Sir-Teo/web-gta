import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {aircraftRoadPose} from '../src/simulation/nativeAircraftBase';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});
const runway=15.484375;
async function aircraft(id:number){
 const scene=new Scene(),sim=new Simulation(),fleet=new WorldFleet(sim,scene,{} as never,undefined,'aircraft-road:');
 const plane=new WorldPlane(sim,scene,await aircraftAssets(id),{x:380.6384,y:20,z:-2503.927},Math.PI/2);
 onTestFinished(()=>{plane.dispose();fleet.dispose();sim.dispose();});
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(30,1,30).setTranslation(380.6384,runway-1,-2503.927));
 sim.world.step();
 return {fleet,plane,body:plane.body};
}

test('DESERT9 places the Andromada on the runway after a script coordinate change',async()=>{
 const {fleet,plane,body}=await aircraft(592);
 body.setTranslation({...body.translation(),y:15.4884+plane.baseOffset},true);
 expect(plane.baseOffset).toBeCloseTo(2.297326,5);
 fleet.placeScriptVehicleOnRoad(plane);
 expect(body.translation().y).toBeCloseTo(runway+2.209827,4);
});

// The front and rear wheel frames in Android 2.11.311 give different rest heights on the Nevada.
test.each([[553,2.399439],[487,1.1775],[501,.39875]])('model %i waits for terrain and uses its wheel heights for low-Z car coordinates',async(id,rest)=>{
 const {fleet,plane,body}=await aircraft(id);
 let ready=false;
 fleet.scriptGroundReady=()=>ready;
 const {x,z}=body.translation();
 fleet.deferScriptVehicleGround(plane,plane.baseOffset,{x,z,offset:0},{placeOnRoad:true});
 expect(plane.settleSpawnGround?.()).toBe(false);
 ready=true;
 expect(plane.settleSpawnGround?.()).toBe(true);
 expect(body.translation().y).toBeCloseTo(runway+rest,4);
});

test('a seated character teleport retains the model lift and an airborne target stays aloft',async()=>{
 const {fleet,plane,body}=await aircraft(553),{x,z}=body.translation();
 fleet.deferScriptVehicleGround(plane,plane.baseOffset,{x,z,offset:0});
 expect(plane.settleSpawnGround?.()).toBe(true);
 expect(body.translation().y).toBeCloseTo(runway+3.235,4);
 body.setTranslation({x,y:750,z},true);
 fleet.placeScriptVehicleOnRoad(plane);
 expect(body.translation().y).toBe(750);
});

test('aircraft with no wheel size or coincident axles keep the script pose',()=>{
 const frame=(name:string)=>({name,parent:-1,matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]});
 const frames=[frame('wheel_lf_dummy'),frame('wheel_rb_dummy')];
 expect(aircraftRoadPose(frames,true,.2,-.1,1,undefined,.5)).toBeUndefined();
 expect(aircraftRoadPose(frames,true,.2,-.1,1,.5,.5)).toBeUndefined();
});
