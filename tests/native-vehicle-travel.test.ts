import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {indexHandling,readHandling} from '../src/assets/handling';
import {ScmStats} from '../src/engine/ScmGameState';
import {trainingVelocity} from '../src/simulation/nativeVehicleTraining';
import {updateVehicleTravelStats,VEHICLE_TRAVEL_STATS} from '../src/simulation/nativeVehicleTravel';
import {VehicleFrameMotion} from '../src/simulation/vehicleFrameMotion';

const handling=indexHandling(readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8')).records);
const ride=(modelId:number,name:string)=>({modelId,modelFlags:handling.get(name)!.values.modelFlags});

test.each([
 [560,'SULTAN',4],[471,'QUADBIKE',4],[539,'VORTEX',4],[538,'STREAK',4],[457,'GOLFCART',7],
 [461,'BIKE',5],[481,'BMX',27],[509,'CHOPPERB',27],[510,'MTB',27],[473,'DINGHY',6],
 [487,'MAVERICK',8],[460,'SEAPLANE',9],
] as const)('model %i (%s) routes collision displacement to stat %i',(model,name,id)=>{
 const stats=new ScmStats(),vehicle=ride(model,name);
 // The passenger ride moves through two physics substeps. The script warp between them is free.
 const motion=new VehicleFrameMotion();
 let x=0,y=0;
 const body={isEnabled:()=>true,translation:()=>({x,y,z:0})};
 motion.capture(body);x=3;motion.endStep();
 x=600;motion.capture(body);y=4;motion.endStep();motion.finishFrame();
 updateVehicleTravelStats(stats,50/30,vehicle,motion.distance(body),[0,0,0]);
 expect(VEHICLE_TRAVEL_STATS.filter(i=>stats.get(i))).toEqual([id]);
 expect(stats.get(id)).toBe(5);
});

test('flight time uses independent 3D speed and truncates each frame, even with zero displacement',()=>{
 const stats=new ScmStats(),plane=ride(460,'SEAPLANE'),heli=ride(487,'MAVERICK');
 const fast=trainingVelocity({x:0,y:11,z:0});
 updateVehicleTravelStats(stats,50/30,plane,12,trainingVelocity({x:0,y:0,z:-10}));
 // The fused native dot product rounds to the threshold, separate squares round above it.
 updateVehicleTravelStats(stats,50/30,heli,0,[.039799999445676804,.1959999054670334,0]);
 updateVehicleTravelStats(stats,50/30,ride(539,'VORTEX'),5,fast);
 expect([stats.get(9),stats.get(169)]).toEqual([12,0]);
 for(const vehicle of [plane,heli,plane])updateVehicleTravelStats(stats,50/30,vehicle,0,fast);
 expect([stats.get(9),stats.get(169)]).toEqual([12,78]);
});
