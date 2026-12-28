import RAPIER from '@dimforge/rapier3d-compat';
import {VEHICLE_ANIM,VEHICLE_ANIM_SPECIAL} from '../assets/vehicleAnimGroups';
import type {VehicleAnimationLibrary} from '../assets/vehicleAnimations';
import type {Vec3} from '../core/math';
import type {Simulation} from './Simulation';
import type {WorldCar} from './WorldCar';

const closeSlots=[VEHICLE_ANIM.closeLHS,VEHICLE_ANIM.closeRHS,VEHICLE_ANIM.closeRearLHS,VEHICLE_ANIM.closeRearRHS];
export interface CrewExitPoint {position:Vec3;heading:number;tooHigh:boolean}

/** Preserve the crew's ground probe. LeaveCar changes line-up to mode 2
 * after GetOut (0x63a19c), so the close and SetPedOut share a world pose. */
export function crewExitPoint(sim:Simulation,car:WorldCar,local?:Vec3):CrewExitPoint{
 const at=local?car.worldPoint(local):car.car.body.translation();
 const hit=sim.world.castRay(new RAPIER.Ray({x:at.x,y:at.y+1,z:at.z},{x:0,y:-1,z:0}),5,true,
  RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,sim.playerCollider,car.car.body);
 const ground=hit?at.y+1-hit.timeOfImpact:at.y-1;
 return {position:{x:at.x,y:ground+.03,z:at.z},heading:car.heading(),tooHigh:ground+1<at.y-1};
}

/** Android CopInCar (0x693398, 0x693678) and MedicTreatInjuredPed
 * (0x6587a4) request LeaveCar with skipClose=false. Fire, death and
 * player takeovers can skip only at CARLOCK_UNLOCKED (0x63a1a8). */
export function crewOutsideClose(car:WorldCar,clips:VehicleAnimationLibrary,seat:number,door:number,point:CrewExitPoint,
 skipClose:boolean,lock?:(car:WorldCar)=>number|undefined){
 if(car.disposed||car.wrecked||car.doorMissing(door)||car.doors[door].closed)return;
 if(skipClose&&(lock?.(car)??(car.locked?2:1))===1){car.setDoorOpen(door);return;}
 if((car.animGroup.special&VEHICLE_ANIM_SPECIAL.noCloseAfterOut)||point.tooHigh)return;
 car.wakeForOutsideClose();
 return clips.slot(car.animGroup,closeSlots[seat]);
}
