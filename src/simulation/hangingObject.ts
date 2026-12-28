import type RAPIER from '@dimforge/rapier3d-compat';
import {Vector3} from 'three';

/** Android SetObjectData 0x53cffc–d020 and ApplyForce 0x4a12d0–13d8.
 * Response 8 turns about its model origin. The centre of mass contributes
 * to inertia and gravity without shifting the collision pivot. */
export function hangingCentre(minZ:number){return .8*minZ;}
export function hangingInertia(mass:number,turnMass:number,height:number){
 return turnMass+.5*mass*height*height;
}

const offset=new Vector3();
/** ApplyGravity 0x4a23d0–248c. Native gravity .008 per step is 20 m/s².
 * Map collision has the IPL orientation baked into its local offset. */
export function applyHangingGravity(body:RAPIER.RigidBody,centre:RAPIER.Vector,seconds:number){
 if(body.isSleeping()||!body.isEnabled())return;
 offset.copy(centre).applyQuaternion(body.rotation());
 const weight=20*body.mass()*seconds;
 body.applyTorqueImpulse({x:offset.z*weight,y:0,z:-offset.x*weight},true);
}
