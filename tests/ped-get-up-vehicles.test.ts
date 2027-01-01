import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {readDff} from '../src/assets/dff';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {readSurfaceAdhesion} from '../src/assets/surfaceAdhesion';
import {readSurfaceAudio} from '../src/assets/surfaceAudio';
import {indexNativeSurfaceInfo} from '../src/assets/surfaceIds';
import {readSurfaceInfo} from '../src/assets/surfaceInfo';
import {readVehicleAnimGroups} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {CarEntry} from '../src/simulation/CarEntry';
import {getUpPedTouchesVehicle,pedWithinVehicleBounds} from '../src/simulation/getUpVehicles';
import {landingDamage} from '../src/simulation/health';
import {isVehicleCollisionPart} from '../src/simulation/nativeVehicleBody';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {VehicleScanIndex} from '../src/simulation/VehicleScanIndex';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
const data=(name:string)=>readFileSync('public/play/world/files/'+name,'utf8');
const {records,supplements}=readHandling(data('vehicles/handling.cfg'));
const road={
 records:indexNativeSurfaceInfo(readSurfaceInfo(data('surfinfo.dat')).records).byId,
 rows:readSurfaceAdhesion(data('surface.dat')).rows,
 audio:readSurfaceAudio(data('surfaud.dat')).byId,
};

// Keep the published pedestrian skeleton and fall/get-up clips, without an ambient population.
vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>{
 const model=readDff(await publishedArchiveEntry('male01.dff'));
 const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('man')!);
 return {
  character:()=>({model,textures:[],convention:'san-andreas-ped',clip:loco.walk.clip,track:loco.walk.track!,...loco}),
  characterSpeeds:()=>({walk:1,run:3,sprint:5}),
  characterStats:()=>({attack:1,defend:1,pedType:'CIVMALE'}),
  pedModelStats:()=>({pedType:'CIVMALE'}),
  animations:Object.fromEntries(pack.animations.map(c=>[c.name.toLowerCase(),c])),
  areas:new Map(),stealth:{},decisionMakers:[],acquaintances:new Map(),
 };
}}));

const rotation={x:0,y:0,z:0,w:1};
async function setup(id=492,gap=.1,start:'fall'|'standing'='fall'){
 const sim=new Simulation(),scene=new Scene(),crowd=new WorldPedestrians(sim,scene,'',()=>undefined);
 sim.placePlayerFeet(30,0,0);
 const assets=await aircraftAssets(id),row=assets.handling;
 const at={x:0,y:0,z:0};
 const makeVehicle=()=>{
  switch(assets.vehicle.type){
   case 'boat':return new WorldBoat(sim,scene,{...assets,supplements},at);
   case 'plane':case 'heli':return new WorldPlane(sim,scene,assets,at);
   case 'bike':case 'quad':case 'bmx':{
    const handling=prepareHandling(row,FIXED_BIKE_HANDLING_IDS[row.name]);
    return new WorldBike(sim,scene,{...assets,handling,wheelFrames:resolveBikeWheelFrames(assets.model),
     bike:readBikeHandling(supplements).get(row.name)!,animGroup:readVehicleAnimGroups(supplements).get(handling.values.animationGroup)!},at);
   }
   default:return new WorldCar(sim,scene,{...assets,handling:prepareHandling(row,records.findIndex(r=>r.name===row.name))},at,road);
  }
 };
 const vehicle=makeVehicle(),body=vehicle.body;
 const cars=vehicle instanceof WorldCar?[vehicle]:[];
 onTestFinished(()=>{crowd.dispose();for(const car of cars)if(car!==vehicle)car.dispose();if(!vehicle.disposed)vehicle.dispose();sim.dispose();});
 crowd.boats=()=>vehicle instanceof WorldBoat?[vehicle]:[];
 crowd.planes=()=>vehicle instanceof WorldPlane?[vehicle]:[];
 crowd.bikes=()=>vehicle instanceof WorldBike?[vehicle]:[];
 body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 body.setRotation(rotation,true);body.setTranslation(at,true);sim.world.step();
 // Use the installed COL spheres. Suspension setup can change the source radii on the Rhino.
 const hull=Array.from({length:body.numColliders()},(_,i)=>body.collider(i)).filter(isVehicleCollisionPart);
 const nose=hull.filter(c=>c.shapeType()===RAPIER.ShapeType.Ball)
  .reduce((a,b)=>a.radius()-a.translation().z>b.radius()-b.translation().z?a:b);
 const point=nose.translation();
 body.setTranslation({x:-point.x,y:1-point.y,z:nose.radius()-point.z+gap},true);sim.world.step();
 const intersects=(radius=.25,y=1,x=0,z=0)=>{
  const shape=new RAPIER.Ball(radius);
  return hull.some(c=>c.intersectsShape(shape,{x,y,z},rotation));
 };
 expect(intersects()).toBe(gap<.25);
 const ped=(await crowd.spawnScripted('MALE01',{x:0,y:0,z:0},0))!;
 ped.collisionWait=undefined;ped.actor.player.grounded=true;ped.frozen=true;
 if(start==='fall')crowd.giveOrder(ped,{kind:'fallAndGetUp',clip:'ko_skid_back',lieMs:100});
 const duration=ped.view.reactionDuration('getup_front')!;
 // Cross from lying to the first get-up attempt on the next physics tick.
 if(start!=='standing'){
  expect(ped.view.reactionName).toBe('ko_skid_back');
  ped.down=duration+1/120;
 }
 const tick=()=>{crowd.beforeStep(1/60,cars);sim.world.step();crowd.afterStep();};
 const uncover=()=>{body.setTranslation({...at,x:20},true);sim.world.step();expect(intersects()).toBe(false);};
 return {sim,crowd,ped,vehicle,cars,tick,uncover,duration,intersects};
}

// After StartAnim, a wider standing-capsule query must not reintroduce a
// vehicle or sensor obstruction and send the actor back through get-up.
function expectStableStanding({ped,tick,duration}:Awaited<ReturnType<typeof setup>>){
 for(let i=0;i<Math.ceil(duration*60)+2;i++)tick();
 expect(ped.down).toBe(0);
 expect(ped.collider.shapeType()).toBe(RAPIER.ShapeType.Capsule);
 for(let i=0;i<60;i++)tick();
 expect(ped.down).toBe(0);
 expect(ped.stuckUnderCar).toBe(false);
}

test.each([492,432,473,476,497])('vehicle %i holds the pending get-up until its hull clears the origin',async id=>{
 const {ped,tick,duration,uncover}=await setup(id);
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 expect(ped.down).toBe(duration);
 expect(ped.view.reactionName).toBe('ko_skid_back');
 expect(ped.health).toBe(100);
 uncover();tick();tick();
 expect(ped.stuckUnderCar).toBe(false);
 expect(ped.view.reactionName).toBe('getup_front');
});

test.each([522,481,471])('bike, BMX or quad %i cannot pin the pedestrian',async id=>{
 const scene=await setup(id),{ped,tick}=scene;
 tick();tick();
 expect(ped.stuckUnderCar).toBe(false);
 expect(ped.view.reactionName).toBe('getup_front');
 expectStableStanding(scene);
});

test.each([492,432])('vehicle %i must touch the .25 origin probe even inside the larger ped volume',async id=>{
 const scene=await setup(id,.26),{ped,tick,intersects}=scene;
 expect(intersects(.35,1.2)).toBe(true);
 tick();tick();
 expect(ped.view.reactionName).toBe('getup_front');
 expectStableStanding(scene);
});

test('GetUp rechecks an ignored vehicle once in eight frames, releasing inside its bounds',async()=>{
 const scene=await setup(492,.26),{sim,crowd,ped,vehicle,tick,intersects}=scene;
 // An ordinary impact sets +180 without the independent JumpOut release.
 crowd.ignoreVehicleUntilSeparated(ped,vehicle);
 const body=vehicle.body;
 expect(ped.ignoredVehicle?.body===body).toBe(true);
 let frame=3-(ped.seed&7)+8;
 crowd.getUpFrame=()=>frame;
 // The origin is clear, but the broader ped volume still touches on the check frame.
 expect(intersects(.35,1.2)).toBe(true);
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 const pose=body.translation();
 body.setTranslation({...pose,z:pose.z+.2},true);sim.world.step();
 for(const y of [.8,1.2,1.6])expect(intersects(.35,y)).toBe(false);
 for(let i=0;i<7;i++){
  frame++;tick();tick();
  expect(ped.stuckUnderCar).toBe(true);
  expect(ped.ignoredVehicle?.body===body).toBe(true);
 }
 frame++;tick();tick();
 expect(ped.stuckUnderCar).toBe(false);
 expect(ped.ignoredVehicle).toBeUndefined();
 expect(ped.view.reactionName).toBe('getup_front');
 // The old car moves into capsule range after the ignored reference cleared.
 body.setTranslation(pose,true);sim.world.step();
 expect(intersects()).toBe(false);
 expectStableStanding(scene);
});

// +180 (ignored physical entity) can clear while bit 63 still excludes
// the retained ride (+708). Use the live sweep and gravity.
async function jumpScene(id=492){
 const scene=await setup(id,.2,'standing'),{sim,ped,vehicle}=scene;
 const pose=vehicle.body.translation();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.525,0));
 sim.world.step();ped.frozen=false;
 const origin=()=>{const {x,y,z}=ped.actor.player.position;return {x,y:y+1,z};};
 const strike=(car=vehicle)=>{
  const {x,y,z}=ped.actor.player.position,body=car.body;
  body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  body.setTranslation({x:x+pose.x,y:y+pose.y,z:z+pose.z},true);
  body.setLinvel({x:0,y:0,z:-7},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  expect(getUpPedTouchesVehicle(origin(),car)).toBe(true);
  scene.tick();
 };
 return {...scene,origin,strike};
}

test('a fast JumpOut still skips its own car after bounds separate, but accepts another moving hull',async()=>{
 const {sim,crowd,ped,vehicle,cars,tick,uncover,strike}=await jumpScene();
 if(!(vehicle instanceof WorldCar))throw new Error('Expected a Greenwood');
 ped.lastVehicle=vehicle;
 crowd.rollOut(ped,{x:12,z:0},'car_rollout_lhs',.1);
 expect(ped.ignoredVehicle?.body===vehicle.body).toBe(true);
 uncover();tick();tick();
 expect(ped.groundContactDue).toBe(true);
 expect(ped.actor.player.position.x).toBeGreaterThan(.25);
 expect(ped.impulse.x).toBeGreaterThan(5);
 expect(ped.ignoredVehicle===undefined).toBe(true);
 strike();
 // Ordinary SimpleFall contact would set +180 even with no injury.
 const retained=ped.jumpVehicle?.body,firstIgnored=ped.ignoredVehicle?.body;
 const other=new WorldCar(sim,new Scene(),vehicle.assets,{x:25,y:0,z:0},road);
 cars.push(other);
 strike(other);
 expect({
  firstExcluded:firstIgnored===undefined,secondAccepted:ped.ignoredVehicle?.body===other.body,
  firstRetained:retained===vehicle.body&&ped.jumpVehicle?.body===vehicle.body,
 }).toEqual({firstExcluded:true,secondAccepted:true,firstRetained:true});
 expect(ped.health).toBe(100);
});

test('slow grounded JumpOut releases both references on base-model clearance before GetUp',async()=>{
 const {sim,crowd,ped,vehicle,tick,origin}=await jumpScene();
 ped.lastVehicle=vehicle;
 crowd.rollOut(ped,{x:0,z:0},'car_rollout_rhs');
 tick();tick();tick();tick();
 expect(ped.groundContactDue).toBe(true);
 expect(getUpPedTouchesVehicle(origin(),vehicle)).toBe(true);
 expect(ped.ignoredVehicle?.body===vehicle.body).toBe(true);
 expect(ped.jumpVehicle?.body===vehicle.body).toBe(true);
 const at=vehicle.body.translation();
 vehicle.body.setTranslation({...at,z:at.z+.5},true);sim.world.step();
 expect(pedWithinVehicleBounds(origin(),vehicle)).toBe(true);
 expect(getUpPedTouchesVehicle(origin(),vehicle)).toBe(false);
 tick();tick();
 expect(ped.view.reactionName).toBe('car_rollout_rhs');
 expect(ped.ignoredVehicle===undefined).toBe(true);
 expect(ped.jumpVehicle===undefined).toBe(true);
 expect(ped.lastVehicle===vehicle).toBe(true);
});

test('an airborne knocked-off rider keeps the bike pair until a slow landing',async()=>{
 const {crowd,ped,vehicle,tick,uncover}=await jumpScene(522);
 if(!(vehicle instanceof WorldBike))throw new Error('Expected an NRG');
 ped.lastVehicle=vehicle;
 crowd.knockOffBike(ped,vehicle,'ko_skid_front',{x:1,y:3,z:0});
 // 0818 accepts a healthy rider in SimpleFall immediately, even near the road.
 expect(ped.health).toBe(100);
 expect(crowd.isPedInAir(ped)).toBe(true);
 uncover();tick();tick();
 expect(ped.air?.vz).toBeGreaterThan(0);
 expect(crowd.isPedInAir(ped)).toBe(true);
 expect(ped.ignoredVehicle===undefined).toBe(true);
 expect(ped.jumpVehicle?.body===vehicle.body).toBe(true);
 for(let i=0;i<60&&ped.air;i++)tick();
 expect(ped.air).toBeUndefined();
 expect(crowd.isPedInAir(ped)).toBe(false);
 tick();tick();
 expect(ped.groundContactDue).toBe(true);
 expect(ped.jumpVehicle===undefined).toBe(true);
 expect(ped.lastVehicle===vehicle).toBe(true);
});

test.each([
 {model:522,height:1.25,distance:2.8,arrest:true},
 {model:522,height:2.1,distance:2.8,arrest:false},
 {model:522,height:1.25,distance:3.1,arrest:false},
 {model:596,height:1.25,distance:2.8,arrest:false},
 {model:596,height:0,distance:2.8,arrest:false},
])('script arrest after leaving $model at height $height and distance $distance',async({model,height,distance,arrest})=>{
 const {sim,crowd,ped,vehicle,tick,uncover}=await jumpScene(model);
 const cop=(await crowd.spawnScripted('MALE01',{x:-distance,y:0,z:0},0,false,6))!;
 cop.collisionWait=undefined;
 crowd.resolveScriptPed=handle=>handle===ped.id?ped:undefined;
 if(height)crowd.placeScriptedPed(ped,{x:0,y:height,z:0});
 sim.world.step();
 ped.lastVehicle=vehicle;
 // 0x68fe00 checks SimpleFall separately from horizontal and vertical reach.
 // A knock-off qualifies even above the road. Voluntary JumpOut never does.
 const velocity={x:6,y:0,z:0};
 if(vehicle instanceof WorldBike)crowd.knockOffBike(ped,vehicle,'ko_skid_front',velocity);
 else crowd.rollOut(ped,velocity,'car_rollout_lhs',.1);
 uncover();
 expect(crowd.isPedInAir(ped)).toBe(height>0);
 expect(ped.down).toBeGreaterThan(0);
 crowd.giveOrder(cop,{kind:'arrestPed',target:ped.id});
 tick();
 expect(ped.health).toBe(100);
 expect(cop.order?.kind).toBe('arrestPed');
 expect(!!ped.arrested).toBe(arrest);
 expect(cop.view.reactionName==='arrestgun').toBe(arrest);
 expect(ped.down>99).toBe(arrest);
});

// ApplyAirResistance damps the entire vector after gravity. Integrate
// separately from the actor to catch missing drag or a second impulse.
function airStep(v:{x:number;y:number;z:number}){
 const y=v.y-20/60;
 const drag=(1-Math.hypot(v.x,y,v.z)/(50*175))**(50/60);
 return {x:v.x*drag,y:y*drag,z:v.z*drag};
}

test('a knocked-off motorcyclist loses speed on both horizontal axes with full-vector drag',async()=>{
 const {crowd,ped,vehicle,tick,uncover}=await jumpScene(522);
 if(!(vehicle instanceof WorldBike))throw new Error('Expected an NRG');
 const velocity={x:8,y:7,z:-6};
 crowd.knockOffBike(ped,vehicle,'ko_skid_back',velocity);
 uncover();
 let v=velocity,x=0,z=0;
 for(let i=0;i<20;i++){
  v=airStep(v);x+=v.x/60;z+=v.z/60;
  tick();
 }
 expect(ped.air?.h?.x).toBeCloseTo(v.x,5);
 expect(ped.air?.h?.z).toBeCloseTo(v.z,5);
 expect(ped.air?.vz).toBeCloseTo(v.y,5);
 expect(ped.actor.player.position.x).toBeCloseTo(x,3);
 expect(ped.actor.player.position.z).toBeCloseTo(z,3);
});

test.each([6,0,-2])('a car JumpOut above the road keeps XYZ velocity and defers GetUp (vertical speed %i)',async y=>{
 const {sim,crowd,ped,vehicle,tick,duration}=await jumpScene();
 const feet={x:0,y:12,z:0},velocity={x:9,y,z:0};
 vehicle.body.setTranslation({x:-2,y:feet.y+1,z:0},true);
 crowd.placeScriptedPed(ped,feet);
 sim.world.step();
 ped.lastVehicle=vehicle;
 crowd.rollOut(ped,velocity,'car_rollout_rhs',.1);
 expect(ped.air?.vz).toBe(y);
 expect(crowd.isPedInAir(ped)).toBe(true);
 let frames=0,v=velocity,x=0,height=feet.y;
 while(ped.air&&frames<120){
  v=airStep(v);x+=v.x/60;height+=v.y/60;
  expect(ped.health).toBe(100);
  tick();frames++;
  expect(ped.view.reactionName??'').not.toMatch(/^getup/);
  expect(ped.down).toBeGreaterThanOrEqual(duration);
  if(frames===12){
   expect(crowd.isPedInAir(ped)).toBe(true);
   expect(ped.actor.player.position.x).toBeCloseTo(x,3);
   expect(ped.actor.player.position.y).toBeCloseTo(height,3);
  }
 }
 expect(frames).toBeGreaterThan(55);
 expect(ped.groundContactDue).toBe(true);
 expect(ped.actor.player.position.y).toBeCloseTo(0,1);
 expect(ped.actor.player.position.x).toBeCloseTo(x,1);
 expect(ped.air).toBeUndefined();
 expect(crowd.isPedInAir(ped)).toBe(false);
 const damage=landingDamage(v.y);
 expect(damage).toBeGreaterThan(0);
 expect(ped.health).toBeCloseTo(100-damage,3);
 expect(ped.lastWeaponDamage).toBe(54);
 expect(ped.lastDamagedBy).toBeUndefined();
 for(let i=0;i<60&&ped.view.reactionName!=='getup_front';i++)tick();
 expect(ped.view.reactionName).toBe('getup_front');
 expect(ped.health).toBeCloseTo(100-damage,3);
});

test.each([undefined,0,.000001,.02])('a street-level JumpOut clears the fender and slides (vertical speed %s)',async y=>{
 const {crowd,ped,vehicle,tick,intersects,origin}=await jumpScene();
 expect(intersects()).toBe(true);
 expect(getUpPedTouchesVehicle(origin(),vehicle)).toBe(true);
 ped.lastVehicle=vehicle;
 crowd.rollOut(ped,{x:9,y,z:0},'car_rollout_lhs',.1);
 // Even a small positive suspension bounce should preserve the slide.
 if(!y)expect(ped.air).toBeUndefined();
 for(let i=0;i<12;i++)tick();
 expect(ped.air).toBeUndefined();
 expect(ped.groundContactDue).toBe(true);
 expect(ped.view.reactionName).toBe('car_rollout_lhs');
 expect(ped.actor.player.position.y).toBeCloseTo(0,1);
 expect(ped.actor.player.position.x).toBeGreaterThan(1);
 expect(ped.actor.player.position.x).toBeLessThan(1.8);
 expect(getUpPedTouchesVehicle(origin(),vehicle)).toBe(false);
 expect(ped.health).toBe(100);
});

test.each([
 {clip:'car_rollout_lhs',vx:12,vz:0,x:4.5,z:2.9},
 {clip:'car_rollout_lhs',vx:0,vz:12,x:1.7,z:5.2},
 {clip:'car_rollout_rhs',vx:0,vz:12,x:-2,z:4.8},
] as const)('grounded $clip steers the inherited ($vx,$vz) m/s toward authored motion',async row=>{
 const {crowd,ped,vehicle,tick,uncover}=await jumpScene();
 ped.lastVehicle=vehicle;
 expect(ped.actor.player.heading).toBe(0);
 crowd.rollOut(ped,{x:row.vx,y:0,z:row.vz},row.clip,.1);
 uncover();
 // At heading zero +Z is forward. The first step inherits car speed.
 // Subsequent 25 m/s² corrections limit the combined change to 25/60
 // per step, plus a small allowance for drag and the ground sweep.
 let vx:number=row.vx,vz:number=row.vz;
 for(let i=0;i<36;i++){
  const before=ped.actor.player.position;
  tick();
  const at=ped.actor.player.position;
  const x=(at.x-before.x)*60,z=(at.z-before.z)*60;
  expect(Math.hypot(x-vx,z-vz)).toBeLessThan(i===0?.06:.46);
  vx=x;vz=z;
  if(i===11){
   const along=row.vx?at.x:at.z;
   const across=row.vx?at.z:row.clip==='car_rollout_rhs'?-at.x:at.x;
   expect(along).toBeGreaterThan(1.9);
   expect(across).toBeGreaterThan(.2);
  }
 }
 // Integrating the published root deltas plus the decaying carry
 // through .45 s puts the actor here at clip time .70 s (±.5 m).
 expect(ped.actor.player.position.x).toBeCloseTo(row.x,0);
 expect(ped.actor.player.position.z).toBeCloseTo(row.z,0);
 expect(ped.view.reactionName).toBe(row.clip);
});

test('an airborne passenger landing during the rollout keeps sliding, then slows',async()=>{
 const {crowd,ped,vehicle,tick}=await jumpScene();
 ped.lastVehicle=vehicle;
 crowd.rollOut(ped,{x:12,y:2,z:0},'car_rollout_lhs',.1);
 // This short ballistic hop stays within the InAir ground probe throughout.
 expect(ped.air?.vz).toBe(2);
 expect(crowd.isPedInAir(ped)).toBe(false);
 let height=0;
 for(let i=0;i<24&&ped.air;i++){
  tick();height=Math.max(height,ped.actor.player.position.y);
  expect(crowd.isPedInAir(ped)).toBe(false);
 }
 expect(height).toBeGreaterThan(.05);
 expect(ped.groundContactDue).toBe(true);
 expect(ped.air).toBeUndefined();
 const at=ped.actor.player.position.x;
 expect(at).toBeGreaterThan(1);
 for(let i=0;i<6;i++)tick();
 const slide=ped.actor.player.position.x-at;
 expect(slide).toBeGreaterThan(.5);
 expect(slide).toBeLessThan(1.2);
 for(let i=0;i<6;i++)tick();
 expect(ped.actor.player.position.x-at-slide).toBeLessThan(slide);
 expect(ped.view.reactionName).toBe('car_rollout_lhs');
 expect(ped.health).toBe(100);
});

test('a street-level rollout crossing a ledge starts falling before GetUp',async()=>{
 const {sim,ped,vehicle,crowd,tick,uncover}=await setup(492,.2,'standing');
 // A short upper roadway ends 1.5 m ahead. The next solid surface is 12 m below.
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(50,.5,50).setTranslation(-48.5,-.525,0));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(50,.5,50).setTranslation(0,-12.525,0));
 sim.world.step();
 ped.frozen=false;ped.lastVehicle=vehicle;
 crowd.rollOut(ped,{x:12,z:0},'car_rollout_lhs',.1);
 uncover();
 for(let i=0;i<5;i++)tick();
 expect(ped.groundContactDue).toBe(true);
 expect(crowd.isPedInAir(ped)).toBe(false);
 for(let i=0;i<15;i++)tick();
 expect(ped.actor.player.position.x).toBeGreaterThan(2);
 expect(ped.groundContactDue).toBe(false);
 expect(crowd.isPedInAir(ped)).toBe(true);
 const start=ped.actor.player.position;
 for(let i=0;i<20;i++)tick();
 // Retain horizontal travel and accelerate downward past the 5 m/s ground probe.
 expect(ped.actor.player.position.x-start.x).toBeGreaterThan(2);
 expect(ped.actor.player.position.y-start.y).toBeLessThan(-2);
 for(let i=0;i<70&&!ped.groundContactDue;i++){
  expect(ped.view.reactionName??'').not.toMatch(/^getup/);
  expect(ped.health).toBe(100);
  tick();
 }
 expect(ped.groundContactDue).toBe(true);
 expect(ped.actor.player.position.y).toBeCloseTo(-12,1);
 expect(crowd.isPedInAir(ped)).toBe(false);
 expect(ped.health).toBeLessThan(100);
 expect(ped.lastWeaponDamage).toBe(54);
});

test.each([0,12])('a wall cancels the blocked rollout speed at height %i',async height=>{
 const {sim,ped,vehicle,crowd,tick,uncover}=await jumpScene();
 const wall=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,30,20).setTranslation(1.4,0,0));
 if(height)crowd.placeScriptedPed(ped,{x:0,y:height,z:0});
 sim.world.step();
 ped.lastVehicle=vehicle;
 crowd.rollOut(ped,{x:12,z:0},'car_rollout_lhs',.1);
 uncover();
 for(let i=0;i<8;i++)tick();
 const contact=ped.actor.player.position;
 expect(contact.x).toBeCloseTo(.875,1);
 for(let i=0;i<4;i++)tick();
 const stopped=ped.actor.player.position;
 expect(stopped.x).toBeCloseTo(contact.x,2);
 expect(crowd.isPedInAir(ped)).toBe(height>0);
 if(!height)expect(stopped.z).toBeGreaterThan(contact.z);
 else expect(stopped.y).toBeLessThan(contact.y);
 // Remove the obstacle to distinguish a stopped slide from a continuously
 // blocked sweep. Only a fresh clip correction can move into the wall now.
 sim.world.removeCollider(wall,true);sim.world.step();
 tick();
 const resumed=(ped.actor.player.position.x-stopped.x)*60;
 expect(Math.abs(resumed)).toBeLessThan(1);
});

test('a 75 m JumpOut transitions to free fall and kills the passenger once at landing',async()=>{
 const {sim,crowd,ped,vehicle,tick}=await jumpScene();
 const killed=vi.fn();crowd.onKill=killed;
 vehicle.body.setTranslation({x:-2,y:76,z:0},true);
 crowd.placeScriptedPed(ped,{x:0,y:75,z:0});
 sim.world.step();
 ped.lastVehicle=vehicle;
 crowd.rollOut(ped,{x:4,y:0,z:0},'car_rollout_lhs',.1);
 let falling=false;
 for(let i=0;i<240&&ped.air;i++){
  expect(ped.health).toBe(100);
  tick();
  falling||=ped.view.reactionName==='fall_fall';
  expect(ped.view.reactionName??'').not.toMatch(/^getup/);
 }
 expect(falling).toBe(true);
 expect(ped.actor.player.position.y).toBeCloseTo(0,1);
 expect(ped.air).toBeUndefined();
 expect(ped.health).toBe(0);
 expect(ped.lastWeaponDamage).toBe(54);
 expect(ped.lastDamagedBy).toBeUndefined();
 expect(killed.mock.calls[0][0]).toMatchObject({byPlayer:false});
 for(let i=0;i<120;i++)tick();
 expect(killed).toHaveBeenCalledTimes(1);
 expect(ped.down).toBe(Infinity);
 expect(ped.stuckUnderCar).toBe(false);
});

test('a deleted car drops its active jump pair without querying the invalid body',async()=>{
 const {crowd,ped,vehicle,cars,tick}=await jumpScene();
 ped.lastVehicle=vehicle;
 crowd.rollOut(ped,{x:12,z:0},'car_rollout_lhs');
 expect(ped.jumpVehicle?.body===vehicle.body).toBe(true);
 cars.length=0;vehicle.dispose();
 tick();tick();
 expect(ped.ignoredVehicle===undefined).toBe(true);
 expect(ped.jumpVehicle===undefined).toBe(true);
});

test.each([true,false])('a queued street passenger exit retains the correct car through reboarding, jumping = %s',async moving=>{
 const {crowd,ped,vehicle,sim,cars}=await jumpScene();
 if(!(vehicle instanceof WorldCar))throw new Error('Expected a Greenwood');
 const entry=new CarEntry(sim,new VehicleAnimationLibrary('unloaded:'));
 entry.crowd=crowd;
 const ride=async(car:WorldCar,jump:boolean)=>{
  const rider={...crowd.boardPassenger(ped.id)!,seat:1 as const};
  entry.car=car;entry.phase='seated';entry.stepPassengers(0);
  entry.passengers.push(rider);
  if(jump){
   car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
   car.body.setLinvel({x:12,y:0,z:0},true);
  }
  const restored=new Promise<typeof ped|undefined>(resolve=>{
   entry.onPassengerRestored=(_,actor)=>resolve(actor as typeof ped|undefined);
  });
  expect(entry.requestPassengerExit(rider)).toBe(true);
  expect(entry.passengerExiting(rider)).toBe(true);
  entry.stepPassengers(1/60);
  const passenger=await restored;
  expect(entry.passengerExiting(rider)).toBe(false);
  expect(passenger?.id).toBe(ped.id);
  expect(passenger?.view.reactionName==='car_rollout_rhs').toBe(jump);
  expect(passenger?.lastVehicle===car).toBe(true);
  const expected=jump?car.body:undefined;
  expect(passenger?.jumpVehicle?.body===expected).toBe(true);
  expect(passenger?.ignoredVehicle?.body===expected).toBe(true);
 };
 await ride(vehicle,moving);
 const other=new WorldCar(sim,new Scene(),vehicle.assets,{x:5,y:0,z:0},road);
 cars.push(other);
 await ride(other,false);
});

test.each(['floor','raised','sensor','auxiliary'] as const)('same-body support probe under a pinning car: %s',async kind=>{
 const scene=await setup(),{sim,ped,vehicle,tick,intersects}=scene;
 const body=vehicle.body,pose=body.translation();
 // Preserve the nose overlap and move one rear COL sphere to act as a platform.
 // The auxiliary control uses an unregistered handling shape on the very same body.
 const rear=Array.from({length:body.numColliders()},(_,i)=>body.collider(i))
  .filter(c=>isVehicleCollisionPart(c)&&c.shapeType()===RAPIER.ShapeType.Ball)
  .reduce((a,b)=>a.translation().z>b.translation().z?a:b);
 const platform=kind==='auxiliary'?sim.world.createCollider(RAPIER.ColliderDesc.ball(.5),body):rear;
 const height=kind==='raised'?.2:0;
 platform.setTranslationWrtParent({x:-pose.x,y:height-platform.radius()-pose.y,z:-pose.z});
 if(kind==='sensor')platform.setSensor(true);
 sim.world.step();
 expect(isVehicleCollisionPart(platform)).toBe(kind!=='auxiliary');
 const ray=new RAPIER.Ray({x:0,y:.3,z:0},{x:0,y:-1,z:0});
 const hit=platform.castRayAndGetNormal(ray,.6,true);
 expect(hit?.timeOfImpact).toBeCloseTo(.3-height);
 expect(hit?.normal.y).toBeCloseTo(1);
 expect(intersects()).toBe(true);
 tick();tick();
 expect(ped.stuckUnderCar).toBe(kind!=='floor');
 expect(ped.view.reactionName).toBe(kind==='floor'?'getup_front':'ko_skid_back');
 if(kind==='floor')expectStableStanding(scene);
});

test.each([.45,.7])('the underside of a Greenwood at height %f does not count as a floor',async height=>{
 const {sim,ped,vehicle,tick,intersects}=await setup();
 vehicle.body.setTranslation({x:0,y:height,z:0},true);sim.world.step();
 expect(intersects()).toBe(true);
 const ray=new RAPIER.Ray({x:0,y:.3,z:0},{x:0,y:-1,z:0});
 const hit=sim.world.castRayAndGetNormal(ray,.6,true,undefined,undefined,ped.collider,ped.body);
 expect(hit?.collider.parent()?.handle).toBe(vehicle.body.handle);
 // At .45 the ray starts inside a hull sphere. At .7 it sees the underside
 // mesh .2 above the feet even though the reported normal points up.
 expect(hit?.timeOfImpact).toBeCloseTo(height===.45?0:.1);
 if(height===.7)expect(hit?.normal.y).toBeCloseTo(1);
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 expect(ped.view.reactionName).toBe('ko_skid_back');
});

test.each([true,false])('only solid scenery obstructs the final standing capsule (sensor = %s)',async sensor=>{
 const scene=await setup(),{sim,ped,tick,uncover,duration}=scene;
 uncover();
 const blocker=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.1,.5).setTranslation(0,1.45,0).setSensor(sensor));
 sim.world.step();tick();tick();
 expect(ped.view.reactionName).toBe('getup_front');
 if(!sensor){
  for(let i=0;i<Math.ceil(duration*60)+2;i++)tick();
  expect(ped.down).toBeGreaterThan(0);
  expect(ped.collider.shapeType()).toBe(RAPIER.ShapeType.Ball);
  expect(ped.stuckUnderCar).toBe(false);
  sim.world.removeCollider(blocker,true);sim.world.step();
 }
 expectStableStanding(scene);
});

test('disabled controls apply 1000 run-over damage once per game frame, spending armour first',async()=>{
 const {ped,crowd,tick,vehicle}=await setup();
 crowd.playerControlsDisabled=()=>true;
 ped.health=2200;ped.armour=50;
 tick();expect(ped.health).toBe(2200);
 tick();expect(ped.health).toBe(1250);expect(ped.armour).toBe(0);
 expect(ped.lastWeaponDamage).toBe(50);
 expect(ped.lastDamagedBy?.car===vehicle).toBe(true);
 tick();expect(ped.health).toBe(1250);
 tick();expect(ped.health).toBe(250);
 crowd.playerControlsDisabled=()=>false;
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 expect(ped.health).toBe(250);
});

test('the first hull in the sector scan receives credit, regardless of fleet iteration order',async()=>{
 const {sim,crowd,ped,vehicle,cars,tick}=await setup();
 if(!(vehicle instanceof WorldCar))throw new Error('Expected a Greenwood');
 const other=new WorldCar(sim,new Scene(),vehicle.assets,vehicle.body.translation(),road);
 cars.push(other);
 other.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 sim.world.step();
 const index=new VehicleScanIndex(()=>vehicle.assets.collision.bounds);
 index.add(vehicle);index.add(other);
 expect(index.scan({x:0,y:0},.25).map(v=>v.body.handle)).toEqual([other.body.handle,vehicle.body.handle]);
 crowd.scanVehicles=(p,r)=>index.scan(p,r);
 crowd.playerControlsDisabled=()=>true;
 ped.health=2200;
 tick();tick();
 expect(ped.lastDamagedBy?.car===other).toBe(true);
 index.step();
 tick();tick();
 expect(ped.lastDamagedBy?.car===vehicle).toBe(true);
 expect(ped.health).toBe(200);
});

test.each(['collision proof','torso vest'])('%s prevents injury without releasing the trapped ped',async proof=>{
 const {ped,crowd,tick}=await setup();
 crowd.playerControlsDisabled=()=>true;
 if(proof==='torso vest')ped.bulletProofVest=true;
 else ped.proofs={bullet:false,fire:false,explosion:false,melee:false,collision:true};
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 expect(ped.health).toBe(100);
 expect(ped.lastWeaponDamage).toBeUndefined();
});

test('player-only damage checks the pinning driver and credits the vehicle exactly once',async()=>{
 const {ped,crowd,tick,vehicle}=await setup();
 crowd.playerControlsDisabled=()=>true;
 ped.onlyDamagedByPlayer=true;
 const killed=vi.fn();crowd.onKill=killed;
 tick();tick();
 expect(ped.health).toBe(100);
 expect(ped.lastDamagedBy).toBeUndefined();
 if(!(vehicle instanceof WorldCar))throw new Error('Expected a Greenwood');
 vehicle.setPlayerInAsPassenger(1);
 tick();tick();
 expect(ped.health).toBe(100);
 expect(ped.lastDamagedBy).toBeUndefined();
 vehicle.setPlayerOutAsPassenger({x:30,y:0,z:0});
 vehicle.setPedInAsDriver();
 tick();tick();tick();tick();
 expect(ped.health).toBe(0);
 expect(ped.stuckUnderCar).toBe(false);
 expect(ped.lastWeaponDamage).toBe(50);
 expect(ped.lastDamagedBy?.car===vehicle).toBe(true);
 expect(killed).toHaveBeenCalledTimes(1);
 expect(killed.mock.calls[0][0]).toMatchObject({byPlayer:false,byPlayerVehicle:true});
});

test('immediate task clear releases a trapped scripted fall before another damage frame',async()=>{
 const {crowd,ped,tick}=await setup();
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 crowd.clearTasks(ped,'immediate');
 expect(ped.stuckUnderCar).toBe(false);
 expect(ped.down).toBe(0);
 expect(ped.view.reactionName).toBeUndefined();
 expect(ped.collider.shapeType()).toBe(RAPIER.ShapeType.Capsule);
 expect(ped.body.translation().y).toBeCloseTo(.9);
 crowd.playerControlsDisabled=()=>true;
 tick();tick();
 expect(ped.health).toBe(100);
 expect(ped.down).toBe(0);
});

test('ordinary clear drops pending orders but waits for the pinned recovery to finish',async()=>{
 const {crowd,ped,tick,uncover,duration}=await setup();
 tick();tick();
 crowd.giveOrder(ped,{kind:'standStill',seconds:5});
 crowd.clearTasks(ped,'ordinary');
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 expect(ped.view.reactionName).toBe('ko_skid_back');
 uncover();tick();tick();
 expect(ped.view.reactionName).toBe('getup_front');
 for(let i=0;i<Math.ceil(duration*60)+2;i++)tick();
 expect(ped.down).toBe(0);
 expect(crowd.hasScriptTask(ped)).toBe(false);
});

test('a second scripted fall waits behind a pinned get-up and runs once the first finishes',async()=>{
 const {crowd,ped,tick,uncover,duration}=await setup();
 tick();tick();
 crowd.giveOrder(ped,{kind:'standStill',seconds:5});
 crowd.giveOrder(ped,{kind:'fallAndGetUp',clip:'ko_spin_r',lieMs:400});
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 expect(ped.view.reactionName).toBe('ko_skid_back');
 uncover();tick();tick();
 expect(ped.view.reactionName).toBe('getup_front');
 for(let i=0;i<Math.ceil(duration*60)+2;i++)tick();
 expect(ped.stuckUnderCar).toBe(false);
 expect(ped.view.reactionName).toBe('ko_spin_r');
 expect(ped.down).toBeGreaterThan(0);
});

test.each(['release','immediate clear'])('evasive dive turns once before a blocked recovery, then %s',async end=>{
 const {sim,crowd,ped,vehicle,tick,uncover,duration,intersects}=await setup(492,.1,'standing');
 const pose=vehicle.body.translation();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.525,0));
 uncover();ped.frozen=false;
 crowd.giveOrder(ped,{kind:'diveAndGetUp',x:1,y:0,seconds:.5});
 for(let i=0;i<60&&ped.view.reactionName!=='ev_dive';i++)tick();
 expect(ped.view.reactionName).toBe('ev_dive');
 const actor=ped.actor.player,heading=actor.heading;
 expect(heading).toBeCloseTo(Math.PI/2,1);
 for(let i=0;i<Math.ceil(ped.view.reactionDuration('ev_dive')!*60)+2;i++)tick();
 expect(actor.position.x).toBeGreaterThan(6);
 expect(actor.heading).toBeCloseTo(heading);
 expect(ped.stuckUnderCar).toBeFalsy();
 // Bring the parked car over the landing spot during the scripted half-second pause.
 const feet=actor.position;
 vehicle.body.setTranslation({x:pose.x+feet.x,y:pose.y+feet.y,z:pose.z+feet.z},true);sim.world.step();
 expect(intersects(.25,feet.y+1,feet.x,feet.z)).toBe(true);
 for(let i=0;i<40;i++)tick();
 expect(ped.stuckUnderCar).toBe(true);
 expect(ped.view.reactionName).toBe('ev_dive');
 expect(actor.heading).toBeCloseTo(heading-Math.PI/2);
 if(end==='release'){
  uncover();tick();tick();
  expect(ped.view.reactionName).toBe('getup_front');
  expect(actor.heading).toBeCloseTo(heading-Math.PI/2);
 }else crowd.clearTasks(ped,'immediate');
 expect(ped.stuckUnderCar).toBe(false);
 for(let i=0;i<Math.ceil(duration*60)+4;i++)tick();
 expect(ped.down).toBe(0);
 expect(crowd.hasScriptTask(ped)).toBe(false);
});

test.each(['bullet','fire'] as const)('fatal %s damage aborts a pinned get-up and leaves the corpse down',async kind=>{
 const {crowd,ped,tick,uncover}=await setup();
 tick();tick();
 expect(ped.stuckUnderCar).toBe(true);
 const weapon=kind==='bullet'?22:37;
 crowd.damageCollider(ped.collider.handle,200,{x:1,z:0},kind,{weapon,piece:3});
 expect(ped.health).toBe(0);
 uncover();tick();tick();
 expect(ped.stuckUnderCar).toBe(false);
 expect(ped.down).toBe(Infinity);
 expect(ped.lastWeaponDamage).toBe(weapon);
 expect(ped.view.reactionName).not.toBe('getup_front');
});

test('a real Greenwood impact marks the striking car as ignored until the actor and vehicle separate',async()=>{
 const {ped,vehicle,tick,uncover}=await setup(492,.2,'standing');
 const body=vehicle.body;
 expect(ped.lastVehicle).toBeUndefined();
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 body.setLinvel({x:0,y:0,z:-7},true);
 ped.frozen=false;
 tick();
 expect(ped.health).toBe(70);
 expect(ped.down).toBeGreaterThan(0);
 expect(ped.lastDamagedBy?.car===vehicle).toBe(true);
 expect(ped.ignoredVehicle?.body===body).toBe(true);
 expect(ped.lastVehicle).toBeUndefined();
 body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 uncover();tick();
 expect(ped.ignoredVehicle).toBeUndefined();
 expect(ped.down).toBeGreaterThan(0);
});

test('a command queued during an impact cannot orphan the replaced kill task’s retaliation',async()=>{
 const {ped,crowd,vehicle,tick,uncover}=await setup(492,.2,'standing');
 crowd.resolveScriptPed=()=>'player';
 crowd.giveOrder(ped,{kind:'killPed',target:1,seconds:5});
 vehicle.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 vehicle.body.setLinvel({x:0,y:0,z:-7},true);
 tick();
 expect(ped.down).toBeGreaterThan(0);
 expect(ped.retaliate).toBeGreaterThan(0);
 vehicle.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 uncover();
 crowd.giveOrder(ped,{kind:'standStill',seconds:5});
 crowd.clearTasks(ped,'immediate');
 tick();
 expect(ped.down).toBe(0);
 expect(crowd.hasScriptTask(ped)).toBe(false);
 expect(ped.retaliate).toBe(0);
});

test('an immediate clear stops the dragged-out pose of a pinned driver',async()=>{
 const {crowd,ped,tick}=await setup(492,.1,'standing');
 const key='car_jackedlhs',pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const clip=pack.animations.find(a=>a.name.toLowerCase()===key)!;
 const stood=vi.fn();
 crowd.layDragged(ped,{key,clip},stood);
 for(let i=0;i<45;i++)tick();
 expect(ped.stuckUnderCar).toBe(true);
 expect(ped.view.reactionName).toBe('dragged:car_jackedlhs');
 crowd.clearTasks(ped,'immediate');
 expect(ped.stuckUnderCar).toBe(false);
 expect(ped.down).toBe(0);
 expect(ped.view.reactionName).toBeUndefined();
 expect(stood).not.toHaveBeenCalled();
});

test.each([.31,.48,.53,4])('a %f m passive drop only enters the air beyond the support line',async height=>{
 const {sim,crowd,ped,tick,uncover}=await setup(492,.2,'standing');
 uncover();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(8,.5,8).setTranslation(1.5,-.5,2));
 sim.world.step();
 ped.frozen=false;
 crowd.placeScriptedPed(ped,{x:0,y:height,z:0});
 crowd.noteEvent(ped,15);
 tick();
 const fall=height>.5;
 expect(crowd.isPedInAir(ped)).toBe(fall);
 expect(ped.highestEvent).toEqual(fall?{type:33,priority:61}:{type:15,priority:35});
 crowd.clearMissionEvents();
 let landed=false;
 for(let i=0;i<50;i++){
  tick();
  expect(ped.highestEvent?.type).not.toBe(33);
  if(ped.landing!==undefined)landed=true;
 }
 expect(landed).toBe(fall);
 expect(crowd.isPedInAir(ped)).toBe(false);
 expect(ped.actor.player.position.y).toBeCloseTo(0,1);
});

test('deep water interrupts a passive drop and records the transition once',async()=>{
 const {crowd,ped,tick,uncover}=await setup(492,.2,'standing');
 uncover();ped.frozen=false;crowd.waterLevel=()=>0;
 crowd.placeScriptedPed(ped,{x:0,y:4,z:0});
 tick();
 expect(crowd.isPedInAir(ped)).toBe(true);
 expect(ped.highestEvent?.type).toBe(33);
 for(let i=0;i<60&&!ped.drowning;i++)tick();
 expect(ped.drowning).toBeDefined();
 expect(ped.highestEvent).toEqual({type:66,priority:62});
 expect(crowd.isPedInAir(ped)).toBe(false);
 expect(ped.landing).toBeUndefined();
 crowd.clearMissionEvents();tick();
 expect(ped.highestEvent).toBeUndefined();
 expect(crowd.isPedInAir(ped)).toBe(false);
});

test('an evasive step backs away on the clip, recovers part of the distance and keeps sway in the pose',async()=>{
 const {sim,ped,tick,uncover}=await setup(492,.1,'standing');
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.525,0));
 uncover();ped.frozen=false;
 const actor=ped.actor.player;
 actor.heading=0;
 ped.evade={kind:'step',phase:'turn',time:0,heading:0,avoid:{x:0,z:-1},byPlayer:true};
 tick();
 expect(ped.view.reactionName).toBe('ev_step');
 const sample=(frames:number)=>{
  for(let i=0;i<frames;i++)tick();
  return actor.position.z;
 };
 const launch=sample(4),first=sample(12),peak=sample(24),end=sample(25);
 expect(launch).toBeLessThan(-.02);
 expect(launch).toBeGreaterThan(-.08);
 expect(first).toBeLessThan(-.6);
 expect(peak).toBeLessThan(-1.2);
 expect(end-peak).toBeCloseTo(.448,2);
 expect(ped.evade).toBeUndefined();
 expect(actor.position.x).toBeCloseTo(0,3);
 for(const clip of ['ev_step','ev_dive']){
  const root=ped.view.reactionClipMotion(clip,0,.2);
  expect(root.x).toBe(0);expect(root.y).not.toBe(0);
 }
});
