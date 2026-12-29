import type {RigidBody} from '@dimforge/rapier3d-compat';
import type {ScmStats} from '../engine/ScmGameState';
import {trainingVelocity} from './nativeVehicleTraining';
import {updateVehicleTravelStats,VEHICLE_TRAVEL_STATS} from './nativeVehicleTravel';
import type {VehicleFrameMotion} from './vehicleFrameMotion';

export const STAT_JETPACK_TIME=173;
export const TRAVEL_STATS=[3,26,STAT_JETPACK_TIME,...VEHICLE_TRAVEL_STATS] as const;
type Body=Pick<RigidBody,'translation'|'isEnabled'>;
interface Ride {body:Body&Pick<RigidBody,'linvel'>;modelId:number;modelFlags:number}
interface Ped {body:Body;jetPack:boolean;swimming:boolean;swimBlend:number;walkX:number;waterSprint:boolean}
const f=Math.fround;

/** CWorld::Process runs CPlayerInfo after collision (Android 0x4cd224).
 * Publish both physics steps before a seat change can lose the last frame. */
export function finishTravelFrame(motion:VehicleFrameMotion,stats:Pick<ScmStats,'increment'>|undefined,
 timeStep:number,ride:Ride|undefined,ped:Ped){
 motion.finishFrame();
 if(!stats)return;
 if(ride){
  updateVehicleTravelStats(stats,timeStep,ride,motion.distance(ride.body),trainingVelocity(ride.body.linvel()));
  return;
 }
 // 0x4adc68..0x4add80 and 0x4adea8. Even jetpack time needs positive
 // displacement. The swim task rejects passive drift unless the player
 // steers (GetPedWalkLeftRight truncates widget 167), sprints or blends in.
 const distance=motion.distance(ped.body);
 if(distance<=0)return;
 if(ped.swimming){
  if(Math.trunc(f(ped.walkX*128))!==0||ped.waterSprint||f(ped.swimBlend)>.5)stats.increment(26,distance);
 }else if(ped.jetPack)stats.increment(STAT_JETPACK_TIME,f(f(timeStep)*16));
 else stats.increment(3,distance);
}
