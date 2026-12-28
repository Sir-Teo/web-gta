import type {Vec3} from '../core/math';
import {nativeAircraftAim} from './nativeHeliWeapons';

const native=(v:Vec3):Vec3=>({x:v.x,y:-v.z,z:v.y});
/** Android CCarCtrl::PossiblyFireHSMissile (0x3dc33c) uses the target's current
 * position and an unsigned two-second clock. Inputs use browser Y-up axes. */
export function planeWeaponRequests(position:Vec3,forward:Vec3,target:Vec3|undefined,selection:number,nowMs:number,previousMs:number){
 if(!target)return {guns:false,missile:false};
 const {distance,ahead,guns}=nativeAircraftAim(native(position),native(forward),native(target),selection);
 return {guns,missile:ahead&&distance>30&&distance<160&&Math.floor((nowMs>>>0)/2000)!==Math.floor((previousMs>>>0)/2000)};
}
