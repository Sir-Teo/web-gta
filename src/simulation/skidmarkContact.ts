import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import type {Vec3} from '../core/math';
import type {Simulation} from './Simulation';
import type {InstalledCollisionSource} from './nativeScene';
import {nativeCollisionSurface} from './nativeWheelSurface';
import {PED_SOLVER_GROUPS,VEHICLE_COLLISION_GROUPS} from './solverGroups';

/** Playback skips the suspension solver. Sample its line at the current pose
 * without changing the wheel timers, tyre forces or recording velocity. */
export function skidmarkContact(sim:Simulation,body:RAPIER.RigidBody,start:Vec3,length:number,offset:number,
 sources?:ReadonlyMap<number,Pick<InstalledCollisionSource,'source'>>){
 const q=new Quaternion().copy(body.rotation());
 const origin=new Vector3(start.x,start.z,-start.y).applyQuaternion(q).add(body.translation());
 const down=new Vector3(0,-1,0).applyQuaternion(q);
 const hit=sim.world.castRayAndGetNormal(new RAPIER.Ray(origin,down),length,false,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
  VEHICLE_COLLISION_GROUPS,sim.playerCollider,body,c=>c.solverGroups()!==PED_SOLVER_GROUPS);
 if(!hit||hit.timeOfImpact>=length)return;
 const source=sources?.get(hit.collider.handle)?.source;
 const point=origin.addScaledVector(down,hit.timeOfImpact);
 if(offset)point.add(new Vector3(offset,0,0).applyQuaternion(q));
 return {x:point.x,y:-point.z,z:point.y,material:source?nativeCollisionSurface(source,hit)?.material??0:0};
}
