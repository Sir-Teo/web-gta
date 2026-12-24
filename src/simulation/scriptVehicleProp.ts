import type {ScmObjects} from '../engine/ScmObjects';
import {WEAPON} from '../combat/nativeDamageAnim';
import type {VehicleProp,PropMotion} from './vehiclePropContacts';

type Physics={turnMass?:number;elasticity?:number;uprootLimit?:number};

/** CPhysical::ApplyCollision and ProcessCollisionSectorList also act on CObjects made by SCM.
 * Keep the script's handle, proofs and damage records when a parked prop becomes mobile. */
export function scriptVehicleProp(objects:ScmObjects,handle:number,values:Physics,source:'vehicle'|'playerVehicle'|'fork',incoming?:PropMotion,vehicleModel?:number):VehicleProp|undefined{
 const o=objects.at(handle);
 const motion=source!=='fork'&&!o.isStatic&&!o.dontApplySpeed&&!o.colDamageEffect&&o.mass<99998?incoming:undefined;
 if(!o.usesCollision||o.broken||o.attachedTo||o.attachedToEntity&&!motion||o.carriedByRope||o.heldBy||o.door||o.poolBall)return;
 const mass=o.mass,uprootLimit=o.dontApplySpeed?9999:values.uprootLimit??0;
 // A moving load needs its own incoming motion for vehicle damage. Forks
 // still cannot lift a hook or another attached object.
 if(vehicleModel===530&&!o.colDamageEffect)return; // The moving fork resolves loads separately.
 if(source==='fork'){
  if(o.dontApplySpeed||mass>=99998)return;
 }else if(!motion&&!o.colDamageEffect&&(mass>=99998||uprootLimit>=9999||!o.isStatic))return;
 const state={health:o.health,renderDamaged:o.renderDamaged,destroyed:false,exploded:false};
 return {motion,mass,turnMass:o.turnMass??values.turnMass??mass,elasticity:values.elasticity??0,uprootLimit,
  effect:o.colDamageEffect,colDamageMultiplier:o.colDamageMultiplier,state,
  applyDamage:damage=>objects.damage(handle,damage,WEAPON.runOverByCar,source==='playerVehicle'?'playerVehicle':'vehicle',vehicleModel),
  damaged:({result})=>{
   state.health=o.health;state.renderDamaged=o.renderDamaged;state.destroyed=result.removed;
  },
  uproot:(move,turn)=>{
   if(!o.isStatic||o.dontApplySpeed||!o.usesCollision||mass>=99998)return false;
   objects.setDynamic(handle,true);
   // Contact velocities are renderer axes per second. SCM setters accept game axes per second.
   objects.setVelocity(handle,{x:move.x,y:-move.z,z:move.y});
   objects.setTurnSpeed(handle,{x:turn.x,y:-turn.z,z:turn.y});
   return true;
  }};
}
