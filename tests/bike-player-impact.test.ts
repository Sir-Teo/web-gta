import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {readDff} from '../src/assets/dff';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {handlingForWorldVehicle,readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {readVehicleAnimGroups,vehicleAnimation} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {BikeMount} from '../src/simulation/BikeMount';
import {carsStrikePlayer} from '../src/simulation/playerCarHit';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
const data=(name:string)=>readFileSync('public/play/world/files/vehicles/'+name,'utf8');
const definitions=readVehicleIde(data('vehicles.ide')).records,cfg=readHandling(data('handling.cfg'));
const groups=readVehicleAnimGroups(cfg.supplements),bikes=readBikeHandling(cfg.supplements);

// Exercise the shipped frame hierarchy, wheel geometry and lower-case
// clip lookup with a real Rapier world and no renderer or HTTP requests.
async function setup(id=522){
 const vehicle=definitions.find(v=>v.id===id)!;
 const model=readDff(await publishedArchiveEntry(vehicle.model.toLowerCase()+'.dff'));
 const row=handlingForWorldVehicle(cfg.records.find(r=>r.name===vehicle.handling)!);
 const handling=prepareHandling(row,FIXED_BIKE_HANDLING_IDS[row.name]);
 const animGroup=groups.get(handling.values.animationGroup)!;
 const sim=new Simulation();
 const bike=new WorldBike(sim,new Scene(),{vehicle,model,collision:model.embeddedCollisions![0],
  wheelFrames:resolveBikeWheelFrames(model),handling,bike:bikes.get(row.name)!,animGroup},{x:0,y:.9,z:0});
 onTestFinished(()=>{bike.dispose();sim.dispose();});
 return {bike,sim,body:bike.body,animGroup};
}

// Supply only the civilian catalogue used for this scripted actor. The
// animated character and the bike use the published model files.
vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>{
 const model=readDff(await publishedArchiveEntry('male01.dff'));
 const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('man')!);
 return {
  character:()=>({model,textures:[],convention:'san-andreas-ped',clip:loco.walk.clip,track:loco.walk.track!,...loco}),
  characterSpeeds:()=>({walk:1,run:3,sprint:5}),
  characterStats:()=>({attack:1,defend:1,pedType:'CIVMALE'}),
  animations:Object.fromEntries(pack.animations.map(c=>[c.name.toLowerCase(),c])),
  stealth:{},decisionMakers:[],acquaintances:new Map(),
 };
}}));

async function pedestrian(sim:Simulation,bike:WorldBike,at=nose(bike)){
 const crowd=new WorldPedestrians(sim,new Scene(),'',()=>undefined);
 onTestFinished(()=>crowd.dispose());
 crowd.bikes=()=>[bike];
 const ped=(await crowd.spawnScripted('MALE01',at,0))!;
 ped.collisionWait=undefined;
 const contact=vi.fn();
 crowd.onCarPedCollision=contact;
 return {crowd,ped,contact};
}

const forward={x:0,y:0,z:-12};
function nose(bike:WorldBike){
 const reach=Math.max(...bike.assets.collision.spheres.map(s=>s.center[1]+s.radius));
 return {x:0,y:0,z:-reach-.25};
}

test.each([522,481,471])('model %i transfers a front hit to CJ and records the actual bike',async id=>{
 const {bike,body,sim}=await setup(id);
 const p=nose(bike);
 sim.placePlayerFeet(p.x,p.y,p.z);
 sim.player.grounded=true;sim.player.armour=0;
 body.setLinvel(forward,true);
 const [hit]=carsStrikePlayer(sim,[bike]);
 expect(hit.hurt).toBe(true);
 expect(sim.lastDamageSource?.car).toBe(bike);
 expect(sim.lastWeaponDamage).toBe(49);
 expect(sim.player.health).toBeCloseTo(90.1,4);
 expect(sim.collisionPush.z).toBeLessThan(-3);
 expect(body.linvel().z).toBeGreaterThan(-12);
});

test.each([522,481,471])('model %i supplies the NPC strike and weapon source',async id=>{
 const {sim,bike,body}=await setup(id);
 const {crowd,ped,contact}=await pedestrian(sim,bike);
 body.setLinvel({...forward,z:-7},true);
 crowd.beforeStep(1/60,[]);
 expect(ped.health).toBe(70);
 expect(ped.lastWeaponDamage).toBe(49);
 expect(ped.lastDamagedBy?.car).toBe(bike);
 expect(contact).toHaveBeenCalledTimes(1);
 expect(contact.mock.calls[0][0]).toBe(bike);
});

test.each([481,471])('model %i auxiliary tyre alone cannot shove CJ or an NPC',async id=>{
 const {bike,body,sim}=await setup(id);
 const wheels=Array.from({length:body.numColliders()},(_,i)=>body.collider(i)).filter(c=>bike.isTyreCollider(c.handle));
 expect(wheels).toHaveLength(id===481?2:4);
 // The overhead wheel just touches the head. Even the wider pedestrian
 // probe has clearance from the rest of the vehicle's actual COL.
 const wheel=wheels[0],q=wheel.translation(),foot={x:q.x,y:q.y-wheel.radius()-1.76,z:q.z-.1};
 sim.placePlayerFeet(foot.x,foot.y,foot.z);
 const capsule=new RAPIER.Capsule(.6,.42);
 expect(wheel.contactCollider(sim.playerCollider,0)?.distance).toBeLessThan(0);
 for(let i=0;i<body.numColliders();i++){
  const c=body.collider(i);
  if(!bike.isTyreCollider(c.handle))expect(c.contactShape(capsule,sim.playerBody.translation(),sim.playerBody.rotation(),0)).toBeNull();
 }
 body.setLinvel(forward,true);
 expect(carsStrikePlayer(sim,[bike])).toHaveLength(0);
 expect(sim.collisionPush).toEqual({x:0,z:0});
 sim.placePlayerFeet(20,0,20);
 const {crowd,ped,contact}=await pedestrian(sim,bike,foot);
 crowd.beforeStep(1/60,[]);
 expect(contact).not.toHaveBeenCalled();
 expect(ped.impulse).toEqual({x:0,z:0});
 expect(ped.health).toBe(100);
});

test('jumping off an NRG-500 excludes its frame through flight until a slow landing',async()=>{
 const {bike,body,sim,animGroup}=await setup();
 const file=vehicleAnimation(animGroup,24)!.file;
 const pack=readIfp(await publishedArchiveEntry(file+'.ifp'));
 const clips=new VehicleAnimationLibrary('');
 clips['blocks'].set('ped',new Map());
 clips['blocks'].set(file,new Map(pack.animations.map(c=>[c.name.toLowerCase(),c])));
 const mount=new BikeMount(sim,clips);
 sim.placePlayerFeet(-1,.025,0);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-.5,0));
 sim.world.step();
 expect(mount.mount(bike)).toBe(true);
 expect(sim.playerCollider.isEnabled()).toBe(false);
 expect(carsStrikePlayer(sim,[bike])).toHaveLength(0);
 mount.step(mount.clipFor()!.clip.duration);
 expect(bike.occupied).toBe(true);
 body.setLinvel({...forward,z:-20},true);
 expect(mount.dismount(bike)).toBe(true);
 mount.step(.36);
 expect(mount.rolling).toBe(true);
 expect(sim.ignoresPair(sim.playerBody,body)).toBe(true);
 const p=nose(bike);
 sim.placePlayerFeet(p.x,p.y,p.z);
 expect(carsStrikePlayer(sim,[bike])).toHaveLength(0);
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
 body.setLinvel(forward,true);
 expect(carsStrikePlayer(sim,[bike])).toHaveLength(1);
});

for(const target of ['CJ','NPC']){
 const speeds=target==='CJ'?[35]:[12,16,35];
 test.each([522,481].flatMap(id=>speeds.map(speed=>({id,speed}))))(
  'unridden model $id vs '+target+' at $speed m/s consumes one impact without vehicle damage credit',async({id,speed})=>{
  const {bike,body,sim}=await setup(id);
  const p=nose(bike);
  // Streamed ground within range, far below both bodies: no road or wheel impulse.
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-5,0));
  sim.world.step();
  body.setLinvel({...forward,z:-speed},true);
  let raw:number|undefined;
  if(target==='NPC'){
   const {crowd,contact}=await pedestrian(sim,bike);
   bike.damage(10,undefined,false,undefined,{weapon:22,byPlayer:true});
   crowd.beforeStep(1/60,[]);
   expect(contact).toHaveBeenCalledTimes(1);
   const intensity=contact.mock.calls[0][4]*bike.nativeBody.mass;
   // 12 m/s leaves the stand down. 16 retracts it without reaching the health threshold.
   expect(intensity>20).toBe(speed>12);
   expect(intensity>25).toBe(speed===35);
   raw=intensity;
  }else{
   sim.placePlayerFeet(p.x,p.y,p.z);
   sim.player.grounded=true;
   expect(carsStrikePlayer(sim,[bike])[0].hurt).toBe(true);
  }
  const tick=()=>{bike.beforeStep(1/60);sim.world.step();bike.afterStep();};
  const health=bike.health;
  expect(bike.onSideStand).toBe(true);
  tick();
  if(raw===undefined)expect(bike.health).toBeLessThan(health);
  else expect(bike.health).toBeCloseTo(health-Math.max(0,raw-25)*bike.assets.handling.values.collisionDamageMultiplier/4,5);
  expect(bike.onSideStand).toBe(speed===12);
  expect(bike.lastWeaponDamage).toBe(target==='NPC'?22:-1);
  expect(bike.lastDamagedBy).toEqual(target==='NPC'?{player:true}:undefined);
  const after=bike.health;
  tick();
  expect(bike.health).toBe(after);
 });
}

test('a pedestrian impact waits for the next 30 Hz bike control pass',async()=>{
 const {sim,bike,body}=await setup();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-5,0));
 sim.world.step();
 const p=nose(bike);
 sim.placePlayerFeet(p.x,p.y,p.z);
 sim.player.grounded=true;
 body.setLinvel({...forward,z:-35},true);
 expect(carsStrikePlayer(sim,[bike])[0].hurt).toBe(true);
 const finish=()=>{sim.world.step();bike.afterStep();};
 const tick=(due:boolean)=>{bike.beforeStep(1/60,undefined,undefined,due);finish();};
 tick(true);
 expect(bike.health).toBe(1000);
 tick(false);
 expect(bike.health).toBe(1000);
 expect(bike.onSideStand).toBe(true);
 bike.beforeStep(1/60,undefined,undefined,true);
 expect(bike.health).toBeLessThan(1000);
 expect(bike.onSideStand).toBe(false);
 const after=bike.health;
 finish();
 tick(false);
 tick(true);
 expect(bike.health).toBe(after);
});
