import type {ScmObjects} from '../engine/ScmObjects';
import {WEAPON} from '../combat/nativeDamageAnim';
import type {VehicleProp,PropMotion} from './vehiclePropContacts';

type Physics={turnMass?:number;elasticity?:number;uprootLimit?:number};
export type LoadDamage={damageLoad(intensity:number,vehicleModel:406|530,player:boolean):boolean};

// CObject::ProcessControl (0x53a0b4–104) excludes the four rope tools even when detached.
// MatchAllModelStrings (0x55138c–1464) and levelxre.ide give three IDs. The harness has no IDE row.
const ropeTools=new Set<number|string>([3053,'INDUS_MAGNET',3054,'DYN_WREKING_BALL',3056,'MINI_MAGNET','CJ_PLAYER_HARNESS']);

/** CPhysical::ApplyCollision and ProcessCollisionSectorList also act on CObjects made by SCM.
 * Keep the script's handle, proofs and damage records when a parked prop becomes mobile. */
export function scriptVehicleProp(objects:ScmObjects,handle:number,values:Physics,source:'vehicle'|'playerVehicle'|'load',incoming?:PropMotion,vehicleModel?:number):(VehicleProp&LoadDamage)|undefined{
 const o=objects.at(handle);
 const motion=source!=='load'&&!o.isStatic&&!o.dontApplySpeed&&o.mass<99998?incoming:undefined;
 if(!o.usesCollision||o.broken||o.attachedTo||o.attachedToEntity&&(!motion||o.colDamageEffect)||o.carriedByRope||o.heldBy||o.door||o.poolBall)return;
 const mass=o.mass,uprootLimit=o.dontApplySpeed?9999:values.uprootLimit??0;
 // A moving load needs its own incoming motion for vehicle damage. Forks
 // still cannot lift a hook or another attached object.
 if(vehicleModel===530&&!o.colDamageEffect)return; // The moving fork resolves loads separately.
 if(source==='load'){
  if(o.dontApplySpeed||mass>=99998||ropeTools.has(typeof o.model==='string'?o.model.toUpperCase():o.model))return;
 }else if(!motion&&!o.colDamageEffect&&(mass>=99998||uprootLimit>=9999||!o.isStatic))return;
 const state={health:o.health,renderDamaged:o.renderDamaged,destroyed:false,exploded:false};
 const updateDamage=(removed:boolean)=>{
  state.health=o.health;state.renderDamaged=o.renderDamaged;state.destroyed=removed;
 };
 return {motion,mass,turnMass:o.turnMass??values.turnMass??mass,elasticity:values.elasticity??0,uprootLimit,
  effect:o.colDamageEffect,colDamageMultiplier:o.colDamageMultiplier,state,
  applyDamage:damage=>objects.damage(handle,damage,WEAPON.runOverByCar,source==='playerVehicle'?'playerVehicle':'vehicle',vehicleModel),
  damaged:({result})=>updateDamage(result.removed),
  // CObject::ProcessControl (0x53a13c–168) tests the recorded intensity after
  // ordinary collision damage and before checking the surface normal or speed.
  damageLoad:(intensity,carrier,player)=>{
   if(!o.usesCollision||o.broken||!objects.exists(handle)||objects.at(handle)!==o)return false;
   const damage=Math.fround(intensity);
   if(o.colDamageEffect&&damage>5)
    updateDamage(objects.damage(handle,damage,WEAPON.rammedByCar,player?'playerVehicle':'vehicle',carrier).removed);
   return !state.destroyed;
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
