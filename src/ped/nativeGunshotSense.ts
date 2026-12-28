import RAPIER from '@dimforge/rapier3d-compat';
import {scannerDistanceSquared} from './nativePedScanner';

type Point={x:number;y:number;z:number};
export interface HeardGunshot {
 muzzle:Point;
 origin:Point;
 silent:boolean;
 byPlayer:boolean;
 sourceVehicle?:true;
 sourcePedType?:string;
 sourceBody?:RAPIER.RigidBody;
}

/** CEventGunShot::AffectsPed (iOS 0x1002888e0): ambient peds keep 45; mission peds use the positive global override,
 * otherwise GetPedFOVRange (max of hearing/seeing). SET_SENSE_RANGE sets both of those fields together. */
export const GUN_SHOT_SENSE_RANGE=45;
export function gunshotSenseRange(mission:boolean,override:number,fovRange:number){
 const f=Math.fround;return mission?f(f(override)>0?override:fovRange):GUN_SHOT_SENSE_RANGE;
}
/** Native entity-origin distance and inclusive radius, in native x/y/z order. The executable rejects only `>`;
 * unordered float comparisons therefore pass as well. */
export function gunshotWithinRange(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},range:number){
 // Android 0x4e48ac–4950 uses the same two fused multiplies as the entity scanner.
 const r=Math.fround(range);
 return !(scannerDistanceSquared(from,to)>Math.fround(r*r));
}

/** Android CEventGunShotWhizzedBy::AffectsPed (0x4ed738–0x4ed7f0) projects onto the
 * forward ray in 3D, then measures only the horizontal miss. Inputs use native axes. */
export function gunshotWhizzedBy(start:Point,end:Point,ped:Point){
 const f=Math.fround;
 const x=f(f(end.x)-f(start.x)),y=f(f(end.y)-f(start.y)),z=f(f(end.z)-f(start.z));
 // CVector::Normalise and the dot product both accumulate Y, X, Z, using fused multiply-adds.
 const lengthSquared=f(z*z+f(x*x+f(y*y)));
 const scale=lengthSquared<=0?1:f(1/f(Math.sqrt(lengthSquared)));
 const dx=lengthSquared<=0?1:f(x*scale),dy=f(y*scale),dz=f(z*scale);
 const px=f(f(ped.x)-f(start.x)),py=f(f(ped.y)-f(start.y)),pz=f(f(ped.z)-f(start.z));
 const along=f(pz*dz+f(px*dx+f(py*dy)));
 if(!(along>0))return false;
 const missX=f(f(ped.x)-f(f(dx*along)+f(start.x))),missY=f(f(ped.y)-f(f(dy*along)+f(start.y)));
 return f(missX*missX+f(missY*missY))<4;
}

/** Silenced fire requires a forward-facing listener and an unobstructed muzzle in renderer coordinates. */
export function canSeeGunshot(world:RAPIER.World,eye:Point,heading:number,muzzle:Point,listenerBody:RAPIER.RigidBody,sourceBody?:RAPIER.RigidBody){
 const x=muzzle.x-eye.x,y=muzzle.y-eye.y,z=muzzle.z-eye.z;
 if(x*Math.sin(heading)+z*Math.cos(heading)<=0)return false;
 const length=Math.hypot(x,y,z);
 return length<=1e-3||!world.castRay(new RAPIER.Ray(eye,{x:x/length,y:y/length,z:z/length}),
  length,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,listenerBody,c=>!sourceBody||c.parent()?.handle!==sourceBody.handle);
}
