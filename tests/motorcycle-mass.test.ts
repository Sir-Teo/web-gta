import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {readHandling} from '../src/assets/handling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});
const bikes=readBikeHandling(readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8')).supplements);

async function parked(id=461){
 const assets=await aircraftAssets(id),row=assets.handling,sim=new Simulation();
 sim.placePlayerFeet(5,0,0);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10).setTranslation(0,-1,0));
 const bike=new WorldBike(sim,new Scene(),{...assets,handling:prepareHandling(row,FIXED_BIKE_HANDLING_IDS[row.name]),
  wheelFrames:resolveBikeWheelFrames(assets.model),bike:bikes.get(row.name)!},{x:0,y:.5,z:0});
 onTestFinished(()=>{bike.dispose();sim.dispose();});
 sim.world.step();
 bike.body.sleep();
 return {bike,sim};
}

test.each([448,461,462,463,468,521,522,523,581,586])('motorcycle %i retains its initial height when the player is seated immediately',async id=>{
 const {bike}=await parked(id);
 const h=bike.assets.handling.values;
 expect(bike.body.localCom().y).toBeCloseTo(.1);
 bike.finishEnter();
 bike.beforeStep(1/60,{throttle:0,steer:0,brake:false,leanForward:1});
 expect(bike.body.localCom().y).toBeCloseTo(.1);
 expect(bike.body.localCom().z).toBeLessThan(-h.centerOfMassY);
 bike.beforeStep(1/60,{throttle:0,steer:0,brake:false,disabled:true});
 expect(bike.body.localCom().y).toBeCloseTo(.1);
 expect(bike.body.localCom().z).toBeCloseTo(-h.centerOfMassY);
 bike.scriptDriven=true;
 bike.beforeStep(1/60);
 expect(bike.body.localCom().y).toBeCloseTo(h.centerOfMassZ);
});

// First front suspension endpoint below the origin, from the wheel frame,
// vehicles.ide wheel diameter and handling.cfg lower limit in Android 2.11.311.
test.each([
 [448,.670219],[461,.674502],[462,.670219],[463,.617],[468,.76],
 [521,.660377],[522,.660377],[523,.660377],[581,.699761],[586,.597],
])('script floor placement on bike %i clears the full front suspension',async(id,lift)=>{
 const {bike}=await parked(id),body=bike.body;
 const offset=bike.scriptBaseOffset;
 bike.place({x:0,y:offset,z:0},{x:0,y:0,z:0,w:1});
 const contacts=bike['sampleSuspension'](body.translation(),body.rotation(),{x:0,y:-1,z:0},1/60);
 for(const contact of contacts.slice(0,2))expect(contact?.compression??1).toBeCloseTo(1,5);
 expect(offset).toBeCloseTo(lift,5);
 expect(bike.baseOffset).toBe(-bike.assets.collision.bounds.min[2]);
});

test.each([
 [471,.575,.199592,.48125],[481,.608776,.508776,.515026],
 [509,.599797,.500169,.511562],[510,.695842,.595842,.607606],
])('model %i extends the script lift without changing the usual bike base',async(id,lift,base,rest)=>{
 const {bike}=await parked(id);
 expect(bike.scriptBaseOffset).toBeCloseTo(lift,5);
 expect(bike.baseOffset).toBeCloseTo(base,5);
 bike.place({x:0,y:lift,z:0},{x:0,y:0,z:0,w:1});
 expect(bike.placeOnRoadProperly()).toBe(true);
 expect(bike.body.translation().y).toBeCloseTo(rest,5);
});

test.each([true,false])('a parked FCR-900 retains its previous height on entry (stand %s)',async stand=>{
 const {bike}=await parked(521);
 bike.onSideStand=stand;
 bike.beforeStep(1/60);
 expect(bike.body.isSleeping()).toBe(true);
 const height=stand?-.09:.1;
 expect(bike.body.localCom().y).toBeCloseTo(height);
 bike.finishEnter();
 bike.beforeStep(1/60,{throttle:0,steer:0,brake:false,leanForward:-1});
 expect(bike.body.localCom().y).toBeCloseTo(height);
 expect(bike.body.localCom().z).toBeGreaterThan(-bike.assets.handling.values.centerOfMassY);
});

test.each([471,481])('quad and pedal bike %i retain their own mass properties',async id=>{
 const {bike}=await parked(id);
 const height=bike.assets.handling.values.centerOfMassZ;
 expect(bike.body.localCom().y).toBeCloseTo(height);
 bike.finishEnter();
 bike.beforeStep(1/60,{throttle:0,steer:0,brake:false,leanForward:1});
 expect(bike.body.localCom().y).toBeCloseTo(height);
});

test.each([true,false])('script placement preserves the launch height until control starts (immediate warp %s)',async warp=>{
 const {bike}=await parked(521);
 bike.missionCar=true;
 bike.settleSpawnGround=()=>{bike.settleSpawnGround=undefined;return true;};
 bike.beforeStep(1/60);
 expect(bike.body.localCom().y).toBeCloseTo(.1);
 if(warp)bike.finishEnter();
 bike.beforeStep(1/60);
 expect(bike.body.localCom().y).toBeCloseTo(warp?.1:-.09);
});
