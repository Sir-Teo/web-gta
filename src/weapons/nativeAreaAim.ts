import type {Vec3} from '../core/math';
import type {NativeWeaponInfo} from './weaponData';

export interface AreaAimOptions {
 /** An assigned coordinate or a resolved entity aim point (bone 3 for a ped). */
 target?:Vec3;
 /** Using3rdPersonMouseCam (0x453fc0) requires keyboard input and MODE_FOLLOWPED. */
 mouseFollow?:{origin:Vec3;direction:Vec3};
 /** MODE_AIMWEAPON elevation in radians, positive up. Omit when firing from the hip. */
 elevation?:number;
}

/** CCam::Process_AimWeapon (0x45bef8–bf78) stores the negative of this
 * angle in PlayerData +0x68. Renderer pitch is positive down, FOV in
 * degrees, and crosshair Y is in normalized device coordinates. */
export function areaAimElevation(pitch:number,fov:number,aspect:number,crosshairY:number){
 return -pitch+Math.atan(crosshairY*Math.tan(fov*Math.PI/360)/aspect);
}

function unit(x:number,y:number,z:number):Vec3{
 const length=Math.hypot(x,y,z);
 // CVector::Normalise (0x52faf4) assigns positive X to a zero vector.
 return length?{x:x/length,y:y/length,z:z/length}:{x:1,y:0,z:0};
}

/** CWeapon::FireAreaEffect (0x6fcc48). AddShot takes the absolute target
 * before spread, while DoWeaponEffect and creeping fire use the direction.
 * All coordinates and the ped heading use the renderer's axes. */
export function areaWeaponAim(info:Pick<NativeWeaponInfo,'type'|'weaponRange'>,muzzle:Vec3,heading:number,
 options:AreaAimOptions={}):{target:Vec3;direction:Vec3}{
 const {target,mouseFollow}=options;
 if(target)return {target,direction:unit(target.x-muzzle.x,target.y-muzzle.y,target.z-muzzle.z)};
 if(mouseFollow){
  // 0x6fcebc–cf18 and Find3rdPersonCamTargetVector (0x46ff30–94).
  // Project the muzzle onto the camera line, then extend it by the full
  // range. The FX follow that line even when the muzzle is off to one side.
  const {origin,direction:d}=mouseFollow,direction=unit(d.x,d.y,d.z);
  const distance=info.weaponRange+(muzzle.x-origin.x)*direction.x+
   (muzzle.y-origin.y)*direction.y+(muzzle.z-origin.z)*direction.z;
  return {target:{x:origin.x+distance*direction.x,y:origin.y+distance*direction.y,z:origin.z+distance*direction.z},direction};
 }
 // 0x68a4bc–f4 sets the untargeted extinguisher angle to the value at
 // 0x884f48. The normal branch (0x6fcf1c–d0) supplies a one-unit endpoint.
 const angle=options.elevation??(info.type===42?-.3490658700466156:0);
 const direction=unit(Math.sin(heading),Math.tan(angle),Math.cos(heading));
 return {target:{x:muzzle.x+direction.x,y:muzzle.y+direction.y,z:muzzle.z+direction.z},direction};
}
