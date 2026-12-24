import {Vector3,type Camera} from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import {bulletLine} from './bulletLine';

/** TakePhotograph tests both pools against 125 units (Android arm64
 * 0x6fd16c and 0x6fd3d8). A ped's origin decides distance, its head
 * decides framing. An object uses its origin for both tests. */
export const PHOTO_RANGE=125;
type Point={x:number;y:number;z:number};
export function inPhotograph(camera:Camera,point:Point,origin:Point=point){
 camera.updateMatrixWorld();
 const at=new Vector3(point.x,point.y,point.z),from=new Vector3().setFromMatrixPosition(camera.matrixWorld);
 if(from.distanceToSquared(origin)>=PHOTO_RANGE*PHOTO_RANGE)return false;
 // CSprite::CalcScreenCoors refuses points behind the camera.
 const view=at.clone().applyMatrix4(camera.matrixWorldInverse);if(view.z>=0)return false;
 const ndc=at.project(camera),x=(ndc.x+1)/2,y=(1-ndc.y)/2;
 return x>.1&&x<.9&&y>.1&&y<.9;
}

/** CWorld::ProcessLineOfSight checks moving obstructions and skips
 * see-through materials. Hitting the subject itself is a clear view. */
export function photographClear(world:RAPIER.World,start:Vector3,target:Vector3,
 isSubject:(handle:number)=>boolean,isSeeThrough:(hit:RAPIER.RayColliderIntersection)=>boolean){
 const direction=target.clone().sub(start),length=direction.length();
 if(!length)return true;
 const hit=bulletLine(world,start,direction.divideScalar(length),length,{isShootThrough:isSeeThrough});
 return !hit||isSubject(hit.collider.handle);
}
