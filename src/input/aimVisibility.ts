import RAPIER from '@dimforge/rapier3d-compat';
import {bulletLine} from '../weapons/bulletLine';
import type {AimCandidate} from './aimAssist';

export interface AimSight {
 neck:RAPIER.Vector;
 ducking?:boolean;
 isShootThrough?:(hit:RAPIER.RayColliderIntersection)=>boolean;
 isDummy?:(collider:number)=>boolean;
}

/** Keep the camera cover check, including intervening vehicles. Android's
 * separate LOSBlockedBetweenPeds (0x5b8fe8) tests buildings and objects from
 * neck to neck, without vehicles or other pedestrians. */
export function aimVisible(world:RAPIER.World,origin:RAPIER.Vector,target:AimCandidate,isVehicle:(handle:number)=>boolean,
 isScriptObject?:(collider:number)=>boolean,sight?:AimSight){
 const clear=(from:RAPIER.Vector,to:RAPIER.Vector,camera:boolean)=>{
  const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z,d=Math.hypot(x,y,z);
  if(d===0||camera&&d<.5)return true;
  const range=camera&&target.objectBody===undefined?d-.3:d;
  const hit=bulletLine(world,from,{x:x/d,y:y/d,z:z/d},range,{
   isShootThrough:sight?.isShootThrough,
   filter:collider=>{
    if(sight?.isDummy?.(collider.handle))return false;
    const body=collider.parent();
    if(!body)return true;
    if(body.handle===target.vehicleBody)return false;
    if(body.handle===target.objectBody)return true;
    if(isVehicle(body.handle))return camera;
    return body.isFixed()||!!isScriptObject?.(collider.handle);
   },
  });
  // A first hit on any collider belonging to the target object counts.
  return !hit||target.objectBody!==undefined&&hit.collider.parent()?.handle===target.objectBody;
 };
 if(!clear(origin,target.position,true))return false;
 if(!sight)return true;
 const from=sight.ducking?{...sight.neck,y:sight.neck.y+.35}:sight.neck;
 return clear(from,target.objectBody!==undefined?target.origin??target.position:target.neck??target.position,false);
}
