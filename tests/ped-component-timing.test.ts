import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readDff} from '../src/assets/dff';
import {readHandling} from '../src/assets/handling';
import {readSurfaceAdhesion} from '../src/assets/surfaceAdhesion';
import {readSurfaceAudio} from '../src/assets/surfaceAudio';
import {indexNativeSurfaceInfo} from '../src/assets/surfaceIds';
import {readSurfaceInfo} from '../src/assets/surfaceInfo';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldCar} from '../src/simulation/WorldCar';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
const data=(name:string)=>readFileSync('public/play/world/files/'+name,'utf8');
const road={
 records:indexNativeSurfaceInfo(readSurfaceInfo(data('surfinfo.dat')).records).byId,
 rows:readSurfaceAdhesion(data('surface.dat')).rows,
 audio:readSurfaceAudio(data('surfaud.dat')).byId,
};
const dt=1/60;
async function forklift(){
 const vehicle=readVehicleIde(data('vehicles/vehicles.ide')).records.find(v=>v.id===530)!;
 const row=readHandling(data('vehicles/handling.cfg')).records.find(h=>h.name===vehicle.handling)!;
 const model=readDff(await publishedArchiveEntry('forklift.dff'));
 const sim=new Simulation();
 const car=new WorldCar(sim,new Scene(),{model,vehicle,handling:prepareHandling(row,91),collision:model.embeddedCollisions![0]},
  {...sim.player.position},road);
 onTestFinished(()=>{car.dispose();sim.dispose();});
 car.missionCar=true;car.frozen=true;
 const tick=(upDown=0)=>{
  car.pad.stick={leftRight:0,upDown};
  car.beforeStep(dt,{x:0,y:0},false);
  const speed=car.movingContactFrame(dt)?.velocityAt(car.body.translation()).y;
  sim.world.step();
  car.afterStep(dt);
  return speed;
 };
 // The NPC and player passes both read the pose before WorldCar.beforeStep.
 const pedestrianSpeed=()=>car.pedestrianContactFrame()?.velocityAt(car.body.translation()).y;
 return {car,tick,pedestrianSpeed};
}

test('pad motion survives afterStep until both pedestrian readers have seen it',async()=>{
 const {car,tick,pedestrianSpeed}=await forklift();
 car.setPedInAsDriver();
 expect(pedestrianSpeed()).toBeUndefined();
 // At 60 Hz a pull of 96 raises six units, then a push of 96 lowers twelve.
 for(const [pad,speed] of [[96,.432],[96,.432],[-96,-.864]]){
  expect(tick(pad)).toBeCloseTo(speed,5);
  expect(car.movingContactFrame(dt)).toBeUndefined();
  expect(pedestrianSpeed()).toBeCloseTo(speed,5);
  expect(pedestrianSpeed()).toBeCloseTo(speed,5);
 }
 expect(tick()).toBeUndefined();
 expect(pedestrianSpeed()).toBeUndefined();
});

test('a script update reaches both pedestrian passes immediately, with no second hit at rest',async()=>{
 const {car,tick,pedestrianSpeed}=await forklift();
 car.controlMovingComponent(.04);
 expect(pedestrianSpeed()).toBeCloseTo(7.2,5);
 expect(pedestrianSpeed()).toBeCloseTo(7.2,5);
 expect(tick()).toBeCloseTo(7.2,5);
 expect(pedestrianSpeed()).toBeUndefined();
 car.controlMovingComponent(.1); // A 150-unit jump repositions the forks silently.
 expect(pedestrianSpeed()).toBeUndefined();
 expect(tick()).toBeUndefined();
 car.controlMovingComponent(.08);
 expect(pedestrianSpeed()).toBeCloseTo(-3.6,5);
});

test('a script following pad input uses each reader’s last physical pose',async()=>{
 const {car,tick,pedestrianSpeed}=await forklift();
 car.setPedInAsDriver();
 expect(tick(96)).toBeCloseTo(.432,5);
 car.controlMovingComponent(.02);
 // Pedestrians last saw 0, while the rigid-body solver already saw 6.
 expect(pedestrianSpeed()).toBeCloseTo(50*.072,5);
 expect(tick()).toBeCloseTo(44*.072,5);
 expect(pedestrianSpeed()).toBeUndefined();
});

test('hydraulic reset keeps the physical fork pose and kit removal drops a pending hit',async()=>{
 const {car,tick,pedestrianSpeed}=await forklift();
 car.fitHydraulics();
 car.controlMovingComponent(.02);
 expect(tick()).toBeCloseTo(3.6,5);
 expect(car.resetHydraulics()).toBe(true);
 expect(car.movingComponent.angle).toBe(0);
 expect(pedestrianSpeed()).toBeUndefined();
 tick();
 car.controlMovingComponent(.04);
 expect(pedestrianSpeed()).toBeCloseTo(3.6,5); // Physical 50 to 100.
 car.removeHydraulics();
 expect(car.movingComponent.angle).toBe(100);
 expect(pedestrianSpeed()).toBeUndefined();
 expect(tick()).toBeUndefined();
 expect(pedestrianSpeed()).toBeUndefined();
});
