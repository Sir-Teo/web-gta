import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {readDff} from '../src/assets/dff';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {handlingForWorldVehicle,readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {VehicleOccupants} from '../src/render/VehicleOccupants';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {copBikeDriveByClip} from '../src/simulation/scriptDriveBy';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {publishedArchiveEntry} from './publishedArchiveEntry';

test('523 fixes only the left grip during group 74 police drive-bys and clears it on normal riding',async()=>{
 await RAPIER.init();
 const data=(name:string)=>readFileSync('public/play/world/files/vehicles/'+name,'utf8');
 const vehicle=readVehicleIde(data('vehicles.ide')).records.find(v=>v.id===523)!;
 const cfg=readHandling(data('handling.cfg')),row=handlingForWorldVehicle(cfg.records.find(r=>r.name===vehicle.handling)!);
 const model=readDff(await publishedArchiveEntry(vehicle.model.toLowerCase()+'.dff'));
 const sim=new Simulation();
 const bike=new WorldBike(sim,new Scene(),{vehicle,model,textures:[],collision:model.embeddedCollisions![0],
  wheelFrames:resolveBikeWheelFrames(model),handling:prepareHandling(row,FIXED_BIKE_HANDLING_IDS[row.name]),
  bike:readBikeHandling(cfg.supplements).get(row.name)!},{x:0,y:1,z:0});
 onTestFinished(()=>{bike.dispose();sim.dispose();});
 bike.ambientRider=true;
 bike.body.setLinvel({x:0,y:0,z:-6},true);
 const clips=async(file:string)=>new Map(readIfp(await publishedArchiveEntry(file+'.ifp')).animations.map(c=>[c.name.toLowerCase(),c]));
 const ride=await clips('bikes'),attack=await clips('cop_dvbyz');
 // Pose production doesn't need the pedestrian catalog or its HTTP loader.
 const occupants=Object.create(VehicleOccupants.prototype) as VehicleOccupants;
 occupants.driverModel=()=>'lapdm1';
 const pose=()=>occupants.motorcyclists([bike],(block,name)=>block==='bikes'?ride.get(name):undefined)[0];
 const chassis=bike.root.getObjectByName('chassis_dummy')!;
 expect(pose().clip).toBe('bikes_ride');
 expect(pose().hands).toBeUndefined();
 for(const heading of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  const clip=copBikeDriveByClip(0,heading)!,animation=attack.get(clip)!;
  expect(animation.duration).toBeGreaterThan(0);
  occupants.motorcycleAttackPose=()=>({clip,animation,seconds:.1,shotAge:.02});
  const firing=pose();
  expect(firing.clip).toBe(clip);
  expect(firing.hands).toEqual({bars:expect.objectContaining({authored:true}),right:false});
  expect(firing.hands!.bars.chassisMatrix).toBe(chassis.matrixWorld);
 }
 occupants.motorcycleAttackPose=undefined;
 expect(pose().clip).toBe('bikes_ride');
 expect(pose().hands).toBeUndefined();
});
