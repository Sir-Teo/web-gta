import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {readHandling} from '../src/assets/handling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {readPathNodes} from '../src/assets/pathNodes';
import {publishedArchiveEntry} from './publishedArchiveEntry';
import {ghostRoadHeight,ghostRoadApproach,trafficLinks} from '../src/simulation/trafficRoute';
import {parkedCarEntry} from './carEntryFixture';
import {aircraftAssets} from './impactAircraft';

// ZERO2's fifth courier, with X/Z translated to the origin. Its simulated
// road dropped below the real road just before the RC Baron came into range.
const ghostY=21.64766,street=23.73431;
const dt=1/60;

function streamRoads(sim:Simulation,...heights:number[]){
 // Like a streamed road, the top face has no thickness. The old probe
 // started 8.7 cm below the street and could only see surfaces below it.
 for(const height of heights)sim.world.createCollider(RAPIER.ColliderDesc.trimesh(
  new Float32Array([-20,0,-20,-20,0,20,20,0,-20,20,0,20]),new Uint32Array([0,1,2,2,1,3]),
 ).setTranslation(0,height,0));
 sim.world.step();
}

async function returnToRange(ghost:boolean,alreadyNear=false){
 const {sim,car}=await parkedCarEntry(459,ghostY);
 const body=car.body;
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.missionCar=true;
 car.setScriptDriverPresent(true);
 let loaded=false,near=alreadyNear;
 sim.collisionLoaded=()=>loaded;
 sim.streamingFocus=()=>({x:near?0:900,y:26,z:22});
 const tick=()=>car.beforeStep(dt,{x:0,y:0},false);
 body.setLinvel({x:0,y:0,z:-2.43},true);
 body.setAngvel({x:0,y:.15,z:0},true);
 if(ghost){
  expect(car.needsGhostRoad()).toBe(true);
  car.scriptGhostRoad=ghostY-car.car.roadPose.frontHeight;
 }
 tick();
 expect(car['onGhostRoad']).toBe(ghost);
 expect(body.isEnabled()).toBe(false);
 expect(body.translation().y).toBeCloseTo(ghostY,4);
 car.scriptGhostRoad=undefined;
 if(!alreadyNear){
  near=true;
  tick();
  expect(car.waitingForCollision).toBe(true);
  expect(body.isEnabled()).toBe(false);
 }
 const load=(...heights:number[])=>{
  streamRoads(sim,...heights);
  loaded=true;
  // A delayed load retries at half-second intervals. A nearby ghost
  // already over loaded ground should rejoin physics on its first tick.
  tick();
  if(!alreadyNear)for(let i=0;i<40&&car.waitingForCollision;i++)tick();
 };
 return {car,body,load};
}

test.each([false,true])('a returning ghost under the road regains collision with momentum intact (already near %s)',async alreadyNear=>{
 const {car,body,load}=await returnToRange(true,alreadyNear);
 const motion=()=>({x:body.linvel().x,z:body.linvel().z,yaw:body.angvel().y});
 const prior=motion();
 expect(prior.z).toBeLessThan(-2);
 expect(prior.yaw).toBeGreaterThan(.05);
 // Observe the handoff before the driver's ordinary braking on this frame.
 const place=car.placeOnRoadProperly.bind(car);
 let placed:ReturnType<typeof motion>|undefined;
 car.placeOnRoadProperly=building=>{
  const result=place(building);
  placed=motion();
  return result;
 };
 load(street,street+21);
 expect(car.waitingForCollision).toBe(false);
 expect(body.isEnabled()).toBe(true);
 expect(body.translation().y).toBeCloseTo(street+car.car.roadPose.frontHeight,3);
 expect(placed).toEqual(prior);
});

test('an ordinary returning car below the same surface keeps waiting',async()=>{
 const {car,body,load}=await returnToRange(false);
 load(street,street+21);
 expect(car.waitingForCollision).toBe(true);
 expect(body.isEnabled()).toBe(false);
 expect(body.translation().y).toBeCloseTo(ghostY,4);
});

test('valid local support keeps a returning ghost below the overpass',async()=>{
 const {car,body,load}=await returnToRange(true);
 load(ghostY-car.car.roadPose.frontHeight,street);
 expect(car.waitingForCollision).toBe(false);
 expect(body.isEnabled()).toBe(true);
 expect(body.translation().y).toBeCloseTo(ghostY,4);
});

// San Fierro lane 0 eastbound. The navigation point changes before the
// van reaches node 370. Its new route height can be below both axle probes.
async function slope(x:number){
 const area=readPathNodes(await publishedArchiveEntry('nodes41.dat'),41),areas=new Map([[41,area]]);
 const link=(a:number,b:number)=>trafficLinks(areas,area.nodes[a],true).find(l=>l.to===area.nodes[b])!;
 const incoming=link(371,370),next=link(370,369),p={x,y:0,z:-837.55};
 const {sim,car}=await parkedCarEntry(459,0),body=car.body;
 const y=ghostRoadHeight(next,p)+car.car.roadPose.frontHeight;
 const seed=ghostRoadApproach(next,incoming,p);
 expect(seed).toBeCloseTo(ghostRoadHeight(incoming,p),5);
 expect(ghostRoadApproach(next,incoming,{...p,x:-1648})).toBeUndefined();
 expect(ghostRoadApproach(next,link(372,371),p)).toBeUndefined();
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 body.setTranslation({x:0,y,z:0},true);
 car.missionCar=true;car.setScriptDriverPresent(true);
 let loaded=false,near=false;
 sim.collisionLoaded=()=>loaded;
 sim.streamingFocus=()=>({x:near?0:900,y:26,z:22});
 const tick=()=>car.beforeStep(dt,{x:0,y:0},false);
 car.scriptGhostRoad=ghostRoadHeight(next,p);
 car.scriptGhostApproach=seed;
 tick();
 expect(body.translation().y).toBeCloseTo(y,4);
 expect(body.isEnabled()).toBe(false);
 car.scriptGhostRoad=undefined;near=true;tick();
 expect(car.waitingForCollision).toBe(true);
 const load=(height:number,grade:number,other?:number)=>{
  // The parked fixture faces -Z. Positive Z runs uphill, behind the van.
  const rise=10*grade;
  sim.world.createCollider(RAPIER.ColliderDesc.trimesh(
   new Float32Array([-10,-rise,-10,-10,rise,10,10,-rise,-10,10,rise,10]),new Uint32Array([0,1,2,2,1,3]),
  ).setTranslation(0,height,0));
  if(other===undefined)sim.world.step();else streamRoads(sim,other);
  loaded=true;
  for(let i=0;i<40&&car.waitingForCollision;i++)tick();
 };
 return {load,car,body,y};
}

test.each([[-1664.625,20.627],[-1660,18.73]])('van returns to a steep street after an early route advance at x=%f',async(x,height)=>{
 const {load,body,car}=await slope(x);
 load(height,.41);
 expect(car.waitingForCollision).toBe(false);
 expect(body.isEnabled()).toBe(true);
 expect(body.translation().y).toBeCloseTo(height+car.car.roadPose.frontHeight,3);
 expect(body.rotation().x).toBeLessThan(-.15);
});

test('a complete lower road takes priority over the incoming segment on an overpass',async()=>{
 const {load,body,car,y}=await slope(-1664.625);
 load(20.627,.41,y-car.car.roadPose.frontHeight);
 expect(body.isEnabled()).toBe(true);
 expect(body.translation().y).toBeCloseTo(y,4);
});

const bikes=readBikeHandling(readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8')).supplements);
async function ridingGhost(id:number){
 const assets=await aircraftAssets(id),row=assets.handling;
 const sim=new Simulation();
 const bike=new WorldBike(sim,new Scene(),{...assets,handling:prepareHandling(row,FIXED_BIKE_HANDLING_IDS[row.name]),
  wheelFrames:resolveBikeWheelFrames(assets.model),bike:bikes.get(row.name)!},{x:0,y:ghostY,z:0});
 onTestFinished(()=>{bike.dispose();sim.dispose();});
 bike.missionCar=true;
 bike.ambientRider=true;
 bike.autopilot={throttle:.25,brake:0,steering:0,handbrake:false};
 const body=bike.body;
 body.setLinvel({x:0,y:0,z:-3},true);
 let loaded=false;
 sim.collisionLoaded=()=>loaded;
 sim.streamingFocus=()=>({x:loaded?0:900,y:26,z:22});
 const tick=()=>{
  bike.scriptGhostRoad=bike.needsGhostRoad()?ghostY-bike['roadClearance']:undefined;
  bike.beforeStep(dt,{throttle:.25,steer:0,brake:false});
 };
 for(let i=0;i<4;i++)tick();
 expect(body.isEnabled()).toBe(false);
 expect(bike['onGhostRoad']).toBe(true);
 expect(body.translation().z).toBeLessThan(-.1);
 expect(body.translation().y).toBeCloseTo(ghostY,4);
 const load=(height:number)=>{
  streamRoads(sim,height,street+21);
  loaded=true;
  for(let i=0;i<40&&!body.isEnabled();i++)tick();
 };
 return {bike,body,load};
}

test.each([468,510,471])('bike %i returns from a synthetic road to the higher street',async id=>{
 const {bike,body,load}=await ridingGhost(id);
 load(street);
 expect(body.isEnabled()).toBe(true);
 expect(bike['onGhostRoad']).toBe(false);
 expect(bike.needsGhostRoad()).toBe(false);
 expect(body.translation().y).toBeCloseTo(street+bike.frontRideHeight,3);
 expect(body.linvel().z).toBeLessThan(-1);
});

test('a distant roof cannot pull a Sanchez off its synthetic road',async()=>{
 const {bike,body,load}=await ridingGhost(468);
 const z=body.translation().z;
 load(ghostY+5.1);
 expect(body.isEnabled()).toBe(false);
 expect(bike['onGhostRoad']).toBe(true);
 expect(body.translation().y).toBeCloseTo(ghostY,4);
 expect(body.translation().z).toBeLessThan(z-.5);
});
