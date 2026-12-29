import {recordPedestrianHit,type PedestrianHit,type PedestrianRecord} from './vehiclePedContact';
import {PED_MASS} from '../combat/nativeCarPedHit';
import type {NativeCollisionSource} from './nativeCollision';
import {DrivableVehicle} from './VehiclePool';
import {setVehicleRenderRange} from './vehicleVisibility';
import {applyScriptVehicleForce,type ScriptVehicleForceBasis} from './nativeScriptVehicleForce';
import {aircraftGunDummy,planeGunPosition} from './nativePlaneGunPosition';
import {nativeRotorDisk,type NativeRotorDisk,type RotorDisk} from './nativeRotorDisk';
import type {RotorContact} from './nativeRotorContacts';
import {respondToRotorContact} from './nativeRotorResponse';
import type {AircraftImpactFrame} from './AircraftImpactFrame';
import {strongestAircraftFrameImpact,type AircraftDamageRecord,type AircraftImpactMotion} from './nativeAircraftImpact';
import {resolveVehicleProps,type VehicleProp,type PropMotion} from './vehiclePropContacts';
import {componentVelocityAt} from './movingContact';
import {collisionHealthLoss} from './nativeCarDamage';
import type {Vec3} from '../core/math';
import {NativeClumpAlpha} from './nativeClumpAlpha';
import {NativePoliceHeliAim} from './nativePoliceHeliAim';
import {policeSearchlight,type PoliceSearchlight} from './policeHeli';
import {vehicleDestroyed} from './vehicleDestroyed';
import {bindClumpAlpha} from '../render/nativeClumpAlpha';
import {NativeMovingComponent,movingComponentSpeed,movingComponentSpec,movingComponentPivot,movingComponentCollision,applyMovingCollisionShapes} from './nativeMovingComponent';
import {bindNativeCarDirt} from '../render/nativeCarDirt';
import {NativeCarReflection} from '../assets/nativeCarEnvMap';
import {randomSeed} from './nativeVehicleLights';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import {bindNativeCarPaint,type NativeCarColors} from '../render/nativeCarPaint';
import RAPIER from '@dimforge/rapier3d-compat';
import {carriedByRecording,syncFrozenVehicle,vehicleAngularVelocity,vehicleLinearVelocity} from './nativeFrozenVehicle';
import {usesRecordingMotion} from './recordingBody';
import {CAR_DOOR_FRAMES,maximumPassengersFromDoors} from './nativeVehiclePassengers';
import {MODEL_FLAG} from './nativeDoor';
import {Group,Matrix4,Quaternion,Vector3,type Scene,type Object3D} from 'three';
import type {Simulation} from './Simulation';
import type {openStaticWorldVehicles} from '../assets/staticWorldVehicles';
import {modelObject} from '../assets/ModelObjects';
import {nativePhysicalAmbientState,setNativePhysicalLighting} from '../assets/nativeMaterial';
import {DEFAULT_COLLISION_LIGHT} from '../assets/collisionLighting';
import type {NativePointLights} from '../world/nativePointLights';
import {installNativeVehicleBody,isVehicleCollisionPart,setVehicleHeavy} from './nativeVehicleBody';
import {CAR_SOLVER_GROUPS,vehicleSolverGroups,PED_SOLVER_GROUPS,SCRIPT_OBJECT_SOLVER_GROUPS,SCRIPT_OBJECT_MESH_SOLVER_GROUPS} from './solverGroups';
import {aircraftBaseOffset,aircraftRoadPose,aircraftSuspensionProbes} from './nativeAircraftBase';
import {placeAutomobileOnRoad} from './nativeAutomobileRoadPlacement';
import {nativeWheelContactBrightness} from './nativeCarContactLighting';
import {nativeContactLightMultiplier} from './nativeContactLighting';
import {prepareHandling} from './nativeHandling';
import {interpolateVehiclePose} from '../render/vehiclePose';
import {FLIGHT_MODEL,applyGravityAndAirResistance,heightAboveCeiling as nativeHeightAboveCeiling,planeFlyingControl,smoothPlaneInput,stepPropSpeed,HELI_FLIGHT_MODEL,HELI_ROTOR_FLY,HELI_ROTOR_FULL,HYDRA_NOZZLE_MAX,HYDRA_NOZZLE_RATE,HYDRA_VTOL_NOZZLE,heliFlyingControl,heliHoverInputs,hydraThrustAxis,stepHeliRotor,type FlyingBody,type NativeVec as NV,type PlaneControls} from './nativeFlyingControl';
import {requireAsset} from '../assets/binary';
import {flyAIHeliInCertainDirection,MISSION_HELI_FLYINDIRECTION,MISSION_HELI_ATTACK_PLAYER,MISSION_HELI_ATTACK_PLAYER_FLY_AWAY,MISSION_HELI_CRASH_AND_BURN,MISSION_HELI_FLYTOCOORS,MISSION_HELI_FLY_AWAY_FROM_PLAYER,MISSION_HELI_FOLLOW_ENTITY,MISSION_HELI_KEEP_ENTITY_IN_VIEW,MISSION_HELI_POLICE_BEHAVIOUR,MISSION_HELI_NEWS_BEHAVIOUR,MISSION_HELI_LAND,MISSION_HELI_LAND_TOUCHING_DOWN,configureResponseHeli,heliCrashYaw,heliForcedOrientation,heliProbeDue,newHeliAI,steerAIHeliAsPoliceHeli,steerAIHeliToAttackPlayer,steerAIHeliFlyingAwayFromPlayer,steerAIHeliToCrashAndBurn,steerAIHeliToFollowEntity,steerAIHeliToKeepEntityInView,steerAIHeliToLand,steerAIHeliTowardsTargetCoors,type HeliAI,type HeliPilot} from './nativeHeliAI';
import {blastBombTimerMs,carDamageHost,refusesCollisionDamage,notePlayerVehicleHarm,playerVehicleDamage,recordVehicleDamage,vehicleRefusesWeaponDamage,applyMeleeVehicleDamage,type MeleeVehicleSource,type VehicleDamager} from './carDamageHost';
import type {PhysicalProofs} from '../combat/nativePhysicalProofs';
import {stepBombTimer} from '../vehicle/nativeCarBomb';
import {controlsOffSpeedScale} from './nativeQuadSteer';
import {stepPlaneWheelRoll,type PlaneWheelRoll} from './planeWheelRoll';
import {stepPlaneRest,type PlaneRestState} from './nativePlaneRest';
import {nativePlaneCollisionDamage} from './nativePlaneCollisionDamage';
import {MISSION_PLANE_CRASH_AND_BURN,MISSION_PLANE_ATTACK_PLAYER,MISSION_PLANE_ATTACK_PLAYER_POLICE,MISSION_PLANE_DOG_FIGHT_PLAYER,MISSION_PLANE_FLYINDIRECTION,MISSION_PLANE_FLYTOCOORS,MISSION_PLANE_FOLLOW_ENTITY,atanOfXY,newPlaneAI,planeSearchDue,steerAIPlane,type PlaneAI,type PlanePilot} from './nativePlaneAI';
import {saveVehicleWater,restoreVehicleWater,type SavedVehicleWater,applyNativeBuoyancy,nativeBuoyancySplashEdges,nativeSplashParticles,type NativeBuoyancyBody,type NativeVec} from './nativeBuoyancy';
import type {NativeAnimation} from '../assets/ifp';
import {vehicleAnimation,VEHICLE_ANIM,type VehicleAnimGroupData} from '../assets/vehicleAnimGroups';
export const PLAYABLE_PLANES:Readonly<Record<number,string>>={476:'Rustler',511:'Beagle',512:'Cropduster',513:'Stuntplane',519:'Shamal',553:'Nevada',593:'Dodo',592:'Andromada',417:'Leviathan',425:'Hunter',447:'Seasparrow',469:'Sparrow',487:'Maverick',488:'News Maverick',497:'Police Maverick',548:'Cargobob',563:'Raindance',520:'Hydra',
 /* The RC aircraft (bIsRCVehicle), which a script makes (ZERO1's barons) or the player flies by remote control. */
 464:'RC Baron',465:'RC Raider',501:'RC Goblin'};
/** Entry/exit clip slots resolved through the model's handling anim group (AssocGroupId
 * 88+n): align comes from the file where its flag bit clears (rustler/shamal for detailed
 * aircraft, ped CAR_align elsewhere), while getin/getout almost always fall back to ped
 * CAR_* clips. Door-only open/close phases have no aircraft equivalent and are skipped. */
export function planeEntrySlots(group:VehicleAnimGroupData|undefined,phase:'getin'|'getout'){
 if(!group)return undefined;
 const slots=phase==='getin'?[VEHICLE_ANIM.alignLHS,VEHICLE_ANIM.getinLHS]:[VEHICLE_ANIM.getoutLHS];
 const steps:{file:string;name:string}[]=[];
 for(const slot of slots){
  const resolved=vehicleAnimation(group,slot);
  if(!resolved){
   // The getin climb itself is required; a missing align just shortens the sequence.
   if(phase==='getin'&&slot!==VEHICLE_ANIM.getinLHS)continue;
   return undefined;
  }
  steps.push({file:resolved.file,name:resolved.name});
 }
 return steps;
}
export interface PlaneEntryStep {clip:NativeAnimation;clipName:string}
export interface PlaneEntry {phase:'getin'|'getout';steps:PlaneEntryStep[];index:number;time:number;foot?:{x:number;y:number;z:number}}
/** Advance a choreographed entry/exit sequence; true when its final clip completes. */
export function advancePlaneEntry(entry:PlaneEntry,dt:number){
 entry.time+=dt;
 for(;;){
  const step=entry.steps[entry.index],duration=step?.clip.duration??0;
  if(!(duration>0)||entry.time<duration)return false;
  if(entry.index>=entry.steps.length-1)return true;
  entry.time-=duration;entry.index++;
 }
}
type Assets=Awaited<ReturnType<Awaited<ReturnType<typeof openStaticWorldVehicles>>['load']>>&{colourIndices?:readonly number[];colors?:NativeCarColors};
// CHeli::ProcessFlyingCarStuff (0x6c8cec): 0x3c75c290, one float above .015.
const BLADE_CONTACT_SPEED=Math.fround(HELI_ROTOR_FLY*Math.fround(.1));
export type AircraftWheelLight=(hit:RAPIER.RayColliderIntersection,wheel:number)=>number|undefined;
const aircraftWheelGround=(collider:RAPIER.Collider)=>collider.solverGroups()!==PED_SOLVER_GROUPS;
// Solid scripted platforms such as the carrier lifts are kinematic. A
// fixed-only ray measures to the seabed and can retract the gear during
// a momentary loss of wheel contact. Ignore riders and recorded vehicles.
const aircraftSurfaceFlags=RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
const aircraftSurface=(collider:RAPIER.Collider)=>{
 if(!collider.parent()?.isKinematic())return true;
 const groups=collider.solverGroups();
 return groups===SCRIPT_OBJECT_SOLVER_GROUPS||groups===SCRIPT_OBJECT_MESH_SOLVER_GROUPS;
};
/** CVehicle::InflictDamage (iOS 0x1004781b4, mask 0x0008000000190000 and 0x3ECCCCCD): a heli or plane takes 0.4 of a
 * weapon's damage, except a grenade's, a rocket's (ROCKET, ROCKET_HS) and a blast's (WEAPON_EXPLOSION), which it takes
 * in full. The RC Baron, RC Raider and RC Goblin (bIsRCVehicle) take everything in full. */
export function aircraftWeaponDamageScale(modelId:number,weapon:number){
 if(modelId===464||modelId===465||modelId===501)return 1;
 return weapon===16||weapon===19||weapon===20||weapon===51?1:Math.fround(.4);
}

export class WorldPlane extends DrivableVehicle {
 inRenderRange=true;
 private readonly alphaBinding=bindClumpAlpha(()=>this.visual?.materialBindings??[]);
 private readonly clumpAlpha=new NativeClumpAlpha(this.alphaBinding);
 get alpha(){return this.clumpAlpha.value;}
 setClumpAlpha(value:number){this.clumpAlpha.set(value);}
 /** m_autoPilot.m_vehicleRecordingId and the controls a playback sets (recordingBody.ts): CVehicleRecording plays an
  * aircraft's recording as a car's. DRUGS4's police Maverick holds its recording paused, which the script waits on. */
 recordingSlot=-1;recordingControls?:{steerAngle:number;gas:number;brake:number;handbrake:boolean};
 readonly body:RAPIER.RigidBody;readonly root=new Group();
 /** CCustomCarEnvMapPipeline's reflection state (every vehicle model uses the car pipeline). */
 readonly reflection=new NativeCarReflection();readonly name:string;readonly modelId:number;
 /** CVehicle's constructor: every vehicle starts at 1000 health. */
 health=1000;
 /** The Hydra's nozzle direction (CPlane's keyboard nozzle, iOS 0x100654160): true moving toward vertical lift. */
 vtol=true;
 /** CAutomobile::m_wMiscComponentAngle, the Hydra's nozzle: 0 forward to 5000 vertical. */
 nozzle=0;
 /** CAutomobile::m_fBurnTimer in milliseconds, which ProcessCarOnFireAndExplode runs for planes and helicopters too. */
 burnTimer=0;
 /** CAutomobile::m_fireParticleCounter: set once when the fire starts, 2 for an aircraft in the air, 1 otherwise, and never cleared. */
 fireCounter=0;
 /** Set by a BlowUpCar the flight step reached (the water dive) until afterStep hands the explosion on. */
 private pendingExplosion=false;
 /** EXPLOSION_ROCKET at the aircraft: a burning aircraft nobody flies goes off like this 1.2% of frames. */
 onBurnExplosion?:(position:{x:number;y:number;z:number},byPlayer:boolean)=>void;
 /** +0xb58 supplies the fire's creator. A delayed weapon blast has its
  * own reference (+0x668), as does the last weapon hit (+0x698). */
 private fireByPlayer=false;
 random:()=>number=Math.random;
 /** Below 250 health and not sinking: on fire. */
 get burning(){return (this.health>0||this.crashing)&&this.health<250&&!this.drowning;}
 get helicopter(){return this.assets.vehicle.type==='heli';}
 /** GetPlaneNumGuns for the flyable models: the Hunter, Seasparrow, Rustler and Hydra carry guns. */
 get armed(){return [425,447,464,476,520].includes(this.modelId);}
 /** CVehicleModelInfo's gun dummy is immutable model-space data, sampled once before rendering changes frames. */
 readonly gunDummy?:[number,number,number];
 gunPosition(cycle=0){return planeGunPosition(this.modelId,cycle,this.gunDummy);}
 /** FireUnguidedMissile: only the Hunter and the Hydra launch rockets. */
 get rocketsArmed(){return this.modelId===425||this.modelId===520;}
 /** GetPlaneOrdnancePosition in native model space (right, forward, up): the Hunter's and the Hydra's first rocket pod. */
 ordnancePosition():[number,number,number]{return this.modelId===425?[2.17,1,-.8]:[3.7,.98,-1.02];}
 canBeDamaged=true;onlyDamagedByPlayer=false;proofs?:PhysicalProofs;
 lastWeaponDamage=-1;lastDamagedBy?:VehicleDamager;
 /** CPlane::VehicleDamage (0x6cf2fc–33c, 0x6cf41c–46c) forwards the Vortex
  * to CAutomobile. Other planes reject the supplied melee weapon. */
 fightHit(_collider:number,_point:RAPIER.Vector,_normal:RAPIER.Vector,attack:number,weapon:number,source:MeleeVehicleSource){
  if(!this.helicopter&&this.modelId!==539)return;
  const prior=this.health;
  applyMeleeVehicleDamage(this,this.handling.values,attack,weapon,source);
  if(prior>=250&&this.health<250){this.fireByPlayer='player' in source;this.burnTimer=0;}
 }
 /** True on an actual wreck or when a lethal blast arms the bomb timer.
  * Aircraft entering missions 57 or 58 are still in flight. With a weapon it is CVehicle::InflictDamage's:
  * - the player's own aircraft refuses blasts, rounds and the molotov once burning under 250, and otherwise takes
  *   playerVehicleDamage's share;
  * - more than 10 of the player's harm counts toward property damage;
  * - aircraftWeaponDamageScale applies;
  * - a blast (WEAPON_EXPLOSION) that destroys the aircraft leaves it on the bomb timer.
  * Without a weapon (impact, burn-out, water, pilot hit) this is a direct BlowUpCar request. */
 damage(amount:number,weapon?:number,byPlayer?:boolean,by?:VehicleDamager|null){
  if(this.wrecked||this.canBeDamaged===false)return false;
  if(this.health<=0)return weapon===undefined&&(this.crashing||this.bombTimerMs>0)&&this.destroyed(byPlayer??this.explosionByPlayer);
  if(weapon!==undefined){
   if(vehicleRefusesWeaponDamage(this,weapon,byPlayer))return false;
   recordVehicleDamage(this,weapon,byPlayer,by);
   if(this.occupied)amount=playerVehicleDamage(amount);
   notePlayerVehicleHarm(amount,byPlayer);
   amount*=aircraftWeaponDamageScale(this.modelId,weapon);
  }
  const prior=this.health;
  this.health=Math.max(0,this.health-amount);
  // InflictDamage (0x6db768, 0x6db95c–998) stores the fire source only
  // on a nonlethal weapon hit that crosses below 250.
  if(weapon!==undefined&&prior>=250&&this.health>0&&this.health<250)this.fireByPlayer=byPlayer===true;
  if(this.health>0)return false;
  if(weapon!==51)return this.destroyed(byPlayer===true);
  this.bombTimerMs=blastBombTimerMs();this.bombDetonatedByPlayer=byPlayer===true;
  return true;
 }
 /** m_wBombTimer (ms): a blast's victim blows up when ProcessDelayedExplosion (CAutomobile::ProcessControl, which
  * CPlane and CHeli run) has counted it down. */
 bombTimerMs=0;bombDetonatedByPlayer=false;explosionByPlayer=false;
 /** STATUS_WRECKED is written by accepted destruction. Zero health and an expired but refused bomb are still
  * not a wreck; IS_CAR_DEAD reads status/drowning rather than health (iOS 0x1001d0f48). */
 private wreckedStatus=false;
 get wrecked(){return this.wreckedStatus===true;}
 /** Zero health alone can be a pending blast. Missions 57 and 58 start the descent. */
 private get crashMission(){return this.heliPilot?.mission===MISSION_HELI_CRASH_AND_BURN||this.planePilot?.mission===MISSION_PLANE_CRASH_AND_BURN;}
 get crashing(){return this.health<=0&&!this.wrecked&&this.crashMission;}
 /** CHeli::TestSniperCollision, Android +0xac8. */
 rotationBalance=0;
 /** BlowUpCar's end for the aircraft: the engine stops and the player aboard dies with it. */
 private destroyed(byPlayer=false){
  if(this.wrecked||this.canBeDamaged===false)return false;
  // Android CHeli::BlowUpCar (0x6cab14–4c, 0x6caeb8–c4). A first hit
  // starts crash steering. Crew, stats, news eligibility and the explosion
  // wait for the next BlowUpCar, usually at impact.
  if(this.helicopter&&!this.occupied&&!this.rcHeli&&this.heliPilot?.mission!==MISSION_HELI_CRASH_AND_BURN){
   this.health=0;this.explosionByPlayer=byPlayer;
   this.aiPilot()!.mission=MISSION_HELI_CRASH_AND_BURN;
   // An abandoned response aircraft still enters mission 58, but it has
   // no pilot to steer it or power up the rotor again.
   if(this.responsePilotDisplaced)this.autopilot=undefined;
   return false;
  }
  // CPlane::BlowUpCar (Android 0x6d0a74–90, 0x6d0ea8–b4) defers
  // destruction for any status except 0, even with CJ still aboard.
  // An RC Baron or a second hit during mission 57 wrecks immediately.
  if(!this.helicopter&&this.scriptStatus!==0&&this.modelId!==464&&this.planePilot?.mission!==MISSION_PLANE_CRASH_AND_BURN){
   this.health=0;this.explosionByPlayer=byPlayer;
   this.aiPlanePilot()!.mission=MISSION_PLANE_CRASH_AND_BURN;
   return false;
  }
  this.explosionByPlayer=byPlayer;this.wreckedStatus=true;this.engineRunning=false;this.health=0;this.bombTimerMs=0;this.throttle=0;
  vehicleDestroyed.report?.('aircraft',this);
  if(this.playersVehicle){this.occupied=false;this.playerPassengerSeat=0;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);this.sim.vehicleOccupantDied();}
  return true;
 }
 toggleVtol(){if(this.modelId!==520)return '';this.vtol=!this.vtol;return this.vtol?'Hydra: vertical lift':'Hydra: forward flight';}
 /** physicalFlags.bMakeMassTwiceAsBig (SET_CAR_HEAVY): the water's drag ×1.5. */
 private scriptHeavy=false;
 get heavy(){return this.scriptHeavy;}
 set heavy(heavy:boolean){
  this.scriptHeavy=heavy;
  const inertia=setVehicleHeavy(this.body,this.assets.handling.values,heavy);
  Object.assign(this.handling.values,inertia);
  if(this.pedestrianBody)Object.assign(this.pedestrianBody,inertia);
  this.water.buoyancy=Math.fround(this.handling.buoyancy*(heavy?2:1));
 }
 /** vehicleFlags.bHeliMinimumTilt (SET_HELI_STABILISER), read by both heli flight branches. */
 heliMinimumTilt=false;
 /** CHeli::m_fHeliRotorSpeed, nominally 0 to 0.22: dust, water, blade contact and sound read it. */
 rotorSpeed=0;
 private readonly mainRotor?:NativeRotorDisk;
 /** Android 0x6c8dc8–8df0 only calls DoBladeCollision for STATUS_PLAYER and
  * STATUS_PLAYER_REMOTE. Use the physics pose, even between rendered frames. */
 activeRotorDisk():RotorDisk|undefined{
  const rotor=this.mainRotor;
  if(!rotor||!this.controlled||this.wrecked||this.disposed||!(Math.fround(this.rotorSpeed)>BLADE_CONTACT_SPEED)||
   !this.body.isValid()||!this.body.isEnabled())return;
  const q=this.body.rotation(),{x,y,z}=rotor.center;
  const center=new Vector3(x,z,-y).applyQuaternion(q).add(this.body.translation());
  const normal=new Vector3(0,1,0).applyQuaternion(q);
  return {center,normal,radius:rotor.radius};
 }
 /** Shared damage record for both airframes. Rotor contacts also compete for it. */
 rotorDamageRecord?:AircraftDamageRecord;
 private pedestrianImpact?:PedestrianRecord;
 /** Pedestrian scans run before aircraft control. Keep these contacts out
  * of the previous frame until ProcessControl has consumed its record. */
 recordPedestrianImpact(other:RAPIER.Collider,contact:PedestrianHit,heading:number,forwardShift:number){
  if(!this.wrecked)this.pedestrianImpact=recordPedestrianHit(this.pedestrianImpact,other,contact,other===this.sim.playerCollider,heading,forwardShift);
 }
 private chassisCollected=false;
 rotorTarget?:(collider:RAPIER.Collider)=>{building:boolean;vehicleModel?:number;vehicle?:object};
 takeLessDamage=false;
 /** The caller already selected the active rotor for this game frame.
  * A slow first hit can reverse it without canceling later contacts. */
 hitRotorSolids(disk:RotorDisk,contacts:readonly RotorContact[],onContact?:(contact:RotorContact,velocity:Vec3)=>void,dt=1/30){
  if(!contacts.length)return;
  const before=this.body.linvel();
  for(const contact of contacts){
   onContact?.(contact,vehicleLinearVelocity(this.body));
   const {speed,intensity}=respondToRotorContact(this.body,this.modelId,this.handling.values,disk,contact,this.rotorSpeed,dt);
   this.rotorSpeed=speed;
   // SetDamagedPieceRecord (0x4a1040–0x4a10c0) preserves the first tie.
   if(intensity>(this.rotorDamageRecord?.intensity??0)){
    const {point,normal,collider}=contact;
    this.rotorDamageRecord={intensity,point,normal,piece:0,other:collider};
   }
  }
  // afterStep should measure chassis impacts without the blade impulse.
  this.impactVelocity.add(new Vector3().subVectors(this.body.linvel(),before));
  this.rotorImpactMotion={move:this.body.linvel(),turn:this.body.angvel()};
 }
 collectChassisImpact(frame:AircraftImpactFrame,motion:AircraftImpactMotion){
  if(this.wrecked)return;
  this.rotorDamageRecord=strongestAircraftFrameImpact(this.sim.world,this.body,motion,
   this.handling.values,this.drowning,this.physical.sources,this.rotorDamageRecord,frame);
  this.chassisCollected=true;
  this.rotorImpactMotion=undefined;
 }
 /** Android CAutomobile::ProcessControl consumes the previous frame's
  * record at 0x6a7e88, before CPhysical clears it and the blades run again. */
 private consumeAircraftDamage(){
  const hit=this.rotorDamageRecord!;
  this.rotorDamageRecord=undefined;
  // CPlane still compares a second impact with the destruction threshold
  // during mission 57, including when the first hit left zero health.
  if(this.wrecked||this.helicopter&&this.health<=0)return;
  const collider=hit.other.isValid()?hit.other:undefined,other=collider?.parent();
  if(refusesCollisionDamage(this,other?.handle,hit.pedestrian?.player))return;
  const {mass,collisionDamageMultiplier}=this.handling.values;
  const hitByPlayerVehicle=!hit.pedestrian&&!!other&&other.handle===carDamageHost.playerVehicleBody();
  if(!this.helicopter){
   // CPlane::VehicleDamage 0x6cf528 rejects a pedestrian source after record selection.
   if(hit.pedestrian)return;
   const result=nativePlaneCollisionDamage({health:this.health,intensity:hit.intensity,mass,collisionDamageMultiplier,
    playerVehicle:this.playersVehicle,hitByPlayerVehicle,takeLessDamage:this.takeLessDamage});
   this.health=result.health;
   if(result.blowUp&&this.destroyed())this.pendingExplosion=true;
   return;
  }
  const target=collider&&!hit.pedestrian?this.rotorTarget?.(collider):undefined,damagerModelId=target?.vehicleModel;
  // 0x6a475c checks for an upward building contact. A script prop or a
  // frozen vehicle can be fixed in Rapier and still damage the aircraft.
  if(target?.building){
   const up=new Vector3(0,1,0).applyQuaternion(this.body.rotation());
   if(up.dot(hit.normal)>.6)return;
  }
  const shift=hit.pedestrian?.normalShift??0;
  const adjusted=shift<0?Math.max(0,hit.intensity+PED_MASS*shift):hit.intensity;
  const intensity=this.occupied?playerVehicleDamage(adjusted):adjusted;
  // CAutomobile::VehicleDamage (0x6a49d0, 0x6a4b48–6c) records the
  // damaging vehicle only for impacts above the mass-scaled threshold.
  if(intensity<=mass/1500*25)return;
  if(target?.vehicle){this.lastWeaponDamage=49;this.lastDamagedBy={car:target.vehicle};}
  const loss=collisionHealthLoss({intensity,mass,collisionDamageMultiplier,modelId:this.modelId,damagerModelId,
   playerVehicle:this.playersVehicle,hitByPlayerVehicle,takeLessDamage:this.takeLessDamage});
  // VehicleDamage (0x6a513c–0x6a54bc) leaves a lethal crash at one health
  // for ProcessCarOnFireAndExplode, including RC Raider and Goblin.
  if(loss>0){
   const prior=this.health;
   this.health=loss>=prior&&prior>=1?1:Math.max(0,prior-loss);
   // CAutomobile::VehicleDamage 0x6a5580–c4 sets the source on ignition.
   if(prior>=250&&this.health<250){this.fireByPlayer=hitByPlayerVehicle;this.burnTimer=0;}
  }
 }
 /** Its audio entity's m_IsHelicopterDisabled (DISABLE_HELI_AUDIO): the helicopter makes no sound while set. */
 heliAudioDisabled=false;
 /** STATUS_PLAYER_REMOTE receives controls without making CJ an occupant. */
 remoteControlled=false;
 get controlled(){return this.occupied||this.remoteControlled;}
 /** A seat or RC link identifies the player. The status determines whether
  * the pad or the autopilot supplies flight controls (6cd36c–38c). */
 private statusOverride?:number;
 get scriptStatus(){
  if(this.wrecked)return 5;
  return this.statusOverride??(this.remoteControlled?8:this.occupied?0:this.helicopter&&this.autopilot?3:4);
 }
 set scriptStatus(value:number){this.statusOverride=value&31;}
 get playerFlightControl(){return this.scriptStatus===0?this.occupied:this.scriptStatus===8&&this.controlled;}
 controlsDisabled=false;
 /** SetPedInAsDriver selects physics and starts an intact engine. This
  * runs on seat assignment, before the pilot model finishes loading. */
 setScriptDriverPresent(present:boolean){
  if(this.helicopter||this.controlled||this.disposed||this.wrecked)return;
  this.scriptStatus=present?3:4;
  this.engineRunning=present&&!this.engineBroken;
 }
 /** CleanUpThisPed (423df4–423e78) sends the released driver out of
  * town. Unlike a new GOTO order it leaves speed, status and engine alone.
  * Even a crashing aircraft gets the destination and altitude writes. */
 releaseScriptPilot(){
  const pilot=this.helicopter?this.aiPilot()!:this.aiPlanePilot()!;
  if(pilot.mission!==MISSION_PLANE_CRASH_AND_BURN&&pilot.mission!==MISSION_HELI_CRASH_AND_BURN)
   pilot.mission=this.helicopter?MISSION_HELI_FLYTOCOORS:MISSION_PLANE_FLYTOCOORS;
  pilot.destination=[10000,this.helicopter?-10000:10000,1000];
  pilot.ai.minAltitude=pilot.ai.maxAltitude=1000;
 }
 gearUp=false;throttle=0;grounded=true;stall=false;airspeed=0;altitude=0;hasSurfaceBelow=false;
 /** A player passenger does not own the aircraft's controls, AI or recorded playback. */
 playerPassengerSeat=0;
 get playersVehicle(){return this.occupied||!!this.playerPassengerSeat;}
 get maximumPassengers(){
  const frames=this.assets.model.frames.map(frame=>frame.name.toLowerCase());
  return maximumPassengersFromDoors({modelId:this.modelId,type:this.assets.vehicle.type,doors:frames.filter(name=>CAR_DOOR_FRAMES.has(name)).length,
   tandemSeats:!!(this.modelFlags&MODEL_FLAG.tandemSeats),rearSeat:frames.includes('ped_backseat')});
 }
 setPlayerInAsPassenger(seat:number){
  this.playerPassengerSeat=seat;this.claimByPlayer();this.sim.setCrouched(false);this.sim.seatPlayer(this.body);
  this.sim.player.moveBlend=0;this.sim.player.speed=0;this.sim.player.jumpMomentum={x:0,z:0};this.syncPlayerPose();
 }
 setPlayerOutAsPassenger(foot:{x:number;y:number;z:number},heading=this.sim.player.heading){
  this.playerPassengerSeat=0;
  this.placeExitedPlayer(foot,heading);
 }
 private placeExitedPlayer(foot:{x:number;y:number;z:number},heading=this.sim.player.heading){
  this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);
  this.sim.player.position={...foot};this.sim.player.previous={...foot};this.sim.player.heading=heading;this.sim.player.moveBlend=0;
  this.sim.player.speed=0;this.sim.player.verticalSpeed=0;this.sim.player.jumpMomentum={x:0,z:0};this.sim.player.grounded=false;
  const centre={...foot,y:foot.y+.9};this.sim.playerBody.setTranslation(centre,true);this.sim.playerBody.setNextKinematicTranslation(centre);
  this.sim.playerCollider.setTranslation(centre);
 }
 worldPoint(local:{x:number;y:number;z:number}){return new Vector3(local.x,local.z,-local.y).applyQuaternion(new Quaternion().copy(this.body.rotation())).add(this.body.translation());}
 canStepOut(){return this.leaveMode()==='step';}
 canJumpOut(){return this.leaveMode()==='jump';}
 /** Scripted collective/cyclic input while no player sits aboard (police pursuit). */
 autopilot?:PlaneControls;
 /** A helicopter's AI pilot: the CAutoPilot fields and CHeli's own the native steering flies it by (nativeHeliAI.ts),
  * from TellHeliToGoToCoors on. */
 heliPilot?:HeliPilot&{ai:HeliAI;target?:()=>NV|undefined};
 private heliClockMs=0;private readonly heliSeed=randomSeed()&0xffff;private readonly crashYaw=heliCrashYaw(Math.random);
 private engineState?:boolean;
 engineBroken=false;
 get engineRunning(){return this.engineState??(this.controlled||this.helicopter&&!!this.autopilot);}
 set engineRunning(on:boolean){this.engineState=on;}
 get engineOn(){return (this.health>0||this.crashing)&&!this.engineBroken&&!this.drowning&&this.engineRunning;}
 /** CPlane::DoPlaneGenerationAndRemoval (Android 0x6d0144–210, 0x6d0324–500).
  * Heading is measured from native +X. The search altitude is the relative
  * clearance returned by FindPlaneCreationCoors, not the spawn's world Z. */
 private generated?:'ambient'|'claimed';
 ambientFading=false;
 ambientWanted?:()=>number;
 ambientSearchlight?:PoliceSearchlight;
 private ambientHeli?:{heading:number;onApproach?:()=>void;tracking?:NativePoliceHeliAim;velocity?:()=>NV|undefined;noRain?:()=>boolean};
 get ambientFlight(){return this.generated==='ambient';}
 get ambientRange(){return !this.ambientFlight?0:this.helicopter?255:this.largeTransport||this.modelId===520?360:150;}
 private get largeTransport(){return this.modelId===577||this.modelId===592;}
 set ambientFlight(value:boolean){
  if(this.ambientFlight===value)return;
  this.generated=value?'ambient':'claimed';this.ambientFading=false;
  // Only the two ambient transports have bUsesCollision cleared.
  if(this.largeTransport)for(const handle of this.physical.sources.keys())this.sim.world.getCollider(handle).setEnabled(!value);
 }
 startAmbientFlight(heading:number,altitude:number,target?:()=>NV|undefined,onApproach?:()=>void,velocity?:()=>NV|undefined,noRain?:()=>boolean){
  this.ambientFlight=true;
  this.grounded=false;this.startsInAir();
  this.airspeed=Math.fround(2/3)*50;
  this.body.setLinvel({x:this.airspeed*Math.cos(heading),y:0,z:-this.airspeed*Math.sin(heading)},true);
  if(this.helicopter){
   const pilot=this.aiPilot()!;
   pilot.mission=target?MISSION_HELI_FOLLOW_ENTITY:MISSION_HELI_FLYINDIRECTION;
   pilot.target=target;pilot.cruiseSpeed=50;pilot.ai.maxAltitude=pilot.ai.minAltitude=altitude;
   this.ambientHeli={heading,onApproach,tracking:target?new NativePoliceHeliAim(0):undefined,velocity,noRain};
   this.rotorSpeed=HELI_ROTOR_FULL;
  }else{
   this.scriptStatus=3;this.engineRunning=true;
   const pilot=this.aiPlanePilot()!;
   pilot.mission=this.modelId===520?MISSION_PLANE_ATTACK_PLAYER_POLICE:MISSION_PLANE_FLYINDIRECTION;
   pilot.ai.creationHeading=pilot.ai.heading=pilot.ai.headingPrev=heading;
   pilot.ai.maxAltitude=pilot.ai.minAltitude=altitude;
   this.setGear(true);
  }
 }
 protected override claimByPlayer(){
  // A script claim or a passenger seat can precede CJ taking the controls.
  this.ambientFlight=false;
  if(this.generated&&this.occupied){
   this.generated=undefined;this.ambientWanted=undefined;
   this.ambientSearchlight=undefined;
   this.autopilot=this.heliPilot=this.planePilot=this.ambientHeli=undefined;
  }
  super.claimByPlayer();
 }
 /** CAutomobile::TellHeliToGoToCoors (0x6A2390, iOS 0x100440880), which HELI_GOTO_COORDS calls with its arguments as
  * they are: the destination (native), MISSION_HELI_FLYTOCOORS at cruise speed 100, the altitude band (the heli holds
  * the maximum, an absolute height, or the minimum over what lies ahead), and STATUS_PHYSICS. */
 tellHeliToGoToCoors(x:number,y:number,z:number,minAltitude:number,maxAltitude:number){
  const pilot=this.aiPilot();if(!pilot)return;
  pilot.destination=[x,y,z];pilot.mission=MISSION_HELI_FLYTOCOORS;pilot.cruiseSpeed=100;pilot.ai.minAltitude=minAltitude;pilot.ai.maxAltitude=maxAltitude;pilot.target=undefined;
 }
 /** HELI_FOLLOW_ENTITY (iOS 0x1001f5edc): MISSION_HELI_FOLLOW_ENTITY on the entity (`target` its native position, or
  * nothing once it is gone), the command's distance as m_fMinAltitude, cruise speed 100; a heli coming down in a crash
  * (missions 57 and 58) keeps to that. */
 tellHeliToFollowEntity(target:()=>NV|undefined,minAltitude:number,police=false){
  const pilot=this.aiPilot();if(!pilot)return;
  // A new follow command must not startle the previous ambient target.
  this.ambientHeli=undefined;
  if(pilot.mission!==57&&pilot.mission!==58)pilot.mission=police?MISSION_HELI_POLICE_BEHAVIOUR:MISSION_HELI_FOLLOW_ENTITY;
  pilot.target=target;pilot.ai.minAltitude=minAltitude;pilot.cruiseSpeed=100;
 }
 /** GenerateHeli assigns the tracked ped. UpdateHelis can send the same aircraft away. */
 setResponseHeliMission(mission:40|41|42,target:()=>NV|undefined){
  const pilot=this.aiPilot();if(!pilot)return;
  configureResponseHeli(pilot,mission);
  pilot.target=target;
 }
 /** HELI_LAND_AT_COORDS (iOS 0x1001f5c10): TellHeliToGoToCoors with its arguments, then MISSION_HELI_LAND (the handler's
  * own test for a heli crashing comes after TellHeliToGoToCoors has made the mission 20, so it always lands). */
 tellHeliToLand(x:number,y:number,z:number,minAltitude:number,maxAltitude:number){
  this.tellHeliToGoToCoors(x,y,z,minAltitude,maxAltitude);const pilot=this.heliPilot;if(pilot)pilot.mission=MISSION_HELI_LAND;
 }
 /** SET_HELI_ORIENTATION (iOS 0x1001e34ac, a heading in degrees) and CLEAR_HELI_ORIENTATION (iOS 0x1001e39c4, −1):
  * CAutomobile::m_fForcedOrientation. */
 setHeliOrientation(degrees:number|undefined){const pilot=this.aiPilot();if(pilot)pilot.forcedOrientation=degrees===undefined?-1:heliForcedOrientation(degrees);}
 /** MAKE_HELI_COME_CRASHING_DOWN (iOS 0x1001e5414): MISSION_HELI_CRASH_AND_BURN, unless it is crashing already. */
 makeHeliComeCrashingDown(){const pilot=this.aiPilot();if(pilot&&pilot.mission!==57&&pilot.mission!==58)pilot.mission=MISSION_HELI_CRASH_AND_BURN;}
 /** HELI_ATTACK_PLAYER (iOS 0x1001f6870): MISSION_HELI_ATTACK_PLAYER, its distance as m_fMinAltitude, cruise speed 100;
  * a crashing heli keeps crashing. */
 tellHeliToAttackPlayer(minAltitude:number){
  const pilot=this.aiPilot();if(!pilot)return;
  if(pilot.mission!==57&&pilot.mission!==58)pilot.mission=MISSION_HELI_ATTACK_PLAYER;
  pilot.ai.minAltitude=minAltitude;pilot.cruiseSpeed=100;
 }
 /** HELI_KEEP_ENTITY_IN_VIEW (iOS 0x1001f8ae4): MISSION_HELI_KEEP_ENTITY_IN_VIEW on the entity, the first distance as
  * m_ucHeliTargetDist (a byte) and the second as m_fMinAltitude, cruise speed 100; a crashing heli keeps crashing. */
 tellHeliToKeepEntityInView(target:()=>NV|undefined,distance:number,minAltitude:number){
  const pilot=this.aiPilot();if(!pilot)return;
  if(pilot.mission!==57&&pilot.mission!==58)pilot.mission=MISSION_HELI_KEEP_ENTITY_IN_VIEW;
  pilot.target=target;pilot.heliTargetDist=Math.trunc(distance)&0xff;pilot.ai.minAltitude=minAltitude;pilot.cruiseSpeed=100;
 }
 /** A plane's AI pilot: the CAutoPilot fields and CPlane's own the native steering flies it by (nativePlaneAI.ts). */
 planePilot?:PlanePilot&{ai:PlaneAI;target?:()=>NV|undefined};
 /** CTimer's clock for the plane AI's once-a-second search and its time off the ground, ms; it starts well on, as the
  * game's has by the time a script makes a plane. */
 private planeClockMs=60000;
 private advancePlaneClock(dt:number){
  const previous=this.planeClockMs;
  this.planeClockMs+=dt*1000;
  return previous;
 }
 /** 0477 stores the action and its absolute deadline, leaving the mission,
  * status and engine alone. A later command can replace the pending turn. */
 setPlaneTempAction(action:number,seconds:number){
  const pilot=this.aiPlanePilot();if(!pilot)return;
  const id=action&255,finish=this.planeClockMs+Math.round(seconds*1000);
  pilot.tempAction=id;pilot.tempActionFinish=finish;
  const running=()=>!this.disposed&&id!==0&&this.planePilot===pilot&&pilot.tempAction===id&&pilot.tempActionFinish===finish;
  return {running,cancel:()=>{if(running()){pilot.tempAction=0;pilot.tempActionFinish=undefined;}}};
 }
 /** CAutomobile::TellPlaneToGoToCoors (iOS 0x100440934), which PLANE_GOTO_COORDS calls with its arguments as they are:
  * MISSION_PLANE_FLYTOCOORS to the destination (native), the fifth as m_minAltitude (the height over the ground ahead)
  * and the greater of the sixth and the destination's height as m_maxAltitude, STATUS_PHYSICS, the engine on. */
 tellPlaneToGoToCoors(x:number,y:number,z:number,minAltitude:number,maxAltitude:number){
  const pilot=this.aiPlanePilot();if(!pilot)return;
  // 04D2 writes the status itself. 070F, 0710 and the two attack
  // orders keep it, even when the script has left the cockpit empty.
  this.scriptStatus=3;
  // 6a5860 sets the raw engine bit. engineOn still checks for damage.
  this.engineRunning=true;
  pilot.mission=MISSION_PLANE_FLYTOCOORS;pilot.destination=[x,y,z];pilot.target=undefined;pilot.ai.minAltitude=minAltitude;pilot.ai.maxAltitude=Math.max(maxAltitude,z);
 }
 /** PLANE_FLY_IN_DIRECTION (iOS 0x1001f65f8): MISSION_PLANE_FLYINDIRECTION unless it is crashing, the heading (degrees from
  * the x axis) as the one it wants and takes, and the two altitudes. */
 tellPlaneToFlyInDirection(degrees:number,minAltitude:number,maxAltitude:number){
  const pilot=this.aiPlanePilot();if(!pilot)return;
  if(pilot.mission!==57&&pilot.mission!==58)pilot.mission=MISSION_PLANE_FLYINDIRECTION;
  pilot.ai.heading=pilot.ai.headingPrev=degrees*Math.PI/180;pilot.ai.minAltitude=minAltitude;pilot.ai.maxAltitude=maxAltitude;
 }
 /** PLANE_FOLLOW_ENTITY (iOS 0x1001f6440): MISSION_PLANE_FOLLOW_ENTITY on the entity (`target` its native position, or
  * nothing once it has gone) unless the plane is crashing, the command's height as m_minAltitude, the engine on. */
 tellPlaneToFollowEntity(target:()=>NV|undefined,minAltitude:number){
  const pilot=this.aiPlanePilot();if(!pilot)return;
  this.engineRunning=!this.engineBroken;
  if(pilot.mission!==57&&pilot.mission!==58)pilot.mission=MISSION_PLANE_FOLLOW_ENTITY;
  pilot.target=target;pilot.ai.minAltitude=minAltitude;
 }
 /** PLANE_ATTACK_PLAYER (iOS 0x1001f63d0): MISSION_PLANE_ATTACK_PLAYER unless the plane is crashing, the command's height
  * as m_minAltitude. */
 tellPlaneToAttackPlayer(minAltitude:number){
  const pilot=this.aiPlanePilot();if(!pilot)return;
  if(pilot.mission!==57&&pilot.mission!==58)pilot.mission=MISSION_PLANE_ATTACK_PLAYER;
  pilot.ai.minAltitude=minAltitude;
 }
 /** PLANE_ATTACK_PLAYER_USING_DOG_FIGHT (VehicleCommands.cpp, reversed): mission 63 unless crashing; the
  * altitude is set even when crashing. Its target is FindPlayerVehicle(), or FindPlayerPed() on foot. */
 tellPlaneToDogFightPlayer(minAltitude:number){
  const pilot=this.aiPlanePilot();if(!pilot)return;
  if(pilot.mission!==57&&pilot.mission!==58)pilot.mission=MISSION_PLANE_DOG_FIGHT_PLAYER;
  pilot.ai.minAltitude=minAltitude;
 }
 /** SET_PLANE_THROTTLE (iOS 0x1001f6df0): m_fAccelerationBreakStatusPrev, the throttle the AI flies at. */
 setPlaneThrottle(throttle:number){const pilot=this.aiPlanePilot();if(pilot)pilot.ai.accelPrev=throttle;}
 private aiPlanePilot(){
  if(this.helicopter)return undefined;
  this.autopilot??={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
  // m_planeCreationHeading: the way it faced as it was placed.
  return this.planePilot??={mission:0,destination:[0,0,0],tempAction:0,rc:this.modelId===464||this.modelId===465,ai:newPlaneAI(atanOfXY(this.flyingBody().forward[0],this.flyingBody().forward[1]))};
 }
 /** CCarCtrl::SteerAICarWithPhysics for an AI plane's mission: its four controls for this step, as the autopilot's, and
  * its gear up once it is flying. */
 private steerAIPlane(dt:number,previous=this.advancePlaneClock(dt)){
  this.wheelSteer=undefined;
  if(this.scriptStatus!==3||this.health<=0&&!this.crashing)return;
  const pilot=this.planePilot;
  // CASINO2's handbrake right (3d4378) bypasses flight AI through the
  // first tick past its deadline. Mission 0 (3d456c) then holds straight.
  // Both change the wheels and leave the plane's four flight axes latched.
  if(pilot?.tempAction===5){
   this.wheelSteer=-1;
   if(pilot.tempActionFinish!==undefined&&this.planeClockMs>pilot.tempActionFinish){
    pilot.tempAction=0;pilot.tempActionFinish=undefined;
   }
   return;
  }
  if(!pilot?.mission&&!pilot?.tempAction){this.wheelSteer=0;return;}
  if(!pilot)return;
  const b=this.flyingBody(),world=this.sim.world,port=(v:NV)=>({x:v[0],y:v[2],z:-v[1]});
  const lineOfSight=(from:NV,to:NV):NV|undefined=>{
   const a=port(from),c=port(to),d={x:c.x-a.x,y:c.y-a.y,z:c.z-a.z},l=Math.hypot(d.x,d.y,d.z);if(l<1e-6)return undefined;
   const hit=world.castRay(new RAPIER.Ray(a,{x:d.x/l,y:d.y/l,z:d.z/l}),l,true,RAPIER.QueryFilterFlags.ONLY_FIXED);if(!hit)return undefined;
   const t=hit.timeOfImpact/l;return [from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t,from[2]+(to[2]-from[2])*t];
  };
  const body={position:b.position,moveSpeed:b.moveSpeed,right:b.right,forward:b.forward,up:b.up,onGround:this.grounded};
  // CCarCtrl::GetAIPlaneToAttackPlayer and GetAIPlaneToDoDogFight predict
  // one second ahead (50 native frames). The vehicle can change speed before
  // the player's next pose update. On foot the target is the ped origin.
  // UpdateCarAI (0x3c3b44–9c) keeps an existing interceptor at three
  // stars in any vehicle, even though its original dispatch required four.
  if(pilot.mission===MISSION_PLANE_ATTACK_PLAYER_POLICE&&((this.ambientWanted?.()??0)<3||!this.sim.playerVehicleBody?.())){
   pilot.mission=MISSION_PLANE_FLYTOCOORS;pilot.destination=[-6000,10000,500];
  }
  const attack=pilot.mission===MISSION_PLANE_ATTACK_PLAYER||pilot.mission===MISSION_PLANE_ATTACK_PLAYER_POLICE||pilot.mission===MISSION_PLANE_DOG_FIGHT_PLAYER;
  let target:NV|undefined,playerPlane:{position:NV;forward:NV}|undefined;
  if(pilot.mission===MISSION_PLANE_FOLLOW_ENTITY)target=pilot.target?.();
  else if(attack){
   const ride=this.sim.playerVehicleBody?.(),p=ride?.translation()??this.sim.player.position;
   const v=ride?.linvel()??this.sim.playerVelocity();
   target=[p.x+v.x,-p.z-v.z,p.y+v.y+(ride?0:PED_ORIGIN_HEIGHT)];
   if(ride&&pilot.mission!==MISSION_PLANE_DOG_FIGHT_PLAYER&&this.sim.playerVehicleIsPlane?.()){
    const f=new Vector3(0,0,-1).applyQuaternion(new Quaternion().copy(ride.rotation()));
    playerPlane={position:[p.x,-p.z,p.y],forward:[f.x,-f.z,f.y]};
   }
  }
  if(!steerAIPlane(pilot.ai,body,pilot,{lineOfSight,playerPlane,rand:()=>Math.floor(this.random()*0x80000000)},this.planeClockMs,planeSearchDue(this.planeClockMs,previous,this.heliSeed),dt*50,target,this.heliSeed))return;
  const ai=pilot.ai;this.autopilot={throttle:ai.accel,pitch:ai.pitch,roll:ai.roll,rudder:ai.rudder,brake:false};
  if(ai.retractGear&&this.gearStatus!==1)this.setGear(true);
 }
 /** ACTIVATE_HELI_SPEED_CHEAT: CAutoPilot's m_ucHeliSpeedMult. */
 setHeliSpeedMult(value:number){const pilot=this.aiPilot();if(pilot)pilot.heliSpeedMult=value;}
 /** SELECT_WEAPONS_FOR_VEHICLE's choice (+0x6a3 on iOS): which of its weapons the vehicle's AI may fire. */
 weaponSelection=0;
 /** SET_HELI_REACHED_TARGET_DISTANCE (iOS 0x1001fe394): CAutoPilot's m_ucHeliTargetDist2, a byte. */
 setHeliReachedTargetDistance(distance:number){const pilot=this.aiPilot();if(pilot)pilot.heliTargetDist2=distance&0xff;}
 private aiPilot(){
  if(!this.helicopter)return undefined;
  this.autopilot??={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
  return this.heliPilot??={mission:0,cruiseSpeed:0,heliSpeedMult:0,heliTargetDist2:10,destination:[0,0,0],rc:this.rcHeli,forcedOrientation:-1,ai:newHeliAI()};
 }
 /** CCarCtrl::SteerAICarWithPhysics for an AI helicopter's mission: its four controls for this step, as the autopilot's
  * (the roll field is FlyingControl's own sign, which flyHeli turns back). */
 private steerAIHeli(dt:number){
  const pilot=this.heliPilot;if(!pilot||this.controlled||this.health<=0&&!this.crashing||this.responsePilotDisplaced&&!this.autopilot)return;
  const ai=pilot.ai,controls=()=>{this.autopilot={throttle:ai.accel,pitch:ai.pitch,roll:-ai.roll,rudder:ai.yaw,brake:false};};
  if(pilot.mission===MISSION_HELI_CRASH_AND_BURN){steerAIHeliToCrashAndBurn(ai,this.heliSeed,this.crashYaw);controls();return;}
  const ambient=this.ambientHeli;
  const straight=pilot.mission===MISSION_HELI_FLYINDIRECTION;
  const landing=pilot.mission===MISSION_HELI_LAND||pilot.mission===MISSION_HELI_LAND_TOUCHING_DOWN;
  const keeping=pilot.mission===MISSION_HELI_KEEP_ENTITY_IN_VIEW,police=pilot.mission===MISSION_HELI_POLICE_BEHAVIOUR,away=pilot.mission===MISSION_HELI_FLY_AWAY_FROM_PLAYER;
  const follow=pilot.mission===MISSION_HELI_FOLLOW_ENTITY||pilot.mission===MISSION_HELI_NEWS_BEHAVIOUR;
  const attack=pilot.mission===MISSION_HELI_ATTACK_PLAYER||pilot.mission===MISSION_HELI_ATTACK_PLAYER_FLY_AWAY;
  if(pilot.mission!==MISSION_HELI_FLYTOCOORS&&!straight&&!follow&&!landing&&!keeping&&!police&&!away&&!attack)return;
  const previous=this.heliClockMs;this.heliClockMs+=dt*1000;
  const body=this.flyingBody(),world=this.sim.world;
  const port=(v:NV)=>({x:v[0],y:v[2],z:-v[1]});
  const lineOfSight=(from:NV,to:NV):NV|undefined=>{
   const a=port(from),b=port(to),d={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},l=Math.hypot(d.x,d.y,d.z);if(l<1e-6)return undefined;
   const hit=world.castRay(new RAPIER.Ray(a,{x:d.x/l,y:d.y/l,z:d.z/l}),l,true,RAPIER.QueryFilterFlags.ONLY_FIXED);if(!hit)return undefined;
   const t=hit.timeOfImpact/l;return [from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t,from[2]+(to[2]-from[2])*t];
  };
  const env={lineOfSight,rand:()=>Math.floor(Math.random()*32768)},probe=heliProbeDue(this.heliClockMs,previous,this.heliSeed);
  // Mission 42 uses FindPlayerCoors (0x3d91bc). Response pilots track
  // the live player vehicle centre even after the player changes rides.
  const target=follow||keeping||police||away&&this.policeHeli?pilot.target?.():undefined;
  // A wheel on the ground: the port's aircraft stands on its gear when the ground is within its clearance.
  const me=this.sim.player.position;
  // A deleted tracked entity switches to 42 before steering (0x3d3f94→43ec).
  if(ambient&&pilot.mission===MISSION_HELI_FOLLOW_ENTITY&&!target)pilot.mission=MISSION_HELI_FLY_AWAY_FROM_PLAYER;
  if(straight&&ambient)flyAIHeliInCertainDirection(ai,body,pilot,env,ambient.heading,1000,false,probe,dt*50);
  else if(pilot.mission===MISSION_HELI_FLY_AWAY_FROM_PLAYER)steerAIHeliFlyingAwayFromPlayer(pilot.ai,body,pilot,env,target??[me.x,-me.z,me.y],probe,dt*50);
  else if(attack)pilot.mission=steerAIHeliToAttackPlayer(pilot.ai,body,pilot,env,[me.x,-me.z,me.y],probe,dt*50);
  else if(police&&target)pilot.mission=steerAIHeliAsPoliceHeli(pilot.ai,body,pilot,env,target,this.health,probe,dt*50);
  else if(landing)steerAIHeliToLand(pilot.ai,body,pilot,env,probe,dt*50,this.grounded);
  else if(target&&keeping)steerAIHeliToKeepEntityInView(pilot.ai,body,pilot,env,target,probe,dt*50);
  else if(target)pilot.mission=steerAIHeliToFollowEntity(pilot.ai,body,pilot,env,target,probe,dt*50,this.health);
  else steerAIHeliTowardsTargetCoors(pilot.ai,body,pilot,env,probe,dt*50);
  // SteerAIHeliToFollowEntity (0x3d8f48–904c). Once within 25 m
  // horizontally, startle the target once. The timed departure takes
  // effect after this frame's follow steering.
  if(ambient&&pilot.mission===MISSION_HELI_FOLLOW_ENTITY&&target){
   if(ambient.onApproach&&Math.hypot(body.position[0]-target[0],body.position[1]-target[1])<25){
    ambient.onApproach();ambient.onApproach=undefined;
   }
   if(Math.floor(this.heliClockMs)>50000)pilot.mission=MISSION_HELI_FLY_AWAY_FROM_PLAYER;
   else if(ambient.tracking){
    // +bc8 bit 1 enables the delayed light on this non-player target.
    // Mission 39 skips firing (0x6c7d14–28, 0x6c7ff4).
    const row=([x,y,z]:NV)=>({x,y,z}),position=row(body.position),at=row(target);
    const aim=ambient.tracking.update({nowMs:this.heliClockMs,previousMs:previous,position,
     forward:row(body.forward),up:row(body.up),target:at,velocity:row(ambient.velocity?.()??[0,0,0]),
     disabled:this.inWater,playerNoRain:ambient.noRain?.(),wanted:0,inVehicle:false,backOff:true,blocked:()=>false},this.random);
    if(aim)this.ambientSearchlight=policeSearchlight(aim,position,at,this.sim.timeMinutes);
   }
  }
  if(ambient&&pilot.mission===MISSION_HELI_FLY_AWAY_FROM_PLAYER){
   this.ambientHeli=undefined;pilot.target=undefined;
  }
  // m_ucHeliSpeedMult's push forward is on the move speed itself.
  if(pilot.heliSpeedMult!==0)this.body.setLinvel({x:body.moveSpeed[0]*50,y:body.moveSpeed[2]*50,z:-body.moveSpeed[1]*50},true);
  controls();
 }
 /** Law-enforcement air unit: the fleet never retires it as ambient traffic. */
 policeHeli=false;
 /** The slot still belongs to UpdateHelis after CJ takes the driver's seat. */
 responsePilotDisplaced=false;
 readonly movingComponent:NativeMovingComponent;
 private lastRampAngle=0;
 private lastPedestrianAngle=0;
 private pedestrianBody?:{mass:number;turnMass:number;boundsMin:Vector3;boundsMax:Vector3;sources:ReadonlyMap<number,NativeCollisionSource>};
 aircraftImpacts?:AircraftImpactFrame;
 private rampMotion?:PropMotion;
 propFor?:(other:RAPIER.Collider)=>VehicleProp|undefined;
 movingPartPad=0;
 private movingBounds?:import('../assets/col').ColModel['bounds'];
 private physical:ReturnType<typeof installNativeVehicleBody>;private handling:ReturnType<typeof prepareHandling>;
 get maxFlatVelocity(){return this.handling.maxFlatVelocity;}
 /** Native-coordinate water height query (WATER.DAT). */
 waterLevel?:(x:number,y:number,z?:number,touchingWater?:boolean,normal?:number[])=>number|undefined;
 private water={touching:false,buoyancy:0,rotorSpeed:0};inWater=false;drowning=false;private visual:ReturnType<typeof modelObject>;private ambient=nativePhysicalAmbientState();
 private impactVelocity=new Vector3();
 private rotorImpactMotion?:PropMotion;
 private impactCrashPending=false;
 /** cBuoyancy::AddSplashParticles spray waiting for the FX system, and the move speed of the last splash reported to the audio engine. */
 readonly splashes:{position:NativeVec;velocity:NativeVec}[]=[];splashReport?:NativeVec;private splashClock=0;
 private previous:{x:number;y:number;z:number};private previousRotation:RAPIER.Rotation;
 private moving:{object:Object3D;base:Matrix4;kind:string}[]=[];private wheels:RAPIER.Collider[]=[];private propAngle=0;
 private tailRotorAngle=0;
 private inputs:PlaneControls={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
 private rollingWheels:{object:Object3D;base:Matrix4;radius:number;previous:number;roll:PlaneWheelRoll}[]=[];
 private readonly suspensionProbes:ReturnType<typeof aircraftSuspensionProbes>;
 private readonly collisionLighting=new Uint8Array(4).fill(DEFAULT_COLLISION_LIGHT);
 private readonly wheelLightDirection=new Vector3();
 private readonly wheelLightPosition=new Vector3();
 private readonly wheelLightRay=new RAPIER.Ray(this.wheelLightPosition,this.wheelLightDirection);
 collisionLightForWheel(wheel:number){return this.collisionLighting[wheel];}
 contactBrightness(night:number){
  const light=this.collisionLighting;
  return nativeWheelContactBrightness(light[0],light[1],light[2],light[3],night);
 }
 constructor(private sim:Simulation,scene:Scene,readonly assets:Assets,position:{x:number;y:number;z:number},heading=0,colors?:NativeCarColors){
  super();
  // Generated AT-400s have their own assets but are not offered by the player aircraft menu.
  const aircraftName=assets.vehicle.id===577?'AT-400':PLAYABLE_PLANES[assets.vehicle.id];
  requireAsset(aircraftName&&assets.collision&&assets.flyingHandling&&!assets.missingTextures.length,'Unresolved aircraft resources.');
  this.movingComponent=new NativeMovingComponent(assets.vehicle.id,()=>!!sim.world.specialCollision.acquire(this.body));
  this.modelId=assets.vehicle.id;this.name=aircraftName;
  // CPlane's constructor points the Hydra nozzles down. Starting at zero
  // sends a parked jet forward while its vertical controls spool up.
  if(this.modelId===520)this.nozzle=HYDRA_NOZZLE_MAX;
  this.gunDummy=aircraftGunDummy(assets.model.frames);
  if(this.helicopter)this.mainRotor=nativeRotorDisk(assets.model);
  this.handling=prepareHandling(assets.handling,assets.flyingHandling!.handlingId);this.water.buoyancy=this.handling.buoyancy;
  const {suspensionUpperLimit,suspensionLowerLimit}=this.handling.values;
  this.suspensionProbes=aircraftSuspensionProbes(assets.model.frames,!this.helicopter,suspensionUpperLimit,suspensionLowerLimit,assets.vehicle.frontWheelSize,assets.vehicle.rearWheelSize);
  this.reflection.useModel(assets.model);
  this.physical=installNativeVehicleBody(sim.world,assets.collision!,this.handling,{position,rotation:{x:0,y:Math.sin(heading/2),z:0,w:Math.cos(heading/2)}},{friction:.05,restitution:0});this.body=this.physical.body;this.car={body:this.body,root:this.root,setColors:colors=>this.paint?.setColors(colors)};
  // ProcessColModels never tests a vehicle's triangles against world triangles. As on cars, those contacts can
  // pin a small plane inside a roof; spheres and landing gear still meet the world's mesh.
  for(let i=0;i<this.body.numColliders();i++){const c=this.body.collider(i);c.setSolverGroups(vehicleSolverGroups(c));}
  const model={...assets.model,atomics:assets.model.atomics.map(a=>({...a,flags:/(_dam|_vlo|moving_prop|moving_rotor)/i.test(assets.model.frames[a.frame].name)?0:a.flags}))};
  // CHeli::Render (0x6c9690–0x6c973c) always hides both moving rotors
  // and sets the static rotors' material alpha to 255. Keep texture alpha
  // and the shared DFF intact, including the Cargobob's authored 242.
  if(this.helicopter)for(const a of model.atomics){
   if(!/^static_rotor2?$/i.test(model.frames[a.frame].name))continue;
   const geometry=model.geometries[a.geometry];
   if(!geometry.materials.some(m=>m.color[3]!==255))continue;
   if(model.geometries===assets.model.geometries)model.geometries=model.geometries.slice();
   model.geometries[a.geometry]={...geometry,materials:geometry.materials.map(m=>({...m,color:[m.color[0],m.color[1],m.color[2],255]}))};
  }
  // Native plane models reuse a main wheel atomic at empty wheel dummy frames.
  const wheelAtomic=model.atomics.find(a=>/^wheel(?:\d|_[lr])?$/.test(model.frames[a.frame].name));
  if(wheelAtomic){for(const [index,frame] of model.frames.entries())if(/^wheel_.*_dummy$/.test(frame.name)&&!model.atomics.some(a=>{let at=a.frame;while(at>=0){if(at===index)return true;at=model.frames[at].parent;}return false;}))model.atomics.push({...wheelAtomic,frame:index});}
  this.visual=modelObject(model,assets.textures,undefined,undefined,{worldLighting:true,ambient:this.ambient,carEnv:this.reflection.state});
  bindNativeCarDirt(this.visual.materialBindings).setLevel(randomSeed()%15);
  this.paint=bindNativeCarPaint(this.visual.materialBindings,assets.textures.find(t=>t.name==='vehiclelights128'));
  if(colors)this.paint.setColors(colors);
  this.root.add(this.visual.root);scene.add(this.root);
  this.visual.root.updateMatrixWorld(true);
  const seen=new Set<string>();
  this.visual.root.traverse(object=>{
   const name=object.name.toLowerCase();if(object.userData.nativeFrame===undefined)return;
   if(/^(static_prop|static_rotor|aileron_|elevator|rudder$|gear_)/.test(name))this.moving.push({object,base:object.matrix.clone(),kind:name});
   if(/^wheel_.*_dummy$/.test(name)){
    const p=new Vector3().setFromMatrixPosition(object.matrixWorld); // root is identity here; visual basis already converts native axes.
    const key=[p.x,p.y,p.z].map(n=>n.toFixed(2)).join(',');if(seen.has(key))return;seen.add(key);
    const radius=Math.max(.15,(assets.vehicle.frontWheelSize??.6)*.5);
    this.rollingWheels.push({object,base:object.matrix.clone(),radius,previous:0,roll:{angle:0,speed:0}});
    // A plane's wheels roll (CAutomobile's wheels): their ball takes its own small friction whatever it touches, the
    // grip and the brakes being the flight step's. A helicopter's keeps the ground's.
    const wheel=RAPIER.ColliderDesc.ball(radius).setTranslation(p.x,p.y,p.z).setDensity(0).setFriction(.02).setRestitution(0);
    if(assets.vehicle.type!=='heli')wheel.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    // These auxiliary spheres approximate suspension lines. Android
    // skips those lines against peds (0x6b0008) even with gear down.
    this.wheels.push(sim.world.createCollider(wheel.setSolverGroups(CAR_SOLVER_GROUPS),this.body));
   }
  });
  this.previous={...position};this.previousRotation={...this.body.rotation()};this.update(1);
 }
 distance(){const p=this.sim.player.position,b=this.body.translation();return Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z);}
 placeOnRoadProperly(building?:(collider:RAPIER.Collider)=>boolean){
  const {model,vehicle}=this.assets,{suspensionUpperLimit,suspensionLowerLimit,suspensionForce}=this.handling.values;
  const pose=aircraftRoadPose(model.frames,!this.helicopter,suspensionUpperLimit,suspensionLowerLimit,suspensionForce,vehicle.frontWheelSize,vehicle.rearWheelSize);
  return !!pose&&placeAutomobileOnRoad(this.sim.world,this.body,pose,building);
 }
 get baseOffset(){return aircraftBaseOffset(this.assets.model.frames,this.collisionBounds.min[2],this.handling.values.suspensionLowerLimit,this.assets.vehicle.frontWheelSize,!this.helicopter);}
 get modelFlags(){return this.handling.values.modelFlags;}
 /** The ped_frontseat dummy in native model space, mirrored to the driver's side (GetSeatPositionInVehicle). */
 seat(){const frame=this.assets.model.frames.find(f=>f.name.toLowerCase()==='ped_frontseat');return frame?{x:-Math.abs(frame.matrix[12]),y:frame.matrix[13],z:frame.matrix[14]}:undefined;}
 /** Damaged-particle smoke ejectors (CPlane/C heli engine dummies): native
  * engine/exhaust frame positions, else symmetric wing stations from the collision bounds. */
 engineEjectors():{x:number;y:number;z:number}[]{
  const dummies=this.assets.model.frames.filter(f=>/^(engine|exhaust)/i.test(f.name)).slice(0,4);
  if(dummies.length)return dummies.map(f=>({x:f.matrix[12],y:f.matrix[13],z:f.matrix[14]}));
  const b=this.assets.collision?.bounds;
  if(!b)return [{x:0,y:0,z:0}];
  const span=(b.max[0]-b.min[0])/2;
  return span>0.5?[{x:-span*0.5,y:0,z:0},{x:span*0.5,y:0,z:0}]:[{x:0,y:0,z:0}];
 }
 /** An AI handbrake turn writes radians directly. Positive steers left. */
 private wheelSteer?:number;
 get steerAngle(){return this.wheelSteer??-this.inputs.roll*this.handling.values.steeringLock*Math.PI/180;}
  /** Choreographed entry/exit phase; controls lock and the pose plays until its clip completes. */
  entry?:PlaneEntry;
  get entryBusy(){return !!this.entry;}
  /** Leaving at speed on the ground: out at the door with the aircraft's velocity (CTaskSimpleCarJumpOut). */
  jumpOutOnGround(foot:{x:number;y:number;z:number}){
   const v=this.body.linvel(),message=this.finishExit(foot);
   this.sim.ignoreVehicleOnJump(this);
   this.sim.inheritVehicleExitVelocity(v);
   return message;
  }
  /** Death or arrest mid-sequence: land on foot when exiting, otherwise drop the phase. */
  cancelEntry(){const e=this.entry;if(!e)return;this.entry=undefined;if(e.phase==='getout')this.finishExit(e.foot);}
  /** Bailing out mid-flight with the parachute: the fall starts with the
  * aircraft's velocity and the canopy glide takes over (native skydive).
  * The jumper leaves below the belly with room for the full standing
  * capsule, so the first sweep never grounds out on the airframe (which
  * would collapse the canopy through the tick). */
 exitAir(mode:'step'|'jump'='step'){
  if(this.sim.player.health<=0||!this.playersVehicle)return 'No one to bail out.';
  const p=this.body.translation(),v=this.body.linvel();
  if(this.occupied){this.occupied=false;this.throttle=0;if(!this.helicopter)this.scriptStatus=4;}
  else this.playerPassengerSeat=0;
  this.placeExitedPlayer({x:p.x,y:p.y+this.collisionBounds.min[2]-2.5,z:p.z});
  // CarJumpOut 0x647a04 sets the ignored entity when the rider detaches.
  if(mode==='jump')this.sim.ignoreVehicleOnJump(this);
  this.sim.inheritVehicleExitVelocity(mode==='jump'?v:{...v,y:Math.min(0,v.y)});
  return 'Parachute away';
 }
 /** '' when the player may enter, otherwise the refusal reason. */
  enterCheck(){
   if(this.sim.player.health<=0)return '';
   if(this.health<=0)return 'This aircraft is destroyed.';
   if(this.distance()>Math.max(5,this.assets.collision!.bounds.radius))return `Move closer to the ${this.name}.`;
   // CTaskComplexEnterCar (0x63EDAB): the player gives up at the door of a vehicle moving over 0.2 units a frame.
   {const v=this.body.linvel();if(Math.hypot(v.x,v.z)/50>.2)return `The ${this.name} is moving too fast.`;}
   return '';
  }
  /** CVehicle::CanPedStepOutCar (0x6D1F30) and CanPedJumpOutCar (0x6D2030) for planes and helicopters, in units per
   * frame: step out with |v2D| ≤ 0.01, |vz| ≤ 0.05 and |ω|² ≤ 0.0004 (a still hover included), jump out at v2D² ≥ 0.1
   * whatever the attitude; in between the pilot waits. No altitude rule exists: leaving in the air is a fall. */
  leaveMode():'step'|'jump'|'wait'{
   const v=this.body.linvel(),w=this.body.angvel(),s=1/50,v2=(v.x*v.x+v.z*v.z)*s*s;
   if(Math.sqrt(v2)<=.01&&Math.abs(v.y)*s<=.05&&(w.x*w.x+w.y*w.y+w.z*w.z)*s*s<=.0004)return 'step';
   return v2>=.1?'jump':'wait';
  }
  /** A leave the pilot asked for while the aircraft was too fast to step out and too slow to jump. */
  exitPending=false;
  /** CVehicle::CanPedJumpOutCar (0x6D2030) for planes and helicopters, called each frame the leave task waits: the
   * turn speed eases by a tenth, and the move speed by a tenth while it is above 0.008 x time step x 10 units a frame,
   * then by a fixed 0.016 x time step, so a drifting aircraft settles and the pilot can step out. */
  private slowForExit(dt:number){
   // The tenth is taken once per game frame (30 fps), unscaled; the fixed branch is timestep-scaled.
   const ts=dt*50,tenth=Math.pow(.9,dt*30),w=this.body.angvel(),v=this.body.linvel(),speed=Math.hypot(v.x,v.y,v.z)/50;
   this.body.setAngvel({x:w.x*tenth,y:w.y*tenth,z:w.z*tenth},true);
   const k=speed*speed/100>(ts*.008)**2?tenth:Math.max(0,1-ts/Math.max(speed,1e-6)*.016);
   this.body.setLinvel({x:v.x*k,y:v.y*k,z:v.z*k},true);
  }
  /** '' when the player may leave, otherwise the refusal reason. */
  exitCheck(){
   if(this.sim.player.health<=0)return '';
   if(this.leaveMode()==='wait')return 'Slow down before leaving the aircraft.';
   return '';
  }
  /** Clear disembark spot beside the aircraft, or null when both sides are blocked. */
  exitFoot(){
   const p=this.body.translation(),q=new Quaternion().copy(this.body.rotation());
   for(const side of [-1,1]){
    const out=new Vector3(side*(this.assets.collision!.bounds.max[0]+1.5),2,0).applyQuaternion(q).add(new Vector3().copy(p));
    const hit=this.sim.world.castRay(new RAPIER.Ray(out,{x:0,y:-1,z:0}),12,true,aircraftSurfaceFlags,undefined,this.sim.playerCollider,this.body,aircraftSurface);if(!hit)continue;
    const foot={x:out.x,y:out.y-hit.timeOfImpact+.04,z:out.z},center={...foot,y:foot.y+.9};
    if(this.sim.world.intersectionWithShape(center,{x:0,y:0,z:0,w:1},new RAPIER.Capsule(.6,.3),undefined,undefined,this.sim.playerCollider,this.body))continue;
    return foot;
   }
   return null;
  }
  /** A warp can reassign the same pilot after an abandoned plane has
   * spun to a stop. Restart the engine without redoing the seat pose. */
  restoreDriverStatus(){
   if(!this.helicopter)this.scriptStatus=0;
   this.engineRunning=this.health>0&&!this.engineBroken;
  }
  /** CTaskSimpleCarSetPedInAsDriver without its entry tasks. */
  finishEnter(){
   if(this.policeHeli){
    // RemoveDriver (Android 0x6dc038) leaves an abandoned aircraft on exit.
    // Preserve an existing departure for the 170-unit cleanup test.
    this.responsePilotDisplaced=true;
    this.autopilot=undefined;
    if(this.heliPilot?.mission!==MISSION_HELI_FLY_AWAY_FROM_PLAYER)this.heliPilot=undefined;
   }
   this.restoreDriverStatus();
   this.sim.setCrouched(false);this.occupied=true;this.sim.seatPlayer(this.body);this.syncPlayerPose();
   return `${this.name} · W/S throttle · ↑/↓ pitch · A/D bank · Q/E rudder${this.retractableGear?' · G gear':''} · Space ${this.helicopter?'hover':'brake'} · F exit`;
  }
  /** Start the entry clips; finishEnter runs when the sequence completes. */
  beginEnter(steps:PlaneEntryStep[]){this.entry={phase:'getin',steps,index:0,time:0};}
  /** CTaskSimpleCarSetPedOut at `foot`; the collider stays off until the getout clip completes. */
  beginExit(foot:{x:number;y:number;z:number},steps:PlaneEntryStep[]){
   if(!this.helicopter)this.scriptStatus=4;
   this.occupied=false;this.throttle=0;this.sim.cameraExcludedBody=undefined;
   this.sim.player.position={...foot};this.sim.player.previous={...foot};this.sim.player.speed=0;this.sim.player.verticalSpeed=0;this.sim.player.grounded=true;
   this.sim.playerBody.setTranslation({x:foot.x,y:foot.y+.9,z:foot.z},true);this.sim.playerBody.setNextKinematicTranslation({x:foot.x,y:foot.y+.9,z:foot.z});
   // CTaskSimpleCarSetPedOut has already placed him: the getout clip ends where it started.
   this.entry={phase:'getout',steps,index:0,time:0,foot:{...foot}};
  }
  finishExit(foot?:{x:number;y:number;z:number}){
   const spot=foot??this.exitFoot();if(!spot)return 'No clear ground beside the plane.';
   if(this.occupied&&!this.helicopter)this.scriptStatus=4;
   this.occupied=false;this.throttle=0;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);this.sim.player.position=spot;this.sim.player.previous={...spot};this.sim.player.speed=0;this.sim.player.verticalSpeed=0;this.sim.player.grounded=true;this.sim.playerBody.setTranslation({x:spot.x,y:spot.y+.9,z:spot.z},true);this.sim.playerBody.setNextKinematicTranslation({x:spot.x,y:spot.y+.9,z:spot.z});this.sim.playerCollider.setTranslation({x:spot.x,y:spot.y+.9,z:spot.z});return 'On foot';
  }
  interact(){
   if(this.sim.player.health<=0)return '';
   if(this.occupied){
    const blocked=this.exitCheck();if(blocked)return blocked;
    return this.finishExit();
   }
   const check=this.enterCheck();if(check)return check;
   return this.finishEnter();
  }
 /** Android CPlane::ProcessControlInputs (0x6ccca8–c0) checks handling and excludes the RC Baron.
  * The Beagle has a gear_l frame but its gearUpResistance of 1 keeps the wheels fixed. */
 get retractableGear(){return !this.helicopter&&this.modelId!==464&&this.assets.flyingHandling!.values.gearUpResistance<1;}
 /** The gear widget (iOS widget 102): the next flight step sends the gear the other way, if it may move. */
 toggleGear(){if(!this.retractableGear)return 'This aircraft has fixed landing gear.';if(this.grounded)return 'Take off before retracting the landing gear.';this.gearToggle=true;return `Landing gear ${this.gearStatus===0||this.gearStatus<0?'up':'down'}`;}
 private gearToggle=false;
 /** CPlane::m_fLandingGearStatus: 0 down, 1 up, rising from 0 to 1 while retracting and from −1 to 0 while lowering. */
 gearStatus=0;
 /** CPlane::ProcessControlInputs' landing gear (iOS 0x100469930): within 30 units of the ground with the gear up and
  * no throttle it comes down, above that it goes up, and the widget sends it the other way; it moves only with every
  * wheel off the ground, on a gear with fGearUpR under 1, and takes 50 steps (1 s). The wheels and the drag change as
  * it reaches either end. */
 private stepGear(ts:number,accelerating:boolean){
  if(this.retractableGear&&!this.grounded){
   const toggle=this.gearToggle||(this.altitude<=30?!accelerating&&this.gearStatus===1:this.gearStatus===0);
   if(toggle)this.gearStatus=this.gearStatus===0?.02*ts:this.gearStatus===1?.02*ts-1:-this.gearStatus;
  }
  this.gearToggle=false;
  if(this.gearStatus<0){this.gearStatus+=.02*ts;if(this.gearStatus>=0){this.gearStatus=0;this.setGearUp(false);}}
  else if(this.gearStatus>0&&this.gearStatus<1){this.gearStatus+=.02*ts;if(this.gearStatus>=1){this.gearStatus=1;this.setGearUp(true);}}
 }
 private setGearUp(up:boolean){this.gearUp=up;for(const c of this.wheels)c.setEnabled(!up);}
 /** CPlane::SetGearUp and SetGearDown (0x6CAC20, 0x6CAC70; iOS 0x100469e58, 0x100469e28), as
  * SET_PLANE_UNDERCARRIAGE_UP calls them: the gear is at once fully up or down, with its drag and its wheels (missing
  * while up), whatever the model, fixed gear and all. */
 setGear(up:boolean){this.gearStatus=up?1:0;this.setGearUp(up);}
 /** CColStore::HasCollisionLoaded for an empty plane at rest (bIsStaticWaitingForCollision), as a bike's: out where the
  * world's collision has not streamed in, it waits for it rather than falling through the map. HEIST2's Nevada, made
  * on the far end of Las Venturas airport 860 units from CJ, woke at 250 units over a runway not yet in and dropped
  * through it. Fixed ground (or water) within forty units below, asked twice a second; one already moving (flying
  * empty, or falling after its pilot bails out) goes on. */
 private groundCheck={seconds:0,loaded:true};
 settleSpawnGround?:()=>boolean;
 /** A remote GIVE can arrive before its terrain. Keep its native ground query until that region is installed. */
 private remoteGroundFrom?:number;
 waitForRemoteGround(from:number){this.remoteGroundFrom=from;this.groundCheck.seconds=0;}
 private remoteGroundLoaded(){
  if(this.remoteGroundFrom===undefined)return true;
  const p=this.body.translation();if(!(this.sim.collisionLoaded?.(p.x,p.z)??true))return false;
  const top=this.remoteGroundFrom,hit=this.sim.world.castRay(new RAPIER.Ray({x:p.x,y:top,z:p.z},{x:0,y:-1,z:0}),2000,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  const ground=hit?top-hit.timeOfImpact:this.waterLevel?.(p.x,-p.z);
  if(ground===undefined)return false;
  this.body.setTranslation({x:p.x,y:ground+this.baseOffset,z:p.z},true);
  this.body.setLinvel({x:0,y:0,z:0},true);this.body.setAngvel({x:0,y:0,z:0},true);
  this.remoteGroundFrom=undefined;return true;
 }
 private collisionLoaded(dt:number){
  const v=this.body.linvel();if(Math.hypot(v.x,v.y,v.z)>1)return true;
  const g=this.groundCheck,p=this.body.translation();
  // A terrain swap can remove the runway before the cached ray expires.
  // Even a short fall would then trip the moving-aircraft exemption above.
  if(this.sim.collisionLoaded?.(p.x,p.z)===false){g.seconds=0;return false;}
  g.seconds-=dt;if(g.seconds>0)return g.loaded;g.seconds=.5;
  g.loaded=!!this.sim.world.castRay(new RAPIER.Ray({x:p.x,y:p.y+2,z:p.z},{x:0,y:-1,z:0}),40,true,RAPIER.QueryFilterFlags.ONLY_FIXED)||this.waterLevel?.(p.x,-p.z)!==undefined;
  return g.loaded;
 }
 /** CPlane::IsAlreadyFlying (PC 0x6CAB90, Android arm64 0x6cf220).
  * A plane that just left the ground must skip the four-second takeoff controls. */
 startsInAir(){
  this.startedInAir=true;
  if(this.planePilot)this.planePilot.ai.startedFlyingTime=this.planeClockMs-20000;
  if(this.modelId===520)this.nozzle=0;
 }
 /** PLANE_STARTS_IN_AIR skips the ground check until the aircraft lands. */
 private startedInAir=false;
 /** FREEZE_CAR_POSITION (bIsFrozen): hold motion while retaining loaded collision. */
 frozen=false;
 private applyGravity=true;
 setScriptCollisionGravity(enabled:boolean){this.applyGravity=enabled;}
 /** APPLY_FORCE_TO_CAR reaches CPhysical for every vehicle family. */
 applyScriptForce(force:{x:number;y:number;z:number},offset:{x:number;y:number;z:number},basis?:ScriptVehicleForceBasis){
  const h=this.handling.values;applyScriptVehicleForce(this.body,h.mass,h.turnMass,force,offset,basis);
 }

 /** Andromada inherits CAutomobile's moving collision and uses PLANE_MISC_B (generic CAR_MISC_E index 24). */
 controlMovingComponent(angle:number,timeStep=50/60){
  const state=this.movingComponent,old=state.angle;
  const geometry=state.update({angle,player:this.occupied,mission:this.missionCar,pad:this.movingPartPad,timeStep,playing:this.sim.gamePlaying()});
  const spec=movingComponentSpec(this.modelId);if(!spec||state.angle===old&&(!geometry||this.movingBounds))return;
  const pivot=movingComponentPivot(this.assets.model,spec.frame),frame=this.visual.root.getObjectByName(spec.frame);if(!pivot||!frame)return;
  const offset=state.offset(),c=Math.fround(Math.cos(offset)),s=Math.fround(Math.sin(offset));
  frame.matrix.makeRotationX(offset).setPosition(pivot[0],pivot[1],pivot[2]);frame.matrix.elements[5]=c;frame.matrix.elements[6]=s;frame.matrix.elements[9]=-s;frame.matrix.elements[10]=c;frame.matrixWorldNeedsUpdate=true;
  if(geometry){const collision=movingComponentCollision(this.assets.collision!,this.modelId,offset,pivot,this.movingBounds);this.movingBounds=collision.bounds;this.pedestrianBody=undefined;applyMovingCollisionShapes(this.sim.world,this.physical.sources,collision);this.body.wakeUp();}
 }
 movingComponentOffset(){const spec=movingComponentSpec(this.modelId);return this.movingComponent.offset(!!spec&&!!movingComponentPivot(this.assets.model,spec.frame));}
 /** The per-instance special COL changes bounds without altering the shared model. */
 get collisionBounds(){return this.movingBounds??this.assets.collision!.bounds;}
 /** Only the original COL participates in ped impacts. The extra landing
  * gear balls are for ground handling. Use the current instance bounds. */
 get nativeBody(){
  if(!this.pedestrianBody){
   const {mass,turnMass}=this.handling.values,b=this.collisionBounds;
   this.pedestrianBody={mass,turnMass,boundsMin:new Vector3().fromArray(b.min),boundsMax:new Vector3().fromArray(b.max),sources:this.physical.sources};
  }
  return this.pedestrianBody;
 }
 get boundRadius(){
  const {min,max}=this.collisionBounds;
  return Math.hypot(Math.max(-min[0],max[0]),Math.max(-min[1],max[1]),Math.max(-min[2],max[2]));
 }
 /** The aircraft inherit CAutomobile::ProcessEntityCollision, which stores the closest hit on each line
  * before missing or retracted wheels are excluded from the suspension forces. */
 private sampleWheelContacts(lightAt?:AircraftWheelLight){
  const {world,playerCollider}=this.sim,position=this.previous,rotation=this.previousRotation;
  // The Shamal's extended wheels reach below the fuselage COL. Use the suspension
  // rays for ground controls too, allowing for separation at a resting ball contact.
  const checkGear=!this.grounded&&!this.gearUp&&!this.helicopter;
  if(!checkGear&&!lightAt)return;
  this.wheelLightDirection.set(0,-1,0).applyQuaternion(rotation);
  for(const {start,lineLength,wheels} of this.suspensionProbes){
   this.wheelLightPosition.set(start.x,start.z,-start.y).applyQuaternion(rotation).add(position);
   const hit=world.castRayAndGetNormal(this.wheelLightRay,lineLength+(checkGear?.05:0),false,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,playerCollider,this.body,aircraftWheelGround);
   if(!hit)continue;
   if(checkGear&&hit.normal.y>.5)this.grounded=true;
   if(!lightAt||hit.timeOfImpact>=lineLength)continue;
   for(const wheel of wheels){
    const light=lightAt(hit,wheel);
    if(light!==undefined)this.collisionLighting[wheel]=light;
   }
  }
 }
 beforeStep(dt:number,input:{throttle:number;pitch:number;roll:number;rudder:number;brake:boolean},wheelLight?:AircraftWheelLight,gameFrameDue?:boolean){
  // The two pedestrian queries precede the input update. Retain their
  // previous pose independently of the vehicle solver and prop callbacks.
  if(this.modelId===592)this.lastPedestrianAngle=this.movingComponent.angle;
  this.stepAircraft(dt,input,wheelLight,gameFrameDue);
  if(this.modelId!==592)return;
  // The shared impact frame skips held and attached bodies. Standalone
  // callers have no frame. Capture both speeds after flight and buoyancy.
  this.rampMotion=this.movingComponent.angle!==this.lastRampAngle&&(!this.aircraftImpacts||!this.body.isDynamic())
   ?{move:vehicleLinearVelocity(this.body),turn:vehicleAngularVelocity(this.body)}:undefined;
 }
 private stepAircraft(dt:number,input:{throttle:number;pitch:number;roll:number;rudder:number;brake:boolean},wheelLight?:AircraftWheelLight,gameFrameDue?:boolean){
  // Timed orders use the game clock even while a plane is frozen or
  // under player control. Steering checks expiry when it next runs.
  const previousClock=this.helicopter?0:this.advancePlaneClock(dt);
  let vehicleHit=false;
  if(this.rotorDamageRecord&&gameFrameDue!==false){
   vehicleHit=this.rotorDamageRecord.other.isValid()&&isVehicleCollisionPart(this.rotorDamageRecord.other);
   // 0x6a7868–0x6a7934 samples the strongest contact and the existing
   // fire state before VehicleDamage can start a new fire this frame.
   this.impactCrashPending=this.burning&&(this.occupied&&this.fireCounter===2||this.crashMission)
    &&(this.inWater||this.body.linvel().y>=0&&(this.grounded||this.rotorDamageRecord.normal.y>0));
   this.consumeAircraftDamage();
  }
  if(this.pedestrianImpact){
   if(this.pedestrianImpact.intensity>(this.rotorDamageRecord?.intensity??0))this.rotorDamageRecord=this.pedestrianImpact;
   this.pedestrianImpact=undefined;
  }
  this.clumpAlpha.step(dt,this.ambientFading);
  this.ambientSearchlight=undefined;
  if(this.modelId===592)this.controlMovingComponent(-1,dt*50);
  // An AI pilot's aircraft flies on however far off it is (SteerAICarWithPhysics has no range).
  const player=this.helicopter?this.controlled:this.playerFlightControl;
  const canPilot=(this.helicopter?!this.controlled:this.scriptStatus===3)&&(this.health>0||this.crashing);
  // A distant airborne mission plane can lose propulsion without freezing.
  const piloted=this.helicopter?!!this.heliPilot?.mission&&canPilot:
   !!this.planePilot?.mission&&(canPilot||this.startedInAir);
  const recorded=usesRecordingMotion(this.body,this.recordingSlot)||carriedByRecording(this.body);
  const awaitingGround=this.settleSpawnGround?.()===false;
  const focus=this.sim.worldFocus,at=this.body.translation(),hasPlayer=this.playersVehicle;
  const frozen=syncFrozenVehicle(this.body,this.frozen),nearby=hasPlayer||this.controlled||Math.hypot(focus.x-at.x,focus.y-at.y,focus.z-at.z)<250;
  const held=this.sim.holdVehicleForScene?.(at,hasPlayer,this);
  const enabled=recorded||!held&&!awaitingGround&&(nearby||piloted)&&(hasPlayer||this.controlled||!!this.autopilot||this.startedInAir||this.collisionLoaded(dt))&&this.remoteGroundLoaded();
  this.body.setEnabled(recorded?this.sim.vehicleInArea?.(this)!==false:enabled);
  if(!enabled||frozen||recorded||!this.body.isDynamic())this.rest=undefined;
  setVehicleRenderRange(this,nearby||recorded||this.ambientFlight);if(!enabled)return;
  this.previous={...this.body.translation()};this.previousRotation={...this.body.rotation()};this.stepDt=dt;
  const attached=this.body.bodyType()===RAPIER.RigidBodyType.KinematicPositionBased;
  // The player's exit and parachute need the aircraft's height during recordings and scripted holds too.
  // A script can freeze a newly spawned aircraft before its first
  // measurement. The crash test must not inherit grounded=true in midair.
  if(hasPlayer||frozen||!attached&&!recorded){
   const hit=this.sim.world.castRay(new RAPIER.Ray(this.previous,{x:0,y:-1,z:0}),3000,true,aircraftSurfaceFlags,undefined,this.sim.playerCollider,this.body,aircraftSurface);
   this.hasSurfaceBelow=!!hit;
   this.altitude=hit?hit.timeOfImpact:Math.max(0,this.previous.y);
   const clearance=Math.max(1.5,-this.collisionBounds.min[2]+.8);
   this.grounded=!!hit&&hit.timeOfImpact<clearance;
  }
  // ATTACH_CAR_TO_CAR holds the pose but preserves player and remote status
  // (0x4aa9e8). Both still reach ProcessFlyingCarStuff at 0x6a8c8c.
  if(frozen||attached&&this.helicopter&&this.controlled){
   if(this.helicopter)this.stepRotor(dt,canPilot&&!!this.autopilot,recorded,gameFrameDue);
   this.advancePropeller(dt);
   return;
  }
  // Attached to another vehicle (ATTACH_CAR_TO_CAR): a kinematic body the host sets on it after the step.
  if(attached)return;
  // A playback without car AI moves the body itself (a kinematic body on the recording's speeds); a helicopter's rotor
  // runs at speed meanwhile, as one made already flying.
  if(recorded){if(this.helicopter)this.stepRotor(dt,false,true,gameFrameDue);this.advancePropeller(dt);return;}
  this.sampleWheelContacts(wheelLight);
  if(this.grounded)this.startedInAir=false;
  if(!this.helicopter&&this.atRest(dt,gameFrameDue,vehicleHit)){
   this.airspeed=0;this.impactVelocity.set(0,0,0);
   this.advancePropeller(dt);
   return;
  }
  // CPlane::ProcessControlInputs (6cd028–98) holds both brakes and
  // caps the full velocity before gravity. A neutral pad has no cap.
  if(!this.helicopter&&player&&this.controlsDisabled){
   input={throttle:0,pitch:0,roll:0,rudder:0,brake:true};
   const v=this.body.linvel(),k=controlsOffSpeedScale(Math.hypot(v.x,v.y,v.z));
   if(k<1)this.body.setLinvel({x:v.x*k,y:v.y*k,z:v.z*k},true);
  }
  if(this.helicopter)this.steerAIHeli(dt);else this.steerAIPlane(dt,previousClock);
  const s=this.planeInput;
  const auto=!canPilot?undefined:this.wheelSteer===undefined?this.autopilot:
   {pitch:s.pitch,roll:s.roll,rudder:s.rudder,throttle:s.accel,brake:true};
  if(auto)this.throttle=Math.max(0,Math.min(1,auto.throttle));
  else if(player&&this.health>0&&!(this.drowning&&this.water.buoyancy<this.handling.values.mass/125))this.throttle=Math.max(0,Math.min(1,this.throttle+input.throttle*dt*.4));else this.throttle=0;
  if(this.helicopter)this.stepRotor(dt,!!auto,false,gameFrameDue);
  this.inputs={throttle:this.throttle,pitch:player?input.pitch:auto?.pitch??0,roll:player?input.roll:auto?.roll??0,rudder:player?input.rudder:auto?.rudder??0,brake:auto?auto.brake:!player||input.brake};
  if(this.helicopter)this.flyHeli(dt,input,auto);else this.flyPlane(dt,input,auto);
  const forwardSpeed=-new Vector3().copy(this.body.linvel()).applyQuaternion(new Quaternion().copy(this.body.rotation()).invert()).z;
  for(const wheel of this.rollingWheels){wheel.previous=wheel.roll.angle;wheel.roll=stepPlaneWheelRoll(wheel.roll,forwardSpeed,wheel.radius,this.grounded&&!this.gearUp,dt);}
  this.impactVelocity.copy(this.body.linvel());
  this.advancePropeller(dt);
  this.floatOnWater(dt);
  // The contact record spans both physics ticks of a 30 Hz game frame.
  if(this.rotorDamageRecord)this.rotorImpactMotion={move:this.body.linvel(),turn:this.body.angvel()};
 }
 static hasDriverPed?:(plane:WorldPlane)=>boolean;
 private rest?:PlaneRestState;
 /** CAutomobile::SkipPhysics on a settled, abandoned airframe. Without
  * this, gravity generates a new belly impact every tick on a parked
  * plane with retracted gear. An external shove wakes the Rapier body. */
 private atRest(dt:number,gameFrameDue:boolean|undefined,vehicleHit:boolean){
  const body=this.body;
  if(this.controlled||this.playersVehicle||this.scriptStatus===3||this.engineRunning||this.propSpeed>0||this.inWater||this.recordingSlot>=0||
     !this.grounded||WorldPlane.hasDriverPed?.(this)||!this.touchingFixed(true)){
   this.rest=undefined;
   if(body.isSleeping())body.wakeUp();
   return false;
  }
  if(this.rest?.skip){
   if(body.isSleeping())return true;
   this.rest=undefined;
  }
  if(gameFrameDue===false)return false;
  this.rest=stepPlaneRest(this.rest,{position:body.translation(),linear:body.linvel(),angular:body.angvel(),
   timeStep:gameFrameDue===undefined?dt*50:50/30,vehicleHit});
  if(!this.rest.skip)return false;
  body.sleep();
  return true;
 }
 private rotorFrameRemainder?:number;
 /** CHeli::ProcessFlyingCarStuff updates rotor speed independently of the physical motion flags. */
 private stepRotor(dt:number,auto:boolean,recorded:boolean,gameFrameDue?:boolean){
  // Standalone aircraft can run outside FixedClock. Accumulate complete game
  // frames only in that case, so a pair of physics ticks gives one spin-up.
  const elapsed=gameFrameDue===undefined?(this.rotorFrameRemainder??0)+dt*30:Number(gameFrameDue);
  const frames=Math.floor(elapsed);
  this.rotorFrameRemainder=elapsed-frames;
  const running=(this.health>0||this.crashing)&&(auto||this.controlled)&&!this.drowning;
  // GenerateHeli starts at .165. ProcessFlyingCarStuff (0x6c8b18–98)
  // includes STATUS_PHYSICS in the same rotor ramp as the player's aircraft.
  this.rotorSpeed=recorded||auto&&!this.policeHeli?HELI_ROTOR_FULL:stepHeliRotor(this.rotorSpeed,running,this.rcHeli,frames,dt*50);
 }
 private advancePropeller(dt:number){
  const f=Math.fround,turn=f(2*Math.PI);
  if(this.helicopter){
   // CHeli::PreRender (0x6c9204–0x6c92fc, 0x6c9568). Both phases
   // decrease for forward spin. Only the main rotor wraps below -2π.
   const id=this.modelId,step=f(dt*50),speed=f(this.rotorSpeed);
   const fast=id===447||id===469||id===487||id===488||id===497;
   this.propAngle=f(this.propAngle-(fast?f(speed*f(1.66)):speed)*step);
   this.tailRotorAngle=f(this.tailRotorAngle-f(speed*(id===417?2:f(2.3)))*step);
   while(this.propAngle< -turn)this.propAngle=f(this.propAngle+turn);
   while(this.tailRotorAngle>turn)this.tailRotorAngle=f(this.tailRotorAngle-turn);
   return;
  }
  // CPlane::PreRender advances the phase using m_fPropSpeed even when the flight force is disabled.
  this.propAngle=f(this.propAngle+f(this.propSpeed*f(dt*50)));
  if(this.propAngle>turn)this.propAngle=f(this.propAngle-turn);
 }
 /** CPlane's flight for a fixed-wing aircraft (nativeFlyingControl.ts): ProcessControlInputs' smoothing, ProcessFlyingCarStuff
  * (the damage biases under 250, the throttle cut above the ceiling, the propeller and its gate) and FlyingControl,
  * after CPhysical's gravity and air resistance, in native units on the body's velocities. On its wheels the browser
  * keeps its own grip, brakes and nose-wheel turn (CAutomobile's wheel physics for planes are not ported). */
 private flyPlane(dt:number,input:{throttle:number;pitch:number;roll:number;rudder:number;brake:boolean},auto:WorldPlane['autopilot']){
  const ts=dt*50,h=this.handling.values,f=this.assets.flyingHandling!.values,v=this.body.linvel();
  const body=this.flyingBody(),{right,forward,up,position}=body;
  const status=this.scriptStatus,player=this.playerFlightControl;
  const flying=(this.health>0||this.crashing)&&(status===0||status===3||status===8)&&!(this.drowning&&this.water.buoyancy<h.mass/125);
  const powered=flying&&this.engineOn;
  // ProcessControlInputs: the player's pitch, roll and rudder follow the stick 0.069 of the way a step; the throttle is
  // (gas − brake) / 255 at once. The AI writes its own.
  const s=this.planeInput;
  if(player){s.pitch=smoothPlaneInput(s.pitch,input.pitch,ts);s.roll=smoothPlaneInput(s.roll,input.roll,ts);s.rudder=smoothPlaneInput(s.rudder,input.rudder,ts);s.accel=input.throttle;}
  else if(auto){s.pitch=auto.pitch;s.roll=auto.roll;s.rudder=auto.rudder;s.accel=auto.throttle;}
  // Abandonment stops flight but preserves the last dedicated axes for
  // a subsequent wheel-only action. It must not steer a coasting plane.
  let {pitch,roll,rudder,accel}=s;
  if(!player&&!auto)pitch=roll=rudder=accel=0;
  if(player)this.stepGear(ts,input.throttle>0);
  const model=this.modelId===464?FLIGHT_MODEL.baron:FLIGHT_MODEL.plane;
  if(player){
   // ProcessFlyingCarStuff under 250 health: the controls pull the burning plane over.
   if(this.health<250){const bank=Math.atan2(right[2],up[2]<0?-Math.hypot(right[0],right[1]):Math.hypot(right[0],right[1]));if(Math.abs(bank)<3*Math.PI/4)roll+=.75;rudder+=.5;if(Math.abs(bank)>Math.PI/2)pitch+=.5;}
   // Above the ceiling the throttle is cut by a twenty-fifth a unit.
   const above=nativeHeightAboveCeiling(position[2],model);if(above>0)accel=Math.max(accel-above/25,-1);
  }
  // 6cdb98–6cdc04 clears the engine only after the propeller winds down.
  if(flying)this.propSpeed=stepPropSpeed(this.propSpeed,accel,ts);
  else if(this.propSpeed>.001*ts)this.propSpeed-=(this.propSpeed>.18?.003:.001)*ts;
  else{this.propSpeed=0;this.engineRunning=false;}
  this.throttle=powered?Math.max(0,accel):0;
  applyGravityAndAirResistance(body,h.dragMultiplier/2000*(this.gearUp?f.gearUpResistance:1),ts,this.applyGravity);
  // The Hydra's nozzle (CPlane::ProcessControlInputs, the keyboard's way): 25 a step toward where it was last sent.
  const hydra=this.modelId===520;
  if(hydra&&player&&status===0&&!this.controlsDisabled)this.nozzle=Math.max(0,Math.min(HYDRA_NOZZLE_MAX,this.nozzle+HYDRA_NOZZLE_RATE*(this.vtol?1:-1)*ts));
  const moving=body.moveSpeed[0]**2+body.moveSpeed[1]**2+body.moveSpeed[2]**2>.05;
  this.stall=false;
  // The powered RC Baron goes directly to flight model 1 (6cdae4–6cdb08),
  // even before its propeller reaches the ordinary plane threshold.
  if(powered&&(model===FLIGHT_MODEL.baron||this.propSpeed>.05||moving)){
   const axis=hydra?hydraThrustAxis(body,this.nozzle):undefined;
   // Over 3000 the player's Hydra hovers: FlyingControl's heli model on the Hunter's flying handling, the roll
   // reversed and a quarter of the throttle, while climbing or off its wheels.
   if(hydra&&player&&status===0&&this.nozzle>=HYDRA_VTOL_NOZZLE&&this.assets.vtolFlyingHandling){
    const hunter=this.assets.vtolFlyingHandling.values;
    if(accel>0||!this.grounded&&!this.inWater)heliFlyingControl(body,hunter,{yaw:rudder,pitch,roll:-roll,accel:accel*.25},HELI_FLIGHT_MODEL.heli,ts,{liftAxis:axis,minimumTilt:this.heliMinimumTilt,wind:this.flightWind(hunter.windMultiplier)});
   }else{const r=planeFlyingControl(body,f,{rudder,pitch,roll,accel},model,ts,{vortex:this.modelId===539,thrustAxis:axis,wind:this.flightWind(f.windMultiplier)});this.stall=r.stallMs>0;}
  }
  if(this.grounded){
   // The browser's wheels: side grip, the brakes and the nose wheel's turn (rad/s at the browser's metres).
   const side=body.moveSpeed[0]*right[0]+body.moveSpeed[1]*right[1]+body.moveSpeed[2]*right[2],speed=Math.hypot(v.x,v.z);
   body.moveSpeed=body.moveSpeed.map((c,i)=>c-right[i]*side*Math.min(1,5*dt)) as NV;
   const braking=this.wheelSteer!==undefined?this.wheelSteer===0||!(h.handlingFlags&0x40):player?input.brake:auto?.brake;
   if(braking||!flying){const fwd=body.moveSpeed[0]*forward[0]+body.moveSpeed[1]*forward[1],cut=Math.min(Math.abs(fwd),Math.min(speed*3,14)*ts/2500)*Math.sign(fwd);body.moveSpeed=body.moveSpeed.map((c,i)=>c-forward[i]*cut) as NV;}
   const yaw=(this.wheelSteer??-rudder)*.5*Math.min(1,speed/5)/50,spin=body.turnSpeed[0]*up[0]+body.turnSpeed[1]*up[1]+body.turnSpeed[2]*up[2];
   body.turnSpeed=body.turnSpeed.map((c,i)=>c+up[i]*(yaw-spin)) as NV;
  }
  this.writeFlyingBody(body);
 }
 /** The body as FlyingControl reads it: native axes, move and turn speeds a 50 Hz step. */
 private flyingBody():FlyingBody{
  const h=this.handling.values,q=new Quaternion().copy(this.body.rotation()),p=this.body.translation();
  const native=(v:{x:number;y:number;z:number}):NV=>[v.x,-v.z,v.y],axis=(x:number,y:number,z:number)=>native(new Vector3(x,y,z).applyQuaternion(q));
  const right=axis(1,0,0),forward=axis(0,0,-1),up=axis(0,1,0);
  return {moveSpeed:native(this.body.linvel()).map(c=>c/50) as NV,turnSpeed:native(this.body.angvel()).map(c=>c/50) as NV,position:[p.x,-p.z,p.y],right,forward,up,
   comWorld:[0,1,2].map(i=>right[i]*h.centerOfMassX+forward[i]*h.centerOfMassY+up[i]*h.centerOfMassZ) as NV,
   tailY:this.assets.collision!.bounds.min[1],allWheelsInAir:!this.grounded,gearStatus:this.gearStatus};
 }
 private writeFlyingBody(body:FlyingBody){
  this.airspeed=Math.hypot(...body.moveSpeed)*50;
  const [mx,my,mz]=body.moveSpeed,[tx,ty,tz]=body.turnSpeed;
  this.body.setLinvel({x:mx*50,y:mz*50,z:-my*50},true);this.body.setAngvel({x:tx*50,y:tz*50,z:-ty*50},true);
 }
 /** The RC Raider and RC Goblin (bIsRCVehicle): FlyingControl's RC model, the 500 m ceiling band, a quicker rotor. */
 get rcHeli(){return this.modelId===465||this.modelId===501;}
 /** CHeli's flight (nativeFlyingControl.ts): ProcessControlInputs (the collective from gas and brake at once, the roll
  * the stick's opposite, yaw from its own keys; the hover button holds yaw and brakes the drift; a heli under 250
  * health sinks and turns), and ProcessFlyingCarStuff, which calls FlyingControl only with the rotor over 0.15 and
  * the heli climbing, off its wheels (a sea heli afloat counts as on them) or moving, after CPhysical's gravity and
  * air resistance. */
 private flyHeli(dt:number,input:{throttle:number;pitch:number;roll:number;rudder:number;brake:boolean},auto:WorldPlane['autopilot']){
  const ts=dt*50,h=this.handling.values,f=this.assets.flyingHandling!.values,body=this.flyingBody();
  let yaw=0,pitch=0,roll=0,accel=0;
  if(this.controlled&&this.health>0){
   accel=input.throttle;pitch=input.pitch;roll=-input.roll;yaw=input.rudder;
   if(input.brake&&body.up[2]>0)({yaw,pitch,roll}=heliHoverInputs(body,f));
   if(this.health<250){accel=-.05;yaw+=.5;}
  }else if(auto){accel=auto.throttle;pitch=auto.pitch;roll=-auto.roll;yaw=auto.rudder;}
  this.throttle=Math.max(0,accel);
  applyGravityAndAirResistance(body,h.dragMultiplier/2000,ts,this.applyGravity);
  const m=body.moveSpeed,floating=this.inWater&&(this.modelId===447||this.modelId===417);
  const abandoned=this.responsePilotDisplaced&&!this.controlled&&!auto;
  if(!abandoned&&this.rotorSpeed>HELI_ROTOR_FLY&&(this.rcHeli||accel>0||!this.grounded&&!floating||Math.abs(m[0])>.02||Math.abs(m[1])>.02||Math.abs(m[2])>.02))
   heliFlyingControl(body,f,{yaw,pitch,roll,accel},this.rcHeli?HELI_FLIGHT_MODEL.rc:HELI_FLIGHT_MODEL.heli,ts,{minimumTilt:this.heliMinimumTilt,wind:this.flightWind(f.windMultiplier)});
  this.stall=false;
  this.writeFlyingBody(body);
 }
 /** CPlane's m_fSteeringUpDown, m_fSteeringLeftRight, m_fLeftRightSkid and m_fAccelerationBreakStatus. */
 private planeInput={pitch:0,roll:0,rudder:0,accel:0};
 /** CPlane::m_fPropSpeed. */
 propSpeed=0;
 saveWater(){return saveVehicleWater(this.water,this.handling.buoyancy,this.heavy);}
 restoreWater(saved:SavedVehicleWater){
  this.inWater=restoreVehicleWater(this.water,saved,this.handling.buoyancy,this.handling.values.mass,this.heavy);
 }
 /** CAutomobile::ProcessBuoyancy for aircraft over WATER.DAT surfaces, at native gravity (0.008 a 50 Hz step, which the
  * flight step applies), so the buoyancy force is the native one. */
 private floatOnWater(dt:number){
  // cBuoyancy asks GetWaterLevel at the body's own height with its bTouchingWater (iOS 0x10045f9f0), so
  // limited-depth water far over it, or water far under it, is none.
  const hook=this.waterLevel;if(!hook){this.inWater=this.drowning=false;return;}
  const waterHeight=this.body.translation().y,level=(x:number,y:number)=>hook(x,y,waterHeight,this.water.touching);
  const p=this.body.translation(),q=new Quaternion().copy(this.body.rotation()),v=this.body.linvel(),w=this.body.angvel(),h=this.handling.values;
  const native=(x:number,y:number,z:number):NativeVec=>[x,-z,y],axis=(x:number,y:number,z:number)=>{const a=new Vector3(x,y,z).applyQuaternion(q);return native(a.x,a.y,a.z);};
  const b=this.collisionBounds;
  const state:NativeBuoyancyBody={position:native(p.x,p.y,p.z),right:axis(1,0,0),forward:axis(0,0,-1),up:axis(0,1,0),boundsMin:[...b.min] as NativeVec,boundsMax:[...b.max] as NativeVec,modelId:this.modelId,heli:this.helicopter,plane:!this.helicopter,touchingWater:this.water.touching,mass:h.mass,turnMass:h.turnMass,centerOfMass:[h.centerOfMassX,h.centerOfMassY,h.centerOfMassZ],heavy:this.heavy,buoyancyConstant:this.water.buoyancy,moveSpeed:native(v.x/50,v.y/50,v.z/50),turnSpeed:native(w.x/50,w.y/50,w.z/50)};
  const rotor:Parameters<typeof applyNativeBuoyancy>[3]={rotorSpeed:this.helicopter?this.rotorSpeed:0,initialBuoyancy:this.handling.buoyancy},moveSpeed=[...state.moveSpeed] as NativeVec;
  const result=applyNativeBuoyancy(state,level,dt*50,rotor,1);
  // SimpleCalcBuoyancy throws spray from partly submerged edges once per native 30 fps frame, using the speed before the buoyancy response.
  this.splashClock+=dt;
  if(rotor.sample&&this.splashClock>=1/30){
   this.splashClock%=1/30;
   for(const edge of nativeBuoyancySplashEdges(rotor.sample)){const particles=nativeSplashParticles({...state,moveSpeed},edge.from,edge.to);if(particles){this.splashes.push(...particles);this.splashReport=moveSpeed;}}
  }
  this.water.touching=state.touchingWater;this.water.buoyancy=state.buoyancyConstant;this.inWater=result.inWater;this.drowning=result.drowning;
  if(!result.inWater)return;
  if(result.drowning&&this.playersVehicle&&this.sim.player.health>0)this.sim.handlePlayerBreath(dt);
  const [mx,my,mz]=state.moveSpeed,[tx,ty,tz]=state.turnSpeed;
  this.body.setLinvel({x:mx*50,y:mz*50,z:-my*50},true);this.body.setAngvel({x:tx*50,y:tz*50,z:-ty*50},true);
  if(this.helicopter)this.rotorSpeed=rotor.rotorSpeed;
  if(result.engineOff)this.engineRunning=false;
  if(result.rotorKilled||result.engineOff)this.throttle=0;
  // CAutomobile::ProcessBuoyancy's BlowUpCar for a plane diving into the water: the explosion follows.
  if(result.blowUp&&this.destroyed())this.pendingExplosion=true;
 }
 private stepDt=1/60;
 /** CAutomobile::ProcessCarOnFireAndExplode (Android 0x6a4174–4208, 0x6a4548–45a0).
  * Counter 2 advances at one fifth speed except on RC vehicles. Past 5000 ms it calls
  * BlowUpCar. A burning aircraft nobody flies that is not an RC toy
  * has a 1.2% chance a frame of an EXPLOSION_ROCKET where it is. Out of the fire, the timer is cleared. */
 private burn(dt:number){
  if(!this.burning){this.burnTimer=0;if(this.health>=250)this.fireByPlayer=false;return false;}
  if(!this.fireCounter)this.fireCounter=this.inAir?2:1;
  const rc=this.modelId===464||this.modelId===465||this.modelId===501;
  this.burnTimer=Math.fround(this.burnTimer+Math.trunc(dt*1000)*(this.fireCounter===2&&!rc?Math.fround(.2):1));
  if(this.burnTimer>5000)return this.damage(this.health,undefined,this.fireByPlayer);
  if(!this.occupied&&!rc&&this.random()<1-Math.pow(1-.012,dt*30))this.onBurnExplosion?.({...this.body.translation()},this.fireByPlayer);
  return false;
 }
 /** CAutomobile::IsInAir: not in the water, no wheel on the ground and moving. */
 get inAir(){if(this.inWater)return false;const v=this.body.linvel();return !this.grounded&&(v.x!==0||v.y!==0||v.z!==0);}
 /** Touching fixed world geometry this step: a contact pair with a contact point. A pair alone is only the bounding
  * boxes meeting, which a terrain block's does for anything flying low over it. */
 private touchingFixed(support=false){
  let contact=false;
  for(let i=0;i<this.body.numColliders()&&!contact;i++){const collider=this.body.collider(i);this.sim.world.contactPairsWith(collider,other=>{
   if(contact||!other||other.parent()&&!other.parent()!.isFixed())return;
   if(other.isSensor())return;
   this.sim.world.contactPair(collider,other,(manifold,flipped)=>{
    if(manifold.numContacts()&&(!support||(flipped?1:-1)*manifold.normal().y>0))contact=true;
   });
  });}
  return contact;
 }
 // Like a loader, the Andromada can receive an 08A4 command immediately
 // before the next automatic pad sample. Compare actual physics poses.
 pedestrianContactFrame(){
  if(this.modelId!==592||this.movingComponent.angle===this.lastPedestrianAngle)return;
  return this.movingContactFrame(this.sim.world.timestep,this.lastPedestrianAngle);
 }
 movingContactFrame(seconds:number,previous=this.lastRampAngle){
  const body=this.body;
  if(this.modelId!==592||!this.movingBounds||!body.isEnabled()||this.wrecked||!(this.controlled||this.missionCar))return;
  const speed=movingComponentSpeed(592,this.movingComponent.angle,previous,seconds);
  const pivot=speed?movingComponentPivot(this.assets.model,'misc_b'):undefined;
  if(pivot)return {sources:this.physical.sources,velocityAt:componentVelocityAt(592,speed,pivot,body.translation(),body.rotation())};
 }
 private resolveRampContacts(){
  const body=this.body;
  const component=this.aircraftImpacts?.moving.parts.get(body)??this.movingContactFrame(this.stepDt);
  this.lastRampAngle=this.movingComponent.angle;
  if(!component||!this.propFor)return;
  const motion=this.aircraftImpacts?.motion(body)??this.rampMotion;
  if(!motion)return;
  const {mass,turnMass}=this.handling.values;
  resolveVehicleProps({world:this.sim.world,body,playerColliderHandle:this.sim.playerCollider.handle,
   pre:motion.move,preTurn:motion.turn,mass,turnMass,occupied:this.occupied,wrecked:this.wrecked,propFor:this.propFor,
   componentOnly:true,component});
 }
 afterStep(){let destroyed=this.pendingExplosion;this.pendingExplosion=false;
  if(this.modelId===592)this.resolveRampContacts();
  if(stepBombTimer(this,this.stepDt*50))destroyed=this.destroyed(this.bombDetonatedByPlayer);
  if(!this.occupied)this.exitPending=false;
  else if(this.exitPending&&this.leaveMode()==='wait')this.slowForExit(this.stepDt);
  if(this.rotorDamageRecord){
   if(this.rotorImpactMotion)this.rotorDamageRecord=strongestAircraftFrameImpact(this.sim.world,this.body,this.rotorImpactMotion,
    this.handling.values,this.drowning,this.physical.sources,this.rotorDamageRecord);
  }else if(!destroyed&&!this.chassisCollected&&this.health>0&&this.body.isDynamic()){
   // Standalone callers without the shared physics frame.
   const change=new Vector3().copy(this.body.linvel()).sub(this.impactVelocity).length();
   if(change>12&&!refusesCollisionDamage(this)&&this.touchingFixed())destroyed=this.damage((change-10)*45);
  }
  this.rotorImpactMotion=undefined;this.chassisCollected=false;
  // CAutomobile::ProcessControl's crash-and-burn: an aircraft in mission 57 or 58, or the
  // player's plane or helicopter burning whose fire started in the air (m_fireParticleCounter 2), blows up at once,
  // burning (under 250 health), when it strikes something rising or is down, unless it is still sinking.
  // ProcessCarOnFireAndExplode reads the fire creator on impact, on
  // timeout and for its random rockets (0x6a4110, 0x6a420c, 0x6a4514).
  if(!destroyed&&this.impactCrashPending&&this.burning)destroyed=this.damage(this.health,undefined,this.fireByPlayer);
  this.impactCrashPending=false;
  if(!destroyed)destroyed=this.burn(this.stepDt);
  if(!destroyed&&!this.rotorDamageRecord&&this.burning&&(this.occupied&&this.fireCounter===2||this.crashMission)){
   const v=this.body.linvel(),rising=this.touchingFixed()&&v.y-this.impactVelocity.y>0;
   if((rising||this.grounded||this.inWater)&&(v.y>=0||this.inWater))destroyed=this.damage(this.health,undefined,this.fireByPlayer);
  }
  if(this.playersVehicle)this.syncPlayerPose();
  return destroyed;
 }
 /** Boarding aligns CJ immediately. The physics loop alone advances
  * collision damage and fire timers and receives the explosion event. */
 private syncPlayerPose(){
  const p=this.body.translation(),q=this.body.rotation(),player=this.sim.player;
  player.previous={...player.position};player.position={...p};
  player.heading=Math.atan2(-2*(q.x*q.z+q.w*q.y),-(1-2*(q.x*q.x+q.y*q.y)));
  player.speed=this.airspeed;player.grounded=this.grounded;
  const center={x:p.x,y:p.y+.9,z:p.z};
  this.sim.playerBody.setTranslation(center,true);
  this.sim.playerBody.setNextKinematicTranslation(center);
 }
 private readonly componentRotation=new Matrix4();
 update(alpha:number){
  const rotation=this.componentRotation;
  for(const wheel of this.rollingWheels){wheel.object.visible=!this.gearUp;wheel.object.matrix.copy(wheel.base).multiply(rotation.makeRotationX(wheel.previous+(wheel.roll.angle-wheel.previous)*alpha));}
  interpolateVehiclePose(this.root,{body:this.body,previous:this.previous,previousRotation:this.previousRotation},alpha);
  for(const {object,base,kind} of this.moving){
   object.visible=!kind.startsWith('gear_')||!this.gearUp;
   if(kind.startsWith('static_rotor')){
    // The model root converts native XYZ to the scene, so these local
    // rotations use the original SetRotateX and SetRotateZ axes.
    if(kind.endsWith('2'))rotation.makeRotationX(this.tailRotorAngle);else rotation.makeRotationZ(this.propAngle);
   }else if(kind.startsWith('static_prop')){
    const pivot=base.elements;
    object.matrix.makeRotationY((kind.endsWith('2')?-2:2)*this.propAngle).setPosition(pivot[12],pivot[13],pivot[14]);
    object.matrixWorldNeedsUpdate=true;
    continue;
   }else if(kind==='rudder')rotation.makeRotationZ(this.inputs.rudder*.3);
   else if(kind.startsWith('aileron'))rotation.makeRotationX(this.inputs.roll*.3*(kind.endsWith('_l')?1:-1));
   else rotation.makeRotationX(kind.startsWith('elevator')?this.inputs.pitch*.3:0);
   object.matrix.copy(base).multiply(rotation);
  }
 }
 setLighting(rgb:readonly number[]|undefined,multiplier:number,night:number,lights?:NativePointLights,worldAmbient?:readonly number[]){
  const contact=worldAmbient?nativeContactLightMultiplier(worldAmbient,this.contactBrightness(night)):1;
  const darkening=setNativePhysicalLighting(this.ambient,rgb,multiplier*contact,contact,this.root,lights);
  // A blown-up vehicle's atomics lose their reflection passes.
  this.reflection.state.enabled.value=!this.wrecked;
  this.reflection.update(contact*darkening,this.root.position,this.root.quaternion);
  this.visual.setNight(night);
 }
 snapshot(){return {inWater:this.inWater,drowning:this.drowning,health:this.health,rotorSpeed:this.rotorSpeed,vtol:this.modelId===520?this.vtol:null,helicopter:this.helicopter,modelId:this.modelId,name:this.name,occupied:this.occupied,gearUp:this.gearUp,throttle:this.throttle,grounded:this.grounded,stall:this.stall,airspeed:this.airspeed,altitude:this.altitude,position:{...this.body.translation()},rotation:{...this.body.rotation()},velocity:{...this.body.linvel()}};}
 /** What the script's vehicle host reads of any vehicle: the body under `car`, the heading as WorldCar's (the
  * body's yaw turned half round), and whether it has gone. `car.root` is what the occupant renderer seats riders on. */
 private paint?:ReturnType<typeof bindNativeCarPaint>;
 readonly car:{body:RAPIER.RigidBody;root:Group;setColors:(colors:NativeCarColors)=>void};disposed=false;
 /** A script's vehicle (CVehicle's MISSION_VEHICLE creation): the population never removes it; the script lets it go. */
 missionCar=false;
 /** CWeather::WindDir (native axes), which FlyingControl blows aircraft with. */
 static windDir?:()=>{x:number;y:number;z:number};
 /** FlyingControl's −CWeather::WindDir × fWindMult, none for a mission vehicle. */
 private flightWind(windMult:number):NV{const w=this.missionCar?undefined:WorldPlane.windDir?.();return w?[-w.x*windMult,-w.y*windMult,-w.z*windMult]:[0,0,0];}
 /** CVehicle::bConsideredByPlayer, which SET_VEHICLE_IS_CONSIDERED_BY_PLAYER clears: the player's enter search passes it over. */
 consideredByPlayer=true;
 heading(){const q=this.body.rotation();return Math.atan2(-2*(q.x*q.z+q.w*q.y),-(1-2*(q.x*q.x+q.y*q.y)));}
 dispose(){this.disposed=true;this.root.removeFromParent();this.visual.dispose();this.physical.dispose();}
}
