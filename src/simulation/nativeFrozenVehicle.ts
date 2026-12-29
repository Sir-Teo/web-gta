import RAPIER from '@dimforge/rapier3d-compat';
/** FREEZE_CAR_POSITION holds motion without removing the vehicle from world collision. Rapier's kinematic body
 * represents that physical constraint; the prior body mode is restored when the script releases it. */
const held=new WeakMap<object,{type:RAPIER.RigidBodyType;linear?:RAPIER.Vector;angular?:RAPIER.Vector}>();
// Both a freeze and a deck can mask the velocity-driven mode. A playback
// may begin before either and continue through both releases.
const directPlayback=new WeakSet<RAPIER.RigidBody>();
// DETACH_CAR preserves +e8. A parked vehicle's old wheel support is no
// longer valid, so its first free control pass must run gravity and suspension
// before allowing the host's parked-body sleep shortcut again.
const detached=new WeakSet<RAPIER.RigidBody>();
export function takeDetachedVehicleStep(body:RAPIER.RigidBody){
 return detached.delete(body);
}
const atRest={x:0,y:0,z:0};
const floatVelocity=(v:RAPIER.Vector):RAPIER.Vector=>({x:Math.fround(v.x),y:Math.fround(v.y),z:Math.fround(v.z)});
const attachment=new WeakMap<object,{parent?:RAPIER.RigidBody;linear:RAPIER.Vector;angular:RAPIER.Vector}>();

export function vehicleLinearVelocity(body:Pick<RAPIER.RigidBody,'linvel'>){
 const state=held.get(body);
 return state?.linear??attachment.get(body)?.linear??(state?atRest:body.linvel());
}
export function vehicleAngularVelocity(body:RAPIER.RigidBody){
 const state=held.get(body);
 return state?.angular??attachment.get(body)?.angular??(state?atRest:body.angvel());
}

function pointVelocity(v:RAPIER.Vector,w:RAPIER.Vector,{x,y,z}:RAPIER.Vector){
 return floatVelocity({x:v.x+w.y*z-w.z*y,y:v.y+w.z*x-w.x*z,z:v.z+w.x*y-w.y*x});
}

/** ATTACH_CAR_TO_OBJECT is legal before the streamed model has a body. */
export function updateObjectAttachmentMotion(child:RAPIER.RigidBody,v:RAPIER.Vector,angular:RAPIER.Vector,arm:RAPIER.Vector){
 const state=held.get(child);
 if(state){state.linear=undefined;state.angular=undefined;}
 attachment.set(child,{linear:pointVelocity(v,angular,arm),angular});
}

/** PositionAttachedEntity (4ab05c) uses the speed at the load, including
 * the carrier's angular motion. A position-driven carrier keeps its actual
 * script or playback velocity outside Rapier. */
export function updateAttachedMotion(child:RAPIER.RigidBody,parent?:RAPIER.RigidBody){
 if(!parent){attachment.delete(child);return;}
 const state=held.get(child);
 if(state){state.linear=undefined;state.angular=undefined;}
 const p=child.translation(),angular=vehicleAngularVelocity(parent);
 let linear;
 if(held.has(parent)||attachment.has(parent)){
  const v=vehicleLinearVelocity(parent),c=parent.worldCom();
  const x=p.x-c.x,y=p.y-c.y,z=p.z-c.z;
  linear=pointVelocity(v,angular,{x,y,z});
 }else linear=parent.velocityAtPoint(p);
 attachment.set(child,{parent,linear,angular});
}
export function hasAttachedMotion(body:RAPIER.RigidBody){return attachment.has(body);}

/** Direct playback carries its loads outside the player's physics range.
 * The recording can start or hand off to AI after attachment. */
export function carriedByRecording(body:RAPIER.RigidBody){
 const parent=attachment.get(body)?.parent;
 return !!parent&&parent.isValid()&&isDirectPlayback(parent);
}

/** DettachEntityFromEntity (4abb40). A frozen child loses its deck speed
 * and stays held until the script clears the freeze. The other path keeps
 * the last deck rotation while the caller assigns the new linear velocity. */
export function detachVehicleMotion(body:RAPIER.RigidBody,onRails=false){
 const previous=attachment.get(body);
 attachment.delete(body);
 detached.add(body);
 const state=held.get(body);
 if(state){
  state.linear=undefined;state.angular=undefined;
  if(directPlayback.has(body))state.type=RAPIER.RigidBodyType.KinematicVelocityBased;
  else if(onRails)state.type=RAPIER.RigidBodyType.KinematicPositionBased;
  else if(state.type===RAPIER.RigidBodyType.KinematicPositionBased)state.type=RAPIER.RigidBodyType.Dynamic;
  body.setNextKinematicTranslation(body.translation());
  body.setNextKinematicRotation(body.rotation());
  return true;
 }
 // DRUGS1 starts recordings 270/271 on the loads just before DETACH_CAR.
 // Like a freeze, direct playback sets bit 2. Ignore the carrier and push.
 if(directPlayback.has(body)||body.bodyType()===RAPIER.RigidBodyType.KinematicVelocityBased){
  body.setBodyType(RAPIER.RigidBodyType.KinematicVelocityBased,true);
  body.setLinvel(atRest,true);body.setAngvel(atRest,true);
  return true;
 }
 // WorldTrain.applyPose keeps the carriage on its track. Only a
 // derailed carriage can take the ordinary detach impulse.
 if(onRails)return true;
 if(body.bodyType()===RAPIER.RigidBodyType.KinematicPositionBased)body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 if(previous)body.setAngvel(previous.angular,true);
 return false;
}

/** A position-driven body ignores velocity writes. The script can still read one before ApplyMoveSpeed clears it. */
export function setScriptVehicleLinearVelocity(body:RAPIER.RigidBody,velocity:RAPIER.Vector,wake=true){
 const state=held.get(body);
 const deck=attachment.get(body);
 if(deck)deck.linear=floatVelocity(velocity);
 else if(state)state.linear=floatVelocity(velocity);
 else body.setLinvel(velocity,wake);
}
export function frozenVehicleLinearVelocity(body:RAPIER.RigidBody):Readonly<RAPIER.Vector>{
 return held.get(body)?.linear??attachment.get(body)?.linear??atRest;
}

/** Keep a scripted turn-rate write through a same-frame release, as with linear velocity. */
export function setScriptVehicleAngularVelocity(body:RAPIER.RigidBody,velocity:RAPIER.Vector,add:boolean,wake=true){
 const state=held.get(body);
 if(add){
  const previous=vehicleAngularVelocity(body);
  velocity={x:previous.x+velocity.x,y:previous.y+velocity.y,z:previous.z+velocity.z};
 }
 const deck=attachment.get(body);
 if(deck)deck.angular=floatVelocity(velocity);
 else if(state)state.angular=floatVelocity(velocity);
 else body.setAngvel(velocity,wake);
}

/** CAutomobile::Teleport (0x6acdb8) and CBike::Teleport (0x6ba2c4) clear both speeds.
 * A 0574 hold can otherwise restore the old motion on a same-frame release. */
export function clearVehicleTeleportMotion(body:RAPIER.RigidBody,wake=true){
 setScriptVehicleLinearVelocity(body,atRest,wake);
 setScriptVehicleAngularVelocity(body,atRest,false,wake);
}

export function isDirectPlayback(body:RAPIER.RigidBody){
 // A slot can outlive a handoff. Only a known hold or attachment may
 // mask the mode of a vehicle still under direct playback.
 return body.bodyType()===RAPIER.RigidBodyType.KinematicVelocityBased||
  directPlayback.has(body)&&(held.has(body)||attachment.has(body));
}

/** A recording changes the mode the vehicle returns to once the script releases its hold. */
export function setPositionedPlaybackMode(body:RAPIER.RigidBody,playing:boolean,releasedType:RAPIER.RigidBodyType){
 if(playing)directPlayback.add(body);
 else directPlayback.delete(body);
 const state=held.get(body);
 if(!state)return attachment.has(body);
 if(playing)state.type=RAPIER.RigidBodyType.KinematicVelocityBased;
 else if(state.type===RAPIER.RigidBodyType.KinematicVelocityBased)state.type=releasedType;
 return true;
}

export function syncFrozenVehicle(body:RAPIER.RigidBody,frozen:boolean,preserveKinematic=false,preserveVelocity=false){
 let state=held.get(body);
 if(!frozen&&!state)return false;
 if(!body.isValid())return false;
 if(frozen){
  const type=body.bodyType();
  if(!state){
   state={type};held.set(body,state);
   // 0574 sets the hold flags without the immediate speed reset from 0519.
   if(preserveVelocity&&!attachment.has(body)){state.linear=body.linvel();state.angular=body.angvel();}
  }else if(!preserveVelocity){state.linear=undefined;state.angular=undefined;}
  // 0519 clears all six components immediately, also between attaching
  // a child and its next PositionAttachedEntity call.
  if(!preserveVelocity&&preserveKinematic){
   const deck=attachment.get(body);
   if(deck)deck.linear=deck.angular=atRest;
  }
  if(type!==RAPIER.RigidBodyType.KinematicPositionBased){
   state.type=type;
   body.setLinvel(atRest,true);body.setAngvel(atRest,true);
   body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  }
  body.setNextKinematicTranslation(body.translation());body.setNextKinematicRotation(body.rotation());
 }else if(state){
  // Playback may have taken a different body mode while frozen. An attachment can own the same kinematic mode;
  // the host tells release to leave it in place rather than restoring the pre-attachment dynamic mode.
  if(!preserveKinematic&&state.type!==RAPIER.RigidBodyType.KinematicPositionBased&&body.bodyType()===RAPIER.RigidBodyType.KinematicPositionBased){
   body.setBodyType(state.type,true);
   body.setLinvel(state.linear??atRest,true);body.setAngvel(state.angular??atRest,true);
  }
  held.delete(body);
 }
 return frozen;
}
