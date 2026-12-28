import type {Vec3} from '../core/math';
import {scannerDistanceSquared} from '../ped/nativePedScanner';
import type {ImportedLighting} from './LocalTimecycle';

const f=Math.fround;
function rgbMean({r,g,b}:{r:number;g:number;b:number}){
 return f(f(f(f(r)+f(g))+f(b))/765);
}

/** Android CPhysical::GetLightingTotal (0x4abe80). The exterior weights
 * belong to the player's visibility, independently of rendering his model. */
export function playerLightingTotal(ambient:readonly number[],contact:number,interior:boolean,post:ImportedLighting['postFx'],local:number){
 const average=f(f(f(ambient[0]+ambient[1])+ambient[2])*f(.333333));
 let light=f(f(contact)+average);
 if(!interior&&post){
  light=f(light*f(.5+.5*rgbMean(post.pass1)));
  light=f(light+.5*rgbMean(post.pass2));
 }
 return f(light+local);
}

/** CPlayerPed::IsHidden, 0x5b8ac8. Only on foot can the radar centre dim. */
export function playerInShadow(light:number,inVehicle:boolean){
 return !inVehicle&&light<=f(.05);
}

/** CPedIntelligence::CanSeeEntityWithLights (0x5acb20), native XYZ ped origins.
 * The ordinary hate event needs the positive result. At distances inside the
 * 40 m scanner cap, the second (negative) result cannot be reached. */
export function playerVisibleInLight(light:number,from:Vec3,to:Vec3){
 const max=f(.3);
 if(light>max)return true;
 const distance=f(Math.sqrt(scannerDistanceSquared(from,to)));
 const range=f(f(f(.7)-distance)/30);
 return f(light*light+f(f(max*max)*range))>0;
}
