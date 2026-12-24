import {nativeDelta,squaredLength2D} from '../core/nativeDistance';
/* CPed::OurPedCanSeeThisEntity (0x5E1660) checks facing and range in front mode.
 * Targeting mode goes straight to the line of sight test. */
export const PED_SIGHT_RANGE=40;
/** Whether the target is in front of the ped and near enough for the sight test to be worth casting. `forward`
 * is the ped's facing on the plane and both points are in the same axes. */
export function pedSightAngleAndRange(from:{x:number;y:number},forward:{x:number;y:number},to:{x:number;y:number}){
 const dx=nativeDelta(to.x,from.x),dy=nativeDelta(to.y,from.y),f=Math.fround;
 // Behind the ped, or past forty units: no sight, and the routine does not cast at all.
 if(f(dx*f(forward.x))+f(dy*f(forward.y))<0)return false;
 return squaredLength2D(dx,dy)<PED_SIGHT_RANGE*PED_SIGHT_RANGE;
}
/** Both ends of a ped-to-ped ray are one unit above the ped's position. */
export const PED_SIGHT_TARGET_RAISE=1;
