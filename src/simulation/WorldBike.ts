import {slowForExit} from './nativeVehicleExitSpeed';
import {stepCheatFlight} from './nativeCheatFlight';
import {nativeForceVelocityDelta} from './nativeSpring';
import {BIKE_KNOCK_OFF,type BikeKnockOffMode} from '../engine/bikeKnockOffMode';
import {nativeSeatPosition} from '../vehicle/nativeSeatPosition';
import {CarExitSpace} from './nativeCarExit';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import {burstTyreImpulse} from './burstTyreImpulse';
import {DrivableVehicle} from './VehiclePool';
import {setVehicleRenderRange} from './vehicleVisibility';
import {bindBikeBars,type BikeBars} from '../render/bikeHandlebars';
import {BMX_MODELS} from '../vehicle/nativeVehicleAppearance';
import {applyScriptVehicleForce,type ScriptVehicleForceBasis} from './nativeScriptVehicleForce';
import {NativeClumpAlpha} from './nativeClumpAlpha';
import {bindClumpAlpha} from '../render/nativeClumpAlpha';
import {CHEATS} from './nativeCheats';
import {ENGINE_DAMAGE,collisionEngineDamage,collisionDamageShare,collisionHealthLoss} from './nativeCarDamage';
import {bindNativeCarDirt} from '../render/nativeCarDirt';
import {NativeCarReflection} from '../assets/nativeCarEnvMap';
import {fixedImpactFrame,strongestFixedImpact,readVehiclePairs,resolveVehicleProps,type VehicleContactImpact,type VehicleProp} from './vehiclePropContacts';
import {randomSeed} from './nativeVehicleLights';
import {vehicleDestroyed} from './vehicleDestroyed';
import {bikeSupportBottom,bikeWheelSupports,bikeWheelSuspensionRays,frameModelPosition} from '../vehicle/nativeBikeWheels';
import {nativeSuspensionCompression,nativeSuspensionLine} from './nativeSuspension';
import {nativeSuspensionRestHeight} from './nativeSuspensionRestPose';
import {stepNativeBikeContactTimer,stepNativeBikeContactTimers,stepNativeBikeSuspension,type BikeSuspensionContact,type BikeSuspensionLines} from './nativeBikeSuspension';
import {motorcycleWheelBasis,motorcycleWheelSpeed,stepMotorcycleTyre,type MotorcycleMotion,type MotorcycleTyreState} from './nativeMotorcycleTires';
import {bicycleHeadingRate,bicycleOverPivot,bicycleRoadDirection,bicycleWheelieYaw,bicycleMassShift,bicycleLeanImpulse,bicycleBalanceImpulse,motorcycleLeanImpulse} from './nativeBicycleBalance';
import {dampMotorcycleTurn} from './nativeMotorcycleTurnDamping';
import {initialNativeVehicleState,resetNativeWheelContacts} from './nativeVehicleState';
import {sampleNativeChassis} from './nativeChassis';
import {NATIVE_CAR_WHEELS,type CarWheel} from './nativeDriveContacts';
import {nativeGroundCompression,burstCompressionRandomUpper} from './nativeGroundCompression';
import {stepNativeSuspendedWheelFrame} from './nativeSuspendedWheelFrame';
import {sampleNativeWheelFallbacks} from './nativeWheelFallback';
import type {NativeSuspensionFrameInput} from './nativeSuspensionFrame';
import type {WheelSurfaceInput} from './nativeWheelParameters';
import {applyNativeWheelDeltas} from './nativeWheelMotion';
import {nativeCoastBrake} from './nativeWheelResponse';
import {nativeSurfaceGrip,nativeWetGripByte,nativeWetMultiplier} from './nativeSurfaceGrip';
import {nativeVehicleSuspension} from './nativeVehicleSuspension';
import {nativeCollisionSurface} from './nativeWheelSurface';
import {DEFAULT_COLLISION_LIGHT} from '../assets/collisionLighting';
import {nativeWheelContactBrightness} from './nativeCarContactLighting';
import {nativeContactLightMultiplier} from './nativeContactLighting';
import type {InstalledCollisionSource} from './nativeScene';
import type {loadWorldRoadMaterials} from '../assets/worldRoadMaterials';
import {surfaceAdhesiveLimit} from '../assets/surfaceAdhesion';
import {NATIVE_WHEELBASE_SURFACE} from '../assets/surfaceIds';
import {placeAutomobileOnRoad} from './nativeAutomobileRoadPlacement';
import {assertNativeVehicleTerrainSupport} from './nativeVehicleTerrainSupport';
import {resolveCarWheelFrames} from '../assets/carWheelFrames';
import {prepareCarModel} from '../assets/prepareCarModel';
import {bindNativeCarPaint,type NativeCarColors} from '../render/nativeCarPaint';
import {bindBikeWheelRoll,bindQuadWheelRoll} from '../render/bikeWheelRoll';
import {bindBikeSteering} from '../render/bikeSteering';
import {bindBicyclePedals} from '../render/bicyclePedals';
import {bmxPedalPoseBlocksPower,bmxPedalVelocityDelta,bmxPlayerPedalPower,stepBmxDriverPedals,stepBmxPlayerPedals} from './nativeBmxPedalControl';
import type {TrafficControls} from './WorldCar';
import {NativeBicycleRider} from './nativeBicycleRider';
import type {BikeDriveByInput} from './nativeBikeDriveBy';
import {NativeBikeRiderController,bikeRiderClipName,bikeRiderTuck} from './nativeBikeRiderController';
import {stepBicycleCrank} from './bicycleCrank';
import {bicycleHopPower,type BicycleHopStats,stepNativeBicycleHop,type BicycleHopState} from './nativeBicycleHop';
import {stepBikeWheelRoll,type BikeWheelRoll} from './bikeWheelRoll';
import {stepWheelAnimation} from './nativeWheelAnimation';
import {bindNativeCarLod} from '../render/nativeCarLod';
import RAPIER from '@dimforge/rapier3d-compat';
import {carriedByRecording,takeDetachedVehicleStep,syncFrozenVehicle,vehicleLinearVelocity,vehicleAngularVelocity,clearVehicleTeleportMotion} from './nativeFrozenVehicle';
import {recordAttachmentImpact,type AttachmentImpact} from './vehicleAttachmentRelease';
import {usesRecordingMotion} from './recordingBody';
import {skidmarkContact} from './skidmarkContact';
import {AdditiveBlending,CanvasTexture,Euler,Group,Quaternion,Sprite,SpriteMaterial,Vector3,type Scene} from 'three';
import type {Simulation} from './Simulation';
import {modelObject} from '../assets/ModelObjects';
import {nativePhysicalAmbientState,setNativePhysicalLighting} from '../assets/nativeMaterial';
import type {NativePointLights} from '../world/nativePointLights';
import {installNativeVehicleBody,isVehicleCollisionPart,vehicleMassProperties} from './nativeVehicleBody';
import type {AircraftImpactFrame} from './AircraftImpactFrame';
import {strongestAircraftVehicleImpact} from './nativeAircraftImpact';
import {composeVehicleRoot,interpolateVehicleTransform} from '../render/vehiclePose';
import {requireAsset} from '../assets/binary';
import {bikeLeanDrop,bikeRiderLean,quadRiderLean,bikeRoadRight,stepBikeLean} from './nativeBikeLean';
import {nativePedals} from './nativePedals';
import {splitThrottle,type VehiclePedals} from '../input/vehiclePedals';
import {stepNativeBikeTransmission,stepNativeTransmission} from './nativeTransmission';
import {controlsOffSpeedScale,dampQuadTurn,rawSteerTowards,steerFraction} from './nativeQuadSteer';
import {bikePedals,bikeSteerFraction,bikeSteeringAngle} from './nativeBikeControls';
import {recordPedestrianHit,type PedestrianHit,type PedestrianRecord} from './vehiclePedContact';
import {PED_MASS} from '../combat/nativeCarPedHit';
import {knockOffForce,knocksOffRider,riderLosesBalance} from './nativeBikeKnockOff';
import {browserLocalDirection} from '../combat/nativeDamageAnim';
import {PED_SOLVER_GROUPS,VEHICLE_COLLISION_GROUPS,configureVehicleCollider} from './solverGroups';
import {bikeCanJumpOut,bikeCanStepOut,bikeTooFastToBoard,bmxMountHandbrake} from './BikeMount';
import {applyNativeBikeBuoyancy,type NativeBuoyancyBody,type NativeVec} from './nativeBuoyancy';
import {NATIVE_GRAVITY_MS2} from './nativeGravity';
import {cullAirResistance,nativeAirResistance,nativeCarAirResistance} from './nativeAirResistance';
import type {PhysicalProofs} from '../combat/nativePhysicalProofs';
import {npcBodyShotBurstsTyre,carDamageHost,finishBikeOrBoatHit,refusesCollisionDamage,playerVehicleDamage,recordVehicleDamage,vehicleRefusesWeaponDamage,applyMeleeVehicleDamage,type MeleeVehicleSource,type VehicleDamager} from './carDamageHost';
import {stepBombTimer} from '../vehicle/nativeCarBomb';
import type {NativeBikeAssets} from '../assets/fixedWorldBike';
/** Rideable bike/quad models by ID with HUD names. */
export const PLAYABLE_BIKES:Readonly<Record<number,string>>={448:'Pizzaboy',461:'PCJ-600',462:'Faggio',463:'Freeway',468:'Sanchez',471:'Quadbike',481:'BMX',509:'Chopper',510:'Mountain Bike',521:'FCR-900',522:'NRG-500',523:'HPV-1000',581:'BF-400',586:'Wayfarer'};
/** Bicycle classes pedal; the rest (and the quad) ride motor-driven. */
const BICYCLES=new Set(['bmx','mtb','choppa']);
/** Kinematic steering for quads, motorcycles and distant traffic. */
const KINEMATIC_WHEELBASE=1.4;
/** Authored coast-down when neither pedaling nor braking. */
// Fallback for ghost roads, quads and motorcycles without a driver.
const COAST_DECEL=3;
/** CBmx::ProcessAI's airborne spin: 0x10058fd38 = 0.002 rad a step per step at full stick, to 0.04 rad a step. */
const BMX_AIR_SPIN_RATE=.002,BMX_AIR_SPIN_CAP=.04;
/** CBike::ProcessControl on the side stand (iOS 0x100451f48 at rest, 0x1004537e4 under physics): the drawn lean eases to
 * 15 degrees left of the body's own roll, keeping 0.97 of the old lean a frame; the stand comes up past a roll of
 * 0.35 (right.z) or a pitch of 0.5 (forward.z) (iOS 0x1004518a0). */
const SIDE_STAND_LEAN=.2617994,SIDE_STAND_KEEP=.97,SIDE_STAND_ROLL=.35,SIDE_STAND_PITCH=.5;
/** The rider gets off onto the stand only with the bike all but stopped: under 0.1 a frame along x and y (iOS
 * 0x1003e0df8), in metres a second. */
const SIDE_STAND_SPEED=5;
const BIKE_PHYSICS_RADIUS=250;
const MAX_KERB_HEIGHT=.35;
// Minimum upward component for a rigid tyre to bear weight. Vertical
// sides are obstacles. Allow 2 mm of separation at a solver contact.
const BANK_SUPPORT_Y=.35,TYRE_CONTACT_MARGIN=.002;
const BICYCLE_AXLES=['front','rear'] as const;
type WorldPoint={x:number;y:number;z:number};
type RiderFall={damage:number;playerDriver:boolean};
type RiderRelease=RiderFall|{kind:'jack';lieMs:number;secondFall:boolean}|{kind:'ignition'};
export type BikeJackFall={heading:number;lieMs:number};
export type MotorcycleEjection={foot:WorldPoint;clip:string;velocity:WorldPoint;jack?:BikeJackFall};
type RoadMaterials=Pick<Awaited<ReturnType<typeof loadWorldRoadMaterials>>,'records'|'rows'>;
type BikeImpact=Pick<VehicleContactImpact,'intensity'|'normal'|'other'>&{pedestrian?:PedestrianRecord['pedestrian']};
type BicycleContact=WorldPoint&{groundSpeed:WorldPoint;driveContact?:boolean};
type BicycleTyres={front?:BicycleContact;rear?:BicycleContact};
type MotorcycleContact=BikeSuspensionContact&{material:number};
const MOTORCYCLE_WHEEL_STATES=['normal','spinning','skidding','fixed'] as const;
/** CBike::ProcessEntityCollision skips suspension lines against pedestrians. */
const bikeGround=(collider:RAPIER.Collider)=>collider.solverGroups()!==PED_SOLVER_GROUPS;
function bikeRoadPhysics(bike:WorldBike,sim:Simulation,nearby:boolean){
 return nearby||bike.parkingManeuver||sim.scriptDriverActive?.(bike)===true;
}
function withinBikePhysicsRange(at:WorldPoint,focus:WorldPoint){
 return (focus.x-at.x)**2+(focus.y-at.y)**2+(focus.z-at.z)**2<BIKE_PHYSICS_RADIUS**2;
}
/** Rideable bikes: arcade drive over prepared handling magnitudes, lean from
 * the tyre impulse, knock-off from the reversed force formula,
 * jumpon/getoff mount timing, bike drive-by
 * lean-fire and engine audio hooks. Pillion passengers share the rear seat. */
export class WorldBike extends DrivableVehicle {
 inRenderRange=true;
 private readonly alphaBinding=bindClumpAlpha(()=>this.visual?.materialBindings??[]);
 private readonly clumpAlpha=new NativeClumpAlpha(this.alphaBinding);
 get alpha(){return this.clumpAlpha.value;}
 setClumpAlpha(value:number){this.clumpAlpha.set(value);}
 /** CPed::GetBikeRidingSkill for the player: STAT_BIKE_SKILL / 1000 (the host reads the stat). */
 static vehicleByBody?:(handle:number)=>{modelId:number}|undefined;
 aircraftImpacts?:AircraftImpactFrame;
 static ridingSkill?:()=>number;
 /** The player's CantBeKnockedOffBike, which the script sets (the host reads it). */
 static playerKnockOffMode?:()=>BikeKnockOffMode;
 static scriptDriver?:(bike:WorldBike)=>{skill:number;mode:BikeKnockOffMode;gangDriveBy:boolean;identity?:object}|undefined;
 /** CCullZones::CamStairsForPlayer and FindZoneWithStairsAttributeForPlayer: the player stands in a stairs zone. */
 static playerOnStairs?:()=>boolean;
 /** Whether a ped of the script's sits on the bike's saddle: such a bike is not abandoned, so it never rests. */
 static hasDriverPed?:(bike:WorldBike,copOnly?:boolean)=>boolean;
 static playerHopStats?:()=>BicycleHopStats|undefined;
 static playerPedalPower?:()=>number;
 /** Presence of the first passenger pointer, including a passenger dead in the seat. */
 static hasPassengerPed?:(bike:WorldBike)=>boolean;
 /** CEventKnockOffBike's response for the player: the host plays the fall clip CalcForcesAndAnims picked and the
  * get-up after it (CTaskComplexFallAndGetUp). */
 static onKnockedOff?:(clip:string,lieMs?:number)=>void;
 /** A protected pillion suppresses the crash event for both riders. */
 static scriptPassengerStaysOn?:(bike:WorldBike)=>boolean;
 static onScriptRiderKnockedOff?:(bike:WorldBike,seat:0|'driver',clip:string,velocity:WorldPoint,cause?:RiderRelease)=>void;
 private nativeBodyCache?:{mass:number;turnMass:number;boundsMin:{x:number;y:number;z:number};boundsMax:{x:number;y:number;z:number};
  sources:ReadonlyMap<number,import('./nativeCollision').NativeCollisionSource>};
 /** Handling mass and turn mass with the collision model's bounds (native units), as WorldCar gives them: the ped
  * strike pass reads all of it, the driving AI the width. */
 get nativeBody(){if(!this.nativeBodyCache){const b=this.assets.collision.bounds,h=this.assets.handling.values;this.nativeBodyCache={mass:h.mass,turnMass:h.turnMass,sources:this.physical.sources,boundsMin:{x:b.min[0],y:b.min[1],z:b.min[2]},boundsMax:{x:b.max[0],y:b.max[1],z:b.max[2]}};}return this.nativeBodyCache;}
 get modelFlags(){return this.assets.handling.values.modelFlags??0;}
 /** Distance from the bike's origin to the farthest corner of its collision bounds, for cheap range culls. */
 get boundRadius(){const b=this.assets.collision.bounds;return Math.hypot(Math.max(-b.min[0],b.max[0]),Math.max(-b.min[1],b.max[1]),Math.max(-b.min[2],b.max[2]));}
 /** CVehicle::IsBike tests the base vehicle type. CBmx only changes the
  * subtype inherited from CBike. CQuadBike inherits CAutomobile instead. */
 get isBike(){return !this.quad;}
 /** Motor-driven controls, including the quad. */
 get motorbike(){return !BMX_MODELS.has(this.modelId);}
 /** Current suspension hits only. Wheel contact timers can outlast a ramp. */
 get onVehicleDeck(){return !!this.bikeContactFrame?.vehicleSupport;}
 /** No ground under the wheels. */
 get airborne(){return this.bikeContactFrame?this.bikeContactFrame.ratios.every(ratio=>ratio===1):!this.wheelsDown();}
 /** Whether the front and rear wheels have remaining ground contact time. */
 wheelContacts(){return {front:this.wheelsDown(.5),rear:this.wheelsDown(-.5)};}
 /** The solid tyre and hull can leave an abandoned bicycle resting on
  * its nose or tail. Use the same pickup path as a bike lying on its side. */
 overBalanced(){
  if(this.motorbike||this.wheelSupports.length!==2||this.onGhostRoad)return false;
  const q=this.body.rotation(),forwardY=2*(q.w*q.x-q.y*q.z);
  const front=forwardY<0,wheel=this.wheelSupports[front?0:1].center,h=this.assets.handling.values;
  return bicycleOverPivot(forwardY,1-2*(q.x*q.x+q.z*q.z),wheel.y-h.centerOfMassY,wheel.z-h.centerOfMassZ)
   &&this.wheelsDown(front?1:-1)&&!this.wheelsDown(front?-1:1);
 }
 // CQuadBike::SetupSuspensionLines uses automobile geometry.
 private quadLines?:ReturnType<typeof nativeVehicleSuspension>;
 private quadSuspension(){
  const {vehicle,handling,model}=this.assets;
  return this.quadLines??=nativeVehicleSuspension(vehicle,handling,model);
 }
 private quadProbes(fixedOnly=false){
  const {body,sim}=this,p=body.translation(),q=body.rotation(),down=rotate(q,{x:0,y:-1,z:0});
  const lines=this.quadSuspension(),flags=RAPIER.QueryFilterFlags.EXCLUDE_SENSORS|(fixedOnly?RAPIER.QueryFilterFlags.ONLY_FIXED:0);
  return (wheel:CarWheel)=>{
   const {start,lineLength}=lines[wheel];
   const o=rotate(q,{x:start.x,y:start.z,z:-start.y}),origin={x:p.x+o.x,y:p.y+o.y,z:p.z+o.z};
   const hit=sim.world.castRayAndGetNormal(new RAPIER.Ray(origin,down),lineLength,false,flags,
    VEHICLE_COLLISION_GROUPS,sim.playerCollider,body,bikeGround);
   if(!hit||hit.timeOfImpact>=lineLength)return;
   const d=hit.timeOfImpact;
   return {hit,point:{x:o.x+down.x*d,y:o.y+down.y*d,z:o.z+down.z*d}};
  };
 }
 /** The two front lines followed by the rear pair, left before right on the quad. */
 get wheelSuspensionRatios():Readonly<BikeSuspensionLines>{
  if(this.bikeContactFrame)return this.bikeContactFrame.ratios;
  if(this.quad&&!this.onGhostRoad){
   const lines=this.quadSuspension(),probe=this.quadProbes();
   const sample=(wheel:CarWheel)=>{
    const {lineLength,springLength}=lines[wheel],contact=probe(wheel);
    return contact?nativeSuspensionCompression(contact.hit.timeOfImpact/lineLength,springLength,lineLength):1;
   };
   return [sample('frontLeft'),sample('frontRight'),sample('rearLeft'),sample('rearRight')];
  }
  const {front,rear}=this.wheelContacts(),f=front?0:1,r=rear?0:1;
  return [f,f,r,r];
 }
 get wheelContactPoints(){
  if(this.bikeContactFrame)return this.bikeContactFrame.front+this.bikeContactFrame.rear;
  return this.wheelSuspensionRatios.filter(ratio=>ratio<1).length;
 }
 /** CPhysical::m_nNumEntitiesCollided this step: the bodies it touches, or the ground its wheels rest on. */
 entitiesCollided(){
  if(this.scriptContactsCleared)return 0;
  const body=this.body,touched=new Set<number>();
  for(const [collider,other] of this.contactPairs()){
   if((other as {removed?:boolean}).removed||other.isSensor()||other.handle===this.sim.playerCollider.handle||other.parent()?.handle===body.handle)continue;
   let touching=false;this.sim.world.contactPair(collider,other,manifold=>{if(manifold.numContacts()>0)touching=true;});
   if(touching)touched.add(other.parent()?.handle??other.handle);
  }
  return touched.size+(!touched.size&&!this.onGhostRoad&&!this.airborne?1:0);
 }
 hasBodyContact(other:{car:{body:RAPIER.RigidBody}}){
  if(this.scriptContactsCleared)return false;
  const handle=other.car.body.handle;
  for(const [collider,peer] of this.contactPairs()){
   if((peer as {removed?:boolean}).removed||peer.isSensor()||peer.parent()?.handle!==handle)continue;
   let touching=false;this.sim.world.contactPair(collider,peer,manifold=>{if(manifold.numContacts()>0)touching=true;});
   if(touching)return true;
  }
  return false;
 }
 /** The bike's collider pairs in contact, read once a step for prop impacts, knock-offs and contact queries. */
 private stepPairs:(readonly [RAPIER.Collider,RAPIER.Collider])[]=[];private stepPairsRead=false;
 private contactPairs(){
  if(!this.stepPairsRead){
   readVehiclePairs(this.sim.world,this.body,this.stepPairs);
   this.stepPairsRead=true;
  }
  return this.stepPairs;
 }
 readonly body:RAPIER.RigidBody;readonly root=new Group();
 /** Process_1stPerson adds body position separately from the lean matrix's wheel-placement translation. */
 readonly renderBodyPosition=new Vector3();
 private previousKerbTravel=0;
 private kerbTravel=0;
 // The rigid wheels need immediate clearance. Let the frame, rider and
 // chase camera take up only this correction over several physics ticks.
 private clearKerb(p:WorldPoint,rise:number){
  this.body.setTranslation({x:p.x,y:p.y+rise,z:p.z},true);
  if(!this.motorbike&&rise>0)this.kerbTravel=Math.min(MAX_KERB_HEIGHT,this.kerbTravel+rise*Math.exp(-22*this.wheelStepSeconds));
 }
 /** CCustomCarEnvMapPipeline's reflection state (every vehicle model uses the car pipeline). */
 readonly reflection=new NativeCarReflection();readonly name:string;readonly modelId:number;
 private physical:ReturnType<typeof installNativeVehicleBody>;
 private visual:ReturnType<typeof modelObject>|undefined;private ambient=nativePhysicalAmbientState();
 /** Native hull health: 1000, burning below 250, then BlowUpCar after 5000 ms (authored same-as-boat; CBike::BlowUpCar is not reversed). */
 health=1000;burnTimer=0;wrecked=false;
 /** Only the quad uses CAutomobile engine damage. */
 engineStatus=0;
 /** Set by blowUp until the weapon system spawns its explosion. */
 pendingExplosion=false;
 throttle=0;steer=0;brake=false;message?:string;
 private playerPedals?:VehiclePedals;
 get pedalPressures(){return this.playerPedals??splitThrottle(this.throttle);}
 get brakeLightsActive(){return this.brakePedal>0&&!this.brake&&(this.occupied||!!WorldBike.hasDriverPed?.(this));}
 /** A pillion is an occupant without owning the bike's controls, AI or recording. */
 playerPassengerSeat=0;
 get playersVehicle(){return this.occupied||!!this.playerPassengerSeat;}
 get hasDriver(){return this.occupied||this.ambientRider||!!WorldBike.hasDriverPed?.(this);}
 get maximumPassengers(){return this.backSeat()?1:0;}
 setPlayerInAsPassenger(seat:number){
  this.playerPassengerSeat=seat;this.claimByPlayer();this.sim.setCrouched(false);this.sim.seatPlayer(this.body);
  this.sim.player.moveBlend=0;this.sim.player.speed=0;this.sim.player.jumpMomentum={x:0,z:0};this.syncPlayer();
 }
 setPlayerOutAsPassenger(foot:{x:number;y:number;z:number},heading=this.sim.player.heading){
  this.playerPassengerSeat=0;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);
  this.sim.player.position={...foot};this.sim.player.previous={...foot};this.sim.player.heading=heading;this.sim.player.moveBlend=0;
  this.sim.player.speed=0;this.sim.player.verticalSpeed=0;this.sim.player.jumpMomentum={x:0,z:0};this.sim.player.grounded=false;
  const centre={...foot,y:foot.y+.9};this.sim.playerBody.setTranslation(centre,true);this.sim.playerBody.setNextKinematicTranslation(centre);
 }
 worldPoint(local:{x:number;y:number;z:number}){return new Vector3(local.x,local.z,-local.y).applyQuaternion(new Quaternion().copy(this.body.rotation())).add(this.body.translation());}
 /** CUpsideDownCarCheck uses two possible contacts on a bike, four on the quad. */
 upsideDownForCheck(){
  const q=this.body.rotation(),up=1-2*(q.x*q.x+q.z*q.z);
  return (up<0||up<.3&&(!this.quad||!this.quadWheels.counts.every(n=>n>0)))&&this.canStepOut();
 }
 canStepOut(){return bikeCanStepOut(vehicleLinearVelocity(this.body),vehicleAngularVelocity(this.body));}
 /** CVehicle::CanPedJumpOutCar (Android 0x6dcb70). A type 9 driver
  * cannot abandon a passenger. Only an eligible low-speed check
  * damps the two velocity vectors, once per call. */
 canJumpOut(seconds=1/50){
  const driverBlocked=!this.quad&&this.occupied&&(!!this.pillion||!!WorldBike.hasPassengerPed?.(this));
  if(driverBlocked)return false;
  const v=vehicleLinearVelocity(this.body);
  if(bikeCanJumpOut(v,false,this.quad,this.tippedAfterCrash))return true;
  if(!this.quad){
   const w=vehicleAngularVelocity(this.body);
   this.body.setLinvel({x:v.x*.9,y:v.y*.9,z:v.z*.9},true);
   this.body.setAngvel({x:w.x*.9,y:w.y*.9,z:w.z*.9},true);
   return false;
  }
  if(!this.tippedAfterCrash||this.canStepOut())return false;
  slowForExit(this.body,seconds,v,vehicleAngularVelocity(this.body));
  return false;
 }
 /** CAutoPilot's pedals while a script drives the bike (ScriptCarMissions), and whether the player's own bike is on a
  * script's driving task. */
 autopilot?:import('./WorldCar').WorldCar['autopilot'];scriptDriven?:boolean;
 /** The civilian traffic system owns this rider until the bike is taken or abandoned. */
 lawEnforcer=false;
 ambientRider=false;
 onAmbientRiderLeave?:(ejection?:MotorcycleEjection)=>void;
 /** CPhysical::ProcessCollision supplies support from the active path link in STATUS_GHOST. */
 scriptGhostRoad?:number;
 private onGhostRoad=false;
 /** Route parking keeps the rider in physics while the ground is available. */
 parkingManeuver=false;
 parkingBrake=false;
 private engineState?:boolean;
 private driverEngine?:boolean;
 engineBroken=false;
 get engineRunning(){return this.driverEngine??this.engineState??(this.occupied||!!this.autopilot);}
 set engineRunning(on:boolean){this.driverEngine=undefined;this.engineState=on;}
 /** SetPedInAsDriver (646dc0–e0) starts the motor when the seat is
  * assigned, before the rider streams in. A failed assignment drops
  * that start. Engine orders and RemoveDriver's explicit choice win. */
 setScriptDriverPresent(present:boolean){
  if(!present){this.driverEngine=undefined;return;}
  if(!this.motorbike||this.occupied||this.disposed||this.wrecked)return;
  this.driverEngine=!this.engineBroken;
 }
 get engineOn(){return !this.wrecked&&!this.engineBroken&&!this.parkingBrake&&this.engineRunning;}
 private readonly roadClearance:number;
 /** Pedal bikes have solid wheel colliders below the model bounds.
  * Scripted floor placements must clear the same tyres as recorded travel. */
 get baseOffset(){return this.motorbike?-this.assets.collision.bounds.min[2]:this.roadClearance;}
 /** CBike::SetupSuspensionLines (Android 0x6b57d0) extends the collision
  * bounds to the first line's end before a script reads the model lift. */
 get scriptBaseOffset(){
  // The quad uses automobile suspension. BMX shares the two-wheeled bike setup.
  if(this.quad)return Math.max(this.baseOffset,-this.quadSuspension().frontLeft.end.z);
  const front=this.suspensionLines[0]??this.bicycleRays[0];
  return front?Math.max(this.baseOffset,Math.fround(front.length-front.z)):this.baseOffset;
 }
 private canUseGhostRoad(){
  return (this.missionCar||this.sim.scriptDriverActive?.(this)===true)&&!this.playersVehicle&&!this.frozen&&!this.wrecked&&!this.carriedByRope&&this.recordingSlot<0&&this.body.isDynamic();
 }
 needsGhostRoad(){
  if(!this.canUseGhostRoad())return false;
  const nearby=withinBikePhysicsRange(this.body.translation(),this.sim.worldFocus);
  return !!this.settleSpawnGround||!bikeRoadPhysics(this,this.sim,nearby)||!this.collisionLoaded(0);
 }
 /** FREEZE_CAR_POSITION: the body held where it is. */
 frozen=false;
 /** 03A2 can explicitly put a bike in SIMPLE. */
 declare scriptStatus?:number;
 /** IMPROVE_CAR_BY_CHEATING increases script riders' pedal force and decay rate. */
 useCarCheats=false;
 /** APPLY_FORCE_TO_CAR reaches CPhysical for every vehicle family. */
 applyScriptForce(force:{x:number;y:number;z:number},offset:{x:number;y:number;z:number},basis?:ScriptVehicleForceBasis){
  const h=this.assets.handling.values;applyScriptVehicleForce(this.body,h.mass,h.turnMass,force,offset,basis);
 }

 /** m_autoPilot.m_vehicleRecordingId and the pedals a playback sets (CVehicleRecording plays on any vehicle: TWAR7's
  * Ballas rider leaves on his PCJ-600 along recording 30). recordingBody.ts drives the body through these. */
 recordingSlot=-1;recordingControls?:{steerAngle:number;gas:number;brake:number;handbrake:boolean};
 /** The rider's controls from the autopilot. The steering input is right-positive and the native pedals keep
  * their pressure. Stuck recovery can also supply pad input without native pedals. */
 autopilotInput(){
  const a=this.autopilot;if(!a)return undefined;
  if(!a.native)return {throttle:a.throttle-a.brake,steer:a.steering,brake:false};
  const lock=this.assets.handling.values.steeringLock*Math.PI/180||1;
  // CCarCtrl already limited the angle. Its .7 rad turn can exceed a BMX's
  // 35° pad lock. Only the pad path in rawSteerTowards needs a unit clamp.
  return {throttle:a.native.gas,steer:-a.native.steerAngle/lock,brake:a.native.handbrake,native:a.native};
 }
 /** CEntity::m_nRandomSeed, and whether the lamps are lit this frame (GetVehicleLightsStatus; the host decides). */
 readonly randomSeed=randomSeed();lightsOn=false;
 /** CBike keeps a filtered angle (+0x83c) separate from this frame's
  * visible lean (+0x838). Wheelie steering affects only the latter. */
 private filteredLean=0;
 private visibleLean=0;
 get lean(){return this.visibleLean;}
 set lean(value:number){this.visibleLean=this.filteredLean=value;}
 /** CBike's bOnSideStand (iOS +0x800 bit 0x10): GetNewVehicleDependingOnCarModel (iOS 0x10018ce38) sets it on every new
  * bike and BMX, and a rider getting off a bike all but stopped puts it back down. The stand's 20 degree turn of the
  * front wheel is not drawn (the fork is not turned for any steer here). */
 onSideStand=true;
 private wasRidden=false;
 /** Jumpon mount timer. */
 mountTimer=0;
 /** CQuadBike's m_sRideAnimData.LeanAngle, in radians (positive leans right): the quad's body stays level, so only
  * the rider leans. */
 riderLean=0;
 private riderForward=0;
 private riderMassZ:number;
 private setRiderForward(value:number,height=this.riderMassZ){
  const lean=Math.abs(value)<.0001?0:Math.fround(value);
  if(lean===this.riderForward&&height===this.riderMassZ)return;
  const wake=lean!==this.riderForward;
  this.riderMassZ=height;
  this.riderForward=lean;
  const h=this.assets.handling.values;
  const offset=bicycleMassShift(this.assets.bike,lean);
  this.body.setAdditionalMassProperties(...vehicleMassProperties({...h,centerOfMassZ:height},offset),wake);
  this.body.recomputeMassPropertiesFromColliders();
 }
 /** The quad's CAutomobile::m_fRawSteerAngle (right positive) and m_GasPedal, kept between frames for the smoothing
  * and the brake-before-reverse rule. */
 rawSteer=0;gasPedal=0;brakePedal=0;
 /** CBmx player decision outputs; native CBike control clears boost each frame. */
 playerBoost=false;pedalCoefficient=0;
 /** Inputs at the native cycling call, before this controller integrates the bike's new velocity. */
 playerCyclingFrame?:{gas:number;boost:boolean;velocity:readonly [number,number,number]};
 private accelerateHeld=false;
 private bicycleRider?:NativeBicycleRider;
 private riderAnimation?:NativeBikeRiderController;
 private riderDriveBy?:BikeDriveByInput;
 private playerDriveByOwner=false;
 private riderDriveByReady=false;
 /** Readiness sampled by the rider controller before its single clump update this step. */
 get riderDriveByShotReady(){return this.occupied&&this.riderDriveByReady;}
 get riderDriveByActive(){return !!(this.bicycleRider??this.riderAnimation)?.associations.some(a=>a.identifier>=202&&a.identifier<=204&&a.amount>0);}
 /** CBmx::m_fControlJump (0 to 25 steps of charge) and the time left before the hop launches. */
 controlJump=0;hopLaunch?:number;pillion?:{modelRef:number|string};
 private hopFront=0;
 private hopRear=0;
 private hopState?:BicycleHopState;
 /** The hop button's state last frame: CBmx::ProcessBunnyHop starts a charge on a press (IsLeftShoulder1Pressed), not on a hold. */
 private hopHeld=false;
 /** Engine speed for audio (pedal cadence on bicycles, rpm on motorbikes). */
 engine01=0;
 /** cTransmission's m_nCurrentGear, shared by motorcycle drive and engine audio. */
 gear=1;
 /** The wheel states and contact counts read by CAEVehicleAudioEntity. Motorcycles use the tyre response for slip and
  * lock states. The spin rate uses CAutomobile::ProcessControl's decay for one driven wheel. */
 /** m_HornCounter / m_HornPattern and bSirenOrAlarm, as a car's (CBike::PlayHornIfNecessary, the horn input). */
 readonly horn={counter:0,pattern:0};siren=false;
 /** CBmx::m_bIsFreewheeling, which the bicycle's sound reads. CBmx::ProcessDrivingAnims sets it in the iOS executable
  * (0x100458ddc: cleared each frame, set with a wheel down and the brake off as the rider coasts or hops); the rider's
  * clips here are the port's, so AUTHORED: a BMX with a wheel down, not braking and not pedalled. */
 freewheeling=false;
 /** For the quad, an automobile to the audio: CAutomobile's four wheels (front left, rear left, front right, rear right),
  * their states and counts. AUTHORED like the bike's: the left and right wheels share the front and rear probes, the
  * brake at speed locks the rear pair, and the spin rate is CAutomobile::ProcessControl's for the handling's drive. */
 readonly quadWheels={states:['normal','normal','normal','normal'] as ('normal'|'spinning'|'skidding'|'fixed')[],counts:[0,0,0,0],burst:[false,false,false,false]};
 readonly audio={states:['normal','normal'] as ('normal'|'spinning'|'skidding'|'fixed')[],counts:[0,0],contactWheels:0,driveOnGround:0,driveOnGroundLastFrame:0,spinForAudio:0,burst:[false,false],brake:0};
 /** Head/tail lamp glows (bike lamp pass): additive sprites at the hull ends, lit at night. */
 private lamp?:Sprite;private tailLamp?:Sprite;
 private parkedBeforeStep=false;
 private stepVelocity?:{x:number;y:number;z:number};
 private pedestrianImpact?:PedestrianRecord;
 private pendingImpact?:BikeImpact;
 private pendingSpin?:'player'|object;
 private deferImpact=false;
 recordPedestrianImpact(other:RAPIER.Collider,contact:PedestrianHit,heading:number,forwardShift:number){
  if(!this.wrecked)this.pedestrianImpact=recordPedestrianHit(this.pedestrianImpact,other,contact,other===this.sim.playerCollider,heading,forwardShift);
 }
 /** The wheel support spheres used by the bicycle and quad adapters. */
 private readonly solidWheels:RAPIER.Collider[]=[];
 isTyreCollider(handle:number,statusIndex?:number){
  if(statusIndex!==undefined)return this.quad&&this.solidWheels[(statusIndex%2)*2+Math.floor(statusIndex/2)]?.handle===handle;
  for(const wheel of this.solidWheels)if(wheel.handle===handle)return true;
  return false;
 }
 private readonly wheelSupports:ReturnType<typeof bikeWheelSupports>;
 private readonly suspensionLines:readonly {x:number;y:number;z:number;length:number}[];
 private readonly suspensionTravel:number;
 private readonly bikeAirResistance?:number;
 private readonly pitchTargets:{wheelie:number;stoppie:number};
 private readonly suspensionTimers:BikeSuspensionLines=[0,0,0,0];
 private readonly lineMaterials=[0,0,0,0];
 private readonly tyreContacts:[MotorcycleContact|undefined,MotorcycleContact|undefined]=[undefined,undefined];
 private readonly tyreStates:[MotorcycleTyreState,MotorcycleTyreState]=[0,0];
 alwaysSkidMarks=false;
 private readonly tarmacAdhesion:number;
 wetRoads=0;
 private bikeContactFrame?:{ratios:BikeSuspensionLines;front:number;rear:number;vehicleSupport:boolean};
 private readonly collisionLighting=new Uint8Array(4).fill(DEFAULT_COLLISION_LIGHT);
 collisionLightForWheel(wheel:number){return this.collisionLighting[wheel];}
 contactBrightness(night:number){
  const light=this.collisionLighting;
  return nativeWheelContactBrightness(light[0],light[1],light[2],light[3],night);
 }
 private readonly bicycleRays:readonly ReturnType<typeof bikeWheelSuspensionRays>[];
 private stepTurn?:{x:number;y:number;z:number};
 /** OBJECT.DAT props the bike can damage and uproot (CPhysical::ApplyCollision's static-object branch, triple
  * damage for the motorcycle subtype only). */
 propFor?:(other:RAPIER.Collider)=>VehicleProp|undefined;
 /** Props destroyed or knocked loose by this bike, for diagnostics. */
 propsSmashed=0;propsUprooted=0;
 private previous:{x:number;y:number;z:number};private previousRotation:RAPIER.Rotation;
 private wheelRoll?:ReturnType<typeof bindBikeWheelRoll|typeof bindQuadWheelRoll>;
 private paint?:ReturnType<typeof bindNativeCarPaint>;
 private bars?:BikeBars;
 private forkSteering?:ReturnType<typeof bindBikeSteering>;private previousSteer=0;
 private pedals?:ReturnType<typeof bindBicyclePedals>;private crankAngle=0;private previousCrankAngle=0;
 private quadHeights:number[]=[];private previousQuadHeights:number[]=[];
 private wheelPoses:BikeWheelRoll[]=[];private previousWheelAngles:number[]=[];private wheelStepSeconds=0;
 /** CVehicleModelInfo's detail switch: chassis_vlo stands in for the full model only past the LOD distance. */
 private lod?:ReturnType<typeof bindNativeCarLod>;
 /** The camera's squared distance this frame, which picks the bike's detail (as for cars). */
 setViewDistance(distanceSquared:number,generationMultiplier:number){return this.lod?.update(distanceSquared,generationMultiplier,this.quad&&CHEATS.isActive('invisibleCar'));}
 constructor(private sim:Simulation,scene:Scene,readonly assets:NativeBikeAssets,position:{x:number;y:number;z:number},heading=0,private readonly road?:RoadMaterials){
  super();
  requireAsset(PLAYABLE_BIKES[assets.vehicle.id]&&assets.collision,'Unresolved bike resources.');
  requireAsset(assets.bike,`Unresolved bike handling: ${assets.vehicle.handling}.`);
  this.modelId=assets.vehicle.id;this.name=PLAYABLE_BIKES[this.modelId];
  const f=Math.fround;
  const degreesToRadians=f(Math.PI/180);
  this.pitchTargets={wheelie:f(Math.sin(f(f(assets.bike.wheelieAng)*degreesToRadians))),
   stoppie:f(Math.sin(f(f(assets.bike.stoppieAng)*degreesToRadians)))};
  const tarmac=road?.records?.get(1),wheel=road?.records?.get(NATIVE_WHEELBASE_SURFACE);
  this.tarmacAdhesion=road&&tarmac&&wheel?surfaceAdhesiveLimit(road.rows,wheel,tarmac):4.5;
  // The drive and suspension run outside the solid collision solver.
  this.physical=installNativeVehicleBody(sim.world,assets.collision!,assets.handling,{position,rotation:{x:0,y:Math.sin(heading/2),z:0,w:Math.cos(heading/2)}},
   // beforeStep sets the bike's ground velocity itself each step (the handling's acceleration, braking and coasting), so
   // contact friction is only drag. The BMX support spheres are fixed to the body and slide, and against the
   // ground's own friction they cost a hundred-kilo BMX about as much as its full pedalling.
   {friction:0,restitution:.05,frictionCombineRule:RAPIER.CoefficientCombineRule.Min});this.body=this.physical.body;this.car={body:this.body,root:this.root,setColors:colors=>this.paint?.setColors(colors)};
  // CBike starts at +0.1 (Android 0x6b520c). A player seated before
  // the first physics step keeps this height, including in Bike School.
  this.riderMassZ=assets.handling.values.centerOfMassZ;
  if(this.motorbike&&!this.quad)this.setRiderForward(0,.1);
  this.wheelSupports=bikeWheelSupports(assets.model,assets.wheelFrames,assets.vehicle.frontWheelSize,assets.vehicle.rearWheelSize);
  const {suspensionUpperLimit,suspensionLowerLimit}=assets.handling.values;
  this.suspensionTravel=Math.fround(Math.fround(suspensionUpperLimit)-Math.fround(suspensionLowerLimit));
  this.suspensionLines=this.motorbike&&!this.quad&&this.wheelSupports.length===2?this.wheelSupports.flatMap(wheel=>{
   const {x,z,forward,backward,length}=bikeWheelSuspensionRays(wheel,suspensionUpperLimit,suspensionLowerLimit);
   return [{x,y:forward,z,length},{x,y:backward,z,length}];
  }):[];
  this.bikeAirResistance=nativeCarAirResistance(assets.handling.values.dragMultiplier);
  this.bicycleRays=this.motorbike?[]:this.wheelSupports.map(w=>bikeWheelSuspensionRays(w,suspensionUpperLimit,suspensionLowerLimit));
  this.roadClearance=-bikeSupportBottom(this.wheelSupports,assets.collision.bounds.min[2]);
  if(!this.suspensionLines.length)for(const w of this.wheelSupports){
   const wheel=sim.world.createCollider(RAPIER.ColliderDesc.ball(w.radius).setTranslation(w.center.x,w.center.z,-w.center.y).setDensity(0).setFriction(0).setRestitution(.05).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),this.body);
   this.solidWheels.push(wheel);
  }
  // A car's solver group: peds are kinematic capsules that would stop the bike dead, so, as for cars, the ped strike
  // pass (CPhysical::ApplyCollision between the two) settles a bike meeting a ped instead of the solver.
  for(let i=0;i<this.body.numColliders();i++){const c=this.body.collider(i);configureVehicleCollider(c);}
  if(assets.model&&assets.textures){
   // CVehicleModelInfo::PreprocessHierarchy mounts the shared wheel mesh at all four quad dummies.
   const wheels=this.quad?resolveCarWheelFrames(assets.model):undefined;
   const model=wheels?prepareCarModel(assets.model,wheels):assets.model;
   // CBike consumes the custom plate, but SetupRender (Android 6d98d0–991c)
   // only swaps the clump's foreground for automobiles (vehicle class 0).
   const {stockPlate,textures}=assets;
   const drawn=stockPlate&&!textures.includes(stockPlate)?textures.map(t=>t.name==='carplate'?stockPlate:t):textures;
   this.visual=modelObject(model,drawn,undefined,undefined,{worldLighting:true,ambient:this.ambient,carEnv:this.reflection.state});
   this.paint=bindNativeCarPaint(this.visual.materialBindings,assets.lightTexture);
   if(assets.colors)this.paint.setColors(assets.colors);
   bindNativeCarDirt(this.visual.materialBindings).setLevel(randomSeed()%15);
   this.lod=bindNativeCarLod(this.visual.root,model,wheels??[...assets.wheelFrames.front,...assets.wheelFrames.rear]);
   this.root.add(this.visual.root);
   this.wheelRoll=wheels?bindQuadWheelRoll(this.visual.root,wheels,assets.vehicle):bindBikeWheelRoll(this.visual.root,assets.wheelFrames);
   if(!this.quad)this.forkSteering=bindBikeSteering(this.visual.root,assets.model,assets.vehicle.misc??-1);
   if(!this.motorbike)this.pedals=bindBicyclePedals(this.visual.root,assets.model);
   if(!this.motorbike||assets.vehicle.animation==='bikes')this.bars=bindBikeBars(this.visual.root,assets.model,this.modelId);
   this.wheelPoses=[...assets.wheelFrames.front,...assets.wheelFrames.rear].map(()=>({rotation:0,speed:0}));this.previousWheelAngles=this.wheelPoses.map(()=>0);
  }
  // Bike TXDs carry no vehiclelights128 texture, so the lamp pass mounts glow
  // sprites at the hull ends instead of textured lamp atomics.
  if(typeof document!=='undefined'&&assets.collision){
   const glow=()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d')!;const grad=g.createRadialGradient(32,32,2,32,32,30);grad.addColorStop(0,'rgba(255,255,255,1)');grad.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=grad;g.fillRect(0,0,64,64);return new CanvasTexture(c);};
   try{
    const map=glow(),fwd=assets.collision.bounds.max[1],up=assets.collision.bounds.max[2];
    this.lamp=new Sprite(new SpriteMaterial({map,color:0xfff2cc,blending:AdditiveBlending,depthWrite:false}));
    this.lamp.position.set(0,up*0.55+0.35,-(fwd+0.15));this.lamp.scale.setScalar(0.55);this.lamp.visible=false;this.root.add(this.lamp);
    this.tailLamp=new Sprite(new SpriteMaterial({map,color:0xff2211,blending:AdditiveBlending,depthWrite:false}));
    this.tailLamp.position.set(0,up*0.5+0.2,assets.collision.bounds.min[1]-0.1);this.tailLamp.scale.setScalar(0.3);this.tailLamp.visible=false;this.root.add(this.tailLamp);
   }catch{this.lamp=undefined;this.tailLamp=undefined;}
  }
  scene.add(this.root);
  this.previous={...position};this.previousRotation={...this.body.rotation()};this.update(1);
 }
 get quad(){return this.assets.vehicle.type==='quad';}
 /** The ped_frontseat dummy in native model space. */
 seat(){const frame=this.assets.model.frames.find(f=>f.name.toLowerCase()==='ped_frontseat');return frame?{x:frame.matrix[12],y:frame.matrix[13],z:frame.matrix[14]}:undefined;}
 /** The pillion's place, the model's ped_backseat dummy (none on a BMX or a mountain bike). */
 backSeat(){const frame=this.assets.model.frames.find(f=>f.name.toLowerCase()==='ped_backseat');return frame?{x:frame.matrix[12],y:frame.matrix[13],z:frame.matrix[14]}:undefined;}
 heading(){const q=this.body.rotation();return Math.atan2(-2*(q.x*q.z+q.w*q.y),-(1-2*(q.x*q.x+q.y*q.y)));}
 distance(){const p=this.sim.player.position,b=this.body.translation();return Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z);}
 speed(){const v=vehicleLinearVelocity(this.body),q=this.body.rotation(),f=rotate(q,{x:0,y:0,z:-1});return v.x*f.x+v.y*f.y+v.z*f.z;}
 /** The coefficient a script wrote through SET_VEHICLE_AIR_RESISTANCE_MULTIPLIER (iOS 0x1001fe5f8). */
 private scriptAirResistance?:number;
 setAirResistanceMultiplier(multiplier:number){
  requireAsset(Number.isFinite(multiplier)&&multiplier>=0,'Invalid air resistance multiplier.');
  this.scriptAirResistance=Math.fround(nativeCarAirResistance(this.assets.handling.values.dragMultiplier)*Math.fround(multiplier));
 }
 canBeDamaged=true;takeLessDamage=false;onlyDamagedByPlayer=false;proofs?:PhysicalProofs;
 tyresDontBurst=false;
 /** CBike::SetUpWheelColModel (Android 0x6bbd74). Wheel dummy positions are
  * in model space, with half of each axle's IDE diameter as the radius.
  * A quad stores LF, RF, LR, RR supports but uses LF, LR, RF, RR statuses. */
 wheelSpheres(){
  if(!this.motorbike)return [];
  return this.wheelSupports.map(({center,radius},i)=>({
   center:this.worldPoint(this.quad?{...center,z:center.z+(this.quadHeights[i]??0)}:center),radius,wheel:this.quad?(i%2)*2+Math.floor(i/2):i
  }));
 }
 onTyreBurst?:()=>void;
 // BURST_CAR_TYRE and IS_CAR_TYRE_BURST fold a motorcycle's right-hand wheels
 // onto the front/rear pair. A quad has the four wheel statuses of an automobile.
 tyreBurst(wheel:number){
  const burst=this.quad?this.quadWheels.burst:this.audio.burst;
  if(wheel===4)return burst.some(Boolean);
  return Number.isInteger(wheel)&&wheel>=0&&wheel<4&&burst[this.quad?wheel:wheel%2];
 }
 burstTyre(wheel:number,physicalEffect=true){
  if(!this.motorbike||this.wrecked||this.tyresDontBurst||!Number.isInteger(wheel)||wheel<0||wheel>3||this.tyreBurst(wheel))return false;
  if(this.quad)this.quadWheels.burst[wheel]=true;
  else this.audio.burst[wheel%2]=true;
  this.onTyreBurst?.();
  if(physicalEffect)burstTyreImpulse(this.body,this.quad ? .03 : .02);
  return true;
 }
 // CBike::Fix (Android 0x6bc67c) clears the two wheel statuses and fire.
 repairBike(){
  this.engineStatus=0;this.burnTimer=0;this.audio.burst.fill(false);this.quadWheels.burst.fill(false);
 }
 lastWeaponDamage=-1;lastDamagedBy?:VehicleDamager;
 /** CQuadBike derives from CAutomobile. Ordinary bikes and bicycles skip FightHitCar. */
 fightHit(_collider:number,_point:RAPIER.Vector,_normal:RAPIER.Vector,attack:number,weapon:number,source:MeleeVehicleSource){
  if(this.quad)applyMeleeVehicleDamage(this,this.assets.handling.values,attack,weapon,source);
 }
 /** CVehicle::InflictDamage (iOS 0x1004781b4) for a bike (a BMX too, though CBmx's BlowUpCar does nothing), with WorldCar.damage's arguments:
  * - the player's own one, once burning under 250, refuses blasts, rounds and the molotov (CanVehicleBeDamaged), and
  *   otherwise takes playerVehicleDamage's share;
  * - only health left is taken. Damage that takes the last of it destroys the vehicle and returns true. A blast's
  *   victim waits on the bomb timer; anything else blows it up at once (BlowUpCar). */
 damage(amount:number,_collider?:number,explosive=false,_shotDir?:unknown,options:{kind?:'bullet'|'fire'|'melee';byPlayer?:boolean;weapon?:number;by?:VehicleDamager|null;point?:WorldPoint;shooterOnBike?:boolean}={}){
  const weapon=options.weapon??(explosive?51:options.kind==='fire'?37:options.kind==='melee'?0:22);
  if(this.wrecked||vehicleRefusesWeaponDamage(this,weapon,options.byPlayer))return false;
  if(options.point&&this.motorbike&&!this.tyresDontBurst&&!explosive&&(!options.kind||options.kind==='bullet')){
   const policeBike=this.modelId===523&&(this.ambientRider||!!WorldBike.hasDriverPed?.(this,true));
   if(npcBodyShotBurstsTyre(options,policeBike)){
    // FindTyreNearestPoint projects onto the ground. Only a quad uses
    // both sides of the vehicle or applies the automobile's impulse.
    const p=this.body.translation(),q=this.body.rotation(),dx=options.point.x-p.x,dz=options.point.z-p.z;
    const forward=rotate(q,{x:0,y:0,z:-1}),right=rotate(q,{x:1,y:0,z:0});
    const axle=dx*forward.x+dz*forward.z>0?0:1;
    this.burstTyre(axle+(this.quad&&dx*right.x+dz*right.z>0?2:0),this.quad);
   }
  }
  recordVehicleDamage(this,options.weapon??(explosive?51:options.kind==='fire'?37:-1),options.byPlayer,options.by);
  const before=this.health,destroyed=finishBikeOrBoatHit(this,amount,explosive,options.byPlayer,options.by);
  if(before>=250&&this.health>0&&this.health<250&&this.quad)this.engineStatus=ENGINE_DAMAGE.burning;
  return destroyed;
 }
 /** m_wBombTimer (ms): a blast's victim blows up when ProcessDelayedExplosion has counted it down. */
 bombTimerMs=0;bombDetonatedByPlayer=false;explosionByPlayer=false;
 /** CBike::BlowUpCar; CBmx overrides it with a NOP, so the BMX, Chopper and Mountain Bike never explode (the
  * blow-up-cars cheat and a wreck included). */
 blowUp(byPlayer=false){
  if(this.wrecked||!this.motorbike||this.canBeDamaged===false)return;this.lawEnforcer=false;this.explosionByPlayer=byPlayer;this.wrecked=true;if(this.quad)this.engineStatus=ENGINE_DAMAGE.destroyed;this.engineRunning=false;this.health=0;this.bombTimerMs=0;this.pendingExplosion=true;vehicleDestroyed.report?.('road',this);
  if(this.playersVehicle){this.occupied=false;this.playerPassengerSeat=0;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);this.sim.vehicleOccupantDied();}
 }
 /** A Rapier bicycle can balance on its nose or tail. Rolling about
  * its forward axis cannot restore two-wheel contact in that pose. */
 recoverVerticalBike(){
  const forward=rotate(this.body.rotation(),{x:0,y:0,z:-1}),h=Math.atan2(-forward.x,-forward.z),p=this.body.translation();
  this.body.setRotation({x:0,y:Math.sin(h/2),z:0,w:Math.cos(h/2)},true);this.body.setTranslation({x:p.x,y:p.y+.3,z:p.z},true);
  this.clearSuspensionContacts();
  this.body.setLinvel({x:0,y:0,z:0},true);this.body.setAngvel({x:0,y:0,z:0},true);this.lean=0;
 }
 /** 0x64554c. The bicycle's jump-on pushes along its live forward
  * vector after frame 10 at 30 Hz. ApplyMoveForce divides by mass.
  * Keep the frame balanced while the rider is still outside. */
 stepMount(elapsed:number,dt:number){
  this.mountTimer=Math.max(this.mountTimer,2*dt);
  if(!BMX_MODELS.has(this.modelId)||Math.fround(elapsed)<=Math.fround(10/30)||
    this.frozen||!this.body.isDynamic()||this.recordingSlot>=0)return;
  const forward=rotate(this.body.rotation(),{x:0,y:0,z:-1}),v=this.body.linvel(),dv=25*dt;
  this.body.setLinvel({x:v.x+dv*forward.x,y:v.y+dv*forward.y,z:v.z+dv*forward.z},true);
 }
 /** CBike::GetHeightAboveRoad uses the first front suspension line. */
 get frontRideHeight(){
  const {model,wheelFrames,handling,vehicle}=this.assets;
  const {suspensionUpperLimit,suspensionLowerLimit,suspensionForce}=handling.values;
  const wheel=frameModelPosition(model,wheelFrames.front[0]);
  const line=nativeSuspensionLine(wheel,suspensionUpperLimit,suspensionLowerLimit,vehicle.frontWheelSize??vehicle.rearWheelSize??.6);
  return nativeSuspensionRestHeight(line,suspensionForce);
 }
 /** UpdateSkip dispatches by base vehicle type. CBmx shares the CBike road pose, and CQuadBike uses CAutomobile's. */
 placeOnRoadProperly(building?:(collider:RAPIER.Collider)=>boolean){
  const {body,assets}=this,{world}=this.sim,{suspensionForce}=assets.handling.values;
  if(this.quad){
   const lines=this.quadSuspension();
   if(!placeAutomobileOnRoad(world,body,{
    frontY:lines.frontLeft.start.y,rearY:-lines.rearRight.start.y,
    frontHeight:nativeSuspensionRestHeight(lines.frontLeft,suspensionForce),
    rearHeight:nativeSuspensionRestHeight(lines.rearLeft,suspensionForce),
   },building))return false;
  }else{
   // CBike::PlaceOnRoadProperly (iOS 0x1004571cc) samples the longitudinal ends of the collision box.
   const position=body.translation(),bounds=assets.collision.bounds;
   const forward=rotate(body.rotation(),{x:0,y:0,z:-1});
   const front=bounds.max[1],rear=bounds.min[1],yaw=Math.atan2(-forward.x,-forward.z);
   const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
   const ground=(offset:number)=>{
    const top=position.y+5;
    const hit=world.castRay(new RAPIER.Ray({x:position.x+fx*offset,y:top,z:position.z+fz*offset},{x:0,y:-1,z:0}),10,true,
     RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,building);
    return hit?top-hit.timeOfImpact:undefined;
   };
   const frontHit=ground(front),rearHit=ground(rear);
   if(frontHit===undefined&&rearHit===undefined)return false;
   const frontGround=frontHit??position.y,rearGround=rearHit??position.y;
   const height=this.frontRideHeight;
   const pitch=Math.atan2(frontGround-rearGround,front-rear),centre=(front+rear)/2;
   body.setRotation(new Quaternion().setFromEuler(new Euler(pitch,yaw,0,'YXZ')),true);
   body.setTranslation({x:position.x+fx*centre,y:(frontGround+rearGround)/2+height,z:position.z+fz*centre},true);
  }
  this.kerbTravel=this.previousKerbTravel=0;
  this.previous={...body.translation()};this.previousRotation={...body.rotation()};
  return true;
 }
 /** A burning motorbike blows up after 5 s; a pedal bike has no engine to catch. */
 get onFire(){return !this.wrecked&&this.motorbike&&this.health<250;}
 /** The crime victim key the wanted system knows this bike by. */
 get crimeKey(){return `bike:${this.body.handle}`;}
 /** '' when the player may board, otherwise the refusal reason. */
 enterCheck(){
  if(this.sim.player.health<=0)return '';
  if(this.wrecked)return 'This bike is destroyed.';
  if(this.distance()>Math.max(4,this.assets.collision!.bounds.radius))return `Move closer to the ${this.name}.`;
  // CTaskComplexEnterCar's TASK_SIMPLE_BIKE_PICK_UP (0x63EDAB): the player gives up on a bike moving over 0.2 units a frame.
  if(bikeTooFastToBoard(this))return `The ${this.name} is moving too fast.`;
  return '';
 }
 /** '' when the player may disembark, otherwise the refusal reason. */
 exitCheck(){
  if(this.sim.player.health<=0)return '';
  if(Math.abs(this.speed())>2)return 'Slow down before leaving the bike.';
  return '';
 }
 /** Prefer either side, then try behind the rear wheel on narrow streets. */
 exitFoot(){
  const p=this.body.translation(),rear=new Vector3().copy(rotate(this.body.rotation(),{x:0,y:0,z:1}));
  rear.y=0;rear.normalize();
  if(!rear.lengthSq())return null;
  const flags=RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,shape=new RAPIER.Capsule(.6,.3);
  for(const [side,longitudinal] of [[-1.2,0],[1.2,0],[0,2]]){
   // Cast vertically even when the bike is leaning against a wall.
   const out={x:p.x+side*rear.z+longitudinal*rear.x,y:p.y+1.5,z:p.z-side*rear.x+longitudinal*rear.z};
   const hit=this.sim.world.castRayAndGetNormal(new RAPIER.Ray(out,{x:0,y:-1,z:0}),6,true,flags,undefined,this.sim.playerCollider,this.body);
   if(!hit||hit.normal.y<.65||hit.timeOfImpact>3.5)continue;
   const from={...p,y:p.y+.5},toward={x:out.x-p.x,y:2-hit.timeOfImpact,z:out.z-p.z};
   if(this.sim.world.castRay(new RAPIER.Ray(from,toward),1,true,flags,undefined,this.sim.playerCollider,this.body))continue;
   // The lower hemisphere needs a full radius of clearance along the ground normal.
   const lift=.3*(1/hit.normal.y-1);
   const foot={...out,y:out.y-hit.timeOfImpact+.04+lift},center={...foot,y:foot.y+.9};
   if(this.sim.world.intersectionWithShape(center,{x:0,y:0,z:0,w:1},shape,flags,undefined,this.sim.playerCollider))continue;
   return foot;
  }
  return null;
 }
 /** Boarding with a short jumpon mount (vault onto the saddle). */
 finishEnter(){
  this.lawEnforcer=false;
  this.releaseAmbientRider();
  if(this.motorbike)this.engineRunning=!this.wrecked&&!this.engineBroken;
  this.sim.setCrouched(false);this.occupied=true;this.mountTimer=0.6;this.sim.seatPlayer(this.body);this.syncPlayer();return `${this.name} · W/S pedal · A/D steer · Space brake · F exit`;
 }
 releaseAmbientRider(ejection?:MotorcycleEjection){
  if(!this.ambientRider)return;
  this.lawEnforcer=false;this.ambientRider=false;this.autopilot=undefined;this.riderAnimation=undefined;
  const leave=this.onAmbientRiderLeave;this.onAmbientRiderLeave=undefined;leave?.(ejection);
 }
 finishExit(foot?:{x:number;y:number;z:number}){
  const spot=foot??this.exitFoot();if(!spot)return 'No clear ground beside the bike.';
  this.leave(spot);this.sim.player.speed=0;this.sim.player.verticalSpeed=0;this.sim.player.grounded=true;return 'On foot';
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
 beforeStep(dt:number,input:{throttle:number;steer:number;brake:boolean;pedals?:VehiclePedals;native?:Pick<NonNullable<TrafficControls['native']>,'gas'|'brake'|'bmxPedalBurst'>;
  leanForward?:number;hop?:boolean;disabled?:boolean;sprint?:boolean;sprintJustPressed?:boolean;sprintDisabled?:boolean;driveBy?:BikeDriveByInput}={throttle:0,steer:0,brake:false},
  sources?:ReadonlyMap<number,InstalledCollisionSource>,gameFrameDue?:boolean){
  this.loadSources=sources;
  // CBike::ProcessControl consumes the previous control frame's winner
  // before clearing the record. Standalone steps have no frame clock.
  this.deferImpact=gameFrameDue!==undefined;
  if(gameFrameDue!==false&&this.pendingImpact){
   const hit=this.pendingImpact,spin=this.pendingSpin;
   this.pendingImpact=undefined;this.pendingSpin=undefined;
   // Event 8 has one winner. A simultaneous spin cannot remove the
   // occupant before the collision response gets to assess the injury.
   if(!this.applyBikeImpact(hit)&&spin){
    if(this.occupied&&spin==='player')this.spinFall(WorldBike.playerKnockOffMode?.()??0);
    else if(!this.occupied&&spin!=='player'){
     const npc=WorldBike.scriptDriver?.(this);
     if(npc&&spin===(npc.identity??this))this.spinFall(npc.mode);
    }
   }
  }
  this.parkedBeforeStep=false;this.wheelStepSeconds=0;this.riderDriveByReady=false;
  // These associations were requested on the player's clump, never the next NPC's.
  if(!this.occupied&&this.playerDriveByOwner){
   const associations=(this.bicycleRider??this.riderAnimation)?.associations;
   if(associations)for(let i=associations.length-1;i>=0;i--)if(associations[i].identifier>=202&&associations[i].identifier<=204)associations.splice(i,1);
   this.playerDriveByOwner=false;
  }
  this.riderDriveBy=this.occupied?input.driveBy:undefined;
  if(this.riderDriveBy)this.playerDriveByOwner=true;
  const hasDriver=this.hasDriver,bicycle=!this.motorbike;
  if(!hasDriver){this.bicycleRider=undefined;this.riderAnimation=undefined;if(bicycle)this.rideTime=0;this.pedalCoefficient=0;}
  this.playerBoost=false;this.playerCyclingFrame=undefined;
  if(!this.occupied)this.accelerateHeld=false;
  this.previousSteer=this.steer;
  this.previousCrankAngle=this.crankAngle;
  // A departed driver's association belongs to that ped, never the next rider of this vehicle.
  if(!this.occupied){this.hopState=undefined;this.controlJump=0;this.hopLaunch=undefined;}
  if(this.wheelRoll){
   this.previousWheelAngles=this.wheelPoses.map(p=>p.rotation);
   if(this.quad)this.previousQuadHeights=this.quadHeights.slice();
  }
  this.clumpAlpha.step(dt);
  // ProcessDelayedExplosion, which CBike::ProcessControl runs too, whether or not the body is in the world: a blast's
  // victim carried out of range still goes up on time.
  if(stepBombTimer(this,dt*50))this.blowUp(this.bombDetonatedByPlayer);
  // A scripted CREATE_CAR can warp the rider in before the first WAIT.
  // Its asynchronous road placement is not a parked physics frame.
  const placing=this.missionCar&&!!this.settleSpawnGround;
  const awaitingGround=this.settleSpawnGround?.()===false;
  let at=this.body.translation();
  const focus=this.sim.worldFocus??this.sim.player.position;
  const frozen=syncFrozenVehicle(this.body,this.frozen),nearby=withinBikePhysicsRange(at,focus);
  const recorded=usesRecordingMotion(this.body,this.recordingSlot)||carriedByRecording(this.body);
  const held=this.sim.holdVehicleForScene?.(at,this.playersVehicle,this);
  const inRange=!held&&!awaitingGround&&bikeRoadPhysics(this,this.sim,nearby);
  // SwitchBetweenPhysicsAndGhost (3d3a2c–78) places the bike on the
  // streamed road before checking its tyres. The centre ray alone can
  // start below that road and keep the rider on the path link forever.
  if(this.onGhostRoad&&inRange&&this.canUseGhostRoad()&&(this.sim.collisionLoaded?.(at.x,at.z)??true)
    &&this.placeOnRoadProperly(this.sim.isScriptGround)){
   at=this.body.translation();
   this.groundCheck={seconds:.1,loaded:true};
  }
  const active=recorded||inRange&&this.collisionLoaded(dt),road=this.scriptGhostRoad;
  const ghostRoad=road!==undefined&&!active&&this.canUseGhostRoad()?road:undefined;
  this.onGhostRoad=ghostRoad!==undefined;
  this.body.setEnabled(recorded?this.sim.vehicleInArea?.(this)!==false:active);
  setVehicleRenderRange(this,nearby||recorded);
  // CBike::ProcessControlInputs (iOS 0x1004563f0–0x100456420) eases
  // forward lean with the same time step and gain as horizontal steering.
  const balance=active&&!frozen&&!recorded&&!this.quad;
  if(balance&&this.occupied&&!this.scriptDriven&&!input.disabled&&!this.wrecked&&this.sim.player.health>0){
   this.setRiderForward(rawSteerTowards(this.riderForward,input.leanForward??0,dt));
  }else if(balance&&this.motorbike&&!placing&&(!this.occupied||this.scriptDriven)){
   // CBike::ProcessControl (0x6b6aa8, 0x6b6d54). An unattended
   // motorcycle off its stand uses the bike row. AI riders and the
   // stand use the vehicle row. Player lean only moves the COM fore/aft.
   const vehicleHeight=hasDriver||this.autopilot||this.scriptDriven||this.onSideStand;
   this.setRiderForward(0,vehicleHeight?this.assets.handling.values.centerOfMassZ:this.assets.bike.noPlayerCOMz);
  }else if(this.riderForward)this.setRiderForward(0);
  if(!active||frozen||!this.occupied||input.disabled)this.hopFront=this.hopRear=0;
  if(!active||frozen)this.quadDrive=undefined;
  if(!active&&(this.bikeContactFrame||this.tyreStates?.some(Boolean)))this.clearSuspensionContacts();
  if(!active||frozen||recorded||!hasDriver)this.kerbTravel=0;
  this.previousKerbTravel=this.kerbTravel;
  if(this.kerbTravel>0)this.kerbTravel*=Math.exp(-22*dt);
  if(!active&&ghostRoad===undefined)return;
  this.previous={...this.body.translation()};this.previousRotation={...this.body.rotation()};
  if(frozen)return;
  this.wheelStepSeconds=dt;
  // Attached to another vehicle (ATTACH_CAR_TO_CAR): a kinematic body the host sets on it after the step.
  if(this.body.bodyType()===RAPIER.RigidBodyType.KinematicPositionBased){this.clearSuspensionContacts();return;}
  // A playback without car AI owns the body (bDisableCollisionForce, a velocity-driven body here): the bike's own
  // pedals and balance would fight the recording's speeds.
  if(recorded){this.clearSuspensionContacts();return;}
  // SkipPhysics still reaches the fire clock (CBike 6b714c/71f4, quad 6a804c).
  // Keep burnTimer in seconds for the host, but count whole ms per game frame.
  if(!this.onFire)this.burnTimer=0;
  else if(gameFrameDue!==false){
   const ms=Math.round(this.burnTimer*1000)+Math.trunc((gameFrameDue===undefined?dt:1/30)*1000);
   this.burnTimer=ms/1000;
   if(ms>5000)this.blowUp();
  }
  if(this.skipPhysics(dt)){this.parkedBeforeStep=true;this.standLean(dt);return;}
  this.playerPedals=this.wrecked||input.disabled?undefined:input.pedals;
  this.throttle=this.wrecked||input.disabled?0:input.throttle;
  this.brake=input.brake;
  if(input.native&&!this.quad){
   // CBike and CBmx call SteerAICarWithPhysics directly (iOS 0x10045449c,
   // 0x100458ff0). autopilotInput already converted its wheel angle to a
   // fraction of lock. Keep that command out of the next rider's pad state.
   this.rawSteer=0;
   this.steer=input.steer;
  }else{
   // Pad input approaches the requested deflection by a fifth per native
   // step. CBike uses it linearly (0x100456178), the quad squares it.
   this.rawSteer=rawSteerTowards(this.rawSteer,input.steer,dt);
   this.steer=this.quad?steerFraction(this.rawSteer):bikeSteerFraction(this.rawSteer);
  }
  // CBmx runs CBike's steering before applying pedal forces. Keep the front
  // contact separate so the rear wheel alone can't enable road steering.
  // One contact sample per axle for drive, braking, steering, weight
  // transfer, lean and sound. Riding level can leave one wheel in the air.
  const tyres=bicycle&&!this.onGhostRoad?{front:this.tyreSupport(1,sources),rear:this.tyreSupport(-1,sources)}:undefined;
  if(tyres&&this.occupied&&!input.disabled){
   // The animation can finish just after rolling over a lip. Only its
   // callback uses contact history. Steering and grip use the live rays.
   this.hopFront=stepNativeBikeContactTimer(this.hopFront,!!tyres.front,dt*50);
   this.hopRear=stepNativeBikeContactTimer(this.hopRear,!!tyres.rear,dt*50);
  }
  const hopCutsDrive=this.bunnyHop(dt,!!input.hop,input.disabled);
  const h=this.assets.handling.values,rotation=this.body.rotation(),v=this.body.linvel();
  // A jump-on keeps the unoccupied bike awake. Its rear wheel
  // still gets the abandoned BMX handbrake until it picks up speed.
  if(bicycle&&!hasDriver&&this.mountTimer>0&&!input.native)this.brake=this.onSideStand||bmxMountHandbrake(v);
  const ghostYaw=ghostRoad===undefined?undefined:Math.atan2(2*(rotation.x*rotation.z+rotation.w*rotation.y),1-2*(rotation.x**2+rotation.y**2));
  const q=ghostYaw===undefined?rotation:{x:0,y:Math.sin(ghostYaw/2),z:0,w:Math.cos(ghostYaw/2)};
  // CAutomobile::ProcessControl for the quad and CBike::ProcessControlInputs for the rest: the player's bike with the
  // controls disabled is held to 0.28 units a frame.
  if(input.disabled){const f=controlsOffSpeedScale(Math.hypot(v.x,v.y,v.z));if(f<1){v.x*=f;v.y*=f;v.z*=f;}}
  const nativeMotorcycle=ghostRoad===undefined&&this.suspensionLines.length>0;
  const forward=rotate(q,{x:0,y:0,z:-1});
  const pressures=this.pedalPressures,accelerate=Math.round(pressures.accelerate*255),brake=Math.round(pressures.reverse*255);
  let airCoefficient=this.scriptAirResistance??(ghostRoad===undefined?this.bikeAirResistance:undefined);
  if(nativeMotorcycle&&this.occupied&&!this.scriptDriven&&this.riderAnimation&&airCoefficient!==undefined){
   const speed=(v.x*forward.x+v.y*forward.y+v.z*forward.z)/50;
   const gas=bikePedals({accelerate,brake,forwardSpeed:speed,bmx:false,controlsDisabled:!!input.disabled}).gas;
   const tuck=bikeRiderTuck(this.riderAnimation.associations,speed,gas,dt*50,cullAirResistance.multiplier>1);
   if(tuck){
    airCoefficient=Math.fround(airCoefficient*tuck.drag);
    const delta=tuck.thrust*50;
    v.x+=forward.x*delta;v.y+=forward.y*delta;v.z+=forward.z*delta;
   }
  }
  const gravity=this.scriptGravityDisabled?0:NATIVE_GRAVITY_MS2;
  let verticalSpeed=ghostRoad===undefined?v.y-gravity*dt:0,airTurn:WorldPoint|undefined;
  if(airCoefficient!==undefined){
   // CPhysical applies drag after gravity in native 50 Hz units.
   const w=this.body.angvel(),turn={x:w.x/50,y:-w.z/50,z:w.y/50};
   const damped=this.quadDrive&&this.occupied&&!this.scriptDriven
    ?dampQuadTurn(turn,nativeBikeVector(rotate(q,{x:1,y:0,z:0})),nativeBikeVector(rotate(q,{x:0,y:0,z:-1})),dt*50,
      this.quadDrive.compression,this.quadDrive.wheelFrame.drivetrain.contacts,this.pitchTargets)
    :turn;
   const air=nativeAirResistance({x:v.x/50,y:-v.z/50,z:verticalSpeed/50},damped,dt*50,airCoefficient,cullAirResistance.multiplier);
   v.x=air.linear.x*50;v.z=-air.linear.y*50;v.y=verticalSpeed=air.linear.z*50;airTurn=browserBikeSpeed(air.angular);
  }
  // Turning out from alongside a kerb, the tyre surface touches the
  // pavement before the axle is above it. Keep that support while
  // climbing or gravity pushes the bike back against the vertical face.
  let sideLift=0;
  // Coasting into a kerb still rolls the front tyre over its lip.
  // Restrict stationary starts to pedalling and never lift a parked bike.
  const rolling=v.x*forward.x+v.z*forward.z>.5;
  if(tyres&&(this.occupied||this.autopilot)&&Math.abs(this.steer)>.15&&
     (rolling||this.pedalPressures.accelerate>0&&!this.brake)&&v.y<=.1&&Math.abs(forward.y)<.35){
   const side=Math.sign(this.steer)/Math.hypot(forward.x,forward.z);
   for(let index=0;index<BICYCLE_AXLES.length;index++){
    const axle=BICYCLE_AXLES[index];
    const edge=this.pavementEdge(at,q,index,-forward.z*side,forward.x*side,true);
    if(!edge)continue;
    sideLift=Math.max(sideLift,edge.clearance+.02);
    tyres[axle]={...edge.normal,groundSpeed:{x:0,y:0,z:0}};
   }
  }
  const frontTyre=tyres?.front,rearTyre=tyres?.rear,support=frontTyre??rearTyre;
  // A raised wheel rotates the frame, not the road. Pedalling and braking
  // still change velocity along the contact plane.
  // After a fall the bike can skid on one tyre. Coasting resistance
  // must still act along the road, even when the frame points straight up.
  // On a grade transition the two tyres can straddle different
  // planes. Project pedal force onto their bisector so the front
  // contact alone cannot kick the bike up or drive it into the road.
  let direction=forward;
  if(support&&(this.riderForward||!frontTyre||!rearTyre||!hasDriver)){
   direction=bicycleRoadDirection(forward,support,v);
  }else if(frontTyre&&rearTyre&&Math.min(frontTyre.y,rearTyre.y)>.83&&Math.min(frontTyre.y,rearTyre.y)<.995){
   // Preserve rider balance on steep banks and the existing wheelie
   // controller on level ground. This case covers grades of 10–67%.
   const x=frontTyre.x+rearTyre.x,y=frontTyre.y+rearTyre.y,z=frontTyre.z+rearTyre.z;
   const length=Math.hypot(x,y,z);
   direction=bicycleRoadDirection(forward,{x:x/length,y:y/length,z:z/length},v);
  }
  const speed=v.x*direction.x+v.y*direction.y+v.z*direction.z;
  // Prepared native per-step magnitudes become browser per-second rates at 50 Hz (×50 units × 50 steps).
  const top=this.assets.handling.maxFlatVelocity*50,reverse=this.assets.handling.maxReverseVelocity*50;
  const accelRate=h.engineAcceleration*2500,brakeRate=h.brakeDeceleration*2500;
  let want=speed,gas=this.throttle,braking=this.brake?1:0,nativeBrake=0,burnout=false;
  const engineOn=this.engineOn;
  const ai=this.wrecked||input.disabled?undefined:input.native;
  if(ai){
   this.gasPedal=gas=ai.gas;nativeBrake=ai.brake;braking=Math.max(nativeBrake,this.brake?1:0);
  }else if(this.quad&&this.engineBroken&&!input.disabled){
   this.gasPedal=gas=0;nativeBrake=braking=Math.fround(.05);this.brake=false;
  }else if(this.quad){
   // The reverse button brakes a rolling quad and only reverses it once it has all but stopped.
   const pedals=nativePedals({accelerate,brake,forwardSpeed:speed/50,previousGas:this.gasPedal,
    automaticallyHandbrake:!!input.disabled,handbrake:this.brake,engineOn,drowning:false,driveByAim:false,rightShoulder:0,leftShoulder:0,unloadModel:false,forwardAllowed:true,reverseAllowed:true});
   this.gasPedal=gas=pedals.gas;nativeBrake=pedals.brake;burnout=pedals.burnout;braking=Math.max(pedals.brake,pedals.handbrake?1:0);
  }else{
   // CBike::ProcessControlInputs's pedals: the reverse button brakes a bike rolling forward (and the throttle one
   // rolling back), and reverses it only from all but a standstill; the handbrake is the brake button.
   const pedals=bikePedals({accelerate,brake,forwardSpeed:speed/50,bmx:!this.motorbike,controlsDisabled:!!input.disabled});
   gas=pedals.gas;nativeBrake=pedals.brake;burnout=pedals.burnout;braking=Math.max(pedals.brake,this.brake||pedals.handbrake?1:0);
  }
  this.brakePedal=nativeBrake;
  const playerPedalling=bicycle&&this.occupied&&!this.scriptDriven&&this.sim.player.health>0;
  if(playerPedalling){
   const player=this.sim.player,held=!!input.sprint&&!input.disabled;
   const state={energy:player.stamina,buttonSpeed:player.sprintButtonSpeed,steer:this.steer*h.steeringLock*Math.PI/180,gas,brake:nativeBrake,boost:false,coefficient:this.pedalCoefficient};
   stepBmxPlayerPedals(state,{accelerate,reverse:brake,acceleratePressed:accelerate>0&&!this.accelerateHeld,held,justPressed:input.sprintJustPressed??(held&&!player.sprintInputHeld),capacity:this.sim.playerSprintCapacity(),fastBlend:this.bicycleRider?.fastBlend,neverTired:!!this.sim.neverTired?.(),adrenaline:player.adrenaline>0,sprintDisabled:input.sprintDisabled},dt*50);
   this.accelerateHeld=accelerate>0;player.sprintInputHeld=held;player.stamina=state.energy;player.sprintButtonSpeed=state.buttonSpeed;player.sprintExhausted=state.energy<=0&&state.buttonSpeed<=0;
   this.playerBoost=state.boost;this.pedalCoefficient=state.coefficient;gas=state.gas;
   this.playerCyclingFrame={gas,boost:state.boost,velocity:[v.x/50,-v.z/50,v.y/50]};
   // The native decision snaps tiny steering angles to zero before testing straight acceleration.
   if(state.steer===0)this.steer=0;
  }else if(bicycle&&hasDriver&&!this.onGhostRoad){
   this.pedalCoefficient=stepBmxDriverPedals(this.pedalCoefficient,ai?.bmxPedalBurst,dt*50,this.useCarCheats);
  }
  // Sprint memory can restore gas after the physical pedal is released.
  // Apply the hop gate to the resolved drive, leaving service braking live.
  const poseBlocksPower=hopCutsDrive||bicycle&&hasDriver&&!this.onGhostRoad&&(gas!==0||this.pedalCoefficient>5)
   &&this.bicycleRider&&bmxPedalPoseBlocksPower(this.bicycleRider.associations);
  if(poseBlocksPower)gas=0;
  // Rider associations read the vehicle's current pedal state, including script riders without an audio tick.
  this.gasPedal=Math.max(-1,Math.min(1,gas));
  // Sprint-button memory can keep the rider pedalling after the accelerator is released.
  if(this.motorbike&&Math.abs(gas)>.05)this.rideTime+=dt;
  const suspensionDown=this.suspensionLines.length&&!this.onGhostRoad?rotate(q,{x:0,y:-1,z:0}):undefined;
  const rearContactBeforeStep=(this.bikeContactFrame?.rear??0)>0;
  const springContacts=suspensionDown&&this.sampleSuspension(at,q,suspensionDown,dt,sources);
  const motorcycleContacts=nativeMotorcycle?this.bikeContactFrame:undefined;
  const motorcycleAirborne=!!motorcycleContacts&&motorcycleContacts.front+motorcycleContacts.rear===0;
  // Air steering rotates the frame. Only tyre contact can redirect travel or
  // transmit drive and braking forces. Gravity and drag are already in v.
  const bicycleAirborne=!!tyres&&!support;
  const drivenMotorcycle=(this.occupied||this.autopilot)?motorcycleContacts:undefined;
  let thrust=0;
  // CBmx delegates to CBike::ProcessControl. Feed the shifted drive
  // increment to the rear contact, separately from the pedal impulse.
  const bikeTransmission=!!tyres||!!motorcycleContacts;
  const quadPhysics=this.quad&&!this.onGhostRoad&&this.body.isDynamic()&&dt*50<=3;
  if(bikeTransmission){
   const transmission=stepNativeBikeTransmission(this.assets.handling,this.gear,{velocity:speed/50,throttle:this.gasPedal,timeStep:dt*50,
    cheat:CHEATS.isActive('perfectHandling')?'perfect':'none'});
   this.gear=transmission.state.gear;thrust=transmission.acceleration;
  }else if(!quadPhysics&&(this.occupied||this.autopilot)&&dt*50<=3){
   // Off-screen vehicles on a synthetic road use the simple
   // speed controller below, but still need a gear for audio and poses.
   this.gear=stepNativeTransmission(this.assets.handling,{gear:this.gear},{
    velocity:speed/50,throttle:this.gasPedal,timeStep:dt*50,hasDriveWheelContact:false,
   }).state.gear;
  }
  if(!quadPhysics&&!tyres&&!motorcycleAirborne&&!drivenMotorcycle){
   // CQuadBike delegates power to CAutomobile's engine gate. CBike still calculates drive from the pedals.
   if((!this.quad||engineOn)&&(motorcycleContacts?gas!==0:Math.abs(gas)>.05)){
    if(motorcycleContacts){if(motorcycleContacts.rear>0)want+=thrust*50;}
    else if(gas>0){
     // Preserve overspeed on the synthetic road until the bike slows down.
     const driveLimit=bicycle?Math.max(top,speed):top;
     want=Math.min(driveLimit,speed+accelRate*dt*gas);
    }else want=Math.max(reverse,speed+accelRate*dt*gas);
   }else want=speed>0?Math.max(0,speed-COAST_DECEL*dt):Math.min(0,speed+COAST_DECEL*dt);
   if(braking>0){
    // A braking wheel receives no transmission thrust.
    const change=brakeRate*dt*braking;
    want=speed>0?Math.max(0,speed-change):Math.min(0,speed+change);
   }
  }
  const requestedSteer=this.steer,lock=h.steeringLock*Math.PI/180;
  const player=this.occupied&&!this.scriptDriven;
  // CBmx::ProcessAI applies its extra pedal impulse before CBike resolves
  // each wheel. A held handbrake acts on that impulse too.
  let pedalImpulse=0;
  if(rearTyre&&hasDriver&&!poseBlocksPower&&this.pedalCoefficient>5&&this.rearPedalContact(at,q,rearTyre)){
   const power=playerPedalling?(WorldBike.playerPedalPower?.()??bmxPlayerPedalPower(0,100,0,0)):this.useCarCheats?1.25:1;
   const delta=bmxPedalVelocityDelta({x:direction.x,y:-direction.z,z:direction.y},{x:v.x/50,y:-v.z/50,z:v.y/50},this.assets.handling.maxFlatVelocity,h.mass,dt*50,power);
   pedalImpulse=(delta.x*direction.x-delta.y*direction.z+delta.z*direction.y)*50;
  }
  let wheelAngle=lock*requestedSteer;
  if(motorcycleContacts||bicycle){
   const f=Math.fround,nativeLock=f(f(h.steeringLock*f(Math.PI))/180);
   const ratios=motorcycleContacts?.ratios;
   // All three pedal bike handling rows have a slipSteer multiplier of 1.
   const rearGroup=ratios&&this.road?.records?.get(this.lineMaterials[ratios[2]<ratios[3]?2:3])?.adhesionGroup;
   const frontContact=motorcycleContacts?motorcycleContacts.front>0:!!frontTyre;
   // The native wheel angle is positive left (0x1004563b0). Lean stays
   // positive right. Extra lock applies when steering out of the lean.
   wheelAngle=-bikeSteeringAngle({requested:f(f(-requestedSteer)*nativeLock),previous:-this.previousSteer*lock,
    lean:this.lean,lock:nativeLock,velocityX:v.x/50,velocityY:-v.z/50,forwardSpeed:speed/50,timeStep:dt*50,player,
    frontContact,tarmacAdhesion:this.tarmacAdhesion,
    rearLoose:player&&frontContact&&speed>.5&&(rearGroup==='LOOSE'||rearGroup==='SAND'),
    traction:h.tractionMultiplier,speedSteer:this.assets.bike.speedSteer,slipSteer:this.assets.bike.slipSteer});
   this.steer=lock>0?wheelAngle/lock:0;
  }else if(!quadPhysics){
   wheelAngle*=1+(this.assets.bike.speedSteer-1)*Math.min(1,Math.abs(speed)/15);
  }
  const steerAngle=-wheelAngle;
  const freeTurn=quadPhysics||(motorcycleContacts?motorcycleContacts.front===0:bicycle?bicycleAirborne:!this.wheelsDown()&&!this.wheelsDown(.5)&&!this.wheelsDown(-.5));
  // collisionKnockOff records a solver impulse after the previous step.
  // Only that step has a pre-impact turn to separate from the new spin.
  let yaw=tyres?bicycleHeadingRate(forward,airTurn??this.body.angvel(),this.lastCollisionSeconds===0?this.stepTurn:undefined)
   :freeTurn?(airTurn??this.body.angvel()).y
   :Math.max(-2.5,Math.min(2.5,speed*Math.tan(steerAngle)/KINEMATIC_WHEELBASE));
  // A burnout pivots on the front tyre even with no forward travel.
  // Carry its spin into the next step instead of resetting it to speed / radius.
  const pivot=drivenMotorcycle&&burnout&&!this.brake;
  if(pivot)yaw=this.body.angvel().y;
  if(freeTurn){
   // A ridden CBmx can keep turning with the stick in the air (CBmx::ProcessAI, iOS 0x100458ddc).
   if(bicycle&&this.occupied){
    const x=Math.max(-1,Math.min(1,input.steer)),spin=yaw/50;
    if(spin<BMX_AIR_SPIN_CAP&&x<0||spin>-BMX_AIR_SPIN_CAP&&x>0)yaw-=BMX_AIR_SPIN_RATE*x*dt*50*50;
   }
  }
  const preserveMomentum=quadPhysics||drivenMotorcycle||motorcycleAirborne||bicycleAirborne;
  const linear={x:v.x,y:verticalSpeed,z:v.z};
  if(tyres){
   // CBmx adds its pedal impulse before the wheels. CBike then applies
   // transmission thrust, rolling resistance and side grip at the contacts.
   linear.x+=pedalImpulse*direction.x;linear.y+=pedalImpulse*direction.y;linear.z+=pedalImpulse*direction.z;
   const motion=this.stepBikeTyres(dt,q,forward,
    {linear:nativeBikeSpeed(linear),angular:{x:0,y:0,z:Math.fround(yaw/50)}},nativeBikeVector(rotate(q,this.body.localCom())),
    tyres,{steering:steerAngle,thrust,brake:nativeBrake,handbrake:this.brake||!!input.disabled,
     player,accelerating:hasDriver&&accelerate!==0});
   Object.assign(linear,browserBikeSpeed(motion.linear));
   yaw=motion.angular.z*50;
   // CBike applies wheelie steering after tyre forces. The rear wheel
   // reacts to that angular impulse on the following physics step.
   if(rearTyre&&!frontTyre&&forward.y>0&&player){
    const gain=this.assets.bike.wheelieSteer;
    yaw=bicycleWheelieYaw(yaw,steerAngle,gain,dt);
    // CBike 0x1004541b8: the sideways force contains speed twice.
    const right=rotate(q,{x:1,y:0,z:0});
    const side=(linear.x**2+linear.y**2+linear.z**2)*.01*dt*steerAngle*gain;
    linear.x+=side*right.x;linear.y+=side*right.y;linear.z+=side*right.z;
   }
   want=linear.x*direction.x+linear.y*direction.y+linear.z*direction.z;
  }else if(!preserveMomentum){
   linear.x=forward.x*want;linear.z=forward.z*want;
  }
  // Braking into a turn still carries the front wheel over low edges.
  // A rigid tyre catching there can spin the frame across the road.
  const canClimb=gas>.05||sideLift>0||bicycle&&rolling;
  if(!springContacts&&(!tyres||rearTyre)&&!this.onGhostRoad&&canClimb&&speed>-.5&&!this.quad&&(this.occupied||this.autopilot)){
   // A successful kerb lift replaces the tyre's contact with the step.
   // The solver can no longer stop that fall. Carrying the downward speed
   // through successive lifts pins a slow bicycle against the kerb.
   if(sideLift>0){
    this.clearKerb(at,sideLift);
    linear.y=Math.max(0,linear.y);
   }else if(this.stepUp(forward,Math.max(0,speed)*dt)&&bicycle)linear.y=Math.max(0,linear.y);
  }
  const roll=this.quad||this.wrecked?0:
   this.occupied||this.autopilot?uprightRollRate(q,forward):
   this.mountTimer>0?mountRollRate(q,forward,airTurn??this.body.angvel(),dt):0;
  // With the front wheel clear, an empty motorcycle can turn freely. Keep
  // its complete turn after air resistance. On its side the pitch axis
  // is vertical, so adding pitch to world yaw would count spin twice.
  const tumbling=!!motorcycleContacts&&freeTurn&&!hasDriver&&this.abandoned;
  const angular=quadPhysics||tumbling?{...(airTurn??this.body.angvel())}:{x:forward.x*roll,y:yaw+forward.y*roll,z:forward.z*roll};
  // A neutral rider still has pitch momentum in flight. The support
  // rays can touch for a step or two after the release callback fires.
  const hop=this.hopState?.animation;
  if(tyres&&(this.riderForward||player&&(bicycleAirborne||hop?.released&&!hop.launchPending))){
   const right=rotate(q,{x:1,y:0,z:0});
   const pitch=this.bicyclePitch({q,forward,right,velocity:v,front:!!frontTyre,rear:!!rearTyre,
    gas,brake:nativeBrake,brakingDelta:nativeBrake>0&&speed>0?want-speed:0,dt});
   angular.x+=right.x*pitch;angular.y+=right.y*pitch;angular.z+=right.z*pitch;
  }else if(support&&hasDriver&&support.y>0){
   // Keep damped pitch from the wheels only while it brings the frame
   // closer to the road tangent. A positive pitch raises the nose, so
   // the signed slope error and the correction must have opposite signs.
   // Keeping the rebound away from the road also amplifies small kerbs.
   const right=rotate(q,{x:1,y:0,z:0}),turn=this.body.angvel();
   const pitch=(turn.x*right.x+turn.y*right.y+turn.z*right.z)*Math.exp(-6*dt);
   const tilt=forward.x*support.x+forward.y*support.y+forward.z*support.z;
   if(pitch*tilt<0){
    angular.x+=right.x*pitch;angular.y+=right.y*pitch;angular.z+=right.z*pitch;
   }
  }
  let beforeTyres=nativeBikeSpeed(v);
  if(springContacts&&suspensionDown){
   const right=rotate(q,{x:1,y:0,z:0});
   const centerOfMass=nativeBikeVector(rotate(q,this.body.localCom()));
   if(!tumbling){
    const turn=this.body.angvel();
    const pitch=player&&motorcycleContacts
     ?this.dampedPitch(q,right,forward,turn,centerOfMass,motorcycleContacts.ratios,rearContactBeforeStep,dt)
     :turn.x*right.x+turn.y*right.y+turn.z*right.z;
    angular.x+=right.x*pitch;angular.y+=right.y*pitch;angular.z+=right.z*pitch;
   }
   const loadedSprings=springContacts.some(Boolean);
   if(loadedSprings||drivenMotorcycle){
    let motion:MotorcycleMotion={linear:nativeBikeSpeed(linear),angular:nativeBikeSpeed(angular)};
    if(loadedSprings){
     motion=stepNativeBikeSuspension({...motion,centerOfMass,down:nativeBikeVector(suspensionDown),contacts:springContacts,
      mass:h.mass,turnMass:h.turnMass,forceLevel:h.suspensionForce,bias:h.suspensionBias,damping:h.suspensionDamping,timeStep:Math.fround(dt*50)});
     Object.assign(angular,browserBikeSpeed(motion.angular));
    }
    // Suspension travel alone is not a cornering force.
    beforeTyres=motion.linear;
    // CBike applies both tyre forces to the motion already updated by the springs.
    if(drivenMotorcycle)motion=this.stepBikeTyres(dt,q,forward,motion,centerOfMass,drivenMotorcycle,
     {steering:steerAngle,thrust,brake:nativeBrake,handbrake:this.brake||!!input.disabled,burnout:burnout&&!this.brake,player});
    if(pivot)angular.y=motion.angular.z*50;
    Object.assign(linear,browserBikeSpeed(motion.linear));
    if(player&&drivenMotorcycle){
     const {front,rear}=drivenMotorcycle,skill=WorldBike.ridingSkill?.()??0;
     const velocity=Math.hypot(v.x,v.y,v.z);
     // CBike::ProcessControl applies the balance correction on one axle
     // even with no rider lean (PC Bike.cpp:2040-2087).
     let impulse=this.balancePitch(!!front,!!rear,forward.y,Math.hypot(linear.x,linear.y,linear.z),skill,dt);
     if(this.riderForward){
      // Only the additional torque from the shifted centre of mass.
      const delta=browserBikeSpeed(motion.angular);
      impulse+=(delta.x-angular.x)*right.x+(delta.y-angular.y)*right.y+(delta.z-angular.z)*right.z;
      impulse+=motorcycleLeanImpulse(this.assets.bike,this.riderForward,velocity,gas,nativeBrake,this.brake,!!(front||rear),skill,dt);
     }
     angular.x+=right.x*impulse;angular.y+=right.y*impulse;angular.z+=right.z*impulse;
     if(rear&&!front&&forward.y>0){
      // The unit lever is along the frame. Its cross product with right
      // turns around the bike's own up axis, even with the nose high.
      const gain=this.assets.bike.wheelieSteer,turn=bicycleWheelieYaw(0,steerAngle,gain,dt);
      angular.x-=suspensionDown.x*turn;angular.y-=suspensionDown.y*turn;angular.z-=suspensionDown.z*turn;
      const side=(linear.x**2+linear.y**2+linear.z**2)*.01*dt*steerAngle*gain;
      linear.x+=side*right.x;linear.y+=side*right.y;linear.z+=side*right.z;
     }else if(front&&!rear&&forward.y<0){
      // CBike::ProcessControl (PC Bike.cpp:2089-2094). The stoppie
      // rudder uses a horizontal arm measured from the model origin.
      const r=nativeBikeVector(right),v=motion.linear,length=Math.hypot(r.x,r.y);
      if(length>0){
       const force=-(r.x*v.x+r.y*v.y+r.z*v.z)*h.turnMass*dt*50*.05;
       const delta=nativeForceVelocityDelta({point:{x:r.y/length,y:-r.x/length,z:0},centerOfMass,
        force:{x:r.x*force,y:r.y*force,z:r.z*force},mass:h.mass,turnMass:h.turnMass});
       const turn=browserBikeSpeed(delta.angular);
       angular.x+=turn.x;angular.y+=turn.y;angular.z+=turn.z;
      }
     }
    }
   }
  }
  this.body.setLinvel(linear,!this.onGhostRoad);
  this.body.setAngvel(angular,!this.onGhostRoad);
  if(quadPhysics){
   const wheelSteer=this.driveQuad(dt,steerAngle,player,this.brake||!!input.disabled||this.parkingBrake,burnout,sources);
   this.steer=lock>0?-wheelSteer/lock:0;
   if(this.sim.cheatFlight){
    const status=this.scriptStatus??(player?0:hasDriver?3:4),airborne=Object.values(this.quadDrive!.compression).every(n=>n===1);
    stepCheatFlight(this.sim.cheatFlight,this,dt,'car',status,airborne,input.disabled);
   }
   want=this.speed();
  }
  // CPhysical::ApplySpeed: an abandoned bike lying on its side (|up.z| < 0.707) that is all but still (move speed
  // under 0.05, turn speed under 0.01 a frame) has its move speed halved every frame.
  if(!this.occupied&&!this.quad){const up=rotate(q,{x:0,y:1,z:0}),m=this.body.linvel(),w=this.body.angvel();
   if(Math.abs(up.y)<.707&&(m.x*m.x+m.y*m.y+m.z*m.z)/2500<.0025&&(w.x*w.x+w.y*w.y+w.z*w.z)/2500<.0001){const k=Math.pow(.5,dt*50);this.body.setLinvel({x:m.x*k,y:m.y*k,z:m.z*k},true);}}
  this.lastCollisionSeconds+=dt;
  if(!this.quad&&!this.standLean(dt)){
   const normal={x:0,y:0,z:0};
   if(motorcycleContacts){
    for(let i=0;i<this.suspensionTimers.length;i++){
     const n=(springContacts?.[i]??this.tyreContacts[i>>1])?.normal;
     if(n&&this.suspensionTimers[i]>0){normal.x+=n.x;normal.y+=n.y;normal.z+=n.z;}
    }
   }else if(support){
    normal.x=(frontTyre?.x??0)+(rearTyre?.x??0);
    normal.y=-(frontTyre?.z??0)-(rearTyre?.z??0);
    normal.z=(frontTyre?.y??0)+(rearTyre?.y??0);
   }else normal.z=1;
   const still=(this.bicycleRider??this.riderAnimation)?.associations.find(a=>a.identifier===195)?.amount??0;
   this.lean=stepBikeLean({previous:this.filteredLean,before:beforeTyres,after:nativeBikeSpeed(linear),
    right:bikeRoadRight(nativeBikeVector(forward),normal),steer:requestedSteer,step:dt*50,
    maximum:this.assets.bike.maxLean,decay:this.assets.bike.desLean,still,burst:this.audio.burst[0],
    mode:!hasDriver&&!this.autopilot?'empty':bicycleAirborne||motorcycleAirborne?'air':'ground'});
   // 0x100453fd8 and 0x100454234. Player only, both front contacts
   // released, rear still bearing weight and the nose above horizontal.
   const rearOnly=motorcycleContacts?motorcycleContacts.rear>0&&!motorcycleContacts.front:rearTyre&&!frontTyre;
   if(player&&rearOnly&&forward.y>0){
    const f=Math.fround;
    this.visibleLean=f(this.filteredLean+f(f(f(dt*50)*f(-.1))*f(steerAngle)));
   }
  }
  // CQuadBike::ProcessAI reads pad steering before CAutomobile limits
  // the actual front wheel angle at speed. Only the player updates lean.
  if(this.quad&&this.occupied){const f=Math.fround,full=f(f(this.assets.bike.fullAnimLean)*f(Math.PI/180));this.riderLean=quadRiderLean(this.riderLean,steerAngle,h.steeringLock,full,this.assets.bike.desLean,f(dt*50));}
  if(ghostRoad!==undefined&&ghostYaw!==undefined){
   // ApplySpeed on the synthetic road. Rapier handles the integration again once terrain collision is available.
   const angle=ghostYaw+yaw*dt;
   this.body.setTranslation({x:at.x+linear.x*dt,y:ghostRoad+this.roadClearance,z:at.z+linear.z*dt},false);
   this.body.setRotation({x:0,y:Math.sin(angle/2),z:0,w:Math.cos(angle/2)},false);
  }else this.floatOnWater(dt);
  this.stepVelocity={...this.body.linvel()};this.stepTurn={...this.body.angvel()};
  this.mountTimer=Math.max(0,this.mountTimer-dt);
  this.engine01=bicycle?Math.min(1,Math.abs(this.throttle)):Math.min(1,Math.abs(want)/Math.max(1,top));
  if(this.occupied||this.autopilot)this.stepWheelState(dt,speed,gas,braking,burnout&&!this.brake,bikeTransmission,tyres);
 }
 /** Shared CBike local pitch damper. The motorcycles have four line
  * ratios. The pedal bikes use the contacts of their two wheel spheres. */
 private dampedPitch(q:RAPIER.Rotation,right:WorldPoint,forward:WorldPoint,turn:WorldPoint,centerOfMass:WorldPoint,
  compression:BikeSuspensionLines,rearContact:boolean,dt:number){
  const motion=browserBikeSpeed(dampMotorcycleTurn({
   angular:nativeBikeSpeed(turn),right:nativeBikeVector(right),forward:nativeBikeVector(forward),
   up:nativeBikeVector(rotate(q,{x:0,y:1,z:0})),centerOfMass,turnMass:this.assets.handling.values.turnMass,
   timeStep:dt*50,compression,rearContact,skill:WorldBike.ridingSkill?.()??0,...this.pitchTargets,
  }));
  return motion.x*right.x+motion.y*right.y+motion.z*right.z;
 }
 private bicyclePitch({q,right,forward,velocity,front,rear,gas,brake,brakingDelta,dt}:{
  q:RAPIER.Rotation;right:WorldPoint;forward:WorldPoint;velocity:WorldPoint;front:boolean;rear:boolean;
  gas:number;brake:number;brakingDelta:number;dt:number;
 }){
  const h=this.assets.handling.values,handling=this.assets.bike,speed=Math.hypot(velocity.x,velocity.y,velocity.z);
  const com=rotate(q,this.body.localCom());
  const ratios:BikeSuspensionLines=[front?0:1,front?0:1,rear?0:1,rear?0:1];
  let pitch=this.dampedPitch(q,right,forward,this.body.angvel(),nativeBikeVector(com),ratios,rear,dt);
  // Brake force acts at the road, below the shifted COM. The contact
  // solver's free-sliding wheel spheres provide no longitudinal impulse.
  if(front&&brakingDelta<0){
   const {radius,center}=this.wheelSupports[0];
   const axle=rotate(q,{x:center.x,y:center.z,z:-center.y});
   pitch+=brakingDelta*(radius+com.y-axle.y)*h.mass/h.turnMass;
  }
  pitch+=bicycleLeanImpulse(handling,this.riderForward,speed,gas,brake,this.brake,front||rear,dt);
  return pitch+this.balancePitch(front,rear,forward.y,speed,WorldBike.ridingSkill?.()??0,dt);
 }
 private balancePitch(front:boolean,rear:boolean,nose:number,speed:number,skill:number,dt:number){
  if(front===rear||(rear?nose<=0:nose>=0))return 0;
  const target=rear?this.pitchTargets.wheelie:this.pitchTargets.stoppie;
  const stability=rear?this.assets.bike.wheelieStabMult:this.assets.bike.stoppieStabMult;
  return bicycleBalanceImpulse(target-nose,rear,stability,speed,skill,dt);
 }
 // CQuadBike::ProcessControl delegates to CAutomobile. Keep the same
 // FL, RL, FR, RR order as the damage manager throughout the tyre pass.
 private quadDrive?:ReturnType<typeof initialNativeVehicleState>;
 private driveQuad(dt:number,steer:number,player:boolean,handbrake:boolean,burnout:boolean,sources?:ReadonlyMap<number,InstalledCollisionSource>){
  const {body,assets:{handling},road,wetRoads}=this,h=handling.values,timeStep=dt*50;
  const state=this.quadDrive??=initialNativeVehicleState(),chassis=sampleNativeChassis(body);
  const p=body.translation(),lines=this.quadSuspension(),probe=this.quadProbes();
  const wheels={} as NativeSuspensionFrameInput['wheels'],surfaces={} as Record<CarWheel,WheelSurfaceInput>;
  const fallbackRoad:Parameters<typeof sampleNativeWheelFallbacks>[2]={};
  for(const [i,wheel] of NATIVE_CAR_WHEELS.entries()){
   const {lineLength,springLength,radius}=lines[wheel],front=wheel.startsWith('front');
   const contact=probe(wheel),hit=contact?.hit;
   const source=hit&&sources?.get(hit.collider.handle)?.source;
   const surface=source&&hit?nativeCollisionSurface(source,hit):undefined;
   if(surface)this.collisionLighting[i]=surface.light;
   const material=surface?.material??0,record=road?.records.get(material),burst=this.quadWheels.burst[i];
   const damage={burst,burstNoise:burst?(Math.random()*2-1)*.13:undefined};
   surfaces[wheel]=road&&record?nativeSurfaceGrip(material,road.records,road.rows,nativeWetGripByte(record.wetGrip),wetRoads,damage):
    {adhesiveLimit:this.tarmacAdhesion,wetMultiplier:1,offRoad:false,...damage};
   const forwardSpeed=chassis.forwardSpeed;
   const fraction=nativeGroundCompression({compression:hit?Math.min(1,hit.timeOfImpact/lineLength):1,springLength,lineLength,wheelRadius:radius,
    status:burst?'burst':'normal',burstSample:burst?Math.floor(Math.random()*burstCompressionRandomUpper(forwardSpeed)):undefined,
    sandGroup:record?.adhesionGroup==='SAND',railTrack:material===178,rhino:false,forwardSpeed,wetRoads,handlingFlags:h.handlingFlags,
    rotation:state.rotation[wheel],wheelSpeed:state.wheelSpeed[wheel],timeStep});
   const compression=state.compression[wheel]=nativeSuspensionCompression(fraction,springLength,lineLength);
   if(!contact||!hit||compression>=1){
    // Fallback contacts last at most four native time units. A wheel's
    // current line end follows the chassis even when it has left the road.
    fallbackRoad[wheel]={normal:{x:0,y:0,z:1},groundSpeed:{x:0,y:0,z:0}};
    continue;
   }
   const {point}=contact;
   const ground=hit.collider.parent()?.velocityAtPoint({x:p.x+point.x,y:p.y+point.y,z:p.z+point.z});
   wheels[wheel]={compression,point:nativeBikeVector(point),normal:nativeBikeVector(hit.normal),
    groundSpeed:ground?nativeBikeSpeed(ground):{x:0,y:0,z:0},forceLevel:h.suspensionForce,
    bias:front?h.suspensionBias:1-h.suspensionBias,damping:h.suspensionDamping};
  }
  state.wheelFrame.drivetrain.transmission.gear=this.gear;
  const result=stepNativeSuspendedWheelFrame(handling,state.wheelFrame,{
   suspension:{...chassis,mass:h.mass,turnMass:h.turnMass,timeStep,mode:'normal',makeMassTwiceAsBig:false,frameLimit:1,springLimitMultiplier:2,wheels},
   forward:chassis.forward,fallback:sampleNativeWheelFallbacks(body,lines,fallbackRoad,chassis),
   steeringControl:{angle:steer,secondAngle:0,right:chassis.right,playerStatus:player,tarmacAdhesion:this.tarmacAdhesion},
   tires:{compression:state.compression,engineEnabled:this.engineOn,timeStep,throttle:this.gasPedal,velocityFrequency:state.velocityFrequency,playerControlled:player,
    vehicleGrip:{physicsStatus:!player,carTraction:state.carTraction,perfectHandling:CHEATS.isActive('perfectHandling'),extraPerfectHandling:false,
     extraHandlingNitros:false,isPlayerVehicle:player,vortex:false,vortexAccelerationBrakeStatus:0},
    wheelParameters:{surfaces,brakePedal:this.brakePedal,coastBrake:nativeCoastBrake(.9,h.mass,'car'),handbrake,burnout,
     tireTemperature:state.tireTemperature,wheelDamageEffect:.5,playerCollisions:player}}
  },false);
  applyNativeWheelDeltas(body,result.motions);
  state.wheelFrame=result.state;state.tireTemperature=result.tires.tireTemperature;
  this.gear=result.state.drivetrain.transmission.gear;
  for(const [i,wheel] of NATIVE_CAR_WHEELS.entries()){
   this.quadWheels.counts[i]=result.state.drivetrain.contacts[wheel];
   this.quadWheels.states[i]=result.state.wheels[wheel];
  }
  return result.steering!.frontLeft;
 }
 private stepWheelState(dt:number,speed:number,gas:number,braking:number,burnout:boolean,bikeTransmission:boolean,
  tyres?:{front:WorldPoint|undefined;rear:WorldPoint|undefined}){
  const a=this.audio,front=Number(tyres?!!tyres.front:this.wheelsDown(.5)),rear=Number(tyres?!!tyres.rear:this.wheelsDown(-.5));
  const timeStep=dt*50,locked=braking>.5&&rear&&Math.abs(speed)>.04*50;
  let rate:number;a.driveOnGroundLastFrame=a.driveOnGround;
  if(this.quad){
   // CAutomobile::ProcessControl's rate over four wheels: a driven wheel off the ground under more than half gas races.
   const q=this.quadWheels,drive=this.assets.handling.values.driveType;rate=0;a.driveOnGround=0;
   for(let i=0;i<4;i++){
    const isFront=i===0||i===2,down=this.quadDrive?q.counts[i]:isFront?front:rear,driven=drive==='4'||isFront&&drive==='F'||!isFront&&drive==='R';
    if(!this.quadDrive){q.counts[i]=down;q.states[i]=down&&driven&&burnout?'spinning':!isFront&&locked?'fixed':'normal';}
    if(down&&driven)a.driveOnGround++;
    if(driven&&(!down&&Math.abs(gas)>.5||q.states[i]==='spinning'))rate+=10;
   }
   rate*=drive==='4'?.25:.5;a.contactWheels=q.counts.filter(Boolean).length;
  }else{
   a.counts[0]=front;a.counts[1]=rear;
   a.states[0]=bikeTransmission?MOTORCYCLE_WHEEL_STATES[this.tyreStates[0]]:'normal';
   a.states[1]=bikeTransmission?MOTORCYCLE_WHEEL_STATES[this.tyreStates[1]]:rear&&burnout?'spinning':locked?'fixed':'normal';
   // CAutomobile::ProcessControl's rate for the one driven wheel: off the ground under more than half gas it races.
   rate=!rear&&Math.abs(gas)>.5||a.states[1]==='spinning'?5:0;a.driveOnGround=rear;
   a.contactWheels=this.bikeContactFrame?this.bikeContactFrame.front+this.bikeContactFrame.rear:front+rear;
  }
  const k=Math.pow(rate>=a.spinForAudio?.95:.7,timeStep);a.spinForAudio=a.spinForAudio*k+(1-k)*rate;a.brake=braking;
  this.freewheeling=!this.motorbike&&front+rear>0&&braking<=.5&&Math.abs(gas)<=.05;
 }
 /** The ANIM_ID_BIKE_BUNNYHOP clip's length for a CBmx model's ride group, once loaded. */
 static hopClipSeconds?:(modelId:number)=>number|undefined;
 /** Metadata for the same loaded IFP association the rider renderer samples. */
 static riderClipSeconds?:(block:string,clip:string)=>number|undefined;
 /** CBmx::ProcessBunnyHop. Under DisablePlayerControls the press is refused and the charge dropped. */
 private bunnyHop(dt:number,held:boolean,disabled=false){
  const pressed=held&&!this.hopHeld;this.hopHeld=held;
  if(!BMX_MODELS.has(this.modelId)){this.hopState=undefined;this.controlJump=0;this.hopLaunch=undefined;return;}
  const result=stepNativeBicycleHop(this.hopState??{charge:0},{pressed,held,disabled,ridden:this.occupied,duration:WorldBike.hopClipSeconds?.(this.modelId)},dt);
  this.hopState=result.state;this.controlJump=result.state.charge;
  const animation=result.state.animation;
  this.hopLaunch=animation?.released&&animation.seconds<animation.duration?(animation.duration-animation.seconds)/1.5:undefined;
  if(result.launchCharge!==undefined)this.launchBunnyHop(result.launchCharge);
  if(result.cutGas&&this.throttle>0)this.throttle=0;
  return result.cutGas;
 }
 private launchBunnyHop(charge:number){
  if(!(this.hopFront>0&&this.hopRear>0))return;
  // CBmx::LaunchBunnyHopCB (0x6C0390). Move along local up and
  // apply a separate turn force one unit forward of the frame origin.
  const power=bicycleHopPower(charge,this.occupied?WorldBike.playerHopStats?.():undefined,CHEATS.isActive('hugeBunnyHop'));
  const q=this.body.rotation(),up=rotate(q,{x:0,y:1,z:0});
  const v=this.body.linvel(),lift=.06*power*50;
  this.body.setLinvel({x:v.x+up.x*lift,y:v.y+up.y*lift,z:v.z+up.z*lift},true);
  // ApplyTurnForce uses (point - COM) × force. In browser local
  // axes forward is -Z. The force's turn mass cancels against inertia.
  const com=this.body.localCom(),w=this.body.angvel(),turn=.01*power*50;
  const delta=rotate(q,{x:(1+com.z)*turn,y:0,z:-com.x*turn});
  this.body.setAngvel({x:w.x+delta.x,y:w.y+delta.y,z:w.z+delta.z},true);
 }
 /** Fixed ground or water under the bike. An unloaded area uses the autopilot's road height when available. */
 private groundCheck={seconds:0,loaded:true};
 private raisedByRope=false;
 settleSpawnGround?:()=>boolean;
 private collisionLoaded(dt:number){
  // Looked at every tenth of a second while it moves (a ridden bike covers six units in half a second), and only forty
  // units down: a ray five hundred long found a structure far under a road not yet streamed in, and a homie's BMX
  // rode off the window's edge and fell to it. Water under it counts as somewhere to be. The player's own bike is
  // always inside the window (the terrain hold sees to that) and may fall far off a roof, so it looks all the way.
  const g=this.groundCheck;
  if(this.carriedByRope&&!this.raisedByRope){this.raisedByRope=true;g.seconds=0;}
  g.seconds-=dt;if(g.seconds>0)return g.loaded;
  const v=this.body.linvel();g.seconds=Math.hypot(v.x,v.z)>1?.1:.5;
  const p=this.body.translation();
  // The Quarry crane can lift a bike over 40 m. Keep it falling when
  // the cable pays out or releases it high above loaded terrain.
  const deep=this.occupied||this.raisedByRope&&this.sim.collisionLoaded?.(p.x,p.z)!==false;
  const hit=this.sim.world.castRay(new RAPIER.Ray({x:p.x,y:p.y+2,z:p.z},{x:0,y:-1,z:0}),deep?500:40,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  if(!this.carriedByRope&&hit&&hit.timeOfImpact<=40)this.raisedByRope=false;
  g.loaded=!!hit||this.waterLevel?.(p.x,-p.z)!==undefined;
  // A quad can straddle a gap with the centre ray over empty space.
  // Only a real fixed support may stand in for the terrain check.
  if(!g.loaded&&this.quad)g.loaded=NATIVE_CAR_WHEELS.some(this.quadProbes(true));
  return g.loaded;
 }
 /** CBike::PreRender uses the trailing rear line (3), falling back to 2.
  * Freddy's recordings own the body and skip suspension entirely. Read
  * the lines at the playback pose without driving the wheels or timers. */
 rearSkidContact(index:1|3,sources?:ReadonlyMap<number,InstalledCollisionSource>){
  if(this.quad){
   const line=this.quadSuspension()[index===1?'rearLeft':'rearRight'];
   return skidmarkContact(this.sim,this.body,line.start,line.lineLength,index===1 ? .15 : -.15,sources);
  }
  const offset=this.assets.collision.bounds.min[2]*.8*Math.sin(this.lean);
  const hitLine=(i:2|3)=>{
   const line=this.suspensionLines[i],axle=this.bicycleRays[1];
   if(line)return skidmarkContact(this.sim,this.body,line,line.length,offset,sources);
   if(axle)return skidmarkContact(this.sim,this.body,{x:axle.x,y:i===3?axle.backward:axle.forward,z:axle.z},axle.length,offset,sources);
  };
  return hitLine(3)??hitLine(2);
 }
 /** Use the same four line results for suspension, wheel contact time and per-line compression. */
 private sampleSuspension(p:WorldPoint,q:RAPIER.Rotation,down:WorldPoint,dt:number,sources?:ReadonlyMap<number,InstalledCollisionSource>){
  const {body,sim}=this,{world,playerCollider}=sim;
  let vehicleSupport=false;
  const contacts=this.suspensionLines.map((line,index):MotorcycleContact|undefined=>{
   const o=rotate(q,{x:line.x,y:line.z,z:-line.y}),origin={x:p.x+o.x,y:p.y+o.y,z:p.z+o.z};
   // Native wheel lines intersect the model's surface. A line beginning inside a box can cross its exit face.
   const hit=world.castRayAndGetNormal(new RAPIER.Ray(origin,down),line.length,false,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    VEHICLE_COLLISION_GROUPS,playerCollider,body,bikeGround);
   if(!hit||hit.timeOfImpact>=line.length)return;
   const compression=nativeSuspensionCompression(hit.timeOfImpact/line.length,this.suspensionTravel,line.length);
   if(compression>=1)return;
   const source=sources?.get(hit.collider.handle)?.source;
   const surface=source&&nativeCollisionSurface(source,hit);
   if(hit.normal.y>.25&&isVehicleCollisionPart(hit.collider))vehicleSupport=true;
   const material=this.lineMaterials[index]=surface?.material??0;
   if(surface)this.collisionLighting[index]=surface.light;
   const d=hit.timeOfImpact,point={x:o.x+down.x*d,y:o.y+down.y*d,z:o.z+down.z*d};
   const groundSpeed=hit.collider.parent()?.velocityAtPoint({x:p.x+point.x,y:p.y+point.y,z:p.z+point.z})??{x:0,y:0,z:0};
   return {compression,point:nativeBikeVector(point),normal:nativeBikeVector(hit.normal),groundSpeed:nativeBikeSpeed(groundSpeed),material};
  });
  const ratios:BikeSuspensionLines=[contacts[0]?.compression??1,contacts[1]?.compression??1,contacts[2]?.compression??1,contacts[3]?.compression??1];
  const {front,rear}=stepNativeBikeContactTimers(this.suspensionTimers,ratios,dt*50);
  this.bikeContactFrame={ratios,front,rear,vehicleSupport};
  // A missed line retains its last surface while the contact timer is still active.
  this.tyreContacts[0]=front?contacts[ratios[0]<ratios[1]?0:1]??this.tyreContacts[0]:undefined;
  this.tyreContacts[1]=rear?contacts[ratios[2]<ratios[3]?2:3]??this.tyreContacts[1]:undefined;
  return contacts;
 }
 private clearSuspensionContacts(keepDrive=false){
  if(!keepDrive)this.quadDrive=undefined;
  this.hopFront=this.hopRear=0;
  // Pedal bikes use wheel rays without a motorcycle suspension frame.
  // Placement must discard the last contact's lock and grip on either chassis.
  this.tyreStates.fill(0);this.lineMaterials.fill(0);
  this.audio.states[0]=this.audio.states[1]='normal';
  if(!this.bikeContactFrame)return;
  this.bikeContactFrame=undefined;this.suspensionTimers.fill(0);this.tyreContacts.fill(undefined);
 }

 /** CVehicle::ProcessBikeWheel uses the same wet road and damaged
  * tyre multipliers for the bicycle and motorcycle contacts. */
 private wheelAdhesion(axle:0|1,material:number,player:boolean){
  const f=Math.fround,h=this.assets.handling.values;
  const surface=this.road?.records?.get(material),wheel=this.road?.records?.get(NATIVE_WHEELBASE_SURFACE);
  const wet=player&&surface?nativeWetMultiplier(nativeWetGripByte(surface.wetGrip),this.wetRoads):1;
  const adhesive=surface&&wheel&&this.road?surfaceAdhesiveLimit(this.road.rows,wheel,surface):this.tarmacAdhesion;
  const grip=f(f(f(.0039999997)*h.tractionMultiplier)*.25);
  const bias=player?f(2*(axle?f(1-h.tractionBias):h.tractionBias)):1;
  return f(f(f(f(grip*adhesive)*wet)*(this.audio.burst[axle]?f(.4):1))*bias);
 }

 /** CBike resolves the front contact first. Its impulse changes the
  * speed seen by the rear wheel. Only the contact geometry and service
  * brake allocation differ for the bicycle's sphere supports. */
 private stepBikeTyres(dt:number,q:RAPIER.Rotation,forward:WorldPoint,motion:MotorcycleMotion,centerOfMass:WorldPoint,
  frame:BicycleTyres|NonNullable<WorldBike['bikeContactFrame']>,
  input:{steering:number;thrust:number;brake:number;handbrake:boolean;player:boolean;burnout?:boolean;accelerating?:boolean}){
  const bicycle=!('ratios' in frame);
  const f=Math.fround,h=this.assets.handling.values,timeStep=f(dt*50);
  const chassis={forward:nativeBikeVector(forward),right:nativeBikeVector(rotate(q,{x:1,y:0,z:0}))};
  const service=f(f(f(input.brake)*h.brakeDeceleration)*timeStep)*(bicycle?.5:1);
  // Carry each wheel's previous state only. Sharing a skid across
  // axles or vehicles reduces grip for unrelated riders indefinitely.
  for(const axle of [0,1] as const){
   const rear=axle===1,index=axle*2;
   let point:WorldPoint,normal:WorldPoint,groundSpeed:WorldPoint,material:number;
   // Both chassis use the leading front and trailing rear suspension line.
   if(bicycle){
    const tyre=frame[BICYCLE_AXLES[axle]];
    if(!tyre){this.tyreStates[axle]=0;continue;}
    const {center,radius}=this.wheelSupports[axle];
    point=nativeBikeVector(rotate(q,{x:0,y:center.z-radius,z:-(center.y+(rear?-.5:.5)*radius)}));
    normal=nativeBikeVector(tyre);groundSpeed=tyre.groundSpeed;material=this.lineMaterials[index];
   }else{
    const tyre=this.tyreContacts[axle];
    if(!tyre)continue;
    const line=this.suspensionLines[rear?3:0],ratio=Math.min(frame.ratios[index],frame.ratios[index+1]);
    const z=f(f(line.z-f(ratio*this.suspensionTravel))-f(this.wheelSupports[axle].radius));
    point=nativeBikeVector(rotate(q,{x:0,y:z,z:-line.y}));
    ({normal,groundSpeed,material}=tyre);
   }
   const burnout=rear&&input.burnout;
   if(burnout&&!bicycle){
    // CBike::ProcessControl (Android 0x6b8480) applies the rear contact
    // as force and the scaled right axis as lever. Only yaw is free here.
    const scalar=-.0007*input.steering*h.turnMass*timeStep,right=chassis.right;
    const delta=nativeForceVelocityDelta({force:point,point:{x:right.x*scalar,y:right.y*scalar,z:right.z*scalar},centerOfMass,mass:h.mass,turnMass:h.turnMass});
    motion={linear:motion.linear,angular:{...motion.angular,z:motion.angular.z+delta.angular.z}};
   }
   const brakeBias=input.player?f(2*(rear?f(1-h.brakeBias):h.brakeBias)):1;
   const basis=motorcycleWheelBasis(chassis,normal,rear?0:input.steering);
   const result=stepMotorcycleTyre({...basis,chassis,motion,point,centerOfMass,
    relativeSpeed:motorcycleWheelSpeed(motion,point,centerOfMass,groundSpeed),
    mass:h.mass,turnMass:h.turnMass,rear,gas:f(this.gasPedal),thrust:rear?input.thrust:0,
    brake:f((rear&&input.handbrake?20000:burnout?0:service)*brakeBias),
    adhesion:burnout?0:this.wheelAdhesion(axle,material,input.player),
    tractionLoss:h.tractionLoss,sideGrip:1,timeStep,coastScale:dt*30,bicycle,accelerating:input.accelerating,
    previousState:this.tyreStates[axle],skidding:false,mode:axle,burstRoll:this.audio.burst[axle]?motorcycleBurstRoll:undefined});
   motion=result.motion;this.tyreStates[axle]=result.state;
  }
  return motion;
 }
 /** The sphere-supported bicycle controller lifts across low steps, including the collision mesh seam near Market Station. */
 private stepUp(forward:{x:number;y:number;z:number},ahead:number){
  // The road it stands on, straight down from the body (the collision bounds reach below the tyres).
  const p=this.body.translation(),b=this.assets.collision.bounds;
  const under=this.sim.world.castRayAndGetNormal(new RAPIER.Ray({x:p.x,y:p.y,z:p.z},{x:0,y:-1,z:0}),1.5,true,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  if(!under||under.normal.y<=.5)return;
  const bottom=p.y-under.timeOfImpact;
  // From the tail of the bike to just past its nose: the rear wheel catches on a step the front has climbed.
  const h=Math.hypot(forward.x,forward.z);if(h<.5)return;const fx=forward.x/h,fz=forward.z/h,reach=b.max[1]-b.min[1]+ahead+.15;
  const o={x:p.x+fx*b.min[1],z:p.z+fz*b.min[1]};
  const ray=(y:number)=>this.sim.world.castRayAndGetNormal(new RAPIER.Ray({x:o.x,y,z:o.z},{x:fx,y:0,z:fz}),reach,true,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  // A face near vertical is a step; a hill's road is not.
  const low=ray(bottom+.05);
  if(!low){
   if(!this.motorbike)return this.stepOverOpenEdge(fx,fz,ahead);
   return;
  }
  if(Math.abs(low.normal.y)>.5)return;
  // How high it reaches: the forward ray raised five hundredths at a time until it passes over (a sliver has no top
  // face to find from above); still blocked at MAX_KERB_HEIGHT, it is a wall.
  let lift=0;
  for(let rise=.1;rise<=MAX_KERB_HEIGHT+1e-6;rise+=.05){const r=ray(bottom+rise);if(!r||r.timeOfImpact>low.timeOfImpact+.2){lift=rise;break;}}
  if(!lift)return;
  // Resolve the top within 4 mm. A 15 cm rail can still intersect
  // the 15 cm probe, which used to add a whole extra 5 cm of lift.
  let lower=lift-.05;
  for(let i=0;i<4;i++){
   const mid=(lower+lift)*.5,hit=ray(bottom+mid);
   if(!hit||hit.timeOfImpact>low.timeOfImpact+.2)lift=mid;
   else lower=mid;
  }
  // The same face stays in reach across many ticks. Raise the lowest tyre
  // to the step's absolute height once, accounting for any existing gap.
  const q=this.body.rotation();
  let clearance=0;
  for(const {center,radius} of this.wheelSupports){
   const offset=rotate(q,{x:center.x,y:center.z,z:-center.y});
   clearance=Math.max(clearance,radius-offset.y);
  }
  const target=bottom+lift+.02+clearance;
  // At a ramp lip the rear wheel can be far below the road under the
  // frame. Never use that drop to lift the whole bike over a tall face.
  if(target<=p.y||target-p.y>MAX_KERB_HEIGHT+.02)return;
  this.clearKerb(p,target-p.y);
  return true;
 }
 /** Some road meshes have separate road and pavement triangles with no
  * vertical face between them. A tyre sphere can still jam on the edge.
  * Compare the surfaces at each axle and just beyond its leading edge. */
 private stepOverOpenEdge(fx:number,fz:number,ahead:number){
  const p=this.body.translation(),q=this.body.rotation();
  let lift=0;
  for(let i=0;i<this.wheelSupports.length;i++){
   const edge=this.pavementEdge(p,q,i,fx,fz,false,ahead);
   if(edge)lift=Math.max(lift,edge.clearance+.02);
  }
  if(!lift)return;
  this.clearKerb(p,lift);
  return true;
 }
 private pavementEdge(p:WorldPoint,q:RAPIER.Rotation,index:number,fx:number,fz:number,sideways:boolean,ahead=0){
  const sample=(x:number,z:number)=>this.sim.world.castRayAndGetNormal(
   new RAPIER.Ray({x,y:p.y+MAX_KERB_HEIGHT,z},{x:0,y:-1,z:0}),1.5,true,
   RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  const {center,radius}=this.wheelSupports[index];
  const offset=rotate(q,{x:center.x,y:center.z,z:-center.y});
  // Include the next physics step when approaching a gap at speed, as
  // the horizontal face ray does. Limit the extra reach to one radius.
  const x=p.x+offset.x,z=p.z+offset.z;
  const reach=sideways?radius:radius+Math.max(.06,Math.min(ahead,radius));
  const top=sample(x+fx*reach,z+fz*reach);
  if(!top||top.normal.y<=.5)return;
  const clearance=MAX_KERB_HEIGHT-top.timeOfImpact-offset.y+radius;
  // The raised frame sits 2 cm above the higher wheel contact. Allow
  // the lower contact another 4 cm of travel across a sloping edge.
  // Only the part above the 2 cm gap can lift the frame.
  if(clearance<=(sideways?-.06:.02)||clearance>MAX_KERB_HEIGHT)return;
  const base=sample(x,z);
  if(!base||base.normal.y<=.5)return;
  const rise=base.timeOfImpact-top.timeOfImpact;
  // A continuous slope can have the same rise. Only bridge a jump
  // beyond what either surface's grade accounts for.
  const grade=(n:typeof top.normal)=>-(fx*n.x+fz*n.z)/n.y;
  if(rise>MAX_KERB_HEIGHT||rise<=.05+reach*Math.max(0,grade(base.normal),grade(top.normal)))return;
  return {clearance,normal:{x:top.normal.x,y:top.normal.y,z:top.normal.z}};
 }
 /** Whether the ground is under the bike (a short ray down from the body), `along` units ahead of its centre. */
 /** CBike::ProcessControl's fake physics (iOS 0x100451b3c, its limits at 0x100595eb0), as CAutomobile's: a bike that is
  * STATUS_ABANDONED or WRECKED (nobody riding or driving it) whose move and turn speed, averaged into m_vecForce and
  * m_vecTorque, stay within 0.003 and 0.0009 units a frame (0.006 and 0.0015 wrecked) times the timestep, and whose
  * speed stays under 0.005 (0.015), for more than 10 frames stops its physics: the speeds are reset and the body sleeps
  * until something touches it. An idle bike (move speed exactly nought, a tyre on the ground and no collision to
  * process: CREATE_CAR leaves one so) stops at once. The port had none of it: an empty bike on a slope rolled away, as
  * TWAR7's PCJ-600 did from behind the Ballas' house, out of its rider's reach. */
 /** The side stand's part of a step: it comes up while the bike is ridden or tipped, goes down when the last rider leaves
  * it all but stopped, and while it is down with no one on, the drawn lean eases to the stand's. False when it is up. */
 private standLean(dt:number){
  if(this.quad)return false;
  const ridden=this.occupied||!!this.autopilot||!!this.scriptDriven||this.recordingSlot>=0||!!WorldBike.hasDriverPed?.(this);
  if(ridden){this.wasRidden=true;this.onSideStand=false;return false;}
  if(this.wasRidden){this.wasRidden=false;const v=this.body.linvel();if(Math.abs(v.x)<SIDE_STAND_SPEED&&Math.abs(v.z)<SIDE_STAND_SPEED)this.onSideStand=true;}
  if(!this.onSideStand)return false;
  const q=this.body.rotation(),right=rotate(q,{x:1,y:0,z:0}),forward=rotate(q,{x:0,y:0,z:-1});
  if(Math.abs(right.y)>SIDE_STAND_ROLL||Math.abs(forward.y)>SIDE_STAND_PITCH){this.onSideStand=false;return false;}
  const keep=Math.pow(SIDE_STAND_KEEP,dt*50);
  this.lean=keep*this.filteredLean-(1-keep)*(Math.asin(right.y)+SIDE_STAND_LEAN);
  return true;
 }
 private fakeForce={x:0,y:0,z:0};private fakeTorque={x:0,y:0,z:0};private fakeFrames=0;
 private scriptGravityDisabled=false;
 /** 099A toggles gravity as well as collision (CPhysical::ProcessControl 4a2b14–2c). */
 setScriptCollisionGravity(enabled:boolean){this.scriptGravityDisabled=!enabled;}
 /** 0574 off and a dumper/fork eject clear +e8, preserving force and torque averages. */
 resetFakePhysicsCounter(){
  this.fakeFrames=0;
  const body=this.body;
  if(body.isValid()&&body.isDynamic()&&body.isSleeping())body.wakeUp();
 }
 private scriptContactsCleared=false;
 /** 0519 on calls SkipPhysics (4a2be4–48). Hide the previous contact
  * list until the next collision pass, without resetting suspension. */
 skipScriptPhysics(){
  if(this.scriptStatus===2)return;
  this.scriptContactsCleared=true;this.stepImpactIntensity=0;
  this.pedestrianImpact=this.pendingImpact=this.pendingSpin=undefined;
 }
 /** physicalFlags.bCarriedByRope: a crane's hook holds it. */
 carriedByRope=false;
 private get abandoned(){return !(this.occupied||this.autopilot||this.scriptDriven||this.mountTimer>0||WorldBike.hasDriverPed?.(this)||this.inWater);}
 /** Turning an abandoned bike changes where the tyres meet a slope.
  * Renew its rest if it was asleep, without braking a moving bike. */
 turnInPlace(rotation:RAPIER.Rotation){
  const resting=this.abandoned&&this.body.isSleeping()&&!this.carriedByRope;
  this.body.setRotation(rotation,false);
  if(resting)this.settleAfterPlacement();
 }
 /** CBike::Teleport (Android 0x6ba2c4) resets tyre state and angles while the
  * wheels keep spinning. The quad uses the automobile suspension. */
 resetAfterTeleport(){
  this.clearSuspensionContacts(true);
  this.previousWheelAngles.fill(0);
  for(const pose of this.wheelPoses)pose.rotation=0;
  if(this.quad){
   this.quadWheels.counts.fill(0);
   this.quadWheels.states.fill('normal');
   const drive=this.quadDrive;
   if(drive){
    resetNativeWheelContacts(drive.wheelFrame);
    for(const wheel of NATIVE_CAR_WHEELS){drive.compression[wheel]=1;drive.rotation[wheel]=0;}
   }
  }
  this.kerbTravel=this.previousKerbTravel=0;
  this.groundCheck.seconds=0;this.raisedByRope=false;
  this.stepTurn=undefined;// Do not reuse a pre-impact turn after relocation.
 }
 place(position:{x:number;y:number;z:number},rotation:{x:number;y:number;z:number;w:number}){
  const body=this.body;
  this.resetAfterTeleport();
  body.setTranslation(position,false);body.setRotation(rotation,false);
  clearVehicleTeleportMotion(body,false);
  this.settleAfterPlacement();
 }
 private settleAfterPlacement(){
  const body=this.body;
  // Idle needs a wheel on the ground (the suspension not at full stretch): one set down in the air comes down first.
  if(this.abandoned&&!this.wrecked&&this.tyreOnGround()){this.fakeFrames=10;this.stepVelocity={x:0,y:0,z:0};this.stepTurn={x:0,y:0,z:0};body.sleep();}
  else{this.fakeFrames=0;body.wakeUp();}
 }
 private skipPhysics(dt:number){
  const body=this.body;
  if(takeDetachedVehicleStep(body)){this.fakeFrames=0;body.wakeUp();return false;}
  // physicalFlags.bCarriedByRope: on a crane's hook it never rests. Natively the gravity ProcessControl adds is in the
  // speed the fake physics averages, before the rope takes it off; here the rope's speed is all the body has.
  if(!this.abandoned||this.carriedByRope){this.fakeFrames=0;if(body.isSleeping())body.wakeUp();return false;}
  if(body.isSleeping()){this.stepVelocity={x:0,y:0,z:0};this.stepTurn={x:0,y:0,z:0};return true;}
  const v=body.linvel(),w=body.angvel(),f=this.fakeForce,t=this.fakeTorque,ts=dt*50;
  const idle=v.x===0&&v.y===0&&v.z===0&&this.tyreOnGround();
  f.x=(f.x+v.x/50)/2;f.y=(f.y+v.y/50)/2;f.z=(f.z+v.z/50)/2;t.x=(t.x+w.x/50)/2;t.y=(t.y+w.y/50)/2;t.z=(t.z+w.z/50)/2;
  const [force,torque,moving]=this.wrecked?[.006,.0015,.015]:[.003,.0009,.005];
  const rest=(force*ts)**2>=f.x*f.x+f.y*f.y+f.z*f.z&&(torque*ts)**2>=t.x*t.x+t.y*t.y+t.z*t.z&&Math.hypot(v.x,v.y,v.z)/50<moving;
  if(!rest&&!idle){this.fakeFrames=0;return false;}
  this.fakeFrames+=dt*50;
  if(this.fakeFrames<=10&&!idle)return false;
  this.fakeFrames=Math.min(this.fakeFrames,10);body.setLinvel({x:0,y:0,z:0},false);body.setAngvel({x:0,y:0,z:0},false);body.sleep();
  this.stepVelocity={x:0,y:0,z:0};this.stepTurn={x:0,y:0,z:0};return true;
 }
 /** Sample the actual wheel supports at the current pose, including on slopes. */
 private tyreOnGround(along=0){return !!this.tyreSupport(along);}
 private tyreSupport(along=0,sources?:ReadonlyMap<number,InstalledCollisionSource>):BicycleContact|undefined{
  // The wheels from the body's own pose: a collider's world place lags a body just set down until the next step.
  const p=this.body.translation(),q=this.body.rotation();
  // A vertical ray misses even a resting wheel on a steep bank. Trace
  // along the suspension axis, except for a bike lying on its side.
  const up=rotate(q,{x:0,y:1,z:0});
  // A sphere still touches the road when the suspension ray through its
  // centre tilts far enough to miss. Use a vertical ray for steep tricks.
  const down=up.y>(this.riderForward ? .75 : .35)?{x:-up.x,y:-up.y,z:-up.z}:{x:0,y:-1,z:0};
  for(let i=0;i<this.wheelSupports.length;i++){
   const front=i<this.assets.wheelFrames.front.length;
   if(along>0&&!front||along<0&&front)continue;
   const wheel=this.wheelSupports[i];
   // As a suspension line, from above the wheel to a little under the tyre: a tyre sunk into a slope it was set down on
   // is on the ground too.
   const {center,radius:r}=wheel,o=rotate(q,{x:center.x,y:center.z,z:-center.y}),t={x:p.x+o.x,y:p.y+o.y,z:p.z+o.z};
   const start={x:t.x-down.x*r,y:t.y-down.y*r,z:t.z-down.z*r};
   let ray=new RAPIER.Ray(start,down);
   let hit=this.sim.world.castRayAndGetNormal(ray,2*r+.15,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,VEHICLE_COLLISION_GROUPS,this.sim.playerCollider,this.body,bikeGround);
   // At a crest either suspension line can bear weight
   // while the axle is still over open air. Keep the actual hit for
   // drive, material, ground velocity and the hop contact timer.
   let driveContact=false;
   if(this.bicycleRays[i]&&up.y>.35&&(!hit||hit.normal.y<=0)){
    const load=this.bicycleSuspensionHit(i,p,q)??this.bankContact(i,t,r);
    if(load){ray=load.ray;hit=load.hit;driveContact=true;}
   }
   if(hit&&hit.normal.y>0){
    if(sources){
     const source=sources.get(hit.collider.handle)?.source;
     const surface=source&&nativeCollisionSurface(source,hit);
     this.lineMaterials[i*2]=surface?.material??0;
     if(surface)this.collisionLighting[i*2]=this.collisionLighting[i*2+1]=surface.light;
    }
    const ground=hit.collider.parent();
    const groundSpeed=ground&&!ground.isFixed()?nativeBikeSpeed(ground.velocityAtPoint(ray.pointAt(hit.timeOfImpact))):{x:0,y:0,z:0};
    return {x:hit.normal.x,y:hit.normal.y,z:hit.normal.z,groundSpeed,driveContact};
   }
  }
  return undefined;
 }
 private wheelsDown(along=0){
  if(this.onGhostRoad)return true;
  const contacts=this.bikeContactFrame;
  if(contacts)return along>0?contacts.front>0:along<0?contacts.rear>0:contacts.front+contacts.rear>0;
  if(this.quad){
   const c=this.quadDrive?.compression;
   if(c)return along>=0&&(c.frontLeft<1||c.frontRight<1)||along<=0&&(c.rearLeft<1||c.rearRight<1);
   const probe=this.quadProbes();
   return NATIVE_CAR_WHEELS.some(w=>(along===0||w.startsWith('front')===(along>0))&&probe(w));
  }
  if(!this.motorbike&&this.wheelSupports.length)return this.tyreOnGround(along);
  const p=this.body.translation(),f=rotate(this.body.rotation(),{x:0,y:0,z:-1});
  const hit=this.sim.world.castRay(new RAPIER.Ray({x:p.x+f.x*along,y:p.y+.2+f.y*along,z:p.z+f.z*along},{x:0,y:-1,z:0}),1.4,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,VEHICLE_COLLISION_GROUPS,this.sim.playerCollider,this.body,bikeGround);
  return !!hit;
 }
 /** The two native suspension lines straddle the centre of each wheel. */
 private bicycleSuspensionHit(index:number,position:RAPIER.Vector,rotation:RAPIER.Rotation){
  const rays=this.bicycleRays[index];if(!rays)return;
  const down=rotate(rotation,{x:0,y:-1,z:0});
  const touches=(y:number)=>{
   const offset=rotate(rotation,{x:rays.x,y:rays.z,z:-y});
   const ray=new RAPIER.Ray({x:position.x+offset.x,y:position.y+offset.y,z:position.z+offset.z},down);
   const hit=this.sim.world.castRayAndGetNormal(ray,rays.length,true,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,VEHICLE_COLLISION_GROUPS,this.sim.playerCollider,this.body,bikeGround);
   if(hit&&hit.timeOfImpact<rays.length&&hit.normal.y>0)return {ray,hit};
  };
  return touches(rays.forward)??touches(rays.backward);
 }
 private rearPedalContact(position:RAPIER.Vector,rotation:RAPIER.Rotation,support:BicycleContact){
  if(support.driveContact||this.bicycleSuspensionHit(this.wheelSupports.length-1,position,rotation))return true;
  // Unlike the line suspension, the rigid wheel holds the axle one
  // radius from a bank even across the slope. Both vertical distances
  // can exceed full travel. Confirm contact along the ground normal,
  // without extending either suspension line across a gap or a wall.
  if(support.y<=BANK_SUPPORT_Y)return false;
  const wheel=this.wheelSupports.at(-1);if(!wheel)return false;
  const {center,radius}=wheel;
  const offset=rotate(rotation,{x:center.x,y:center.z,z:-center.y});
  const axle={x:position.x+offset.x,y:position.y+offset.y,z:position.z+offset.z};
  return !!this.tyreBankHit(axle,radius,support);
 }
 /** A wheel can rest across the slope outside both suspension lines.
  * Use the solver only to find a direction. Its contacts can be from
  * the previous pose, so check the distance again at the current axle. */
 private bankContact(index:number,axle:WorldPoint,radius:number){
  const wheel=this.solidWheels[index],world=this.sim.world;
  let normal:WorldPoint|undefined;
  // Before the first integration there are no wheel pairs to reuse.
  if(!this.stepPairsRead&&!this.stepTurn&&!this.occupied)return;
  for(const [part,other] of this.contactPairs()){
   if(part.handle!==wheel.handle||!other.isValid()||other.isSensor()||!bikeGround(other))continue;
   world.contactPair(wheel,other,(m,flipped)=>{
    const n=m.normal(),sign=flipped?1:-1;
    if(n.y*sign<=(normal?.y??BANK_SUPPORT_Y))return;
    for(let i=0;i<m.numContacts();i++)if(m.contactDist(i)<=TYRE_CONTACT_MARGIN){
     normal={x:n.x*sign,y:n.y*sign,z:n.z*sign};break;
    }
   });
  }
  return normal&&this.tyreBankHit(axle,radius,normal);
 }
 private tyreBankHit(axle:WorldPoint,radius:number,support:WorldPoint){
  const ray=new RAPIER.Ray(axle,{x:-support.x,y:-support.y,z:-support.z});
  const hit=this.sim.world.castRayAndGetNormal(ray,radius+TYRE_CONTACT_MARGIN,true,
   RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,VEHICLE_COLLISION_GROUPS,this.sim.playerCollider,this.body,bikeGround);
  if(hit&&hit.normal.y>BANK_SUPPORT_Y)return {ray,hit};
 }
 assertTerrainSupport(handles:Iterable<number>){
  // A motorcycle runs on two suspension lines per axle, with no solid wheel
  // at the centre. Bicycles use the lines as well as the solid tyres.
  const lines=this.suspensionLines.length
   ?this.suspensionLines.map(line=>({start:line,lineLength:line.length}))
   :this.wheelSupports.map(wheel=>({start:wheel.center,lineLength:wheel.radius}));
  for(const {x,z,forward,backward,length} of this.bicycleRays){
   lines.push({start:{x,y:forward,z},lineLength:length},{start:{x,y:backward,z},lineLength:length});
  }
  return assertNativeVehicleTerrainSupport(this.sim.world,handles,this.body,lines);
 }
 /** Pin the embarked player to the bike; knock-offs eject through the reversed force formula. */
 afterStep(){
  // Wheel roll, prop damage and the following control step share the
  // contacts from this integration. Invalidate before any wheel query.
  this.scriptContactsCleared=false;this.stepImpactIntensity=0;
  this.stepPairsRead=false;
  // A parked bike can be struck after controls have been skipped. Only
  // skip contact scans and wheel animation if it stayed asleep.
  const active=this.body.isEnabled()&&!(this.parkedBeforeStep&&this.body.isSleeping());
  if(this.wheelRoll&&this.wheelStepSeconds>0){
   const dt=this.wheelStepSeconds;this.wheelStepSeconds=0;
   if(active){
    this.advanceWheelRoll(dt);
    if(this.motorbike&&(this.occupied||this.ambientRider||WorldBike.hasDriverPed?.(this))){
     const block=this.assets.vehicle.animation,duration=(id:number)=>WorldBike.riderClipSeconds?.(block,bikeRiderClipName(block,id));
     if(this.riderAnimation||[194,195,196,197,198,199,200,202,203,204].every(id=>(duration(id)??0)>0)){
      const owner=this.riderAnimation??=new NativeBikeRiderController(id=>duration(id)!),full=Math.fround(Math.fround(this.assets.bike.fullAnimLean)*Math.fround(Math.PI/180));
      owner.step(dt,{speed:this.speed()/50,lean:this.quad?this.riderLean:this.lean,leanFwd:this.riderForward,fullAnimLean:full,maxFlatVelocity:this.assets.handling.maxFlatVelocity,maxReverseVelocity:this.assets.handling.maxReverseVelocity,gas:this.gasPedal,brake:this.brakePedal,player:this.occupied,passenger:!!this.pillion||!!WorldBike.hasPassengerPed?.(this),quad:this.quad},this.riderDriveBy);
      this.riderDriveByReady=owner.driveByShotReady;this.rideTime=owner.time;
     }
    }
    if(this.pedals&&(this.occupied||WorldBike.hasDriverPed?.(this))){
     if(!this.motorbike){
      const block=this.assets.vehicle.animation,duration=(id:number)=>WorldBike.riderClipSeconds?.(block,bikeRiderClipName(block,id));
      if(this.bicycleRider||[194,195,196,197,198,199,200,202,203,204,206,207,208].every(id=>(duration(id)??0)>0)){
       const clock=this.bicycleRider??=new NativeBicycleRider(id=>duration(id)!),full=Math.fround(Math.fround(this.assets.bike.fullAnimLean)*Math.fround(Math.PI/180));
       clock.step(dt,{model:this.modelId,speed:this.speed()/50,coefficient:this.pedalCoefficient,gear:this.gear,maxFlatVelocity:this.assets.handling.maxFlatVelocity,maxReverseVelocity:this.assets.handling.maxReverseVelocity,fullAnimLean:full,lean:this.lean,leanFwd:this.riderForward,gas:this.gasPedal,brake:this.brakePedal,player:this.occupied,passenger:!!this.pillion||!!WorldBike.hasPassengerPed?.(this),status:this.occupied?0:3},!!this.hopState?.animation,this.crankAngle,this.riderDriveBy);
       this.riderDriveByReady=clock.driveByShotReady;this.rideTime=clock.time;
      }
     }
     this.crankAngle=this.bicycleRider?.crank!=null&&!this.hopState?.animation?this.bicycleRider.crank:stepBicycleCrank(this.crankAngle,dt*50,undefined,this.hopState?.animation?.amount);
    }
   }
  }
  let impactOverrides:ReadonlyMap<number,VehicleContactImpact|null>|undefined;
  if(active){
   const props=!!this.propFor&&!!this.stepVelocity&&!!this.stepTurn&&!this.wrecked;
   const out=resolveVehicleProps({world:this.sim.world,body:this.body,playerColliderHandle:this.sim.playerCollider.handle,pre:this.stepVelocity,preTurn:this.stepTurn,
    mass:this.assets.handling.values.mass,turnMass:this.assets.handling.values.turnMass,occupied:this.occupied,wrecked:this.wrecked,bike:this.motorbike&&!this.quad,propFor:this.propFor,pairs:props?this.contactPairs():undefined});
   this.propsSmashed+=out.smashed;this.propsUprooted+=out.uprooted;
   impactOverrides=out.impactOverrides;
  }
  const thrown=this.collisionKnockOff(impactOverrides);
  if(this.pendingExplosion){this.pendingExplosion=false;return true;}
  // ProcessRiderAnims runs on the driver. A crash can already have
  // ejected both riders above. Script playback owns its own poses.
  if(active&&!thrown&&!this.onGhostRoad&&!usesRecordingMotion(this.body,this.recordingSlot)){
   const npc=!this.occupied&&this.inRenderRange?WorldBike.scriptDriver?.(this):undefined;
   if((this.occupied||npc)&&riderLosesBalance({
    turn:nativeBikeSpeed(this.body.angvel()),skill:npc?.skill??WorldBike.ridingSkill?.()??0,forwardSpeed:this.speed()/50,
    maxReverseVelocity:this.assets.handling.maxReverseVelocity,quad:this.quad,contactWheels:this.audio.contactWheels,
    upZ:rotate(this.body.rotation(),{x:0,y:1,z:0}).y,collisionAge:this.lastCollisionSeconds,driveBy:this.riderDriveByActive,
   })){
    if(this.pendingImpact)this.pendingSpin=this.occupied?'player':npc?.identity??this;
    else this.spinFall(npc?.mode??WorldBike.playerKnockOffMode?.()??0);
   }
  }
  if(!this.playersVehicle)return false;
  if(this.overBalanced()){
   this.finishExit();
   if(!this.playersVehicle){this.message='The bike tipped over.';return false;}
  }
  this.syncPlayer();return false;
 }
 private advanceWheelRoll(dt:number){
  const frontCount=this.assets.wheelFrames.front.length,front=this.wheelsDown(.5),rear=this.wheelsDown(-.5),speed=this.speed()/50;
  const driven=!!(this.occupied||this.autopilot);
  this.wheelPoses=this.wheelPoses.map((p,i)=>{
   const isFront=i<frontCount,contact=isFront?front:rear,radius=(isFront?this.assets.vehicle.frontWheelSize??this.assets.vehicle.rearWheelSize??.6:this.assets.vehicle.rearWheelSize??this.assets.vehicle.frontWheelSize??.6)/2;
   const index=(i%2)*2+Math.floor(i/2),wheel=NATIVE_CAR_WHEELS[index];
   const state=!driven&&!this.quadDrive?'normal':this.quad?this.quadWheels.states[index]:this.audio.states[isFront?0:1];
   if(!this.quad)return stepBikeWheelRoll(p,state,speed,radius,contact,dt*50);
   const drive=this.assets.handling.values.driveType,powered=drive==='4'||(isFront?drive==='F':drive==='R');
   const contactCount=this.quadDrive?this.quadWheels.counts[index]:Number(contact);
   const line=this.quadSuspension()[wheel],compression=this.quadDrive?.compression[wheel];
   const pose=stepWheelAnimation({...p,steering:0,height:0},{timeStep:dt*50,state,forwardSpeed:speed,radius,contactCount,driven:powered,acceleration:driven?this.gasPedal:0,steering:0,
    startHeight:this.assets.handling.values.suspensionUpperLimit,springLength:line.springLength,compression:compression??0});
   if(compression!==undefined)this.quadHeights[i]=pose.height;
   if(this.quadDrive){this.quadDrive.rotation[wheel]=pose.rotation;this.quadDrive.wheelSpeed[wheel]=pose.speed;}
   return pose;
  });
 }
 private syncPlayer(){
  const p=this.body.translation(),player=this.sim.player;
  player.previous={...player.position};player.position={...p};player.heading=this.heading();player.speed=Math.abs(this.speed());player.grounded=true;
  this.sim.playerBody.setTranslation({x:p.x,y:p.y+.9,z:p.z},true);this.sim.playerBody.setNextKinematicTranslation({x:p.x,y:p.y+.9,z:p.z});
 }
 /** WATER.DAT's level at a native (x, y), which the fleet hands its bikes. */
 waterLevel?:(x:number,y:number,z?:number,touchingWater?:boolean,normal?:number[])=>number|undefined;
 private water={touching:false};inWater=false;drowning=false;
 /** CBike::ProcessBuoyancy over WATER.DAT surfaces, at native gravity (unscaled). This applies only the
  * yaw component of buoyancy damping. Drowning with CJ on board, he loses
  * breath (HandlePlayerBreath) while a wheel still touches the bottom, and is knocked off (KNOCK_OFF_TYPE_FALL) once
  * none does; a bike with no rider has its engine cut. */
 private floatOnWater(dt:number){
  // cBuoyancy asks GetWaterLevel at the body's own height with its bTouchingWater (iOS 0x10045f9f0), so
  // limited-depth water far over it, or water far under it, is none.
  const hook=this.waterLevel;if(!hook){this.inWater=this.drowning=false;return;}
  const waterHeight=this.body.translation().y,level=(x:number,y:number)=>hook(x,y,waterHeight,this.water.touching);
  const p=this.body.translation(),q=this.body.rotation(),v=this.body.linvel(),w=this.body.angvel(),h=this.assets.handling.values,b=this.assets.collision.bounds;
  const native=(a:{x:number;y:number;z:number}):NativeVec=>[a.x,-a.z,a.y],axis=(x:number,y:number,z:number)=>native(rotate(q,{x,y,z})),offGround=this.airborne;
  const state:NativeBuoyancyBody={position:native(p),right:axis(1,0,0),forward:axis(0,0,-1),up:axis(0,1,0),boundsMin:[...b.min] as NativeVec,boundsMax:[...b.max] as NativeVec,modelId:this.modelId,heli:false,anyWheelOffGround:offGround,touchingWater:this.water.touching,mass:h.mass,turnMass:h.turnMass,centerOfMass:[h.centerOfMassX,h.centerOfMassY,h.centerOfMassZ],buoyancyConstant:this.assets.handling.buoyancy,moveSpeed:native({x:v.x/50,y:v.y/50,z:v.z/50}),turnSpeed:native({x:w.x/50,y:w.y/50,z:w.z/50})};
  const result=applyNativeBikeBuoyancy(state,level,dt*50,{},1);
  this.water.touching=state.touchingWater;this.inWater=result.inWater;this.drowning=result.drowning;
  if(!result.inWater)return;
  const [mx,my,mz]=state.moveSpeed;this.body.setLinvel({x:mx*50,y:mz*50,z:-my*50},true);this.body.setAngvel({x:w.x,y:state.turnSpeed[2]*50,z:w.z},true);
  if(!result.drowning)return;
  if(!this.playersVehicle){this.throttle=0;return;}
  if(this.sim.player.health<=0)return;
  this.sim.handlePlayerBreath(dt);
  if(offGround)this.fallOff();
 }
 /** CEventKnockOffBike with KNOCK_OFF_TYPE_FALL: the rider drops off with a fifth of the bike's flat move speed and
  * FALL_FALL, which the in-air fall plays until he lands or swims. */
 private fallOff(){
  const v=this.body.linvel(),spot=this.knockOffSpot();if(!spot)return;
  this.leave(spot);
  this.sim.collisionPush={x:v.x*.2,z:v.z*.2};this.sim.player.verticalSpeed=0;this.sim.player.grounded=false;this.sim.player.speed=0;
 }
 /** A round tyre can catch a corner outside the path of the axle.
  * Cast just inside the contact on that same mesh. Only a low, flat
  * top at the height of the contact can be crossed like a kerb. */
 private pavementCornerLift(road:RAPIER.Collider,local:WorldPoint,normal:WorldPoint,sign:number,bottom:number){
  const at=road.translation(),offset=rotate(road.rotation(),local);
  const height=at.y+offset.y,rise=height-bottom;
  if(rise<=.05||rise>MAX_KERB_HEIGHT)return;
  const probe={x:at.x+offset.x-.02*normal.x*sign,y:height+.1,z:at.z+offset.z-.02*normal.z*sign};
  const top=road.castRayAndGetNormal(new RAPIER.Ray(probe,{x:0,y:-1,z:0}),.12,true);
  if(top&&top.normal.y>=.999&&Math.abs(top.timeOfImpact-.1)<=.01)return rise+.02;
 }
 /** A rigid tyre can strike the edge of the next road mesh while the
  * old face still supports it. Confirm both contacts at the same axle
  * and check the surface across the joint. Zero means a level seam.
  * A wall, moving body, ramp or frame hit keeps the solver response. */
 private supportedTyreLift(before:WorldPoint){
  const supported=new Set<number>();
  let lift=0;
  let edge:number|undefined;
  for(const [wheel,other] of this.contactPairs()){
   if((other as {removed?:boolean}).removed||other.isSensor()||other.handle===this.sim.playerCollider.handle)continue;
   let obstacle=false;
   this.sim.world.contactPair(wheel,other,(m,flipped)=>{
    if(!m.numContacts())return;
    const n=m.normal(),sign=flipped?1:-1,up=n.y*sign;
    const target=other.parent();
    if(!this.isTyreCollider(wheel.handle)||target&&!target.isFixed()||other.shapeType()!==RAPIER.ShapeType.TriMesh||up<.3){
     obstacle=true;return;
    }
    if(up>.999){
     if(m.contactDist(0)<=.01)supported.add(wheel.handle);
     return;
    }
    if((before.x*n.x+before.z*n.z)*sign>=0){
     if(up<.8)obstacle=true;
     return;
    }
    const offset=wheel.translationWrtParent();
    if(!offset){obstacle=true;return;}
    const bottom=this.previous.y+rotate(this.previousRotation,offset).y-wheel.radius();
    if(up<.8){
     if(!this.occupied&&!this.autopilot){obstacle=true;return;}
     const point=flipped?m.localContactPoint1(0):m.localContactPoint2(0);
     const corner=point&&this.pavementCornerLift(other,point,n,sign,bottom);
     if(!corner){obstacle=true;return;}
     lift=Math.max(lift,corner);
    }else{
     const centre=wheel.translation();
     const top=other.castRayAndGetNormal(new RAPIER.Ray(centre,{x:0,y:-1,z:0}),wheel.radius()+.2,true);
     if(!top||top.normal.y<.999||Math.abs(centre.y-top.timeOfImpact-bottom)>.01){obstacle=true;return;}
    }
    if(edge!==undefined&&edge!==wheel.handle){obstacle=true;return;}
    edge=wheel.handle;
   });
   if(obstacle)return;
  }
  if(edge!==undefined&&supported.has(edge))return lift;
 }
 /** Knock-off from the velocity change the contact solver applied during the world step. */
 private collisionKnockOff(impactOverrides:ReadonlyMap<number,VehicleContactImpact|null>|undefined){
  const before=this.stepVelocity,ped=this.pedestrianImpact;
  this.stepVelocity=undefined;this.pedestrianImpact=undefined;
  if(!before||!this.body.isEnabled())return;
  const v=this.body.linvel(),dx=v.x-before.x,dy=v.y-before.y,dz=v.z-before.z,change=Math.hypot(dx,dy,dz);
  // The separate ped impulse has already changed the chassis velocity
  // before stepVelocity was sampled. A zero solver delta is valid.
  if(change<.5&&!ped)return;
  // Check only unexpected upward impulses from near-level riding.
  // Keep this step's drive, braking and steering, including gravity's
  // cancellation by the level road. Clear a confirmed kerb as in stepUp.
  if(!ped&&!this.motorbike&&!this.riderForward&&this.stepTurn&&v.y>1&&Math.abs(before.y)<.6){
   const lift=this.supportedTyreLift(before);
   if(lift!==undefined){
    if(lift>0){
     // The solver has already pitched and twisted the frame. Lift
     // both axles from the supported pose or the rear tyre hits next.
     const p=this.body.translation();
     this.body.setRotation(this.previousRotation,true);
     this.clearKerb(p,this.previous.y+lift-p.y);
    }
    this.body.setLinvel({x:before.x,y:0,z:before.z},true);
    this.body.setAngvel(this.stepTurn,true);
    return;
   }
  }
  this.lastCollisionSeconds=0;
  const solid=this.strongestCollision(impactOverrides,before);
  const hit=ped&&(!solid||ped.intensity>=solid.intensity)?ped:solid;
  if(!hit)return;
  this.stepImpactIntensity=hit.intensity;
  this.loadImpact=hit===solid&&hit.other
   ?recordAttachmentImpact(this.loadImpact,hit,this.assets.handling.values.mass,this.loadSources):undefined;
  if(!this.deferImpact)return this.applyBikeImpact(hit);
  if(hit.intensity>(this.pendingImpact?.intensity??0))this.pendingImpact=hit;
 }
 private applyBikeImpact(hit:BikeImpact){
  // The quad checks collision proof before ejection. Bikes check it
  // only for the health loss. A pedestrian is never a vehicle rammer.
  if(this.canBeDamaged===false||(this.quad?this.proofs?.collision:hit.intensity<1))return;
  const shift=this.quad?hit.pedestrian?.normalShift??0:0;
  const adjusted=shift<0?Math.max(0,hit.intensity+PED_MASS*shift):hit.intensity;
  const intensity=this.occupied?playerVehicleDamage(adjusted):adjusted;
  if(this.onSideStand&&intensity>20)this.onSideStand=false;
  // CBike::DamageKnockOffRider: a rider the script keeps on (CANT_BE_KNOCKED_OFF_NEVER) is never thrown, and the
  // force is zeroed for the player on stairs (CamStairsForPlayer and a stairs zone holding him).
  const mass=this.assets.handling.values.mass;let score=0;
  const driver=!this.occupied&&!this.onGhostRoad&&!usesRecordingMotion(this.body,this.recordingSlot)?WorldBike.scriptDriver?.(this):undefined;
  const mode=driver?.mode??WorldBike.playerKnockOffMode?.()??0;
  if((this.occupied||driver)&&!driver?.gangDriveBy&&!this.passengerStaysOn()&&!(this.occupied&&WorldBike.playerOnStairs?.())){
   const q=this.body.rotation(),right=rotate(q,{x:1,y:0,z:0}),forward=rotate(q,{x:0,y:0,z:-1}),up=rotate(q,{x:0,y:1,z:0}),n=hit.normal;
   const f=Math.fround,dot=(axis:typeof n)=>f(f(f(n.z*axis.z)+n.x*axis.x)+n.y*axis.y);
   const dir={fwd:dot(forward),up:dot(up),right:dot(right)};
   score=knockOffForce({intensity:hit.intensity,mass,player:this.occupied,skill:driver?.skill??WorldBike.ridingSkill?.()??0,mode,dir,worldZ:n.y,upZ:up.y,sanchez:this.modelId===468,quad:this.quad});
  }
  const knocked=knocksOffRider(score,mode);
  // CAutomobile stops on ejection. CBike still processes the crash.
  if(!this.quad||!knocked)this.applyCrashDamage(hit,intensity);
  if(knocked)this.knockOff(this.body.linvel(),hit.normal,hit.intensity/mass*50,score);
  return knocked;
 }
 /** CBike::VehicleDamage (PC 0x6B8EC0, Android arm64 0x6B5F5C). */
 private applyCrashDamage({other,normal,pedestrian}:BikeImpact,intensity:number){
  const body=!pedestrian&&other&&other.isValid?.()!==false?other.parent():undefined,handle=body?.handle;
  const hitByPlayerVehicle=handle!==undefined&&handle===carDamageHost.playerVehicleBody();
  if(this.quad&&refusesCollisionDamage(this,handle,pedestrian?.player||hitByPlayerVehicle))return;
  const aircraft=body&&this.aircraftImpacts?.aircraft(body);
  const rammer=aircraft??(handle===undefined?undefined:WorldBike.vehicleByBody?.(handle));
  if(rammer){this.lastWeaponDamage=49;this.lastDamagedBy={car:rammer};}
  if(this.wrecked||this.proofs?.collision)return;
  const {mass,collisionDamageMultiplier}=this.assets.handling.values;
  const share={playerVehicle:this.playersVehicle,hitByPlayerVehicle,takeLessDamage:this.takeLessDamage};
  let loss:number;
  if(this.quad){
   loss=collisionHealthLoss({...share,intensity,mass,collisionDamageMultiplier,modelId:this.modelId,damagerModelId:rammer?.modelId});
  }else{
   if(intensity<=25)return;
   // The building filter is relative to the bike, including when banked.
   if(!pedestrian&&other&&other.isValid?.()!==false&&!aircraft&&(!body||body.isFixed?.())&&!this.propFor?.(other)){
    const up=rotate(this.body.rotation(),{x:0,y:1,z:0});
    if(normal.x*up.x+normal.y*up.y+normal.z*up.z>.6)return;
   }
   loss=collisionDamageShare((intensity-25)*collisionDamageMultiplier,share);
  }
  if(loss>0){
   const previous=this.health;
   this.health=Math.max(0,previous-loss);
   if(this.quad?this.health<=0&&previous>0:this.health<=1&&previous>1)this.health=1;
   if(this.quad)collisionEngineDamage(this);
  }
 }
 /** The strongest contact supplies both the damage intensity and impact direction.
  * Fixed surfaces use point speed, moving bodies use the solved impulse. CBike's wheels are suspension lines, which raise no collision, so a tyre ball's contact
  * is ground the suspension takes (a kerb or bump it climbs) unless it meets the tyre side-on, below 0.3 of the
  * bike's up (an obstacle as tall as the axle: a wall, a car), where the frame's spheres would have struck. */
 private strongestCollision(impactOverrides:ReadonlyMap<number,VehicleContactImpact|null>|undefined,before:WorldPoint){
  let fixedFrame:ReturnType<typeof fixedImpactFrame>|undefined;
  const turn=this.stepTurn,frame=this.aircraftImpacts?.active?this.aircraftImpacts:undefined;
  const up=rotate(this.body.rotation(),{x:0,y:1,z:0});let best:Omit<VehicleContactImpact,'point'>|undefined;
  for(const [collider,other] of this.contactPairs()){
   if(frame&&(!other.isValid()||!collider.isValid()))continue;
   if((other as {removed?:boolean}).removed||other.isSensor()||other.handle===this.sim.playerCollider.handle)continue;
   const target=other.parent(),owner=target?.handle;
   if(owner===this.body.handle)continue;
   const aircraft=target&&frame?.aircraft(target);
   if(aircraft&&(!isVehicleCollisionPart(collider)||!isVehicleCollisionPart(other)))continue;
   const wheel=this.isTyreCollider(collider.handle);
   const powered=target?frame?.moving.impact(this.body,target):undefined;
   const replacement=powered!==undefined?powered:owner===undefined?undefined:impactOverrides?.get(owner);
   if(replacement!==undefined){
    // A smashed object left no damage record. An uprooted one exchanged
    // momentum with the bike, replacing every fixed contact on its body.
    if(replacement&&replacement.collider.handle===collider.handle&&replacement.other.handle===other.handle){
     const {intensity,normal}=replacement;
     if(intensity>(best?.intensity??0)&&(!wheel||normal.x*up.x+normal.y*up.y+normal.z*up.z<.3))best=replacement;
    }
    continue;
   }
   this.sim.world.contactPair(collider,other,(manifold,flipped)=>{
    if(!manifold.numSolverContacts())return;
    const m=manifold.normal(),normal=flipped?{x:m.x,y:m.y,z:m.z}:{x:-m.x,y:-m.y,z:-m.z};
    if(wheel&&normal.x*up.x+normal.y*up.y+normal.z*up.z>=.3)return;
    if(turn&&(!target||target.isFixed())){
     const {mass,turnMass}=this.assets.handling.values;
     fixedFrame??=fixedImpactFrame(this.body,before,turn,mass,turnMass,this.sim.world.timestep,this.drowning);
     best=strongestFixedImpact(fixedFrame,collider,other,manifold,flipped,normal,best?.intensity??0)??best;
     return;
    }
    // The two-body calculation already accounts for every solved point.
    // Do not add the solver impulse to the vehicle damage record as well.
    const planeMotion=aircraft&&frame?.motion(target);
    const bikeMotion=planeMotion&&frame?.motion(this.body);
    if(planeMotion&&bikeMotion){
     const hit=strongestAircraftVehicleImpact(bikeMotion,planeMotion,manifold,normal,best?.intensity??0,flipped);
     if(hit)best={intensity:hit.intensity,normal,collider,other};
     return;
    }
    const count=manifold.numContacts();
    let impulse=0;for(let c=0;c<count;c++)impulse+=manifold.contactImpulse(c);
    const intensity=impulse/50;
    if(intensity>(best?.intensity??0))best={intensity,normal,collider,other};
   });
  }
  return best;
 }
 /** Seconds since the last collision the contact solver registered (m_nLastCollisionTime). */
 lastCollisionSeconds=Infinity;
 get collisionAge(){return this.lastCollisionSeconds;}
 // CPlayerInfo samples this step once. The rider's pending impact can
 // survive into the next frame, where counting it again would lose distance.
 private stepImpactIntensity=0;
 get collisionIntensity(){return this.stepImpactIntensity;}
 private loadSources?:ReadonlyMap<number,InstalledCollisionSource>;
 private loadImpact?:AttachmentImpact;
 get lastAttachmentImpact(){return this.stepImpactIntensity>0?this.loadImpact:undefined;}
 /** CVehicle::CanPedJumpOutCar's automobile branch for the quad: tipped past up.z 0.3 and hit within the last second,
  * the plain speed window gives way to a roll-off at any speed from 0.1 units a frame. */
 get tippedAfterCrash(){return this.quad&&rotate(this.body.rotation(),{x:0,y:1,z:0}).y<.3&&this.lastCollisionSeconds<1;}
 /** CEventKnockOffBike with KNOCK_OFF_TYPE_SKIDBACKFRONT (the only type CBike::DamageKnockOffRider raises). The rider
  * keeps the bike's move speed and takes -0.3 (a BMX -0.2) of the collision's velocity change flat, plus 3 to 5 (a
  * BMX 6) / 70 units a frame up; the clip is the one for the side the hit came from (GetLocalDirection of the
  * reversed impact: KO_SKID_BACK in front, KD_RIGHT left, KO_SKID_FRONT behind, KD_LEFT right). A rider with nowhere
  * clear to go (SetPedSafePosition fails) stays on. */
 private knockOff(velocity:WorldPoint,impact:WorldPoint,change:number,score:number){
  // CEventKnockOffBike 0x4eabdc. Both seats use the winning contact
  // normal and the driver's direction. Each gets its own upward kick.
  const factor=(this.motorbike?-.3:-.2)*change;
  const launch=()=>({x:velocity.x+factor*impact.x,y:velocity.y+(3+Math.random()*(this.motorbike?2:3))/PED_MASS*50,z:velocity.z+factor*impact.z});
  const direction=browserLocalDirection(this.occupied?this.sim.player.heading:this.heading(),-impact.x,-impact.z);
  const clip=(['ko_skid_back','kd_right','ko_skid_front','kd_left'] as const)[direction];
  // Capture the driver before either seat changes. The damage calculator
  // runs once per rider, even if the subsequent safe-position check fails.
  const fall={damage:Math.fround(score*Math.fround(.05)),playerDriver:this.occupied};
  this.ejectRider('driver',clip,launch(),fall);
  this.ejectRider(0,clip,launch(),fall);
 }
 private passengerStaysOn(){
  return this.playerPassengerSeat?WorldBike.playerKnockOffMode?.()===BIKE_KNOCK_OFF.never:WorldBike.scriptPassengerStaysOn?.(this);
 }
 /** WEAPONTYPE_FALL, direction 2. The event carries zero damage impulse.
  * Each rider keeps the original velocity and gets an independent upward push.
  * A protected rider rejects their own event without shielding the other seat. */
 private spinFall(mode:BikeKnockOffMode){
  const v=this.body.linvel(),launch=()=>({x:v.x,y:v.y+(3+2*Math.random())*50/70,z:v.z});
  if(mode!==BIKE_KNOCK_OFF.never)this.ejectRider('driver','bike_fallr',launch());
  if(!this.passengerStaysOn())this.ejectRider(0,'bike_fallr',launch());
 }
 private ejectRider(seat:'driver'|0,clip:string,launch:WorldPoint,fall?:RiderFall){
  const playerSeated=seat==='driver'?this.occupied:!!this.playerPassengerSeat;
  if(!playerSeated){
   WorldBike.onScriptRiderKnockedOff?.(this,seat,clip,launch,fall);
   return;
  }
  if(fall&&(!this.sim.jetPack||this.sim.jetPack.finished))this.sim.damagePlayer(fall.damage,true,{weapon:54,piece:3,bikeFall:true},{car:this});
  const spot=this.playerPassengerSeat?this.passengerKnockOffSpot():this.knockOffSpot();
  if(spot){
   this.leave(spot);
   this.launchRider(launch);
   WorldBike.onKnockedOff?.(clip);
   this.message='Knocked off the bike!';
  }
 }
 /** Keep the complete release speed under the ped's gravity and air
  * resistance. The separate contact shove would count the launch twice. */
 private launchRider(velocity:{x:number;y:number;z:number}){
  this.sim.collisionPush={x:0,z:0};
  this.sim.inheritVehicleExitVelocity(velocity);
  this.sim.ignoreVehicleOnJump(this);
 }
 /** Type 55 uses the bike's velocity without an additional push. The
  * task's door selects the fall clip independently of the rider's seat. */
 pulledOff(rear=false,secondFall=rear,lieMs?:number){
  if(rear?this.playerPassengerSeat!==1:!this.occupied)return false;
  const v={...this.body.linvel()};
  const release=this.jackedPosition(rear,secondFall);if(!release)return false;
  this.leave(release.foot);
  this.sim.player.heading=release.heading;
  this.launchRider(v);
  WorldBike.onKnockedOff?.(secondFall?'bike_fallr':'bike_fall_off',lieMs);
  return true;
 }
 /** KnockOffBike type 55 (0x4eb038–48, 0x4eb218). Rebuild the
  * passenger matrix without visual lean, then probe from that seat.
  * Only type 49 applies a half-metre lift to a clear position. */
 jackedPosition(rear:boolean,secondFall=rear){
  if(!this.quad)this.lean=0;
  const local=nativeSeatPosition({front:this.seat(),back:this.backSeat(),bike:!this.quad,quad:this.quad},rear?0:'driver');
  if(!rear&&BMX_MODELS.has(this.modelId))local.z-=.001*Math.abs(this.controlJump);
  const at=this.worldPoint(local),q=this.body.rotation();
  const heading=this.heading()+(1-2*(q.x*q.x+q.z*q.z)<0?Math.PI:0);
  at.y-=PED_ORIGIN_HEIGHT;
  // Only a secondary victim follows the pitched bike backwards.
  // A direct pull from the rear keeps the seat origin (0x4eb0d4).
  if(rear&&secondFall&&!this.quad){
   const forward=rotate(q,{x:0,y:0,z:-1}),x=Math.sin(heading),z=Math.cos(heading);
   const retreat=.8*(1-Math.abs(x*forward.x+z*forward.z));
   at.x-=retreat*x;at.z-=retreat*z;
  }
  const foot=this.probeKnockOffSpot(at,false)??new CarExitSpace(this.sim,this).forcedBikeFoot(at,local);
  if(foot)return {foot,heading};
 }
 /** CEventVehicleOnFire on a zero-health bike or quad delegates to type 51 (Android 0x4f8504).
  * Dispatch only the responding seat. This event carries no impact damage. */
 knockOffBurningRider(seat:'driver'|0){
  const {velocity,clip}=this.explosionFall(Math.floor(Math.random()*4),true);
  WorldBike.onScriptRiderKnockedOff?.(this,seat,clip,velocity,{kind:'ignition'});
 }
 /** CEventKnockOffBike::CalcForcesAndAnims (0x4eacf8). Directions 1 and 2 share a side. */
 private explosionFall(direction:number,scripted=false){
  const v=this.body.linvel(),q=this.body.rotation(),f=Math.fround;
  const x=f(v.x/50),y=f(v.y/50),z=f(v.z/50);
  const speedSq=f(y*y+f(x*x+f(z*z))),limit=f(.09);
  const slow=speedSq<=limit;
  const side=direction===3?-1:1;
  const clip=direction===0?'bike_fallr':slow?(side>0?'kd_left':'kd_right'):(side>0?'ko_spin_r':'ko_spin_l');
  const force=direction===0?{x:0,y:5,z:6}:{x:side*(slow?8:6),y:slow?4:5,z:0};
  const pulse=rotate(q,force),k=direction===0&&speedSq>=limit?0:50/PED_MASS;
  // Direction zero retains the ped's prior velocity. Script riders are lined up with no independent motion.
  const scale=direction===0?(scripted?0:1):slow?1:.3;
  return {clip,velocity:{x:v.x*scale+pulse.x*k,y:v.y*scale+pulse.y*k,z:v.z*scale+pulse.z*k}};
 }
 /** CEventKnockOffBike with KNOCK_OFF_TYPE_EXPLOSION, which CWorld::TriggerExplosionSectorList gives a BMX's rider.
  * Its knock-off direction is 0: BIKE_FALLR, and on a bike moving under 0.3 units a frame a push of 6 back along the
  * bike and 5 up it over his 70 kg (ApplyMoveForce); faster, he keeps the ride's speed. It is not forced, so a rider
  * the script keeps on stays on. Returns whether he came off. */
 explosionKnockOff(){
  if(!this.playersVehicle||WorldBike.playerKnockOffMode?.()===BIKE_KNOCK_OFF.never)return false;
  const spot=this.knockOffSpot();if(!spot)return false;
  const {velocity,clip}=this.explosionFall(0);
  this.leave(spot);this.launchRider(velocity);
  WorldBike.onKnockedOff?.(clip);
  this.message='Knocked off the bike!';
  return true;
 }
 /** CEventKnockOffBike::SetPedSafePosition: the seat, lifted half a unit when that is clear too, else 0.6 up or
  * down, else a clear spot beside the bike (PositionPedOutOfCollision); each must leave the ped clear of the world
  * and in sight of the bike past buildings and objects. */
 passengerKnockOffSpot(){
  const seat=this.backSeat();
  return seat&&this.knockOffSpot(this.worldPoint(seat));
 }
 knockOffSpot(seat:WorldPoint=this.body.translation()){
  return this.probeKnockOffSpot(seat,true)??this.exitFoot();
 }
 private probeKnockOffSpot(seat:WorldPoint,liftClear:boolean){
  const p=this.body.translation();
  const clear=(foot:{x:number;y:number;z:number})=>{
   const center={x:foot.x,y:foot.y+.9,z:foot.z};
   if(this.sim.world.intersectionWithShape(center,{x:0,y:0,z:0,w:1},new RAPIER.Capsule(.6,.3),RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.body))return false;
   const dx=center.x-p.x,dy=center.y-p.y,dz=center.z-p.z,length=Math.hypot(dx,dy,dz);
   return length<1e-3||!this.sim.world.castRay(new RAPIER.Ray(p,{x:dx/length,y:dy/length,z:dz/length}),length,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS|RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,undefined,this.sim.playerCollider,this.body);
  };
  if(clear(seat)){
   if(!liftClear)return seat;
   const lifted={...seat,y:seat.y+.5};return clear(lifted)?lifted:seat;
  }
  for(const dy of [.6,-.6]){const tried={...seat,y:seat.y+dy};if(clear(tried))return tried;}
 }
 /** CTaskSimpleCarSetPedOut: the rider is off the bike at `spot`. */
 private leave(spot:{x:number;y:number;z:number}){
  if(this.playerPassengerSeat){this.setPlayerOutAsPassenger(spot);return;}
  this.playerPedals=undefined;this.setRiderForward(0);
  this.occupied=false;this.throttle=0;this.steer=0;this.rawSteer=0;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);this.sim.player.position=spot;this.sim.player.previous={...spot};this.sim.playerBody.setTranslation({x:spot.x,y:spot.y+.9,z:spot.z},true);this.sim.playerBody.setNextKinematicTranslation({x:spot.x,y:spot.y+.9,z:spot.z});this.sim.playerCollider.setTranslation({x:spot.x,y:spot.y+.9,z:spot.z});
 }
 /** CBike::CalculateLeanMatrix is shared by the visible vehicle
  * and the rider's seat at physics handoff. */
 applyLean(position:Vector3,rotation:Quaternion){
  if(this.quad||!this.lean)return;
  const up=new Vector3(0,1,0).applyQuaternion(rotation);
  rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-this.lean))
   .multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-.05*Math.abs(this.lean)));
  position.addScaledVector(up,bikeLeanDrop(this.lean,this.assets.collision.bounds.min[2]));
 }
 update(alpha:number){
  // Match the physics wheel angle, which negates the right-positive rider input.
  const steering=-(this.previousSteer+(this.steer-this.previousSteer)*alpha)*this.assets.handling.values.steeringLock*Math.PI/180;
  this.forkSteering?.update(steering);
  this.wheelRoll?.update(this.previousWheelAngles,this.wheelPoses.map(p=>p.rotation),alpha,steering,this.previousQuadHeights,this.quadHeights);
  this.pedals?.update(this.previousCrankAngle,this.crankAngle,alpha);
  interpolateVehicleTransform(this.root,{body:this.body,previous:this.previous,previousRotation:this.previousRotation},alpha);
  this.root.position.y-=this.previousKerbTravel+(this.kerbTravel-this.previousKerbTravel)*alpha;
  this.renderBodyPosition.copy(this.root.position);
  const lit=this.lightsOn&&!this.wrecked;
  if(this.lamp)this.lamp.visible=lit;
  if(this.tailLamp){this.tailLamp.visible=lit;this.tailLamp.scale.setScalar(this.brake?0.45:0.3);}
  this.applyLean(this.root.position,this.root.quaternion);
  // Publish the final leaned pose before the camera and rider read its world transforms.
  composeVehicleRoot(this.root);
 }
 /** Rider animation selection for the player model (IFP block + clip names). */
 /** GangDriveBy group 74 holds the bar with the left hand only
  * (0x61f020). Ordinary motorcycle rides leave the pose untouched. */
 get policeDriveByHands(){return this.motorbike&&this.bars?{bars:this.bars,right:false}:undefined;}
 /** Seconds into the ride clip (BIKE_PEDAL, BIKE_RIDE): it runs while the rider is on the pedals. Held on one frame, a
  * BMX rider sat frozen mid-stroke with one knee up, leaning to the side. */
 rideTime=0;
 riderPose(){
  const prefix=this.assets.vehicle.animation,clipPrefix=prefix==='wayfarer'?'wf':prefix,bicycle=BICYCLES.has(prefix),speed=Math.abs(this.speed());
  const hop=this.hopState?.animation;
  // aQuadAnimations maps both BIKE_RIDE and BIKE_STILL to QUAD_ride; quad.ifp has no QUAD_still.
  const owner=bicycle?this.bicycleRider:this.riderAnimation,partials=owner?.associations.filter(a=>a.identifier!==194&&a.amount>0).map(a=>({clip:bikeRiderClipName(prefix,a.identifier),seconds:a.time,amount:a.amount}));
  const riding=this.quad||owner||bicycle&&hop;
  const idle=riding?`${clipPrefix}_ride`:speed>.5?(bicycle?`${clipPrefix}_pedal`:`${clipPrefix}_ride`):`${clipPrefix}_still`;
  const lean=this.quad?this.riderLean:this.lean,amount=bikeRiderLean(lean,this.assets.bike.fullAnimLean),right=lean>0;
  const hands=bicycle&&this.bars?{bars:this.bars,right:this.bicycleRider?.rightHandOnBar??true}:undefined;
  return {block:prefix,seat:this.seat(),hands,time:this.rideTime,baseTime:bicycle?this.bicycleRider?.baseTime:this.riderAnimation?.time,idle:prefix?idle.toLowerCase():idle,partials,passenger:`${clipPrefix}_${bicycle?'ride':'passenger'}`.toLowerCase(),overlay:!owner&&amount>.05?{clip:`${clipPrefix}_${right?'right':'left'}`.toLowerCase(),amount}:undefined,hop:bicycle&&hop?{clip:`${clipPrefix}_bunnyhop`,seconds:hop.seconds,amount:hop.amount}:undefined};
 }
 private updateReflection(lighting:number){
  // A blown-up vehicle's atomics lose their reflection passes.
  this.reflection.state.enabled.value=!(this as {wrecked?:boolean}).wrecked;
  this.reflection.update(lighting,this.body.translation(),this.body.rotation());
 }
 setLighting(rgb:readonly number[]|undefined,multiplier:number,night:number,lights?:NativePointLights,worldAmbient?:readonly number[]){
  const contact=worldAmbient?nativeContactLightMultiplier(worldAmbient,this.contactBrightness(night)):1;
  const darkening=setNativePhysicalLighting(this.ambient,rgb,multiplier*contact,contact,this.root,lights);
  if(this.reflection){
   const mean=rgb?(rgb[0]+rgb[1]+rgb[2])/3:.5;
   const reflection=worldAmbient?contact:Math.min(1.05,(mean+.5)*.95+.05);
   this.updateReflection(reflection*darkening);
  }
  this.visual?.setNight(night);
 }
 snapshot(){return {modelId:this.modelId,name:this.name,health:this.health,wrecked:this.wrecked,onFire:this.onFire,occupied:this.occupied,lean:+this.lean.toFixed(3),speed:+this.speed().toFixed(2),heading:+this.heading().toFixed(3),position:{...this.body.translation()},velocity:{...this.body.linvel()}};}
 /** What the script's vehicle host reads of any vehicle: the body under `car`, and whether it has gone (heading() is
  * the bike's own). */
 readonly car:{body:RAPIER.RigidBody;root:Group;setColors:(colors:NativeCarColors)=>void};disposed=false;
 /** A script's vehicle (CVehicle's MISSION_VEHICLE creation): the population never removes it; the script lets it go. */
 missionCar=false;
 partOfConvoy?:boolean;
 forcedRandomRouteSeed?:number;
 /** CVehicle::bConsideredByPlayer, which SET_VEHICLE_IS_CONSIDERED_BY_PLAYER clears: the player's enter search passes it over. */
 consideredByPlayer=true;
 dispose(){this.disposed=true;this.root.removeFromParent();this.visual?.dispose();this.physical.dispose();}
}
/** CBike::ProcessControl (0x6b6aa8, 0x6b92e4). During pickup the
 * resistance depends on the previous spin. The turn force is at
 * COM + right, so the turn mass cancels out of the roll impulse. */
export function mountRollRate(q:{x:number;y:number;z:number;w:number},forward:WorldPoint,angular:WorldPoint,dt:number){
 const spin=(angular.x*forward.x+angular.y*forward.y+angular.z*forward.z)/50,step=dt*50;
 const moving=spin*Math.pow(.88/(1+1000*spin*spin),step);
 // Right is orthogonal to forward. Only the vertical component of
 // right contributes to the projection onto the unrolled up axis.
 const horizontal=Math.hypot(forward.x,forward.z),rightY=2*(q.x*q.y+q.w*q.z);
 const error=horizontal>1e-6?Math.max(-1,Math.min(1,rightY/horizontal)):0;
 return 50*(moving+.1*error*step);
}
/** Return the signed angle to the upright plane times five per
 * second, about the forward axis. Used once the driver is seated. */
export function uprightRollRate(q:{x:number;y:number;z:number;w:number},forward:{x:number;y:number;z:number}){
 const up=rotate(q as RAPIER.Rotation,{x:0,y:1,z:0});
 let ux=-forward.x*forward.y,uy=1-forward.y*forward.y,uz=-forward.z*forward.y;const l=Math.hypot(ux,uy,uz);if(l<1e-6)return 0;ux/=l;uy/=l;uz/=l;
 // sin: forward · (up × wanted); cos: up · wanted.
 const cx=up.y*uz-up.z*uy,cy=up.z*ux-up.x*uz,cz=up.x*uy-up.y*ux;
 const angle=Math.atan2(forward.x*cx+forward.y*cy+forward.z*cz,up.x*ux+up.y*uy+up.z*uz);
 return Math.abs(angle)<.002?0:angle*5;
}
function rotate(q:RAPIER.Rotation,v:{x:number;y:number;z:number}){
 const {x,y,z}=v,qx=q.x,qy=q.y,qz=q.z,qw=q.w;
 return {x:(1-2*(qy*qy+qz*qz))*x+2*(qx*qy-qz*qw)*y+2*(qx*qz+qy*qw)*z,y:2*(qx*qy+qz*qw)*x+(1-2*(qx*qx+qz*qz))*y+2*(qy*qz-qx*qw)*z,z:2*(qx*qz-qy*qw)*x+2*(qy*qz+qx*qw)*y+(1-2*(qx*qx+qy*qy))*z};
}
const nativeBikeVector=(v:WorldPoint)=>({x:Math.fround(v.x),y:Math.fround(-v.z),z:Math.fround(v.y)});
const nativeBikeSpeed=(v:WorldPoint)=>nativeBikeVector({x:v.x/50,y:v.y/50,z:v.z/50});
const browserBikeSpeed=(v:WorldPoint)=>({x:v.x*50,y:v.z*50,z:-v.y*50});
const motorcycleBurstRoll=()=>Math.floor(Math.random()*0x80000000);
