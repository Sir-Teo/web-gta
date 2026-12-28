import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readDff} from '../src/assets/dff';
import {readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {carsStrikePlayer} from '../src/simulation/playerCarHit';
import {updatePlayerSwim} from '../src/simulation/playerSwim';
import {vehiclePedContact} from '../src/simulation/vehiclePedContact';
import {aircraftAssets,nose} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});

// Keep the actual pedestrian model, capsule and hit clips without loading a street population.
vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>{
 const model=readDff(await publishedArchiveEntry('male01.dff'));
 const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const swim=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/swim.ifp')));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('man')!);
 return {
  character:()=>({model,textures:[],convention:'san-andreas-ped',clip:loco.walk.clip,track:loco.walk.track!,...loco}),
  characterSpeeds:()=>({walk:1,run:3,sprint:5}),characterStats:()=>({attack:1,defend:1,pedType:'CIVMALE'}),
  animations:Object.fromEntries(pack.animations.map(c=>[c.name.toLowerCase(),c])),
  scriptAnimation:async(file:string,name:string)=>file==='swim'?swim.animations.find(c=>c.name.toLowerCase()===name.toLowerCase()):undefined,
  stealth:{},decisionMakers:[],acquaintances:new Map(),
 };
}}));

async function setup(){
 const assets=await aircraftAssets(473);
 const {supplements}=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8'));
 const sim=new Simulation(),scene=new Scene(),crowd=new WorldPedestrians(sim,scene,'',()=>undefined);
 sim.placePlayerFeet(30,0,0);
 const boat=new WorldBoat(sim,scene,{...assets,supplements},{x:0,y:0,z:0});
 const boats=[boat],planes:WorldPlane[]=[];
 crowd.boats=()=>boats;crowd.planes=()=>planes;
 onTestFinished(()=>{crowd.dispose();for(const b of [...boats,...planes])b.dispose();sim.dispose();});
 const anotherBoat=(x:number,y:number,z:number)=>{
  const other=new WorldBoat(sim,scene,boat.assets,{x,y,z});
  boats.push(other);return other;
 };
 // Leading tube, centre at native (0.041,2.298,0.510), radius 0.4.
 const bow=assets.collision.spheres.reduce((a,b)=>a.center[1]+a.radius>b.center[1]+b.radius?a:b);
 const feet={x:bow.center[0],y:-.6,z:-bow.center[1]-bow.radius-.2};
 const walker=async(position=feet)=>{
  const p=(await crowd.spawnScripted('MALE01',{...position},0))!;
  p.collisionWait=undefined;p.actor.player.grounded=true;
  return p;
 };
 const contacts=vi.fn();crowd.onCarPedCollision=contacts;
 return {sim,scene,crowd,contacts,boat,bow,feet,anotherBoat,walker,planes};
}

test.each(['none','same','changed'])('Dinghy strikes CJ after dismount, previous ride %s',async ride=>{
 const {sim,boat,feet,anotherBoat}=await setup();
 if(ride==='none')sim.placePlayerFeet(feet.x,feet.y,feet.z);
 else{
  boat.finishEnter();boat.finishExit({...feet});
  if(ride==='changed'){
   const next=anotherBoat(20,0,0);
   next.finishEnter();next.finishExit({...feet});
   expect(sim.lastVehicleBody).toBe(next.body);
  }else expect(sim.lastVehicleBody).toBe(boat.body);
 }
 sim.player.grounded=true;
 expect(boat.nativeBody.mass).toBe(800);
 expect(boat.nativeBody.turnMass).toBeCloseTo(741.65,3);
 boat.body.setLinvel({x:0,y:0,z:-12},true);
 const hits=carsStrikePlayer(sim,[boat]);
 expect(hits).toHaveLength(1);
 expect(hits[0].response.event.kind).toBe('hit');
 expect(hits[0].hurt).toBe(ride!=='same');
 expect(sim.collisionPush.z).toBeLessThan(-5);
 expect(boat.body.linvel().z).toBeGreaterThan(-12);
 expect(sim.player.health).toBeCloseTo(ride==='same'?100:90.1,4);
 expect(sim.lastDamageSource?.car).toBe(ride==='same'?undefined:boat);
});

test.each([false,true])('boarding after a weak shove leaves no delayed push at dismount (same tick: %s)',async sameTick=>{
 const {sim,boat,feet}=await setup();
 const dt=1/60,controls={x:0,y:0,cameraYaw:0,sprint:false,jump:false};
 sim.placePlayerFeet(feet.x,feet.y,feet.z);
 sim.player.grounded=true;
 boat.body.setLinvel({x:0,y:0,z:-2},true);
 const [hit]=carsStrikePlayer(sim,[boat]);
 expect(hit.hurt).toBe(false);
 expect(sim.collisionShift.z).toBeLessThan(-.05);
 if(sameTick)boat.finishEnter(); // Scripted warp before the on-foot step.
 else{
  sim.step(dt,controls);
  expect(sim.player.position.z).toBeLessThan(feet.z-.1);
  expect(sim.collisionPush.z).toBeLessThan(-1);
  boat.interact();
 }
 expect(boat.occupied).toBe(true);
 boat.beforeStep(dt);
 sim.stepRiding(dt,false);
 boat.afterStep();
 const exit={x:5,y:0,z:0};
 boat.finishExit({...exit});
 expect(sim.pushingBodies.size).toBe(0);
 sim.step(dt,controls);
 expect(sim.player.position.z).toBeCloseTo(exit.z,5);
 expect(sim.collisionPush).toEqual({x:0,z:0});
 expect(sim.collisionShift).toEqual({x:0,z:0});
});

test.each(['none','same','changed'])('Dinghy strikes a civilian, previous ride %s',async ride=>{
 const {crowd,contacts,boat,anotherBoat,walker}=await setup();
 const ped=await walker();
 if(ride!=='none')ped.lastVehicle=ride==='same'?boat:anotherBoat(20,0,0);
 boat.body.setLinvel({x:0,y:0,z:-7},true);
 crowd.beforeStep(1/60,[]);
 expect(contacts).toHaveBeenCalledTimes(1);
 expect(contacts.mock.calls[0][0]).toBe(boat);
 expect(contacts.mock.calls[0][1]).toBe(ped.collider.handle);
 expect(ped.impulse.z).toBeLessThan(-3);
 expect(ped.health).toBe(ride==='same'?100:70);
 expect(ped.down>0).toBe(ride!=='same');
 expect(ped.lastDamagedBy?.car).toBe(ride==='same'?undefined:boat);
});

test.each([{speed:12,hurt:true},{speed:2,hurt:false}])('a bow strike at $speed m/s moves a swimmer without storing a second shove for land',async({speed,hurt})=>{
 const {sim,boat,bow}=await setup();
 const dt=1/60,water=.2,still={moveMag:0,sprint:false,jump:false,dive:false};
 // CJ treads 6 cm ahead of the tube, origin 65 cm under the surface.
 sim.placePlayerFeet(bow.center[0],water-1.65,-bow.center[1]-bow.radius-.06);
 sim.player.grounded=false;
 updatePlayerSwim(sim.player,still,water,dt,undefined);
 expect(sim.player.swimming).toBe(true);
 boat.setAnchored(false);
 boat.body.setLinvel({x:0,y:0,z:-speed},true);
 const tube=boat.body.collider(boat.assets.collision!.spheres.indexOf(bow));
 expect(tube.contactCollider(sim.playerCollider,0)?.distance).toBeLessThan(0);
 const hits=carsStrikePlayer(sim,[boat]);
 expect(hits).toHaveLength(1);
 expect(hits[0].hurt).toBe(hurt);
 expect(sim.player.health).toBeCloseTo(hurt?90.1:100,4);
 expect(sim.lastDamageSource?.car).toBe(hurt?boat:undefined);
 const z=sim.player.position.z,separation=sim.collisionShift.z;
 expect(separation).toBeLessThan(0);
 expect(sim.collisionPush.z).toBeLessThan(0);
 sim.step(dt,{x:0,y:0,cameraYaw:0,sprint:false,jump:false,swimWater:water});
 updatePlayerSwim(sim.player,still,water,dt,undefined);
 expect(sim.player.swimming).toBe(true);
 expect(sim.player.position.z-z).toBeLessThan(separation);
 expect(sim.player.swimVel.z).toBeLessThan(0);
 expect(sim.collisionPush).toEqual({x:0,z:0});
 expect(sim.collisionShift).toEqual({x:0,z:0});
});

test.each(['swimming','drowning'])('a bow strike leaves a %s civilian in the water task',async task=>{
 const {sim,boat,bow,crowd,contacts,walker}=await setup();
 const dt=1/60,water=.2,swimming=task==='swimming';
 crowd.waterLevel=()=>water;
 const at={x:bow.center[0],y:water-(swimming?1.55:1.65),z:-bow.center[1]-bow.radius-.06};
 const ped=await walker(at);
 // Swim across the bow so displacement along -Z comes from the strike.
 if(swimming)crowd.giveOrder(ped,{kind:'swim',x:at.x+10,y:-at.z,z:water});
 const tick=()=>{
  crowd.beforeStep(dt,[]);
  sim.step(dt,{x:0,y:0,cameraYaw:0,sprint:false,jump:false});
  crowd.afterStep();
 };
 boat.body.setTranslation({x:0,y:0,z:20},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 tick();
 const actor=ped.actor.player,order=ped.order,drowning=ped.drowning;
 if(swimming){
  expect(order?.kind).toBe('swim');
  expect(actor.swimming).toBe(true);
 }else expect(drowning).toBeDefined();
 const z=actor.position.z,priorStroke=order?.kind==='swim'?order.speed:0;
 boat.body.setTranslation({x:0,y:-.1,z:0},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 const tube=boat.body.collider(boat.assets.collision!.spheres.indexOf(bow));
 expect(tube.contactCollider(ped.collider,0)?.distance).toBeLessThan(0);
 boat.body.setLinvel({x:0,y:0,z:-7},true);
 tick();
 expect(contacts).toHaveBeenCalledTimes(1);
 expect(ped.health).toBe(swimming?70:100);
 expect(ped.lastDamagedBy?.car).toBe(swimming?boat:undefined);
 if(swimming)expect(ped.lastWeaponDamage).toBe(49);
 expect(ped.down).toBe(0);
 expect(ped.collider.shape.type).toBe(RAPIER.ShapeType.Capsule);
 expect(ped.order).toBe(order);
 if(order?.kind==='swim')expect(order.speed).toBeGreaterThan(priorStroke);
 expect(ped.drowning).toBe(drowning);
 expect(!!actor.swimming).toBe(swimming);
 expect(ped.impulse.z).toBeLessThan(-2);
 expect(actor.position.z-z).toBeLessThan(-.03);
});

test.each([false,true])('Dinghy support protects a civilian even from an aircraft, frozen = %s',async frozen=>{
 const {sim,crowd,contacts,boat,bow,scene,walker,planes}=await setup();
 const foot=nose(476),ped=await walker(foot);
 const [x,y,z]=bow.center;
 boat.body.setTranslation({x:foot.x-x,y:foot.y-z-bow.radius,z:foot.z+y},true);
 if(frozen)boat.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 sim.world.step();
 const ray=new RAPIER.Ray({...foot,y:foot.y+.3},{x:0,y:-1,z:0});
 const deck=sim.world.castRay(ray,.6,true,undefined,undefined,undefined,ped.body);
 expect(deck?.collider.parent()).toBe(boat.body);
 // The deck mesh sits another 1.5 cm above the tube.
 expect(deck?.timeOfImpact).toBeCloseTo(.285,3);
 const plane=new WorldPlane(sim,scene,await aircraftAssets(476),{x:0,y:0,z:0});
 planes.push(plane);
 plane.body.setLinvel({x:0,y:0,z:-7},true);
 crowd.beforeStep(1/60,[]);
 expect(contacts).toHaveBeenCalledTimes(1);
 expect(contacts.mock.calls[0][0]).toBe(plane);
 expect(ped.impulse.z).toBeLessThan(-3);
 expect(ped.health).toBe(100);
 expect(ped.down).toBe(0);
 expect(ped.lastDamagedBy).toBeUndefined();
});

test.each([true,false])('plane support supersedes the last boat, protecting only CJ (player = %s)',async player=>{
 const {sim,crowd,contacts,boat,scene,feet,walker,planes}=await setup();
 const ped=player?undefined:await walker();
 if(ped)ped.lastVehicle=boat;
 else{boat.finishEnter();boat.finishExit({...feet});}
 boat.body.setTranslation({x:30,y:0,z:0},true);
 const platform=new WorldPlane(sim,scene,await aircraftAssets(476),{...feet,y:feet.y-.95});
 planes.push(platform);
 sim.world.step();
 expect(sim.supportingBody(feet,ped?.collider??sim.playerCollider,ped?.body??sim.playerBody)?.body).toBe(platform.body);
 boat.body.setTranslation({x:0,y:0,z:0},true);
 sim.world.propagateModifiedBodyPositionsToColliders();
 boat.body.setLinvel({x:0,y:0,z:ped?-7:-12},true);
 if(ped){
  crowd.beforeStep(1/60,[]);
  expect(contacts).toHaveBeenCalledTimes(1);
  expect(ped.health).toBe(70);
  expect(ped.lastDamagedBy?.car).toBe(boat);
 }else{
  const [hit]=carsStrikePlayer(sim,[boat]);
  expect(hit.response.event.kind).toBe('hit');
  expect(hit.hurt).toBe(false);
  expect(sim.collisionPush.z).toBeLessThan(-5);
  expect(sim.player.health).toBe(100);
 }
});

test.each([
 {player:false,proof:false,speed:85,clock:false},
 {player:true,proof:true,speed:85,clock:false},
 {player:false,proof:true,speed:85,clock:false},
 {player:true,proof:false,speed:12,clock:false},
 {player:false,proof:false,speed:85,clock:true},
])('Dinghy receives one raw impact (CJ $player, proof $proof, speed $speed, frame clock $clock)',async({player,proof,speed,clock})=>{
 const {sim,crowd,contacts,boat,feet,walker}=await setup();
 const ped=player?undefined:await walker();
 if(player){sim.placePlayerFeet(feet.x,feet.y,feet.z);sim.player.grounded=true;}
 const actor=ped?.body??sim.playerBody,dt=1/60;
 boat.proofs={collision:proof,bullet:false,explosion:false,melee:false,fire:false};
 boat.lastWeaponDamage=22;boat.lastDamagedBy={player:true};
 boat.setAnchored(false);
 boat.body.setLinvel({x:0,y:0,z:-speed},true);
 // CJ's damage event caps the reported intensity at 20. Read the raw
 // physical impulse from the actual contact before either body reacts.
 const raw=vehiclePedContact(boat.body,boat.nativeBody,actor.translation(),actor.rotation(),{x:0,y:0,z:0})!;
 if(player)expect(carsStrikePlayer(sim,[boat])).toHaveLength(1);
 else{
  crowd.beforeStep(dt,[]);
  expect(contacts).toHaveBeenCalledTimes(1);
  expect(contacts.mock.calls[0][4]*boat.nativeBody.mass).toBeCloseTo(raw.impact.vehicleIntensity,5);
 }
 const power=Math.fround(raw.impact.vehicleIntensity*boat['handling'].values.collisionDamageMultiplier);
 expect(power>25).toBe(speed===85);
 const health=boat.health;
 const tick=(due?:boolean)=>{boat.beforeStep(dt,undefined,undefined,due);sim.world.step();crowd.afterStep();boat.afterStep();};
 if(clock){
  const start=boat.body.translation().z;
  tick(true);
  expect(boat.body.translation().z).toBeLessThan(start);
  expect(boat.health).toBe(health);
  tick(false);
  expect(boat.health).toBe(health);
  tick(true);
 }else tick();
 expect(boat.health).toBeCloseTo(health-Math.max(0,power-25)/4,4);
 const after=boat.health;
 tick(clock||undefined);
 expect(boat.health).toBe(after);
 expect(boat.lastWeaponDamage).toBe(22);
 expect(boat.lastDamagedBy).toEqual({player:true});
});
