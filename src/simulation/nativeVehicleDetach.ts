import {detachMotionRadians,type DetachVector} from '../engine/nativeObjectDetach';
import type {NativeVehicleBasis} from './nativeVehicleQuaternion';

export interface NativeVehicleDetachInput {
 parent:NativeVehicleBasis;
 child:NativeVehicleBasis;
 /** Parent linear velocity (m/s) and existing child angular velocity (rad/s). */
 linear:DetachVector;
 angular:DetachVector;
 /** Child local centre and turn mass. */
 centreOfMass:DetachVector;
 turnMass:number;
 /** Signed X/Z angles in radians, push in native units, and applyTurnForce. */
 x:number;y:number;push:number;turn:boolean;
 /** Child CPhysical flags at +0x64. */
 flags?:number;
}
const scale=(v:DetachVector,k:number)=>({x:v.x*k,y:v.y*k,z:v.z*k});

/** 0684 and ordinary tip release, ARM64 0x4abb58–4abc30. Native XYZ
 * throughout. Convert SI speeds only at the boundary of the physical call. */
export function nativeVehicleDetach(input:NativeVehicleDetachInput){
 const {linear,angular,flags=0,x,y,push,turn}=input;
 if(flags&4)return {linear:{x:0,y:0,z:0},angular:{x:0,y:0,z:0}};
 if(push===0)return {linear:{...linear},angular:{...angular}};
 const motion=detachMotionRadians(input.parent,scale(linear,1/50),{x,y,speed:push},{
  apply:turn,basis:input.child,centre:input.centreOfMass,mass:input.turnMass,speed:scale(angular,1/50)
 },flags);
 return {linear:scale(motion.velocity,50),angular:turn&&!(flags&0x50)?scale(motion.turnSpeed,50):{...angular}};
}
