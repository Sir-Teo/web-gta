import type {Vec3} from '../core/math';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';

export type ObstructionPiece=5|6|8;
type Probe=(center:Vec3,radius:number,piece:ObstructionPiece)=>boolean;
type OtherPed={ducking:boolean;fallen:boolean};

/** CPed::ProcessEntityCollision (Android 0x58c604–6d8) records these
 * contacts and removes them before the collision response. The caller
 * supplies other only for peds and excludes non-colliding entities. */
export function armedObstructionAllows(piece:ObstructionPiece,other?:OtherPed){
 return !other||(!other.fallen&&(piece===8||!other.ducking));
}

const f=Math.fround;
// ms_colModelPed1 sphere offsets relative to the actor's origin (0x55c278–310).
const PED_OFFSETS=[-.19999998807907104,.20000004768371582,.6000000238418579];
const PED_RADIUS=f(.35);

/** LoadPedObject installs Ped1 (0x5535bc–cc). ProcessEntityCollision calls
 * GetColModel for the other ped (0x58b9e4), even when both are aiming.
 * ProcessColModels compares the gap to the gun sphere radius (0x3bc50c–55c). */
export function armedObstructionPedHit(center:Vec3,radius:number,piece:ObstructionPiece,feet:Vec3,other:OtherPed){
 if(!armedObstructionAllows(piece,other))return false;
 const x=f(center.x-f(feet.x)),z=f(center.z-f(feet.z));
 const horizontalSq=f(x*x+f(z*z)),gunRadius=f(radius),reach=f(gunRadius+PED_RADIUS);
 if(horizontalSq>f(reach*reach))return false;
 const y=f(center.y-f(feet.y+PED_ORIGIN_HEIGHT));
 for(const offset of PED_OFFSETS){
  const dy=f(y-offset);
  const distance=f(Math.sqrt(f(horizontalSq+dy*dy)));
  if(Math.max(0,f(distance-PED_RADIUS))<gunRadius)return true;
 }
 return false;
}

/** CTempColModels::ms_colModelPed2 (0x55c458–568). Browser axes with
 * the ped origin one metre above the supplied feet. */
function probePiece(feet:Vec3,heading:number,piece:ObstructionPiece,probe:Probe){
 const sin=f(Math.sin(heading)),cos=f(Math.cos(heading));
 const right=piece===8?0:f(piece===5?-.18:.18),height=piece===8?.4500000476837158:.75;
 const y=f(f(feet.y+PED_ORIGIN_HEIGHT)+height);
 function center(forward:number):Vec3{
  return {x:f(f(feet.x)+f(forward*sin-right*cos)),y,z:f(f(feet.z)+f(forward*cos+right*sin))};
 }
 if(piece===8)return probe(center(.5),f(.2),8);
 return probe(center(f(.35)),f(.13),piece)||probe(center(.5),f(.13),piece);
}

/** UseGun::ProcessPed (0x614efc–0x614ff4) may interrupt the entire task. */
export function armedObstruction(feet:Vec3,heading:number,crouched:boolean,aimWithArm:boolean,probe:Probe){
 if(!crouched&&aimWithArm)return false;
 return probePiece(feet,heading,crouched?8:6,probe);
}

/** The other two spheres (0x55c4c8–524) suppress only the left marker
 * in either stance, even for arm-aimed weapons (0x615378–384). */
export function armedLeftObstruction(feet:Vec3,heading:number,probe:Probe){
 return probePiece(feet,heading,5,probe);
}
