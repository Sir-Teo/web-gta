import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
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
 bike.health=249;
 return {bike,sim};
}

test.each([461,471])('sleeping bike %i still burns and blows up strictly after 5000 ms',async id=>{
 const {bike,sim}=await parked(id);
 for(let i=0;i<250;i++)bike.beforeStep(.02);
 expect(bike.body.isEnabled()).toBe(true);
 expect(bike.body.isSleeping()).toBe(true);
 expect(bike.burnTimer).toBe(5);
 expect(bike.wrecked).toBe(false);
 bike.beforeStep(.02);
 expect(bike.wrecked).toBe(true);
 sim.world.step();
 expect(bike.afterStep()).toBe(true);
 bike.beforeStep(.02);
 sim.world.step();
 expect(bike.afterStep()).toBe(false);
 expect(bike.burnTimer).toBe(0);
});

test('a parked bike counts whole milliseconds once per game frame and cooling resets the timer',async()=>{
 const {bike}=await parked();
 const tick=(due:boolean)=>bike.beforeStep(1/60,undefined,undefined,due);
 tick(false);
 expect(bike.burnTimer).toBe(0);
 tick(true);
 expect(bike.burnTimer).toBe(.033);
 bike.health=250;
 tick(false);
 tick(true);
 expect(bike.burnTimer).toBe(0);
 bike.health=249;
 tick(true);
 expect(bike.burnTimer).toBe(.033);
});

test.each(['frozen','playback','attached','distant'])('%s holds the burn timer',async reason=>{
 const {bike,sim}=await parked();
 bike.burnTimer=5;
 if(reason==='frozen')bike.frozen=true;
 if(reason==='playback'){
  bike.recordingSlot=0;
  bike.body.setBodyType(RAPIER.RigidBodyType.KinematicVelocityBased,true);
 }
 if(reason==='attached')bike.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 if(reason==='distant')sim.streamingFocus=()=>({x:900,y:0,z:0});
 bike.beforeStep(.02);
 expect(bike.wrecked).toBe(false);
 expect(bike.burnTimer).toBe(5);
});

test('a damaged BMX never triggers a motor fire or an explosion',async()=>{
 const {bike}=await parked(481);
 bike.beforeStep(.02);
 expect(bike.onFire).toBe(false);
 expect(bike.burnTimer).toBe(0);
 expect(bike.pendingExplosion).toBe(false);
});

test('terminal ignition throws only the responding rider using the four native directions',async()=>{
 const {bike}=await parked(522),k=50/70;
 bike.body.setRotation({x:0,y:0,z:0,w:1},true);
 const original=WorldBike.onScriptRiderKnockedOff;
 const eject=vi.fn<NonNullable<typeof original>>();
 WorldBike.onScriptRiderKnockedOff=eject;
 const random=vi.spyOn(Math,'random');
 try{
  for(const [direction,speed,clip,x,y,z] of [
   [0,12,'bike_fallr',0,5*k,6*k],
   [0,15,'bike_fallr',0,0,0],
   [1,15,'kd_left',8*k,4*k,15],
   [2,10,'kd_left',8*k,4*k,10],
   [3,10,'kd_right',-8*k,4*k,10],
   [1,20,'ko_spin_r',6*k,5*k,6],
   [2,20,'ko_spin_r',6*k,5*k,6],
   [3,20,'ko_spin_l',-6*k,5*k,6],
  ] as const){
   bike.body.setLinvel({x:0,y:0,z:speed},true);
   random.mockReturnValueOnce(direction/4);
   bike.knockOffBurningRider(0);
   expect(eject).toHaveBeenCalledTimes(1);
   expect(eject).toHaveBeenCalledWith(bike,0,clip,{x,y,z},{kind:'ignition'});
   eject.mockClear();
  }
 }finally{random.mockRestore();WorldBike.onScriptRiderKnockedOff=original;}
});
