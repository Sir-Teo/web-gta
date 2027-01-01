import type {GlassState} from '../simulation/nativeGlass';
import {NativePoolSlots} from './NativePoolSlots';
import {SHARED_AREA} from './areaCode';
import {requireAsset} from '../assets/binary';
import {objectExplosionKick} from '../combat/nativeExplosion';
import {physicalCanBeDamaged} from '../combat/nativePhysicalProofs';
import {applyObjectDamageHealth,objectBreaksJustFaces,OBJECT_EFFECT_THRESHOLD} from '../simulation/nativeObjectDamage';
import {objectDetachMotion,type DetachBasis,type DetachVector} from './nativeObjectDetach';
/* The script's own CObjects, pinned gta-reversed ead3051 (`ObjectCommands.cpp`'s Object namespace, which is
 * reversed, over `CObject::Create` and the CEntity/CPhysical fields each command reaches). The table stands in
 * for CPools' object pool: it holds what the script can read back, so a host can mirror each record into the
 * world it draws. Positions are native (x east, y north, z up) and headings are radians, as CEntity keeps them. */
/** CMatrix::SetRotate, radians in native axes. */
export function rotationRows({x,y,z}:DetachVector):DetachBasis{
 const sx=Math.sin(x),cx=Math.cos(x),sy=Math.sin(y),cy=Math.cos(y),sz=Math.sin(z),cz=Math.cos(z);
 return {
  right:{x:cz*cy-sz*sx*sy,y:cz*sx*sy+sz*cy,z:-(sy*cx)},
  forward:{x:-(sz*cx),y:cz*cx,z:sx},
  up:{x:cz*sy+sz*sx*cy,y:sz*sy-cz*sx*cy,z:cy*cx}
 };
}

/** CEntity::TransformFromObjectSpace (0x5334F0): an offset in an entity's own space taken into the world. */
export function transformFromObjectSpace(matrix:DetachBasis&{position:DetachVector},offset:DetachVector){
 return {
  x:matrix.right.x*offset.x+matrix.forward.x*offset.y+matrix.up.x*offset.z+matrix.position.x,
  y:matrix.right.y*offset.x+matrix.forward.y*offset.y+matrix.up.y*offset.z+matrix.position.y,
  z:matrix.right.z*offset.x+matrix.forward.z*offset.y+matrix.up.z*offset.z+matrix.position.z,
 };
}

// Android Multiply3x3 (0x52f92c and 0x52f96c) multiplies Y first, then
// accumulates X and Z with one rounding each. POOL2 tests a strict spin limit.
function spinComponent(v:DetachVector,x:number,y:number,z:number){
 const f=Math.fround,xy=f(f(v.x)*f(x)+f(f(v.y)*f(y)));
 return f(xy+f(v.z)*f(z));
}
function worldSpin(m:DetachBasis,v:DetachVector){
 const axis=(k:keyof DetachVector)=>spinComponent(v,m.right[k],m.forward[k],m.up[k]);
 return {x:axis('x'),y:axis('y'),z:axis('z')};
}

/** eObjectType, CObject::m_nObjectType: a script that runs as a mission creates OBJECT_MISSION, an external one
 * OBJECT_MISSION2; CTheScripts::CleanUpThisObject turns either into OBJECT_TEMPORARY. */
export const OBJECT_MISSION=2,OBJECT_TEMPORARY=3,OBJECT_TYPE_DECORATION=5,OBJECT_MISSION2=6;
/** CObject::IsMissionObject. */
export const isMissionObjectType=(type:number)=>type===OBJECT_MISSION||type===OBJECT_MISSION2;
/** CPools' object pool holds this many; the script never comes close. */
export const MAX_SCRIPT_OBJECTS=350;
/** eObjectColDamageEffect: nothing happens on a collision, the default a new object takes. */
export const COL_DAMAGE_EFFECT_NONE=0,COL_DAMAGE_EFFECT_SMASH_COMPLETELY=20;
/** CObject::Init's m_fHealth. */
export const DEFAULT_OBJECT_HEALTH=1000;
/** eObjectColDamageEffect's values ObjectDamage acts on (OBJECT.DAT's column 9). */
const EFFECT_CHANGE_MODEL=1,EFFECT_CHANGE_THEN_SMASH=21,EFFECT_BREAKABLE=200,EFFECT_BREAKABLE_REMOVED=202;
/** What CObjectData::SetObjectData copies from a model's OBJECT.DAT row; a model without one gets the default
 * object info (a multiplier of one, no effect) and 99999 of mass. */
export interface ScmObjectInfo {colDamageEffect:number;colDamageMultiplier:number;smashMultiplier:number;mass:number;specialCollisionResponse?:number;causesExplosion?:number}
/** Who did the damage, as far as ObjectDamage asks: the player's ped or vehicle pass bInvulnerable. */
export type ScmObjectDamager='player'|'playerVehicle'|'vehicle'|'other'|undefined;
/** What ObjectDamage did: bWasDestroyed, whether the object lost its collision and was hidden, whether its model
 * swapped to the damaged one, and whether it went to the break manager (with bJustFaces). */
export interface ScmObjectDamageResult {destroyed:boolean;removed:boolean;changedModel:boolean;broken?:{justFaces:boolean}}
/** eWeaponType's WEAPON_UNIDENTIFIED and WEAPON_RUNOVERBYCAR. */
const WEAPON_UNIDENTIFIED=55,WEAPON_RUNOVERBYCAR=50;
export interface ScmObject {
 handle:number;model:number|string;
 /** OBJECT.DAT response 9: bDisableZ, initially without gravity; a pocket enables it. */
 poolBall?:{applyGravity:boolean};
 /** Response 8 pivots about the model origin, with its centre of mass below the hook. */
 hanging?:boolean;
 /** Host observes explicit SET_OBJECT_DYNAMIC writes even if the value repeats a sleeping body's state. */
 staticRevision?:number;
 /** Native SWINGDOOR/LOCKDOOR state. Start angle is captured when the static door first moves. */
 door?:{startAngle:number;open:boolean;moving:boolean};
 /** LOCK_DOOR physical flags: collision force disabled and collidable. */
 doorLocked?:boolean;
 position:{x:number;y:number;z:number};
 /** CObject::objectFlags.bIsPhotographed, which TakePhotograph sets and HAS_OBJECT_BEEN_PHOTOGRAPHED reads. */
 photographed?:boolean;
 /** Where CREATE_OBJECT put an object whose model's collision was still being read: the host lifts it by the base
  * offset once the collision is in, if nothing has moved it since. */
 pendingBaseLift?:{x:number;y:number;z:number};
 /** CEntity heading, radians, and the full orientation SET_OBJECT_ROTATION gives it. */
 heading:number;rotation:{x:number;y:number;z:number};
 /** CPhysical::m_vecMoveSpeed, native units per frame. */
 velocity:{x:number;y:number;z:number};
 /** CPhysical::m_vecTurnSpeed, radians per frame about the native axes. */
 turnSpeed:{x:number;y:number;z:number};
 scale:number;usesCollision:boolean;objectType:number;
 /** CObject::m_fHealth, which CObject::Init sets to a thousand, and whether anything has taken any of it. */
 health:number;damaged:boolean;
 /** CObject::m_nLastWeaponDamage: the weapon type of the last ObjectDamage that reached the effect, -1 (255) for none. */
 lastWeaponDamage:number;
 /** CEntity::m_bRenderDamaged: the model has swapped to its damaged atomic. */
 renderDamaged:boolean;
 /** CPhysical::physicalFlags.bRenderScorched, selecting fixed ambient lighting in CObject::SetupLighting. */
 renderScorched?:boolean;
 /** CPhysical::m_fContactSurfaceBrightness from the last unattached pre-render. Starts at 1. */
 contactSurfaceBrightness?:number;
 /** CEntity::bDrawLast: draw through the distance-sorted alpha entity list. Unset keeps the model's default. */
 drawLast?:boolean;
 /** objectFlags bit 10 for HAS_OBJECT_OF_TYPE_BEEN_SMASHED, distinct from CGlass bits 4 and 5. */
 broken:boolean;
 glass?:GlassState;
 /** objectFlags.bIsTargetable, which MAKE_OBJECT_TARGETTABLE sets. */
 targetable:boolean;
 /** physicalFlags.bInvulnerable, which SET_OBJECT_ONLY_DAMAGED_BY_PLAYER sets: only the player's ped or vehicle
  * set off the damage effect (the health still goes down). */
 onlyDamagedByPlayer:boolean;
 /** m_pObjectInfo's m_fColDamageMultiplier and m_fSmashMultiplier, and m_fMass. */
 colDamageMultiplier:number;smashMultiplier:number;mass:number;
 /** CPhysical::m_fTurnMass as SET_OBJECT_TURN_MASS set it; otherwise OBJECT.DAT's (the host's). */
 turnMass?:number;
 /** objectFlags.bEnableDisabledAttractors (ENABLE_DISABLED_ATTRACTORS_ON_OBJECT): CTaskComplexUseAttractor and
  * CPopulation use the object's attractors though they are switched off. */
 enableDisabledAttractors?:boolean;
 /** CEntity::bIsVisible, which SET_OBJECT_VISIBLE clears. */
 visible:boolean;
 /** CEntity::m_pAttachedTo with its offset and rotation: what the object hangs from and where on it. The
  * offset is in the host's own axes and the rotation is three angles about them, as the commands give them. */
 attachedTo?:{kind:'vehicle'|'ped'|'object';handle:number;offset:{x:number;y:number;z:number};rotation:{x:number;y:number;z:number}};
 /** The whole matrix, native rows, when something other than the heading and three angles sets it: the hand bone
  * of a ped holding the object (CTaskSimpleHoldEntity::SetPedPosition copies the bone's matrix). */
 matrix?:{right:{x:number;y:number;z:number};forward:{x:number;y:number;z:number};up:{x:number;y:number;z:number}};
 /** CTaskSimpleHoldEntity on the ped holding it: the ped's handle (the player's is 1), the offset, the PED_NODE the
  * object follows, the bone flags and m_fRotation (the object's heading less the ped's when it was taken). */
 heldBy?:{ped:number;offset:{x:number;y:number;z:number};node:number;flags:number;rotation:number;
  /** Held by TASK_PICK_UP_SECOND_OBJECT, on the ped's other partial task slot. */
  second?:boolean};
 /** CEntity::m_nAreaCode, which SET_OBJECT_AREA_VISIBLE sets as the char command sets a ped's. */
 areaCode:number;
 /** CEntity::m_pLod, the object this one is the detailed version of, as a handle. */
 lod?:number;
 /** CObject::m_nColDamageEffect: what a collision does to the object; smashing starts at twenty. */
 colDamageEffect:number;
 savedColDamageEffect?:number;
 /** 0550 overrides bDisableCollisionForce as well as bDontApplySpeed.
  * Before that command the model's original mass determines the flag. */
 collisionForceDisabled?:boolean;
 /** Heavy models start with gravity off. 0550 and 0906 leave that bit alone. */
 gravityDisabled?:boolean;
 /** Set before registering a secondary blast, even if all explosion slots are full. */
 exploded?:boolean;
 dontApplySpeed:boolean;
 /** CEntity::m_bIsStatic, the inverse of what SET_OBJECT_DYNAMIC asks for. */
 isStatic:boolean;
 /** CPhysical's ignored entity after DETACH_OBJECT or while SORT_OUT waits for a body. */
 ignoredAttachment?:{kind:'vehicle'|'ped'|'object';handle:number};
 centreOfMass?:DetachVector;
 /** CPhysical::physicalFlags.bAttachedToEntity: a rope's hook, or what hangs on one. CObject::ProcessControl never lets
  * such an object come to rest. */
 attachedToEntity?:boolean;
 /** physicalFlags.bCarriedByRope: on a rope's hook (CRopes::IsCarriedByRope). */
 carriedByRope?:boolean;
 /** objectFlags.bCanBeAttachedToMagnet: a crane's hook may take it. CObject::Init sets it on every object (iOS
  * 0x1002d6590); WINCH_CAN_PICK_OBJECT_UP sets or clears it. Unset reads as set. */
 magnetic?:boolean;
 /** SET_OBJECT_AS_STEALABLE: the player may pick it up with the enter/exit button and carry it. */
 stealable?:boolean;
 /** Solid room furniture rendered through the object view. It participates as a building in world searches. */
 interiorFixture?:boolean;
 /** CPhysical::physicalFlags' five proofs, in the order SET_CAR_PROOFS and SET_CHAR_PROOFS take them. */
 proofs:{bullet:boolean;fire:boolean;explosion:boolean;collision:boolean;melee:boolean};
 /** CTheScripts::MissionCleanUp holds the object while this is set; DONT_REMOVE_OBJECT takes it off the list. */
 missionCleanup:boolean;
 /** objectFlags.bFadingIn, which REMOVE_OBJECT_ELEGANTLY sets: the clump's alpha (CVisibilityPlugins, 255 down), which
  * CObject::PreRender lowers by 16 a frame and at 0 CPopulation::ManageObject deletes the object. */
 fadeAlpha?:number;
 /** physicalFlags.bCanBeCollidedWith, which SET_OBJECT_RECORDS_COLLISIONS sets: whether the object keeps a record
  * of what it touches. */
 recordsCollisions?:boolean;
 /** The CAnimBlendAssociation PLAY_OBJECT_ANIM put on the object's clump, if any. */
 anim?:ScmObjectAnim;
 /** Set on an object that stands for a placement of the map (a dummy the game turns into a CObject as the player
  * nears it), which a script brain was started on: the map draws and collides it, so a host makes it no view. */
 worldPlacement?:string;
}
/** A clump's animation association as the object commands reach it: the hierarchy's name and block, m_CurrentTime
 * and m_Speed (seconds), ANIMATION_LOOPED and ANIMATION_STARTED, whether it fades out once done, and the hierarchy's
 * m_fTotalTime once the host has the clip. `fading` counts down the -4 blend-out that ends in its deletion. */
export interface ScmObjectAnim {name:string;block:string;time:number;speed:number;loop:boolean;fadeOutWhenDone:boolean;running:boolean;length?:number;fading?:number}
/** A finished association that fades out does so at a blend delta of -4: a quarter second. */
const FADE_OUT_SECONDS=.25;
/** FixAngleDegrees (Scripts/CommandParser/Utility.hpp): one step either way, not a modulo. */
export function fixAngleDegrees(degrees:number){
 if(degrees<0)return degrees+360;
 if(degrees>360)return degrees-360;
 return degrees;
}
/** Physical bit 2. A lock overrides the model, and 0550 can explicitly clear the heavy default. */
export function objectCollisionForceDisabled(object:ScmObject){
 return !!object.doorLocked||(object.collisionForceDisabled??object.mass>=99998);
}
const DEG=Math.PI/180;
// These names are part of the checkpoint format. Preserve explicit false for
// optional flags whose model defaults may be true (magnets and locked doors).
const requiredFlags=['usesCollision','isStatic','dontApplySpeed','visible','renderDamaged','broken','targetable',
 'onlyDamagedByPlayer','damaged'] as const;
const savedFlags=[...requiredFlags,'photographed','drawLast','enableDisabledAttractors','doorLocked','magnetic','stealable',
 'recordsCollisions','renderScorched'] as const;
const proofNames=['bullet','fire','explosion','collision','melee'] as const;
function savedObject(o:ScmObject,slot?:number){
 const {handle,model,position,rotation,heading,matrix,scale,areaCode,colDamageEffect,health,lod,pendingBaseLift}=o;
 return {handle,slot,model,position,rotation,heading,matrix,scale,areaCode,colDamageEffect,health,lod,pendingBaseLift,
  // Android 0x563ee4 preserves the whole object flag word. Keep older flag arrays readable.
  ...(o.glass?{glass:{...o.glass}}:{}),
  flags:savedFlags.map(key=>o[key]??null),proofs:proofNames.map(key=>o.proofs[key])};
}
type ObjectCheckpoint={next:number;rows:(Omit<ReturnType<typeof savedObject>,'slot'>&{slot?:number})[]};
/** The script's objects. Handles are never reused while an object lives, as a pool handle carries a slot and a
 * reuse counter; a deleted object's handle stops existing, which is what DOES_OBJECT_EXIST reports. */
export class ScmObjects {
 /** CWorld::SnookerTableMin/Max. SET_POOL_TABLE_COORDS copies raw corners, without sorting. */
 readonly poolTable={min:{x:0,y:0,z:0},max:{x:0,y:0,z:0}};
 setPoolTableCoords(x1:number,y1:number,z1:number,x2:number,y2:number,z2:number){
  this.poolTable.min={x:Math.fround(x1),y:Math.fround(y1),z:Math.fround(z1)};
  this.poolTable.max={x:Math.fround(x2),y:Math.fround(y2),z:Math.fround(z2)};
 }
 /** CObjectData::SetObjectData's lookup, which the host fills from OBJECT.DAT once it is read. */
 objectInfo?:(model:number|string)=>ScmObjectInfo|undefined;
 /** Whether the model is a clump (the IDE's anim and hier sections) rather than a single atomic: only a clump takes
  * an animation. Unset, every model does. */
 clumpModel?:(model:number|string)=>boolean;
 /** Release streamed placements before saved objects can reuse their handles. */
 beforeRestore?:()=>void;
 onRemove?:(object:ScmObject)=>void;
 onExplosion?:(object:ScmObject)=>void;
 /** CObject::TryToExplode (0x53c1d0). An incoming blast checks this
  * before proofs. Destruction also reaches it from ObjectDamage. */
 tryToExplode(object:ScmObject){
  if(object.exploded)return false;
  const info=this.objectInfo?.(object.model);
  if(!info?.causesExplosion)return false;
  object.exploded=true;
  this.onExplosion?.(object);
  // A prop already smashed by a bullet still registers its explosion.
  // Only a surviving prop can be broken or launched by this step.
  if(!object.usesCollision)return true;
  if(object.colDamageEffect===EFFECT_BREAKABLE||object.colDamageEffect===EFFECT_BREAKABLE_REMOVED){
   this.damage(object.handle,10000,51,'other');
  }else if(!(object.collisionForceDisabled??info.mass>=99998)&&!object.doorLocked&&!object.dontApplySpeed){
   this.addToVelocity(object.handle,objectExplosionKick());
   if(object.isStatic)this.setDynamic(object.handle,true);
  }
  return true;
 }
 /** 0723 dispatches atomic glass to CGlass before setting the independent broken flag. */
 breakGlass?:(object:ScmObject)=>boolean;
 /** Automatic forklift and dumper attachments share the SCM parent
  * queries. Physics updates their poses. */
 private readonly vehicleLoads=new WeakMap<ScmObject,{kind:'vehicle';handle:number;release:()=>void}>();
 holdOnVehicle(object:ScmObject,vehicle:number,release:()=>void){
  this.vehicleLoads.set(object,{kind:'vehicle',handle:vehicle,release});
  return ()=>this.vehicleLoads.delete(object);
 }
 attachment(handle:number){
  const object=this.at(handle);
  return object.attachedTo??this.vehicleLoads.get(object);
 }
 private readonly objects=new Map<number,ScmObject>();
 // CPools::Initialise (4b153c–1560) allocates 350 CObjects.
 private slots=new NativePoolSlots<ScmObject>(MAX_SCRIPT_OBJECTS);
 descending(){return this.slots.descending();}
 // Short-lived effects are TEMP_OBJECTs with an initial expiry of zero.
 // Adopted map placements and released script props have different lifetimes.
 private readonly debris=new Set<ScmObject>();
 createDebris(model:number,position:ScmObject['position']){
  if(this.count>=MAX_SCRIPT_OBJECTS)return;
  const object=this.create(model,position,{external:false,missionCleanup:false});
  object.objectType=OBJECT_TEMPORARY;object.isStatic=false;
  this.debris.add(object);
  return object;
 }
 /** CPopulation::ManagePopulation visits 1/32 of the pool each frame. */
 manageDebris(frame:number){
  if(!this.debris.size)return;
  const batch=frame&31,first=Math.floor(MAX_SCRIPT_OBJECTS*batch/32),end=Math.floor(MAX_SCRIPT_OBJECTS*(batch+1)/32);
  for(const o of this.debris){
   const slot=this.slots.indexOf(o)!;
   if(slot>=first&&slot<end)this.remove(o.handle);
  }
 }
 /** The objects waiting on their CREATE_OBJECT base lift (ScmObject.pendingBaseLift). */
 readonly pendingBaseLifts=new Set<ScmObject>();
 private nextHandle=1;
 /** The objects handed to g_breakMan since the host last looked, each with BreakObject_c::Init's bJustFaces: the
  * host spawns the pieces from the model while it still has it. */
 readonly broken:{handle:number;justFaces:boolean}[]=[];
 get count(){return this.objects.size;}
 get handles(){return [...this.objects.keys()];}
 /** Every record, for a host mirroring them into the world it draws. */
 get all():readonly ScmObject[]{return [...this.objects.values()];}
 /** The records without a copy, for a host that walks them every frame. */
 values(){return this.objects.values();}
 /** CPools::SaveObjectPool (Android 0x567214) selects OBJECT_MISSION only.
  * Retain the allocator cursor even when the last handles were deleted. */
 checkpoint():ObjectCheckpoint{
  return {next:this.nextHandle,rows:this.all.filter(o=>o.objectType===OBJECT_MISSION&&o.fadeAlpha===undefined).map(o=>savedObject(o,this.slots.indexOf(o)))};
 }
 /** Build from model defaults like CObjectSaveStructure::Extract. MAIN keeps exact
  * handles in locals and globals. Never reattach to a previous session's bodies. */
 prepareRestore({next,rows}:ObjectCheckpoint){
  function check(ok:unknown):asserts ok{requireAsset(ok,'Invalid script object checkpoint.');}
  const integer=(n:number)=>Number.isInteger(n)&&n>0&&n<=0x7fffffff;
  const finite=(n:number)=>Number.isFinite(n)&&Number.isFinite(Math.fround(n));
  const vector=(v:ScmObject['position'])=>v&&[v.x,v.y,v.z].every(finite);
  check(integer(next)&&Array.isArray(rows)&&rows.length<=MAX_SCRIPT_OBJECTS);
  const pool=new ScmObjects(),slots=new NativePoolSlots<ScmObject>(MAX_SCRIPT_OBJECTS);
  pool.objectInfo=this.objectInfo;
  for(const row of rows){
   const {handle,model,position,rotation,heading,matrix,scale,areaCode,colDamageEffect,health,lod,pendingBaseLift,flags,proofs}=row;
   check(integer(handle)&&handle<next&&!pool.exists(handle));
   check(typeof model==='string'?model.length>0&&model.length<=32:Number.isInteger(model)&&model>=0&&model<=0x7fffffff);
   check(vector(position)&&vector(rotation)&&[heading,scale,health].every(finite));
   check([areaCode,colDamageEffect].every(n=>Number.isInteger(n)&&n>=0&&n<=255));
   check(lod===undefined||integer(lod)&&lod<next);
   check(pendingBaseLift===undefined||vector(pendingBaseLift));
   check(matrix===undefined||matrix&&[matrix.right,matrix.forward,matrix.up].every(vector));
   check(Array.isArray(flags)&&flags.length===savedFlags.length&&Array.isArray(proofs)&&proofs.length===proofNames.length);
   pool.nextHandle=handle;
   const o=pool.create(model,position,{external:false,missionCleanup:false});
   // 567224 saves the full pool ref, 5674e0 restores the indexed object.
   if(row.slot!==undefined)check(slots.restore(o,row.slot));
   if(row.glass!==undefined){
    check(row.glass&&typeof row.glass.hasBrokenGlass==='boolean'&&typeof row.glass.brokenAltogether==='boolean');
    o.glass={hasBrokenGlass:row.glass.hasBrokenGlass,brokenAltogether:row.glass.brokenAltogether};
   }
   Object.assign(o,{rotation,heading,matrix,scale,areaCode,colDamageEffect,health,lod,pendingBaseLift});
   savedFlags.forEach((key,i)=>{
    const value=flags[i];
    if(value===null){check(i>=requiredFlags.length);return;}
    check(typeof value==='boolean');o[key]=value;
   });
   proofNames.forEach((key,i)=>{check(typeof proofs[i]==='boolean');o.proofs[key]=proofs[i];});
  }
  // Legacy saves and recovered startup props have no slot. Reserve all
  // explicit indices first, then allocate those props in their saved order.
  for(const o of pool.values())if(!slots.has(o))slots.add(o);
  return ()=>{
   for(const object of this.objects.values())this.vehicleLoads.get(object)?.release();
   this.beforeRestore?.();
   if(this.onRemove)for(const object of this.objects.values())this.onRemove(object);
   this.objects.clear();this.debris.clear();this.slots=slots;this.fading.clear();this.broken.length=0;this.pendingBaseLifts.clear();
   this.nextHandle=next;
   for(const o of pool.values()){
    this.objects.set(o.handle,o);
    if(o.pendingBaseLift)this.pendingBaseLifts.add(o);
   }
  };
 }
 /** CreateObject: the script's object at a position. CREATE_OBJECT drops the point to the ground and lifts the
  * object by the distance from its centre of mass to the base of its model; CREATE_OBJECT_NO_OFFSET does
  * neither, so the host's ground and base-offset lookups are only needed by the first. */
 create(model:number|string,position:{x:number;y:number;z:number},options:{external:boolean;missionCleanup:boolean}){
  requireAsset(this.objects.size<MAX_SCRIPT_OBJECTS,'Script object pool is full.');
  requireAsset(Number.isFinite(position.x)&&Number.isFinite(position.y)&&Number.isFinite(position.z),'Invalid script object position.');
  const handle=this.nextHandle++;
  const object:ScmObject={handle,model,position:{...position},heading:0,rotation:{x:0,y:0,z:0},velocity:{x:0,y:0,z:0},turnSpeed:{x:0,y:0,z:0},scale:1,usesCollision:true,
   objectType:options.external?OBJECT_MISSION2:OBJECT_MISSION,areaCode:SHARED_AREA,colDamageEffect:COL_DAMAGE_EFFECT_NONE,dontApplySpeed:false,isStatic:true,
   health:DEFAULT_OBJECT_HEALTH,damaged:false,visible:true,lastWeaponDamage:-1,renderDamaged:false,broken:false,targetable:false,onlyDamagedByPlayer:false,
   colDamageMultiplier:1,smashMultiplier:1,mass:99999,
   proofs:{bullet:false,fire:false,explosion:false,collision:false,melee:false},missionCleanup:options.missionCleanup};
  // CObject::Init -> CObjectData::SetObjectData. A model with a heavy row (99998 or more) and no effect is explosion
  // proof, as one without a row is.
  if(this.objectInfo){
   const info=this.objectInfo(model);
   if(info){
    object.colDamageEffect=info.colDamageEffect;object.colDamageMultiplier=info.colDamageMultiplier;object.smashMultiplier=info.smashMultiplier;object.mass=info.mass;
    if(info.specialCollisionResponse===6||info.specialCollisionResponse===7){object.door={startAngle:-1001,open:false,moving:info.specialCollisionResponse===7};object.doorLocked=info.specialCollisionResponse===7;}
    if(info.specialCollisionResponse===8)object.hanging=true;
    if(info.specialCollisionResponse===9)object.poolBall={applyGravity:false};
    if(info.mass>=99998&&!info.colDamageEffect)object.proofs.explosion=true;
   }else object.proofs.explosion=true;
   if(object.mass>=99998)object.gravityDisabled=true;
  }
  this.objects.set(handle,object);this.slots.add(object);
  return object;
 }
 /** A CObject made from a placement of the map, which a script brain runs on: the handle the brain's script holds it
  * by. It is OBJECT_MAP-like: no mission cleanup and no view of its own. `heading` is degrees. */
 adoptWorld(model:number|string,position:{x:number;y:number;z:number},heading:number,placement:string){
  const object=this.create(model,position,{external:true,missionCleanup:false});
  object.objectType=OBJECT_TEMPORARY;object.heading=fixAngleDegrees(heading<0?heading+360:heading)*DEG;object.worldPlacement=placement;
  return object;
 }
 /** DoesObjectExists: a handle the script still holds after its object went is simply not there. */
 exists(handle:number){return this.objects.has(handle);}
 at(handle:number){
  const object=this.objects.get(handle);
  requireAsset(object,`No script object with handle ${handle}.`);
  return object!;
 }
 /** RemoveObject: CWorld::Remove and the deletion, plus the cleanup-list entry. */
 remove(handle:number){
  const object=this.objects.get(handle);
  if(object){this.vehicleLoads.get(object)?.release();this.onRemove?.(object);this.debris.delete(object);this.slots.delete(object);}
  this.objects.delete(handle);
 }
 /** SET_OBJECT_HEALTH: CObject keeps its health at nothing or above, and anything taken counts as damage. */
 setHealth(handle:number,health:number){
  const object=this.at(handle);
  if(health<object.health)object.damaged=true;
  object.health=Math.max(0,health);
 }
 /** CObject::ObjectDamage (PC 0x5A0D90, Android 0x53a4f4). For a ped the
  * vehicle is their current ride, for a collision it is the striking vehicle. */
 damage(handle:number,damage:number,weaponType:number,damager:ScmObjectDamager,vehicleModel?:number):ScmObjectDamageResult{
  const object=this.at(handle),out:ScmObjectDamageResult={destroyed:false,removed:false,changedModel:false};
  requireAsset(Number.isFinite(damage)&&Number.isInteger(weaponType),'Invalid object damage.');
  if(!object.usesCollision)return out;
  if(weaponType===WEAPON_UNIDENTIFIED&&(damager==='vehicle'||damager==='playerVehicle'))weaponType=WEAPON_RUNOVERBYCAR;
  if(!physicalCanBeDamaged(object.proofs,weaponType))return out;
  const scaled=applyObjectDamageHealth(object,damage,object.colDamageMultiplier);
  if(scaled>0)object.damaged=true;
  if(!object.colDamageEffect||object.onlyDamagedByPlayer&&damager!=='player'&&damager!=='playerVehicle')return out;
  // Android 0x53a5d4..0x53a640. Health is already reduced, even on a
  // rejected impact. Only a SWAT van can trigger FINALEA's wall break.
  const wall=object.model===3059||typeof object.model==='string'&&object.model.toLowerCase()==='imy_shash_wall';
  if(wall&&vehicleModel!==601)return out;
  if(vehicleModel===530&&(damager==='vehicle'||damager==='playerVehicle'))return out;
  object.lastWeaponDamage=weaponType;
  if(!(scaled>OBJECT_EFFECT_THRESHOLD||object.health===0))return out;
  const smash=()=>{object.usesCollision=false;object.visible=false;object.isStatic=true;object.proofs.explosion=true;object.turnSpeed={x:0,y:0,z:0};object.velocity={x:0,y:0,z:0};out.removed=true;out.destroyed=true;};
  switch(object.colDamageEffect){
   case EFFECT_CHANGE_MODEL:if(!object.renderDamaged){out.destroyed=true;out.changedModel=true;}object.renderDamaged=true;break;
   case COL_DAMAGE_EFFECT_SMASH_COMPLETELY:smash();break;
   case EFFECT_CHANGE_THEN_SMASH:if(object.renderDamaged)smash();else{object.renderDamaged=true;out.changedModel=true;}break;
   case EFFECT_BREAKABLE:case EFFECT_BREAKABLE_REMOVED:
    out.broken={justFaces:objectBreaksJustFaces(damage,object.colDamageMultiplier,object.smashMultiplier)};smash();object.broken=true;this.broken.push({handle,justFaces:out.broken.justFaces});break;
  }
  if(!object.usesCollision&&!object.visible)object.health=0;
  if(out.destroyed)this.tryToExplode(object);
  return out;
 }
 /** BREAK_OBJECT uses WindowRespondsToCollision on glass (Android 0x43a3ac–408).
  * Other objects, including WUZI5's padlock, use the break manager with the second operand as bJustFaces. */
 breakObject(handle:number,justFaces:boolean){
  const object=this.at(handle);
  if(this.breakGlass?.(object)){object.broken=true;return;}
  if(!object.broken)this.broken.push({handle,justFaces});
  object.usesCollision=false;object.visible=false;object.isStatic=true;object.proofs.explosion=true;object.velocity={x:0,y:0,z:0};
  object.broken=true;object.health=0;
 }
 /** HAS_OBJECT_BEEN_DAMAGED, as reVC's CRunningScript reads it: the damaged model shows, or the object is hidden. */
 hasBeenDamaged(handle:number){const object=this.at(handle);return object.renderDamaged||!object.visible;}
 /** CLEAR_OBJECT_LAST_WEAPON_DAMAGE. */
 clearLastWeaponDamage(handle:number){this.at(handle).lastWeaponDamage=-1;}
 /** ATTACH_OBJECT_TO_CAR, _TO_CHAR and _TO_OBJECT: the object hangs from that entity at an offset. */
 attach(handle:number,kind:'vehicle'|'ped'|'object',other:number,offset:{x:number;y:number;z:number},rotation:{x:number;y:number;z:number}){
  const object=this.at(handle);
  requireAsset([offset.x,offset.y,offset.z,rotation.x,rotation.y,rotation.z].every(Number.isFinite),'Invalid script object attachment.');
  this.vehicleLoads.get(object)?.release();
  object.attachedTo={kind,handle:other,offset:{...offset},rotation:{...rotation}};
 }
 /** 0681, 069A and 069B converge at 4331cc–220. Rotate the child in
  * degrees about the parent's axes. Only the parent transforms the offset. */
 positionAttached(child:ScmObject,frame:DetachBasis&{position:DetachVector}){
  const {offset,rotation:r}=child.attachedTo!;
  child.position=transformFromObjectSpace(frame,offset);
  if(child.isStatic)this.setDynamic(child.handle,true);
  child.attachedToEntity=true;
  // A hanging child (bit 6) keeps its own orientation (4ab238).
  if(child.hanging)return;
  const local=rotationRows({x:r.x*DEG,y:r.y*DEG,z:r.z*DEG});
  child.matrix={right:worldSpin(frame,local.right),forward:worldSpin(frame,local.forward),up:worldSpin(frame,local.up)};
  child.heading=Math.atan2(-child.matrix.forward.x,child.matrix.forward.y);
 }
 positionOnObject(child:ScmObject,initial=false){
  const link=child.attachedTo;
  if(link?.kind!=='object')return;
  const parent=this.objects.get(link.handle);
  if(!parent){
   // A deleted parent loses its registered reference without a release impulse.
   child.attachedTo=child.ignoredAttachment=undefined;
   child.attachedToEntity=false;
   return;
  }
  const frame=this.matrix(parent.handle),{offset}=link;
  this.positionAttached(child,frame);
  if(child.hanging)return;
  // AttachEntityToEntity 4aaa8c–d4 propagates disabled collision force only on attachment.
  if(initial&&!objectCollisionForceDisabled(child)&&objectCollisionForceDisabled(parent)){
   child.collisionForceDisabled=true;child.mass=child.turnMass=Math.fround(99999.9);
  }
  // Only model 363 (satchel) releases on parent collision loss. SetMatrix
  // precedes the check (4aad0c, 4aadb8–4aae0c), GetSpeed follows it. Keep
  // the last motion unless bit 2 zeroes it. No DETACH_OBJECT ignored pair.
  if(!parent.usesCollision&&(child.model===363||typeof child.model==='string'&&child.model.toLowerCase()==='satchel')){
   if(objectCollisionForceDisabled(child)){
    child.velocity={x:0,y:0,z:0};child.turnSpeed={x:0,y:0,z:0};
   }
   child.attachedTo=child.ignoredAttachment=undefined;
   child.attachedToEntity=false;child.usesCollision=true;
   return;
  }
  // 4ab05c–78: GetSpeed at the child about the parent's centre of mass.
  const c=parent.hanging?undefined:parent.centreOfMass,v=parent.velocity,w=parent.turnSpeed;
  const arm=worldSpin(frame,c?{x:offset.x-c.x,y:offset.y-c.y,z:offset.z-c.z}:offset);
  child.velocity={x:v.x+w.y*arm.z-w.z*arm.y,y:v.y+w.z*arm.x-w.x*arm.z,z:v.z+w.x*arm.y-w.y*arm.x};
  child.turnSpeed={...w};
 }
 /** DETACH_OBJECT activates physics at its current pose and inherits the physical parent's native move speed. */
 detach(handle:number,motion?:{basis:DetachBasis;velocity:DetachVector;x:number;y:number;speed:number;turn:boolean}){
  const object=this.at(handle),parent=this.attachment(handle);if(!parent)return;
  this.vehicleLoads.get(object)?.release();
  if(motion){const result=objectDetachMotion(motion.basis,motion.velocity,{x:motion.x,y:motion.y,speed:motion.speed},{apply:motion.turn,basis:this.matrix(handle),centre:object.centreOfMass??{x:0,y:0,z:0},mass:object.turnMass??object.mass,speed:object.turnSpeed});object.velocity=result.velocity;object.turnSpeed=result.turnSpeed;}
  object.isStatic=false;object.staticRevision=(object.staticRevision??0)+1;object.attachedToEntity=false;
  object.ignoredAttachment={kind:parent.kind,handle:parent.handle};object.attachedTo=undefined;
 }
 isAttached(handle:number){return this.attachment(handle)!==undefined;}
 /** GET_OBJECT_SPEED: m_vecMoveSpeed's magnitude times fifty, as the car command reads its own. */
 speed(handle:number){const v=this.at(handle).velocity;return Math.hypot(v.x,v.y,v.z)*50;}
 /** DoNotRemoveObject: the object comes off the mission cleanup list. */
 releaseFromCleanup(handle:number){if(this.objects.has(handle))this.at(handle).missionCleanup=false;}
 /** MarkObjectNoLongerNeeded: CTheScripts::CleanUpThisObject leaves a mission object in the world as OBJECT_TEMPORARY
  * (its m_nRemovalTime twenty thousand seconds on, which the game never reaches), no longer the mission's, and it
  * comes off the cleanup list as DoNotRemoveObject takes it. */
 markNoLongerNeeded(handle:number){
  if(!this.objects.has(handle))return;
  const object=this.at(handle);
  if(isMissionObjectType(object.objectType))object.objectType=OBJECT_TEMPORARY;
  object.missionCleanup=false;
 }
 /** CMissionCleanup::Process for objects: every object still on the mission's cleanup list is cleaned up as
  * MARK_OBJECT_AS_NO_LONGER_NEEDED would. */
 cleanUpMissionObjects(){for(const [handle,object] of this.objects)if(object.missionCleanup)this.markNoLongerNeeded(handle);}
 /** SetObjectHeading: the degrees are fixed once into range before they become radians. */
 setHeading(handle:number,degrees:number){const object=this.at(handle);object.heading=fixAngleDegrees(degrees)*DEG;object.matrix=undefined;}
 /** SET_OBJECT_ROTATION: CPlaceable::SetOrientation's three angles, degrees in and radians kept. The turn about the
  * vertical axis is the heading, which carries it (the tilts stay in `rotation`, whose z is left at nothing): keeping
  * it in both drew the object turned twice over. */
 setRotation(handle:number,x:number,y:number,z:number){
  const object=this.at(handle);
  object.rotation={x:x*DEG,y:y*DEG,z:0};object.heading=fixAngleDegrees(z)*DEG;object.matrix=undefined;
 }
 /** GetObjectHeading: radians back to fixed degrees. */
 getHeading(handle:number){return fixAngleDegrees(this.at(handle).heading/DEG);}
 /** SetObjectVelocity: the command's units are per second, the field's per frame at fifty a second. */
 setVelocity(handle:number,velocity:{x:number;y:number;z:number}){
  const object=this.at(handle);object.velocity={x:velocity.x/50,y:velocity.y/50,z:velocity.z/50};
 }
 /** ADD_TO_OBJECT_VELOCITY: the same units per second, added to m_vecMoveSpeed. */
 addToVelocity(handle:number,velocity:{x:number;y:number;z:number}){
  const object=this.at(handle),v=object.velocity;object.velocity={x:v.x+velocity.x/50,y:v.y+velocity.y/50,z:v.z+velocity.z/50};
 }
 getVelocity(handle:number){const v=this.at(handle).velocity;return {x:v.x*50,y:v.y*50,z:v.z*50};}
 /** World-axis spin in radians per second. CPhysical keeps radians per 50 Hz tick. */
 setTurnSpeed(handle:number,speed:{x:number;y:number;z:number}){this.at(handle).turnSpeed={x:speed.x/50,y:speed.y/50,z:speed.z/50};}
 addToTurnSpeed(handle:number,speed:{x:number;y:number;z:number}){
  const object=this.at(handle),w=object.turnSpeed;object.turnSpeed={x:w.x+speed.x/50,y:w.y+speed.y/50,z:w.z+speed.z/50};
 }
 getTurnSpeed(handle:number){const w=this.at(handle).turnSpeed;return {x:w.x*50,y:w.y*50,z:w.z*50};}
 /** ARM64 05A2 (0x42b1ec) applies the timestep before the object-to-world
  * transform. 05A1 (0x42b248) adds a per-tick vector without that factor.
  * Both wake a static object, even for a write of zero. */
 setRotationVelocity(handle:number,speed:DetachVector){
  const f=Math.fround,object=this.at(handle);
  const v=worldSpin(object.matrix??this.matrix(handle),speed);
  if(object.isStatic)this.setDynamic(handle,true);
  object.turnSpeed={x:f(v.x/50),y:f(v.y/50),z:f(v.z/50)};
 }
 addRotationVelocity(handle:number,speed:DetachVector){
  const f=Math.fround,object=this.at(handle),w=object.turnSpeed;
  const v=worldSpin(object.matrix??this.matrix(handle),{x:f(speed.x/50),y:f(speed.y/50),z:f(speed.z/50)});
  if(object.isStatic)this.setDynamic(handle,true);
  object.turnSpeed={x:f(f(w.x)+v.x),y:f(f(w.y)+v.y),z:f(f(w.z)+v.z)};
 }
 /** 05A6 (0x42b14c) reads along the current right, forward and up axes. */
 getRotationVelocity(handle:number){
  const f=Math.fround,object=this.at(handle),w=object.turnSpeed,m=object.matrix??this.matrix(handle);
  const project=(axis:DetachVector)=>f(spinComponent(w,axis.x,axis.y,axis.z)*50);
  return {x:project(m.right),y:project(m.forward),z:project(m.up)};
 }
 /** 05A7 (Android 0x42b350). POOL2 applies the timestep-scaled push
  * along the direction of travel. Static or straight-up travel skips it.
  * CVector::Normalise uses east for a stationary dynamic object. */
 addVelocityRelativeToVelocity(handle:number,speed:DetachVector,frameSeconds=.02){
  const f=Math.fround,object=this.at(handle),v=object.velocity;
  if(object.isStatic)return;
  const unit=(a:{x:number;y:number;z:number})=>{const d=a.x*a.x+a.y*a.y+a.z*a.z;if(!(d>0))return {x:1,y:a.y,z:a.z};const k=f(1/Math.sqrt(d));return {x:f(a.x*k),y:f(a.y*k),z:f(a.z*k)};};
  const cross=(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number})=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
  const forward=unit(v);if(forward.z===1)return;
  const right=unit(cross(forward,{x:0,y:0,z:1})),up=unit(cross(right,forward));
  const scale=f(frameSeconds),sx=f(speed.x*scale),sy=f(speed.y*scale),sz=f(speed.z*scale);
  const component=(k:keyof DetachVector)=>{
   const lateral=f(f(v[k])+f(right[k]*sx));
   return f(f(lateral+f(forward[k]*sy))+f(up[k]*sz));
  };
  object.velocity={x:component('x'),y:component('y'),z:component('z')};
 }
 setPosition(handle:number,position:{x:number;y:number;z:number}){this.at(handle).position={...position};}
 setScale(handle:number,scale:number){requireAsset(Number.isFinite(scale),'Invalid object scale.');this.at(handle).scale=scale;}
 /** The object's own rows, which the object-space transform needs: CMatrix::SetRotate (Core/Matrix.cpp 0x59AD20 region,
  * reversed) from its tilts and heading, or the whole matrix when something set one. */
 matrix(handle:number){
  const object=this.at(handle),{x,y}=object.rotation,z=object.heading+object.rotation.z;
  // A whole matrix set some other way (a holding ped's bone, a quaternion) is the object's own.
  if(object.matrix)return {right:{...object.matrix.right},forward:{...object.matrix.forward},up:{...object.matrix.up},position:{...object.position}};
  return {...rotationRows({x,y,z}),position:{...object.position}};
 }
 /** GET_OBJECT_QUATERNION: CQuaternion::Set of the object's matrix (native axes; the rotation taking x, y, z to
  * its right, forward and up). */
 getQuaternion(handle:number){
  const m=this.matrix(handle);
  return quaternionFromRows(m.right,m.forward,m.up);
 }
 /** SET_OBJECT_QUATERNION: CQuaternion::Get into the object's matrix, the heading following its forward. */
 setQuaternion(handle:number,q:{x:number;y:number;z:number;w:number}){
  const object=this.at(handle);
  requireAsset([q.x,q.y,q.z,q.w].every(Number.isFinite),'Invalid object quaternion.');
  const l=Math.hypot(q.x,q.y,q.z,q.w)||1,x=q.x/l,y=q.y/l,z=q.z/l,r=q.w/l;
  const x2=x*2,y2=y*2,z2=z*2;
  object.matrix={right:{x:1-(z2*z+y2*y),y:z2*r+y2*x,z:z2*x-y2*r},forward:{x:y2*x-z2*r,y:1-(z2*z+x2*x),z:x2*r+z2*y},up:{x:y2*r+z2*x,y:z2*y-x2*r,z:1-(y2*y+x2*x)}};
  object.heading=Math.atan2(-object.matrix.forward.x,object.matrix.forward.y);
 }
 /** IS_OBJECT_IN_AREA_3D: CEntity::IsWithinArea, the corners taken either way round. */
 isInArea3d(handle:number,a:{x:number;y:number;z:number},b:{x:number;y:number;z:number}){
  const p=this.at(handle).position;
  return p.x>=Math.min(a.x,b.x)&&p.x<=Math.max(a.x,b.x)&&p.y>=Math.min(a.y,b.y)&&p.y<=Math.max(a.y,b.y)&&p.z>=Math.min(a.z,b.z)&&p.z<=Math.max(a.z,b.z);
 }
 /** SET_OBJECT_MASS and SET_OBJECT_TURN_MASS: CPhysical::m_fMass and m_fTurnMass. */
 setMass(handle:number,mass:number){requireAsset(Number.isFinite(mass)&&mass>0,'Invalid object mass.');this.at(handle).mass=mass;}
 setTurnMass(handle:number,turnMass:number){requireAsset(Number.isFinite(turnMass)&&turnMass>0,'Invalid object turn mass.');this.at(handle).turnMass=turnMass;}
 /** CONNECT_LODS: CEntity::SetLod, which points an object at the one it stands in for at a distance. */
 connectLods(handle:number,lodHandle:number){this.at(lodHandle);this.at(handle).lod=lodHandle;}
 /** SET_OBJECT_AREA_VISIBLE: the area the object is drawn in, the same field the ped command sets. */
 setAreaVisible(handle:number,area:number){this.at(handle).areaCode=area;}
 setUsesCollision(handle:number,enabled:boolean){this.at(handle).usesCollision=enabled;}
 hasModel(handle:number,model:number|string){return this.at(handle).model===model;}
 /** 07F7 saves and restores the effect byte. Repeating either state is a no-op
  * (Android 2.11.311, ProcessCommands2000To2099 at 0x43f2fc and 0x43f578). */
 setCollisionDamageEnabled(handle:number,enabled:boolean){
  const object=this.at(handle);
  if(!enabled&&object.colDamageEffect){
   object.savedColDamageEffect=object.colDamageEffect;
   object.colDamageEffect=COL_DAMAGE_EFFECT_NONE;
  }else if(enabled&&object.savedColDamageEffect){
   object.colDamageEffect=object.savedColDamageEffect;
   object.savedColDamageEffect=undefined;
  }
 }
 /** FREEZE_OBJECT_POSITION (0x4295b4) writes both bits of mask 0x2004. */
 freezePosition(handle:number,frozen:boolean){
  const object=this.at(handle);object.dontApplySpeed=object.collisionForceDisabled=frozen;
  // LOCK_DOOR also sets bit 2. Thawing last releases that restriction
  // without resetting the angle or speed as an explicit unlock would.
  if(!frozen&&object.door)object.doorLocked=false;
 }
 /** SET_OBJECT_DYNAMIC: CEntity::SetIsStatic with the opposite of what the script asks for. */
 setDynamic(handle:number,dynamic:boolean){const object=this.at(handle);object.isStatic=!dynamic;object.staticRevision=(object.staticRevision??0)+1;if(dynamic&&object.door&&object.door.startAngle < -1000)object.door.startAngle=object.heading;}
 /** PC CObject::LockDoor/ResetDoorAngle and inspected iOS 0905 unlock tail. */
 lockDoor(handle:number,locked:boolean){
  const object=this.at(handle);object.doorLocked=locked;
  if(!locked){object.turnSpeed={x:0,y:0,z:0};object.isStatic=true;return;}
  const door=object.door;if(!door)return;door.open=false;
  if(door.startAngle<=-1000)return;
  object.heading=door.startAngle;object.rotation={x:0,y:0,z:0};object.matrix=undefined;object.isStatic=true;
  object.velocity={x:0,y:0,z:0};object.turnSpeed={x:0,y:0,z:0};
 }
 /** PLAY_OBJECT_ANIM: CAnimManager::BlendAnimation on the object's clump, whose RwObject must be a clump. The
  * association already playing that hierarchy is kept where it is, started again only once it has run to its end;
  * any other is blended out and goes. The fourth operand (lockF) keeps a finished one-shot on its last frame;
  * without it the association fades out when done, as a ped's does. The blend in itself is not drawn. */
 playAnim(handle:number,name:string,block:string,blendDelta:number,lockF:boolean,loop:boolean){
  const object=this.at(handle);
  requireAsset(!!name&&Number.isFinite(blendDelta),'Invalid object animation.');
  if(this.clumpModel&&!this.clumpModel(object.model))return;
  const found=this.animNamed(object,name);
  if(found){
   found.fading=undefined;
   if(!found.running&&found.length!==undefined&&found.time===found.length){found.time=0;found.running=true;}
   return;
  }
  object.anim={name,block,time:0,speed:1,loop,fadeOutWhenDone:!lockF,running:true};
 }
 /** RpAnimBlendClumpGetAssociation by name: hierarchy names are compared by their upper-case keys. */
 private animNamed(object:ScmObject,name:string){const anim=object.anim;return anim&&anim.name.toUpperCase()===name.toUpperCase()?anim:undefined;}
 /** The host's CAnimBlendHierarchy::m_fTotalTime for the association playing that clip, once it has it. */
 setAnimLength(handle:number,name:string,length:number){
  const anim=this.objects.get(handle)&&this.animNamed(this.at(handle),name);
  if(anim&&Number.isFinite(length)&&length>=0)anim.length=length;
 }
 /** IS_OBJECT_PLAYING_ANIM: the clump has an association under that name, fading or not. */
 isPlayingAnim(handle:number,name:string){return !!this.animNamed(this.at(handle),name);}
 /** SET_OBJECT_ANIM_SPEED: m_Speed. */
 setAnimSpeed(handle:number,name:string,speed:number){const anim=this.animNamed(this.at(handle),name);if(anim)anim.speed=speed;}
 /** GET_OBJECT_ANIM_CURRENT_TIME: m_CurrentTime over the hierarchy's total time; nothing without the association. */
 animProgress(handle:number,name:string){const anim=this.animNamed(this.at(handle),name);return anim?.length?anim.time/anim.length:0;}
 /** SET_OBJECT_ANIM_CURRENT_TIME: CAnimBlendAssociation::SetCurrentTime of m_Speed times the progress, as the object
  * handler has it (the char handler scales by the total time), wrapped for a loop and held at the end otherwise. */
 setAnimProgress(handle:number,name:string,progress:number){
  const anim=this.animNamed(this.at(handle),name);if(!anim)return;
  anim.time=anim.speed*progress;
  const length=anim.length;if(!length)return;
  if(anim.time>=length)anim.time=anim.loop?anim.time%length:length;
 }
 /** CAnimBlendAssociation::UpdateTime and UpdateBlend for each object's association over a step of `seconds`: the
  * time runs at m_Speed; at the end a loop wraps, and a one-shot stops there and, fading out when done, goes a
  * quarter second later. Nothing runs past the end until the host has the clip's length. */
 /** REMOVE_OBJECT_ELEGANTLY (the iOS handler, 0x100203a28): off the mission's cleanup, fading from 255. */
 removeElegantly(handle:number){
  if(!this.objects.has(handle))return;
  const object=this.at(handle);object.missionCleanup=false;object.fadeAlpha??=255;this.fading.add(handle);
 }
 /** The objects fading out, so a frame with none costs nothing. */
 private readonly fading=new Set<number>();
 /** CObject::PreRender's fade, 16 a frame at the game's 30 frames a second, and ManageObject's deletion at 0. */
 advanceFades(seconds:number){
  if(!this.fading.size)return;
  for(const handle of [...this.fading]){
   const object=this.objects.get(handle);
   if(object?.fadeAlpha===undefined){this.fading.delete(handle);continue;}
   object.fadeAlpha=Math.max(0,object.fadeAlpha-16*30*seconds);
   if(object.fadeAlpha===0){this.fading.delete(handle);this.remove(handle);}
  }
 }
 advanceAnims(seconds:number){
  for(const object of this.objects.values()){
   const anim=object.anim;if(!anim)continue;
   if(anim.fading!==undefined){anim.fading-=seconds;if(anim.fading<=0)object.anim=undefined;continue;}
   if(!anim.running)continue;
   anim.time+=anim.speed*seconds;
   const length=anim.length;if(length===undefined||anim.time<length)continue;
   if(anim.loop)anim.time=length>0?anim.time%length:0;
   else{anim.time=length;anim.running=false;if(anim.fadeOutWhenDone)anim.fading=FADE_OUT_SECONDS;}
  }
 }
 /** SET_OBJECT_PROOFS: the five physicalFlags the reversed SET_CAR_PROOFS and SET_CHAR_PROOFS set. */
 setProofs(handle:number,proofs:{bullet:boolean;fire:boolean;explosion:boolean;collision:boolean;melee:boolean}){
  this.at(handle).proofs={...proofs};
 }
}
/** The unit quaternion of the rotation whose columns are these three native axes (Shepperd's method). */
export function quaternionFromRows(right:{x:number;y:number;z:number},forward:{x:number;y:number;z:number},up:{x:number;y:number;z:number}){
 const m00=right.x,m10=right.y,m20=right.z,m01=forward.x,m11=forward.y,m21=forward.z,m02=up.x,m12=up.y,m22=up.z,trace=m00+m11+m22;
 let x:number,y:number,z:number,w:number;
 if(trace>0){const s=Math.sqrt(trace+1)*2;w=s/4;x=(m21-m12)/s;y=(m02-m20)/s;z=(m10-m01)/s;}
 else if(m00>m11&&m00>m22){const s=Math.sqrt(1+m00-m11-m22)*2;w=(m21-m12)/s;x=s/4;y=(m01+m10)/s;z=(m02+m20)/s;}
 else if(m11>m22){const s=Math.sqrt(1+m11-m00-m22)*2;w=(m02-m20)/s;x=(m01+m10)/s;y=s/4;z=(m12+m21)/s;}
 else{const s=Math.sqrt(1+m22-m00-m11)*2;w=(m10-m01)/s;x=(m02+m20)/s;y=(m12+m21)/s;z=s/4;}
 return {x,y,z,w};
}
