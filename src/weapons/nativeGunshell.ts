import type RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';

/** Renderer coordinates before bullet spread and collision. The creator's
 * body supplies the ejection axis even when the weapon aims off to one side. */
export interface PedShotPose {
 origin:Vec3;right:Vec3;start:Vec3;aim:Vec3;
 /** Only newly emitted particles follow the shooter. Casings retain the firing pose. */
 parent?:RAPIER.RigidBody|(()=>{origin:Vec3;heading:number}|undefined);
}

const f=Math.fround;
type Vector=[number,number,number];

/** FireInstantHit 0x6fab18–6facec, then AddGunshell 0x6fec48–6fed24.
 * The muzzle and FX direction here are in native XYZ. */
export function nativeGunshell(id:number,muzzle:Vector,forward:Vector){
 const shotgun=id===25||id===26||id===27,smg=id===28||id===29||id===32;
 const longGun=id===30||id===31||id===38;
 const setback=f(shotgun ? .3 : longGun ? .65 : .2);
 const position:Vector=[
  f(f(muzzle[0])-f(forward[0])*setback),
  f(f(muzzle[1])-f(forward[1])*setback),
  f(f(muzzle[2])-f(forward[2])*setback),
 ];
 return {position,size:f(shotgun ? .45 : smg ? .3 : .25),red:id===25||id===27};
}
