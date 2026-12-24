import type RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';

/** CAutomobile::BurstTyre and CBike::BurstTyre. ApplyMoveForce along right and
 * ApplyTurnForce along right at forward, after cancelling mass and turn mass.
 * Native speeds are per 50 Hz step. */
export function burstTyreImpulse(body:RAPIER.RigidBody,multiplier:number){
 const r=body.rotation(),q=new Quaternion(r.x,r.y,r.z,r.w);
 const right=new Vector3(1,0,0).applyQuaternion(q),forward=new Vector3(0,0,-1).applyQuaternion(q);
 const move=(Math.random()*2-1)*multiplier,turn=(Math.random()*2-1)*multiplier;
 const v=body.linvel(),w=body.angvel(),spin=new Vector3().crossVectors(forward,right.clone().multiplyScalar(turn));
 body.setLinvel({x:v.x+right.x*move*50,y:v.y+right.y*move*50,z:v.z+right.z*move*50},true);
 body.setAngvel({x:w.x+spin.x*50,y:w.y+spin.y*50,z:w.z+spin.z*50},true);
}
