import type {Vec3} from '../core/math';
import {EVENT} from './nativeDecisionMaker';
import {gunshotSenseRange,gunshotWhizzedBy,gunshotWithinRange} from './nativeGunshotSense';
import type {MountedGunEvent} from './globalSoundEvents';

/** AffectsPed uses native XYZ. The emitter moves after the shot, but the
 * ray used by WhizzedBy stays fixed even if the emitter is deleted. */
export type MountedGunSignal=
 |{type:typeof EVENT.shotFired;origin:Vec3}
 |{type:typeof EVENT.shotFiredWhizzedBy;start:Vec3;end:Vec3};
const native=(p:Readonly<Vec3>)=>({x:p.x,y:-p.z,z:p.y});

export function mountedGunSignal(event:MountedGunEvent):MountedGunSignal|undefined{
 const {type}=event;
 if(type===EVENT.shotFiredWhizzedBy)return {type,start:native(event.start),end:native(event.end)};
 const origin=event.position();if(origin)return {type,origin};
}

/** 0x4e47c0 and 0x4ed6f8. Only the hearing event checks an occupied
 * driver's seat, the pursuit roster and the listener's sense range. */
export function hearsMountedGun(signal:MountedGunSignal,at:Vec3,mission:boolean,override:number,sense:number,
 passengerWithDriver=false,pursuitCop=false){
 if(signal.type===EVENT.shotFiredWhizzedBy)return gunshotWhizzedBy(signal.start,signal.end,at);
 return !passengerWithDriver&&!pursuitCop&&gunshotWithinRange(signal.origin,at,gunshotSenseRange(mission,override,sense));
}
