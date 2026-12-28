import type RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import {explosionDirection,explosionOnObject,explosionUnfreezes} from '../combat/nativeExplosion';

export interface ObjectBlast {
 origin:Vec3;force:number;falloff:number;
}
interface Target {
 model:string|number;isStatic:boolean;collisionForceDisabled:boolean;
 mass:number;turnMass:number;uprootLimit:number;boundRadius:number;
 response?:number;
 wake():RAPIER.RigidBody|undefined;
 damage(amount:number):void;
}

/** TriggerExplosionSectorList (Android 0x4cbe1c–3c, 0x4cc164–190).
 * The uproot test gates motion. Fixed and moving targets take the same
 * damage at the same distance. Callers handle glass and proof flags. */
export function blastObject({origin,force,falloff}:ObjectBlast,target:Target){
 if(falloff<=0)return;
 const {model,mass,turnMass,uprootLimit,boundRadius,response}=target;
 // MI_FENCE and MI_FENCE2 skip the force threshold.
 const fence=model===990||model===993||typeof model==='string'&&/^bar_barrier1[02]$/i.test(model);
 const eligible=!target.collisionForceDisabled&&response!==9&&
  (!target.isStatic||fence||explosionUnfreezes(force,uprootLimit));
 const body=eligible?target.wake():undefined;
 const p=body?.translation(),v=body?.linvel();
 const direction=p?explosionDirection({x:origin.x,y:-origin.z,z:origin.y},{x:p.x,y:-p.z,z:p.y}):{x:0,y:0,z:0};
 const moveSpeed=v?{x:v.x/50,y:-v.z/50,z:v.y/50}:{x:0,y:0,z:0};
 const hit=explosionOnObject({falloff,force,direction,mass,turnMass,boundRadius,moveSpeed,disableCollisionForce:!body});
 if(body&&hit.move&&hit.turn){
  const f=hit.move;
  body.applyImpulse({x:f.x*50,y:f.z*50,z:-f.y*50},true);
  // ApplyTurnForce acts half the bound radius above the centre. A
  // hanging body's turn force uses its base inertia despite the pivot.
  const arm=hit.turn.arm.z*50,t=hit.turn.impulse;
  if(response===8){
   const w=body.angvel();
   body.setAngvel({x:w.x-arm*t.y/turnMass,y:w.y,z:w.z-arm*t.x/turnMass},true);
  }else body.applyTorqueImpulse({x:-arm*t.y,y:0,z:-arm*t.x},true);
 }
 target.damage(hit.damage);
 return body;
}
