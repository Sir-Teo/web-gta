import {collisionDamageShare} from './nativeCarDamage';

interface PlaneCollisionInput {
 health:number;intensity:number;mass:number;
 /** Prepared handling value, including 2000 / mass. */
 collisionDamageMultiplier:number;
 /** FindPlayerVehicle(-1, false) is the occupied ride, excluding the RC vehicle. */
 playerVehicle:boolean;hitByPlayerVehicle:boolean;takeLessDamage?:boolean;
}

/** Android CPlane::VehicleDamage, collision-record branch (0x6cf340–0x6cf6c4).
 * Call after refusesCollisionDamage and excluding ped impacts. Model 539
 * uses CAutomobile instead. No ground-normal filter, ReduceVehicleDamage
 * or weapon/attacker write. BlowUpCar receives the plane itself.
 *
 * The lesser threshold (500 at 0x884b80) gates component damage only.
 * Every positive impact reduces health before testing for destruction. */
export function nativePlaneCollisionDamage(input:PlaneCollisionInput){
 const f=Math.fround,intensity=f(input.intensity),before=f(input.health);
 if(intensity<=0)return {health:before,blowUp:false};
 const raw=f(intensity*f(input.collisionDamageMultiplier));
 const remaining=f(before-f(collisionDamageShare(raw,input)));
 // PLANE_DAMAGE_SCALE_MASS and PLANE_DAMAGE_DESTROY_THRESHHOLD
 // (0x884b84–88). Unlike the component threshold, no minimum mass.
 const threshold=f(5000*f(f(input.mass)/10000));
 return {
  health:before>0&&remaining<=0?1:remaining,
  blowUp:intensity>threshold||before>0&&remaining<=1,
 };
}
