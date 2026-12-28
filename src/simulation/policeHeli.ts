import RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import {searchlightCone} from '../engine/ScmSearchlights';
import type {PoliceHeliAim} from './nativePoliceHeliAim';
import {nativeMatrixOf} from './recordingBody';

/** CWanted::NumOfHelisRequired and the two CHeli response models. */
export const POLICE_HELI_MODEL=497,NEWS_HELI_MODEL=488;
export function helisRequired(level:number){return level<3?0:level===3?1:2;}

/** Both the first firing check and the searchlight use building geometry.
 * Keep mission triggers out of these rays. Callers and the hit point use native XYZ. */
export function heliBuildingHit(world:RAPIER.World,from:Vec3,to:Vec3,building?:(collider:RAPIER.Collider)=>boolean):Vec3|undefined{
 const x=to.x-from.x,y=to.z-from.z,z=from.y-to.y,length=Math.hypot(x,y,z);
 if(!(length>1e-6))return;
 const ray=new RAPIER.Ray({x:from.x,y:from.z,z:-from.y},{x:x/length,y:y/length,z:z/length});
 const hit=world.castRay(ray,length,true,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,building);
 if(!hit)return;
 const t=hit.timeOfImpact/length;
 return {x:from.x+x*t,y:from.y-z*t,z:from.z+y*t};
}

export interface PoliceSearchlight {
 target:Vec3;intensity:number;distance:number;locked:boolean;illuminated:boolean;
}
/** CHeli::PreRender (Android 0x6c90d4–9100) only draws the lamp at night.
 * The delayed aim and the firing timer still run by day. Coordinates are native XYZ. */
export function policeSearchlight(aim:PoliceHeliAim,aircraft:Vec3,player:Vec3,minutes:number):PoliceSearchlight{
 const {target,intensity}=aim;
 return {target,intensity,distance:Math.hypot(aircraft.x-player.x,aircraft.y-player.y,aircraft.z-player.z),
  locked:intensity>=Math.fround(.9)&&Math.hypot(player.x-target.x,player.y-target.y)<=7,
  illuminated:intensity>0&&(minutes>=19*60||minutes<6*60)};
}

/** PreRender transforms the bulb at (0, 3.5, -0.3). RenderAllHeliSearchLights
 * passes radii 20 and 0.05 and enables the ground pool (0x6c9104–9188, 0x6c9e74–9eec). */
export function policeSearchlightBeam(body:{rotation():{x:number;y:number;z:number;w:number};translation():Vec3},
 light:PoliceSearchlight,lineOfSight:Parameters<typeof searchlightCone>[4]){
 const m=nativeMatrixOf(body.rotation(),body.translation());
 const bulb=(i:number)=>m.position[i]+3.5*m.forward[i]-.3*m.up[i];
 const origin={x:bulb(0),y:bulb(1),z:bulb(2)};
 return {origin,cone:searchlightCone(origin,light.target,20,.05,lineOfSight),ground:true,intensity:light.intensity};
}
