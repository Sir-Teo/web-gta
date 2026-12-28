import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished} from 'vitest';
import {readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {readSurfaceAdhesion} from '../src/assets/surfaceAdhesion';
import {readSurfaceAudio} from '../src/assets/surfaceAudio';
import {indexNativeSurfaceInfo} from '../src/assets/surfaceIds';
import {readSurfaceInfo} from '../src/assets/surfaceInfo';
import {readVehicleAnimGroups,VEHICLE_ANIM_GROUP_TABLES} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {CarEntry} from '../src/simulation/CarEntry';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldCar} from '../src/simulation/WorldCar';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
const data=(name:string)=>readFileSync('public/play/world/files/'+name,'utf8');
const {records,supplements}=readHandling(data('vehicles/handling.cfg'));
const groups=readVehicleAnimGroups(supplements),clips=new VehicleAnimationLibrary('');
const road={
 records:indexNativeSurfaceInfo(readSurfaceInfo(data('surfinfo.dat')).records).byId,
 rows:readSurfaceAdhesion(data('surface.dat')).rows,
 audio:readSurfaceAudio(data('surfaud.dat')).byId,
};

// Keep the published model at rest while callers stage the floor and actors.
export async function parkedCarEntry(id:number,y:number){
 const assets=await aircraftAssets(id);
 const handling=prepareHandling(assets.handling,records.findIndex(r=>r.name===assets.handling.name));
 const animGroup=groups.get(handling.values.animationGroup)!;
 const files=[animGroup.first,animGroup.second].map(g=>VEHICLE_ANIM_GROUP_TABLES[g]?.file);
 for(const file of ['ped',...files]){
  if(!file||clips['blocks'].has(file))continue;
  const pack=readIfp(file==='ped'?new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')):await publishedArchiveEntry(file+'.ifp'));
  clips['blocks'].set(file,new Map(pack.animations.map(c=>[c.name.toLowerCase(),c])));
 }
 expect(clips.loaded(animGroup)).toBe(true);
 const sim=new Simulation(),entry=new CarEntry(sim,clips);
 const car=new WorldCar(sim,new Scene(),{...assets,handling,animGroup},{x:0,y,z:0},road);
 onTestFinished(()=>{car.dispose();sim.dispose();});
 car.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 return {sim,entry,car};
}
