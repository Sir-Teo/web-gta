import type RAPIER from '@dimforge/rapier3d-compat';

// The main loop supplies a 30 Hz game tick across physics substeps.
// Standalone callers supply the time since their last check directly.
export function exitCheckSeconds(dt:number,gameFrameDue?:boolean){
 return gameFrameDue===undefined?dt:gameFrameDue?1/30:0;
}

/** CVehicle::CanPedJumpOutCar (PC 0x6D2030). A pilot waiting to
 * leave, or a rider waiting on a recently tipped automobile or quad.
 * The tenth is taken once per query. Only the gravity comparison
 * and fixed speed decrement depend on CTimer::GetTimeStep(). */
export function slowForExit(body:RAPIER.RigidBody,seconds:number,velocity=body.linvel(),turn=body.angvel()){
 const step=seconds*50,speed=Math.hypot(velocity.x,velocity.y,velocity.z)/50;
 const scale=.01*speed*speed>(.008*step)**2 ? .9 : speed>0 ? Math.max(0,1-.016*step/speed) : 0;
 body.setAngvel({x:turn.x*.9,y:turn.y*.9,z:turn.z*.9},true);
 body.setLinvel({x:velocity.x*scale,y:velocity.y*scale,z:velocity.z*scale},true);
}
