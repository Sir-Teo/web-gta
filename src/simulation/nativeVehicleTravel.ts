import type {ScmStats} from '../engine/ScmGameState';
import {BMX_MODELS,nativeVehicleAppearance} from '../vehicle/nativeVehicleAppearance';
import {nativeSpeedSquared} from './nativeVehicleTraining';

export const STAT_FLIGHT_TIME=169;
export const VEHICLE_TRAVEL_STATS=[4,5,6,7,8,9,27,STAT_FLIGHT_TIME] as const;
const byAppearance=[0,4,5,8,6,9] as const;
const f=Math.fround;

/** Android CPlayerInfo::Process 0x4adc30, 0x4adff4, 0x4ae718. The occupied
 * vehicle's collision displacement (+120) counts even for passengers. Flight
 * time uses move speed independently, before the skill and wheel checks. */
export function updateVehicleTravelStats(stats:Pick<ScmStats,'increment'>,timeStep:number,
 ride:{modelId:number;modelFlags:number},distance:number,velocity:readonly [number,number,number]){
 const appearance=nativeVehicleAppearance(ride.modelFlags);
 const stat=ride.modelId===457?7:BMX_MODELS.has(ride.modelId)?27:byAppearance[appearance];
 if(stat)stats.increment(stat,distance);
 if((stat===8||stat===9)&&f(Math.sqrt(nativeSpeedSquared(velocity)))>f(.2)){
  stats.increment(STAT_FLIGHT_TIME,f(f(timeStep)*16));
 }
}
