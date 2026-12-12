import {applyScriptVehicleForce,type ScriptVehicleForceBasis} from './nativeScriptVehicleForce';
import {NativeClumpAlpha} from './nativeClumpAlpha';
import {bindClumpAlpha} from '../render/nativeClumpAlpha';
import {CHEATS} from './nativeCheats';
import {collisionHealthLoss} from './nativeCarDamage';
import {bindNativeCarDirt} from '../render/nativeCarDirt';
import {NativeCarReflection} from '../assets/nativeCarEnvMap';
import {resolveVehicleProps,type VehicleContactImpact,type VehicleProp} from './vehiclePropContacts';
import {randomSeed} from './nativeVehicleLights';
import {vehicleDestroyed} from './vehicleDestroyed';
import {bikeWheelSupports,bikeWheelSuspensionRays,frameModelPosition} from '../vehicle/nativeBikeWheels';
import {nativeSuspensionCompression,nativeSuspensionLine} from './nativeSuspension';
import {nativeSuspensionRestHeight} from './nativeSuspensionRestPose';
import {stepNativeBikeContactTimers,stepNativeBikeSuspension,type BikeSuspensionContact,type BikeSuspensionLines} from './nativeBikeSuspension';
import {motorcycleWheelBasis,motorcycleWheelSpeed,stepMotorcycleTyre,type MotorcycleMotion,type MotorcycleTyreState} from './nativeMotorcycleTires';
import {dampMotorcycleTurn} from './nativeMotorcycleTurnDamping';
import {nativeWetGripByte,nativeWetMultiplier} from './nativeSurfaceGrip';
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
import {bindBikeWheelRoll} from '../render/bikeWheelRoll';
import {bindBikeSteering} from '../render/bikeSteering';
import {bindBicyclePedals} from '../render/bicyclePedals';
import {bmxPedalPoseBlocksPower,bmxPedalVelocityDelta,bmxPlayerPedalPower,stepBmxDriverPedals,stepBmxPedalControl} from './nativeBmxPedalControl';
import type {TrafficControls} from './WorldCar';
import {NativeBicycleRider} from './nativeBicycleRider';
import type {BikeDriveByInput} from './nativeBikeDriveBy';
import {NativeBikeRiderController,bikeRiderClipName} from './nativeBikeRiderController';
import {stepBicycleCrank} from './bicycleCrank';
import {stepNativeBicycleHop,type BicycleHopState} from './nativeBicycleHop';
import {stepBikeWheelRoll,type BikeWheelRoll} from './bikeWheelRoll';
import {stepWheelAnimation} from './nativeWheelAnimation';
import {bindNativeCarLod} from '../render/nativeCarLod';
import RAPIER from '@dimforge/rapier3d-compat';
import {syncFrozenVehicle} from './nativeFrozenVehicle';
import {usesRecordingMotion} from './recordingBody';
import {AdditiveBlending,CanvasTexture,Euler,Group,Quaternion,Sprite,SpriteMaterial,Vector3,type Scene} from 'three';
import type {Simulation} from './Simulation';
import {modelObject} from '../assets/ModelObjects';
import {nativePhysicalAmbientState,setNativePhysicalLighting} from '../assets/nativeMaterial';
import type {NativePointLights} from '../world/nativePointLights';
import {installNativeVehicleBody} from './nativeVehicleBody';
import {composeVehicleRoot,interpolateVehicleTransform} from '../render/vehiclePose';
import {requireAsset} from '../assets/binary';
import {bikeLeanTarget,approachBikeLean} from './nativeBikeLean';
import {bikeLeanDrop,bikeRiderLean,quadRiderLean} from './nativeBikeLean';
import {nativePedals} from './nativePedals';
import {splitThrottle,type VehiclePedals} from '../input/vehiclePedals';
import {stepNativeMotorcycleTransmission,stepNativeTransmission} from './nativeTransmission';
import {controlsOffSpeedScale,rawSteerTowards,steerFraction} from './nativeQuadSteer';
import {bikePedals,bikeSteerFraction,motorcycleSteeringAngle} from './nativeBikeControls';
import {knockOffForce,knocksOffRider} from './nativeBikeKnockOff';
import {browserLocalDirection} from '../combat/nativeDamageAnim';
import {PED_SOLVER_GROUPS,vehicleSolverGroups} from './solverGroups';
import {bikeTooFastToBoard} from './BikeMount';
import {applyNativeBikeBuoyancy,type NativeBuoyancyBody,type NativeVec} from './nativeBuoyancy';
import {NATIVE_GRAVITY_MS2} from './nativeGravity';
import {cullAirResistance,nativeAirResistance,nativeCarAirResistance} from './nativeAirResistance';
import type {PhysicalProofs} from '../combat/nativePhysicalProofs';
import {blastBombTimerMs,notePlayerVehicleHarm,playerVehicleDamage,recordVehicleDamage,vehicleRefusesWeaponDamage,type VehicleDamager} from './carDamageHost';
import {stepBombTimer} from '../vehicle/nativeCarBomb';
import type {NativeBikeAssets} from '../assets/fixedWorldBike';
/** Rideable bike/quad models by ID with HUD names. */
export const PLAYABLE_BIKES:Readonly<Record<number,string>>={448:'Pizzaboy',461:'PCJ-600',462:'Faggio',463:'Freeway',468:'Sanchez',471:'Quadbike',481:'BMX',509:'Chopper',510:'Mountain Bike',521:'FCR-900',522:'NRG-500',523:'HPV-1000',581:'BF-400',586:'Wayfarer'};
/** Bicycle classes pedal; the rest (and the quad) ride motor-driven. */
const BICYCLES=new Set(['bmx','mtb','choppa']);
/** Authored wheelbase for the bicycle steering model (native wheelbase is unreversed). */
const WHEELBASE=1.4;
/** Authored coast-down when neither pedaling nor braking. */
const COAST_DECEL=3;
/** The CBmx models (vehicles.ide class bmx): the BMX, Chopper and Mountain Bike. */
const BMX_MODELS:ReadonlySet<number>=new Set([481,509,510]);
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
type WorldPoint={x:number;y:number;z:number};
type RoadMaterials=Pick<Awaited<ReturnType<typeof loadWorldRoadMaterials>>,'records'|'rows'>;
type MotorcycleContact=BikeSuspensionContact&{material:number};
const MOTORCYCLE_WHEEL_STATES=['normal','spinning','skidding','fixed'] as const;
const motorcycleSkidding=new WeakSet<Simulation>();
/** CBike::ProcessEntityCollision skips suspension lines against pedestrians. */
const bikeGround=(collider:RAPIER.Collider)=>collider.solverGroups()!==PED_SOLVER_GROUPS;
function withinBikePhysicsRange(at:WorldPoint,focus:WorldPoint){
 return (focus.x-at.x)**2+(focus.y-at.y)**2+(focus.z-at.z)**2<BIKE_PHYSICS_RADIUS**2;
}
/** Rideable bikes: arcade drive over prepared handling magnitudes, native lean
 * caps with an authored lean rate, knock-off from the reversed force formula,
 * jumpon/getoff mount timing, bike drive-by
 * lean-fire and engine audio hooks. Pillion passengers share the rear seat. */
export class WorldBike {
 private readonly alphaBinding=bindClumpAlpha(()=>this.visual?.materialBindings??[]);
 private readonly clumpAlpha=new NativeClumpAlpha(this.alphaBinding);
 get alpha(){return this.clumpAlpha.value;}
 setClumpAlpha(value:number){this.clumpAlpha.set(value);}
 /** CPed::GetBikeRidingSkill for the player: STAT_BIKE_SKILL / 1000 (the host reads the stat). */
 static ridingSkill?:()=>number;
 /** The player's CantBeKnockedOffBike, which the script sets (the host reads it). */
 static riderStaysOn?:()=>boolean;
 /** CCullZones::CamStairsForPlayer and FindZoneWithStairsAttributeForPlayer: the player stands in a stairs zone. */
 static playerOnStairs?:()=>boolean;
 /** Whether a ped of the script's sits on the bike's saddle: such a bike is not abandoned, so it never rests. */
 static hasDriverPed?:(bike:WorldBike)=>boolean;
 static playerPedalPower?:()=>number;
 /** Presence of the first passenger pointer, including a passenger dead in the seat. */
 static hasPassengerPed?:(bike:WorldBike)=>boolean;
 /** CEventKnockOffBike's response for the player: the host plays the fall clip CalcForcesAndAnims picked and the
  * get-up after it (CTaskComplexFallAndGetUp). */
 static onKnockedOff?:(clip:string)=>void;
 /** A protected pillion suppresses the crash event for both riders. */
 static scriptPassengerStaysOn?:(bike:WorldBike)=>boolean;
 static onScriptPassengerKnockedOff?:(bike:WorldBike,clip:string,velocity:{x:number;y:number;z:number})=>void;
 private nativeBodyCache?:{mass:number;turnMass:number;boundsMin:{x:number;y:number;z:number};boundsMax:{x:number;y:number;z:number}};
 /** Handling mass and turn mass with the collision model's bounds (native units), as WorldCar gives them: the ped
  * strike pass reads all of it, the driving AI the width. */
 get nativeBody(){if(!this.nativeBodyCache){const b=this.assets.collision.bounds,h=this.assets.handling.values;this.nativeBodyCache={mass:h.mass,turnMass:h.turnMass,boundsMin:{x:b.min[0],y:b.min[1],z:b.min[2]},boundsMax:{x:b.max[0],y:b.max[1],z:b.max[2]}};}return this.nativeBodyCache;}
 get modelFlags(){return this.assets.handling.values.modelFlags??0;}
 /** Distance from the bike's origin to the farthest corner of its collision bounds, for cheap range culls. */
 get boundRadius(){const b=this.assets.collision.bounds;return Math.hypot(Math.max(-b.min[0],b.max[0]),Math.max(-b.min[1],b.max[1]),Math.max(-b.min[2],b.max[2]));}
 /** A motorbike rather than a CBmx. */
 get motorbike(){return !BMX_MODELS.has(this.modelId);}
 /** No ground under the wheels. */
 get airborne(){return this.bikeContactFrame?this.bikeContactFrame.ratios.every(ratio=>ratio===1):!this.wheelsDown();}
 /** Whether the front and rear wheels have remaining ground contact time. */
 wheelContacts(){return {front:this.wheelsDown(.5),rear:this.wheelsDown(-.5)};}
 /** Per-line compression sampled before the last chassis step. The fallback represents the sphere-supported bikes. */
 get wheelSuspensionRatios():Readonly<BikeSuspensionLines>{
  if(this.bikeContactFrame)return this.bikeContactFrame.ratios;
  const {front,rear}=this.wheelContacts(),f=front?0:1,r=rear?0:1;
  return [f,f,r,r];
 }
 get wheelContactPoints(){
  if(this.bikeContactFrame)return this.bikeContactFrame.front+this.bikeContactFrame.rear;
  const {front,rear}=this.wheelContacts();return 2*(Number(front)+Number(rear));
 }
 /** CPhysical::m_nNumEntitiesCollided this step: the bodies it touches, or the ground its wheels rest on. */
 entitiesCollided(){
  const body=this.body,touched=new Set<number>();
  for(const [collider,other] of this.contactPairs()){
   if((other as {removed?:boolean}).removed||other.isSensor()||other.handle===this.sim.playerCollider.handle||other.parent()?.handle===body.handle)continue;
   let touching=false;this.sim.world.contactPair(collider,other,manifold=>{if(manifold.numContacts()>0)touching=true;});
   if(touching)touched.add(other.parent()?.handle??other.handle);
  }
  return touched.size+(!touched.size&&!this.onGhostRoad&&!this.airborne?1:0);
 }
 hasBodyContact(other:{car:{body:RAPIER.RigidBody}}){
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
 private readStepPairs(){
  const pairs=this.stepPairs,body=this.body;pairs.length=0;this.stepPairsRead=true;if(!body.isEnabled())return;
  for(let i=0;i<body.numColliders();i++){const collider=body.collider(i);this.sim.world.contactPairsWith(collider,other=>{if(other)pairs.push([collider,other]);});}
 }
 private contactPairs(){if(!this.stepPairsRead)this.readStepPairs();return this.stepPairs;}
 readonly body:RAPIER.RigidBody;readonly root=new Group();
 /** Process_1stPerson adds body position separately from the lean matrix's wheel-placement translation. */
 readonly renderBodyPosition=new Vector3();
 /** CCustomCarEnvMapPipeline's reflection state (every vehicle model uses the car pipeline). */
 readonly reflection=new NativeCarReflection();readonly name:string;readonly modelId:number;
 private physical:ReturnType<typeof installNativeVehicleBody>;
 private visual:ReturnType<typeof modelObject>|undefined;private ambient=nativePhysicalAmbientState();
 /** Native hull health: 1000, burning below 250, then BlowUpCar after 5000 ms (authored same-as-boat; CBike::BlowUpCar is not reversed). */
 health=1000;burnTimer=0;wrecked=false;
 /** Set by blowUp until the weapon system spawns its explosion. */
 pendingExplosion=false;
 occupied=false;throttle=0;steer=0;brake=false;message?:string;
 private playerPedals?:VehiclePedals;
 get pedalPressures(){return this.playerPedals??splitThrottle(this.throttle);}
 get brakeLightsActive(){return this.brakePedal>0&&!this.brake&&(this.occupied||!!WorldBike.hasDriverPed?.(this));}
 /** A pillion is an occupant without owning the bike's controls, AI or recording. */
 playerPassengerSeat=0;
 get playersVehicle(){return this.occupied||this.playerPassengerSeat>0;}
 get maximumPassengers(){return this.backSeat()?1:0;}
 setPlayerInAsPassenger(seat:number){
  this.playerPassengerSeat=seat;this.sim.setCrouched(false);this.sim.cameraExcludedBody=this.body;this.sim.playerCollider.setEnabled(false);
  this.sim.player.moveBlend=0;this.sim.player.speed=0;this.sim.player.jumpMomentum={x:0,z:0};this.syncPlayer();
 }
 setPlayerOutAsPassenger(foot:{x:number;y:number;z:number},heading=this.sim.player.heading){
  this.playerPassengerSeat=0;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);
  this.sim.player.position={...foot};this.sim.player.previous={...foot};this.sim.player.heading=heading;this.sim.player.moveBlend=0;
  this.sim.player.speed=0;this.sim.player.verticalSpeed=0;this.sim.player.jumpMomentum={x:0,z:0};this.sim.player.grounded=false;
  const centre={...foot,y:foot.y+.9};this.sim.playerBody.setTranslation(centre,true);this.sim.playerBody.setNextKinematicTranslation(centre);
 }
 worldPoint(local:{x:number;y:number;z:number}){return new Vector3(local.x,local.z,-local.y).applyQuaternion(new Quaternion().copy(this.body.rotation())).add(this.body.translation());}
 canStepOut(){const v=this.body.linvel(),w=this.body.angvel(),s=1/50;return Math.hypot(v.x,v.z)*s<=.01&&Math.abs(v.y)*s<=.05&&(w.x*w.x+w.y*w.y+w.z*w.z)*s*s<=.0004;}
 /** CVehicle::CanPedJumpOutCar (0x6D2030): a pillion may jump at v2D squared >= 0.07; the quad is an automobile. */
 canJumpOut(seconds=1/50){
  const v=this.body.linvel(),s=1/50,v2=(v.x*v.x+v.z*v.z)*s*s;
  if(!this.quad)return v2>=.07;
  const up=rotate(this.body.rotation(),{x:0,y:1,z:0});
  if(!(up.y<.3&&this.lastCollisionSeconds<=1))return v2>=.1&&v2<=.5;
  if(v2>=.1)return true;if(this.canStepOut())return false;
  const tenth=Math.pow(.9,seconds*30),w=this.body.angvel();this.body.setAngvel({x:w.x*tenth,y:w.y*tenth,z:w.z*tenth},true);
  const ts=seconds*50,m2=(v.x*v.x+v.y*v.y+v.z*v.z)*s*s,mult=m2/100>(ts*.008)**2?tenth:Math.max(0,1-ts/Math.sqrt(m2)*.016);
  this.body.setLinvel({x:v.x*mult,y:v.y*mult,z:v.z*mult},true);return false;
 }
 /** CAutoPilot's pedals while a script drives the bike (ScriptCarMissions), and whether the player's own bike is on a
  * script's driving task. */
 autopilot?:import('./WorldCar').WorldCar['autopilot'];scriptDriven?:boolean;
 /** The civilian traffic system owns this rider until the bike is taken or abandoned. */
 ambientRider=false;
 onAmbientRiderLeave?:()=>void;
 /** CPhysical::ProcessCollision supplies support from the active path link in STATUS_GHOST. */
 scriptGhostRoad?:number;
 private onGhostRoad=false;
 /** Route parking keeps the rider in physics while the ground is available. */
 parkingManeuver=false;
 parkingBrake=false;
 private engineState?:boolean;
 engineBroken=false;
 get engineRunning(){return this.engineState??(this.occupied||!!this.autopilot);}
 set engineRunning(on:boolean){this.engineState=on;}
 get engineOn(){return !this.wrecked&&!this.engineBroken&&!this.parkingBrake&&this.engineRunning;}
 private readonly roadClearance:number;
 /** Fixed wheel colliders can extend below the model box. Script moves need the same
  * resting clearance as creation, while suspension rays do not enlarge the hull. */
 get baseOffset(){return this.wheelColliders.size?this.roadClearance:-this.assets.collision.bounds.min[2];}
 private canUseGhostRoad(){
  return this.missionCar&&!this.playersVehicle&&!this.frozen&&!this.wrecked&&!this.carriedByRope&&this.recordingSlot<0&&this.body.isDynamic();
 }
 needsGhostRoad(){
  return this.canUseGhostRoad()&&(!!this.settleSpawnGround||!this.parkingManeuver&&!withinBikePhysicsRange(this.body.translation(),this.sim.worldFocus)||!this.collisionLoaded(0));
 }
 /** FREEZE_CAR_POSITION: the body held where it is. */
 frozen=false;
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
  return {throttle:a.native.gas,steer:Math.max(-1,Math.min(1,-a.native.steerAngle/lock)),brake:a.native.handbrake,native:a.native};
 }
 /** CEntity::m_nRandomSeed, and whether the lamps are lit this frame (GetVehicleLightsStatus; the host decides). */
 readonly randomSeed=randomSeed();lightsOn=false;
 /** Visual lean roll in radians (positive leans right); the body stays upright like the native render matrix. */
 lean=0;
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
 private lamp?:Sprite;private tailLamp?:Sprite;private night=0;
 private stepVelocity?:{x:number;y:number;z:number};
 /** The wheel support spheres used by the bicycle and quad adapters. */
 private readonly wheelColliders=new Set<number>();
 isTyreCollider(handle:number){return this.wheelColliders.has(handle);}
 private readonly wheelSupports:ReturnType<typeof bikeWheelSupports>;
 private readonly suspensionLines:readonly {x:number;y:number;z:number;length:number}[];
 private readonly suspensionTravel:number;
 private readonly bikeAirResistance?:number;
 private readonly motorcyclePitchTargets:{wheelie:number;stoppie:number};
 private readonly suspensionTimers:BikeSuspensionLines=[0,0,0,0];
 private readonly lineMaterials=[0,0,0,0];
 private readonly tyreContacts:[MotorcycleContact|undefined,MotorcycleContact|undefined]=[undefined,undefined];
 private readonly tyreStates:[MotorcycleTyreState,MotorcycleTyreState]=[0,0];
 private readonly tarmacAdhesion:number;
 private readonly coastBrake:number;
 wetRoads=0;
 private bikeContactFrame?:{ratios:BikeSuspensionLines;front:number;rear:number};
 private readonly collisionLighting=new Uint8Array(4).fill(DEFAULT_COLLISION_LIGHT);
 collisionLightForWheel(wheel:number){return this.collisionLighting[wheel];}
 contactBrightness(night:number){
  const light=this.collisionLighting;
  return nativeWheelContactBrightness(light[0],light[1],light[2],light[3],night);
 }
 private readonly rearPedalRays?:ReturnType<typeof bikeWheelSuspensionRays>;
 private stepTurn?:{x:number;y:number;z:number};
 /** OBJECT.DAT props the bike can damage and uproot (CPhysical::ApplyCollision's static-object branch, triple
  * damage for a bike), as the fleet's cars have. */
 propFor?:(other:RAPIER.Collider)=>VehicleProp|undefined;
 /** Props destroyed or knocked loose by this bike, for diagnostics. */
 propsSmashed=0;propsUprooted=0;
 private previous:{x:number;y:number;z:number};private previousRotation:RAPIER.Rotation;
 private wheelRoll?:ReturnType<typeof bindBikeWheelRoll>;
 private forkSteering?:ReturnType<typeof bindBikeSteering>;private previousSteer=0;
 private pedals?:ReturnType<typeof bindBicyclePedals>;private crankAngle=0;private previousCrankAngle=0;
 private wheelPoses:BikeWheelRoll[]=[];private previousWheelAngles:number[]=[];private wheelStepSeconds=0;
 /** CVehicleModelInfo's detail switch: chassis_vlo stands in for the full model only past the LOD distance. */
 private lod?:ReturnType<typeof bindNativeCarLod>;
 /** The camera's squared distance this frame, which picks the bike's detail (as for cars). */
 setViewDistance(distanceSquared:number,generationMultiplier:number){return this.lod?.update(distanceSquared,generationMultiplier);}
 constructor(private sim:Simulation,scene:Scene,readonly assets:NativeBikeAssets,position:{x:number;y:number;z:number},heading=0,private readonly road?:RoadMaterials){
  requireAsset(PLAYABLE_BIKES[assets.vehicle.id]&&assets.collision,'Unresolved bike resources.');
  requireAsset(assets.bike,`Unresolved bike handling: ${assets.vehicle.handling}.`);
  this.modelId=assets.vehicle.id;this.name=PLAYABLE_BIKES[this.modelId];
  const f=Math.fround,mass=assets.handling.values.mass;
  const degreesToRadians=f(Math.PI/180);
  this.motorcyclePitchTargets={wheelie:f(Math.sin(f(f(assets.bike.wheelieAng)*degreesToRadians))),
   stoppie:f(Math.sin(f(f(assets.bike.stoppieAng)*degreesToRadians)))};
  this.coastBrake=f(f(f(.9)*(mass<500?f(.2):1))/mass);
  const tarmac=road?.records?.get(1),wheel=road?.records?.get(NATIVE_WHEELBASE_SURFACE);
  this.tarmacAdhesion=road&&tarmac&&wheel?surfaceAdhesiveLimit(road.rows,wheel,tarmac):4.5;
  // The drive and suspension run outside the solid collision solver.
  this.physical=installNativeVehicleBody(sim.world,assets.collision!,assets.handling,{position,rotation:{x:0,y:Math.sin(heading/2),z:0,w:Math.cos(heading/2)}},
   // beforeStep sets the bike's ground velocity itself each step (the handling's acceleration, braking and coasting), so
   // contact friction is only drag. The BMX support spheres are fixed to the body and slide, and against the
   // ground's own friction they cost a hundred-kilo BMX about as much as its full pedalling.
   {friction:0,restitution:.05,frictionCombineRule:RAPIER.CoefficientCombineRule.Min});this.body=this.physical.body;this.car={body:this.body,root:this.root};
  this.wheelSupports=bikeWheelSupports(assets.model,assets.wheelFrames,assets.vehicle.frontWheelSize,assets.vehicle.rearWheelSize);
  const {suspensionUpperLimit,suspensionLowerLimit}=assets.handling.values;
  this.suspensionTravel=Math.fround(Math.fround(suspensionUpperLimit)-Math.fround(suspensionLowerLimit));
  this.suspensionLines=this.motorbike&&!this.quad&&this.wheelSupports.length===2?this.wheelSupports.flatMap(wheel=>{
   const {x,z,forward,backward,length}=bikeWheelSuspensionRays(wheel,suspensionUpperLimit,suspensionLowerLimit);
   return [{x,y:forward,z,length},{x,y:backward,z,length}];
  }):[];
  if(this.suspensionLines.length||!this.motorbike)this.bikeAirResistance=nativeCarAirResistance(assets.handling.values.dragMultiplier);
  const rearWheel=this.wheelSupports.at(-1);
  if(!this.motorbike&&assets.wheelFrames.rear.length&&rearWheel){
   this.rearPedalRays=bikeWheelSuspensionRays(rearWheel,suspensionUpperLimit,suspensionLowerLimit);
  }
  this.roadClearance=-this.wheelSupports.reduce((bottom,wheel)=>Math.min(bottom,wheel.center.z-wheel.radius),assets.collision.bounds.min[2]);
  if(!this.suspensionLines.length)for(const w of this.wheelSupports)
   this.wheelColliders.add(sim.world.createCollider(RAPIER.ColliderDesc.ball(w.radius).setTranslation(w.center.x,w.center.z,-w.center.y).setDensity(0).setFriction(0).setRestitution(.05).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),this.body).handle);
  // A car's solver group: peds are kinematic capsules that would stop the bike dead, so, as for cars, the ped strike
  // pass (CPhysical::ApplyCollision between the two) settles a bike meeting a ped instead of the solver.
  for(let i=0;i<this.body.numColliders();i++){const c=this.body.collider(i);c.setSolverGroups(vehicleSolverGroups(c));}
  if(assets.model&&assets.textures){
   try{this.visual=modelObject(assets.model,assets.textures,undefined,undefined,{worldLighting:true,ambient:this.ambient,carEnv:this.reflection.state});bindNativeCarDirt(this.visual.materialBindings).setLevel(randomSeed()%15);try{this.lod=bindNativeCarLod(this.visual.root,assets.model,[...assets.wheelFrames.front,...assets.wheelFrames.rear]);}catch{this.lod=undefined;}this.root.add(this.visual.root);}catch{this.visual=undefined;}
  }
  if(this.visual){
   this.wheelRoll=bindBikeWheelRoll(this.visual.root,assets.wheelFrames);
   if(!this.quad)this.forkSteering=bindBikeSteering(this.visual.root,assets.model,assets.vehicle.misc??-1);
   if(BMX_MODELS.has(this.modelId))this.pedals=bindBicyclePedals(this.visual.root,assets.model);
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
 speed(){const v=this.body.linvel(),q=this.body.rotation(),f=rotate(q,{x:0,y:0,z:-1});return v.x*f.x+v.y*f.y+v.z*f.z;}
 /** The coefficient a script wrote through SET_VEHICLE_AIR_RESISTANCE_MULTIPLIER (iOS 0x1001fe5f8). */
 private scriptAirResistance?:number;
 setAirResistanceMultiplier(multiplier:number){
  requireAsset(Number.isFinite(multiplier)&&multiplier>=0,'Invalid air resistance multiplier.');
  this.scriptAirResistance=Math.fround(nativeCarAirResistance(this.assets.handling.values.dragMultiplier)*Math.fround(multiplier));
 }
 canBeDamaged=true;onlyDamagedByPlayer=false;proofs?:PhysicalProofs;
 lastWeaponDamage=-1;lastDamagedBy?:VehicleDamager;
 /** CVehicle::InflictDamage (iOS 0x1004781b4) for a bike (a BMX too, though CBmx's BlowUpCar does nothing), with WorldCar.damage's arguments:
  * - the player's own one, once burning under 250, refuses blasts, rounds and the molotov (CanVehicleBeDamaged), and
  *   otherwise takes playerVehicleDamage's share;
  * - only health left is taken. Damage that takes the last of it destroys the vehicle and returns true. A blast's
  *   victim waits on the bomb timer; anything else blows it up at once (BlowUpCar). */
 damage(amount:number,_collider?:number,explosive=false,_shotDir?:unknown,options:{kind?:'bullet'|'fire'|'melee';byPlayer?:boolean;weapon?:number;by?:VehicleDamager|null}={}){
  const weapon=options.weapon??(explosive?51:options.kind==='fire'?37:options.kind==='melee'?0:22);
  if(this.wrecked||vehicleRefusesWeaponDamage(this,weapon,options.byPlayer))return false;
  recordVehicleDamage(this,options.weapon??(explosive?51:options.kind==='fire'?37:-1),options.byPlayer,options.by);
  if(this.occupied)amount=playerVehicleDamage(amount);
  notePlayerVehicleHarm(amount,options.byPlayer);
  if(this.health<=0)return false;
  if(this.health>amount){this.health-=amount;return false;}
  this.health=0;
  if(explosive){this.bombTimerMs=blastBombTimerMs();this.bombDetonatedByPlayer=options.byPlayer===true;}else this.blowUp(options.byPlayer===true);
  return true;
 }
 /** m_wBombTimer (ms): a blast's victim blows up when ProcessDelayedExplosion has counted it down. */
 bombTimerMs=0;bombDetonatedByPlayer=false;explosionByPlayer=false;
 /** CBike::BlowUpCar; CBmx overrides it with a NOP, so the BMX, Chopper and Mountain Bike never explode (the
  * blow-up-cars cheat and a wreck included). */
 blowUp(byPlayer=false){
  if(this.wrecked||!this.motorbike||this.canBeDamaged===false)return;this.explosionByPlayer=byPlayer;this.wrecked=true;this.engineRunning=false;this.health=0;this.bombTimerMs=0;this.pendingExplosion=true;vehicleDestroyed.report?.('road',this);
  if(this.playersVehicle){this.occupied=false;this.playerPassengerSeat=0;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);this.sim.vehicleOccupantDied();}
 }
 /** Set upright at its heading, still, just clear of the ground: the end of a pick-up (CBike's bGettingPickedUp). */
 standUpright(){
  const forward=rotate(this.body.rotation(),{x:0,y:0,z:-1}),h=Math.atan2(-forward.x,-forward.z),p=this.body.translation();
  this.body.setRotation({x:0,y:Math.sin(h/2),z:0,w:Math.cos(h/2)},true);this.body.setTranslation({x:p.x,y:p.y+.3,z:p.z},true);
  this.clearSuspensionContacts();
  this.body.setLinvel({x:0,y:0,z:0},true);this.body.setAngvel({x:0,y:0,z:0},true);this.lean=0;
 }
 /** UpdateSkip dispatches by base vehicle type. CBmx shares the CBike road pose, and CQuadBike uses CAutomobile's. */
 placeOnRoadProperly(building?:(collider:RAPIER.Collider)=>boolean){
  const {body,assets}=this,{world}=this.sim,{suspensionUpperLimit,suspensionLowerLimit,suspensionForce}=assets.handling.values;
  if(this.quad){
   const lines=nativeVehicleSuspension(assets.vehicle,assets.handling,assets.model);
   placeAutomobileOnRoad(world,body,{
    frontY:lines.frontLeft.start.y,rearY:-lines.rearRight.start.y,
    frontHeight:nativeSuspensionRestHeight(lines.frontLeft,suspensionForce),
    rearHeight:nativeSuspensionRestHeight(lines.rearLeft,suspensionForce),
   },building);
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
    return hit?top-hit.timeOfImpact:position.y;
   };
   const frontGround=ground(front),rearGround=ground(rear);
   const wheel=frameModelPosition(assets.model,assets.wheelFrames.front[0]);
   const line=nativeSuspensionLine(wheel,suspensionUpperLimit,suspensionLowerLimit,assets.vehicle.frontWheelSize??assets.vehicle.rearWheelSize??.6);
   const height=nativeSuspensionRestHeight(line,suspensionForce);
   const pitch=Math.atan2(frontGround-rearGround,front-rear),centre=(front+rear)/2;
   body.setRotation(new Quaternion().setFromEuler(new Euler(pitch,yaw,0,'YXZ')),true);
   body.setTranslation({x:position.x+fx*centre,y:(frontGround+rearGround)/2+height,z:position.z+fz*centre},true);
  }
  this.previous={...body.translation()};this.previousRotation={...body.rotation()};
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
 /** Clear disembark spot beside the bike, or null when both sides are blocked. */
 exitFoot(){
  const p=this.body.translation(),q=new Quaternion().copy(this.body.rotation());
  for(const side of [-1,1]){
   const out=new Vector3(side*1.2,1.5,0).applyQuaternion(q).add(new Vector3().copy(p));
   const hit=this.sim.world.castRay(new RAPIER.Ray(out,{x:0,y:-1,z:0}),6,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.body);if(!hit)continue;
   const foot={x:out.x,y:out.y-hit.timeOfImpact+.04,z:out.z},center={...foot,y:foot.y+.9};
   if(this.sim.world.intersectionWithShape(center,{x:0,y:0,z:0,w:1},new RAPIER.Capsule(.6,.3),undefined,undefined,this.sim.playerCollider,this.body))continue;
   return foot;
  }
  return null;
 }
 /** Boarding with a short jumpon mount (vault onto the saddle). */
 finishEnter(){
  this.releaseAmbientRider();
  if(this.motorbike)this.engineRunning=!this.wrecked&&!this.engineBroken;
  this.sim.setCrouched(false);this.occupied=true;this.mountTimer=0.6;this.sim.playerCollider.setEnabled(false);this.sim.cameraExcludedBody=this.body;this.afterStep();return `${this.name} · W/S pedal · A/D steer · Space brake · F exit`;
 }
 releaseAmbientRider(){
  if(!this.ambientRider)return;
  this.ambientRider=false;this.autopilot=undefined;this.riderAnimation=undefined;
  const leave=this.onAmbientRiderLeave;this.onAmbientRiderLeave=undefined;leave?.();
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
  hop?:boolean;disabled?:boolean;sprint?:boolean;sprintJustPressed?:boolean;sprintDisabled?:boolean;driveBy?:BikeDriveByInput}={throttle:0,steer:0,brake:false},
  sources?:ReadonlyMap<number,InstalledCollisionSource>){
  this.wheelStepSeconds=0;this.riderDriveByReady=false;
  // These associations were requested on the player's clump, never the next NPC's.
  if(!this.occupied&&this.playerDriveByOwner){
   const associations=(this.bicycleRider??this.riderAnimation)?.associations;
   if(associations)for(let i=associations.length-1;i>=0;i--)if(associations[i].identifier>=202&&associations[i].identifier<=204)associations.splice(i,1);
   this.playerDriveByOwner=false;
  }
  this.riderDriveBy=this.occupied?input.driveBy:undefined;
  if(this.riderDriveBy)this.playerDriveByOwner=true;
  const hasDriver=this.occupied||this.ambientRider||!!WorldBike.hasDriverPed?.(this),bicycle=!this.motorbike;
  if(!hasDriver){this.bicycleRider=undefined;this.riderAnimation=undefined;if(bicycle)this.rideTime=0;this.pedalCoefficient=0;}
  this.playerBoost=false;this.playerCyclingFrame=undefined;
  if(!this.occupied)this.accelerateHeld=false;
  this.previousSteer=this.steer;
  this.previousCrankAngle=this.crankAngle;
  // A departed driver's association belongs to that ped, never the next rider of this vehicle.
  if(!this.occupied){this.hopState=undefined;this.controlJump=0;this.hopLaunch=undefined;}
  if(this.wheelRoll)this.previousWheelAngles=this.wheelPoses.map(p=>p.rotation);
  this.clumpAlpha.step(dt);
  // ProcessDelayedExplosion, which CBike::ProcessControl runs too, whether or not the body is in the world: a blast's
  // victim carried out of range still goes up on time.
  if(stepBombTimer(this,dt*50))this.blowUp(this.bombDetonatedByPlayer);
  const awaitingGround=this.settleSpawnGround?.()===false;
  const at=this.body.translation(),focus=this.sim.worldFocus??this.sim.player.position;
  const frozen=syncFrozenVehicle(this.body,this.frozen),nearby=withinBikePhysicsRange(at,focus);
  const recorded=usesRecordingMotion(this.body,this.recordingSlot);
  const active=recorded||!awaitingGround&&(nearby||this.parkingManeuver)&&this.collisionLoaded(dt),road=this.scriptGhostRoad;
  const ghostRoad=road!==undefined&&!active&&this.canUseGhostRoad()?road:undefined;
  this.onGhostRoad=ghostRoad!==undefined;
  this.body.setEnabled(active);this.root.visible=nearby||recorded;
  if(!active&&this.bikeContactFrame)this.clearSuspensionContacts();
  if(!active&&ghostRoad===undefined)return;
  this.previous={...this.body.translation()};this.previousRotation={...this.body.rotation()};
  if(frozen)return;
  this.wheelStepSeconds=dt;
  // Attached to another vehicle (ATTACH_CAR_TO_CAR): a kinematic body the host sets on it after the step.
  if(this.body.bodyType()===RAPIER.RigidBodyType.KinematicPositionBased){this.clearSuspensionContacts();return;}
  // A playback without car AI owns the body (bDisableCollisionForce, a velocity-driven body here): the bike's own
  // pedals and balance would fight the recording's speeds.
  if(recorded){this.clearSuspensionContacts();return;}
  if(this.skipPhysics(dt)){this.standLean(dt);return;}
  this.playerPedals=this.wrecked||input.disabled?undefined:input.pedals;
  this.throttle=this.wrecked||input.disabled?0:input.throttle;
  this.steer=input.steer;this.brake=input.brake;
  // The raw steer follows the pad a fifth of the way a frame: CAutomobile::ProcessControlInputs for the quad, whose
  // steer angle is the lock times its square, and CBike::ProcessControlInputs (iOS 0x100456178) for every other bike,
  // whose angle is the lock times the raw steer itself. A key press is not full lock at once: taken raw, each tap threw
  // the bike into its full turn and its full 48 degree lean, and it would not ride straight.
  this.rawSteer=rawSteerTowards(this.rawSteer,input.steer,dt);this.steer=this.quad?steerFraction(this.rawSteer):bikeSteerFraction(this.rawSteer);
  this.bunnyHop(dt,!!input.hop,input.disabled);
  if(this.onFire){this.burnTimer+=dt;if(this.burnTimer>5)this.blowUp();}else this.burnTimer=0;
  const h=this.assets.handling.values,rotation=this.body.rotation(),v=this.body.linvel();
  const ghostYaw=ghostRoad===undefined?undefined:Math.atan2(2*(rotation.x*rotation.z+rotation.w*rotation.y),1-2*(rotation.x**2+rotation.y**2));
  const q=ghostYaw===undefined?rotation:{x:0,y:Math.sin(ghostYaw/2),z:0,w:Math.cos(ghostYaw/2)};
  // CAutomobile::ProcessControl for the quad and CBike::ProcessControlInputs for the rest: the player's bike with the
  // controls disabled is held to 0.28 units a frame.
  if(input.disabled){const f=controlsOffSpeedScale(Math.hypot(v.x,v.y,v.z));if(f<1){v.x*=f;v.y*=f;v.z*=f;}}
  const nativeMotorcycle=ghostRoad===undefined&&this.suspensionLines.length>0;
  const airCoefficient=this.scriptAirResistance??(ghostRoad===undefined?this.bikeAirResistance:undefined);
  let verticalSpeed=ghostRoad===undefined?v.y-NATIVE_GRAVITY_MS2*dt:0,airTurn:WorldPoint|undefined;
  if(airCoefficient!==undefined){
   // CPhysical applies drag after gravity in native 50 Hz units.
   const w=this.body.angvel(),air=nativeAirResistance({x:v.x/50,y:-v.z/50,z:verticalSpeed/50},
    {x:w.x/50,y:-w.z/50,z:w.y/50},dt*50,airCoefficient,cullAirResistance.multiplier);
   v.x=air.linear.x*50;v.z=-air.linear.y*50;v.y=verticalSpeed=air.linear.z*50;airTurn=air.angular;
  }
  const forward=rotate(q,{x:0,y:0,z:-1}),speed=v.x*forward.x+v.y*forward.y+v.z*forward.z;
  // Prepared native per-step magnitudes become browser per-second rates at 50 Hz (×50 units × 50 steps).
  const top=this.assets.handling.maxFlatVelocity*50,reverse=this.assets.handling.maxReverseVelocity*50;
  const accelRate=h.engineAcceleration*2500,brakeRate=h.brakeDeceleration*2500;
  const pressures=this.pedalPressures,accelerate=Math.round(pressures.accelerate*255),brake=Math.round(pressures.reverse*255);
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
   stepBmxPedalControl(state,{accelerate,acceleratePressed:accelerate>0&&!this.accelerateHeld,held,justPressed:input.sprintJustPressed??(held&&!player.sprintInputHeld),capacity:this.sim.playerSprintCapacity(),fastBlend:this.bicycleRider?.fastBlend,neverTired:!!this.sim.neverTired?.(),adrenaline:player.adrenaline>0,sprintDisabled:input.sprintDisabled},dt*50);
   this.accelerateHeld=accelerate>0;player.sprintInputHeld=held;player.stamina=state.energy;player.sprintButtonSpeed=state.buttonSpeed;player.sprintExhausted=state.energy<=0&&state.buttonSpeed<=0;
   this.playerBoost=state.boost;this.pedalCoefficient=state.coefficient;gas=state.gas;
   this.playerCyclingFrame={gas,boost:state.boost,velocity:[v.x/50,-v.z/50,v.y/50]};
   // The native decision snaps tiny steering angles to zero before testing straight acceleration.
   if(state.steer===0)this.steer=0;
  }else if(bicycle&&hasDriver&&!this.onGhostRoad){
   this.pedalCoefficient=stepBmxDriverPedals(this.pedalCoefficient,ai?.bmxPedalBurst,dt*50,this.useCarCheats);
  }
  const poseBlocksPower=bicycle&&hasDriver&&!this.onGhostRoad&&(gas!==0||this.pedalCoefficient>5)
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
  const drivenMotorcycle=(this.occupied||this.autopilot)?motorcycleContacts:undefined;
  let thrust=0;
  if(motorcycleContacts){
   const transmission=stepNativeMotorcycleTransmission(this.assets.handling,this.gear,{velocity:speed/50,throttle:this.gasPedal,timeStep:dt*50,
    cheat:CHEATS.isActive('perfectHandling')?'perfect':'none'});
   this.gear=transmission.state.gear;thrust=transmission.acceleration;
  }
  if(!motorcycleAirborne&&!drivenMotorcycle){
   // CQuadBike delegates power to CAutomobile's engine gate. CBike still calculates drive from the pedals.
   if((!this.quad||engineOn)&&(motorcycleContacts?gas!==0:Math.abs(gas)>.05)){
    if(motorcycleContacts){if(motorcycleContacts.rear>0)want+=thrust*50;}
    else if(gas>0){
     // The flat-speed limit caps transmission thrust. Pedal force can push a bicycle faster, with drag still applied.
     const driveLimit=bicycle?Math.max(top,speed):top;
     want=Math.min(driveLimit,speed+accelRate*dt*gas);
    }else want=Math.max(reverse,speed+accelRate*dt*gas);
   }else want=speed>0?Math.max(0,speed-COAST_DECEL*dt):Math.min(0,speed+COAST_DECEL*dt);
   if(braking>0)want=speed>0?Math.max(0,speed-brakeRate*dt*braking):Math.min(0,speed+brakeRate*dt*braking);
  }
  const requestedSteer=this.steer,lock=h.steeringLock*Math.PI/180;
  const player=this.occupied&&!this.scriptDriven;
  let wheelAngle=lock*requestedSteer;
  if(motorcycleContacts){
   const f=Math.fround,nativeLock=f(f(h.steeringLock*f(Math.PI))/180);
   const ratios=motorcycleContacts.ratios,rearMaterial=this.lineMaterials[ratios[2]<ratios[3]?2:3];
   const rearGroup=this.road?.records?.get(rearMaterial)?.adhesionGroup;
   wheelAngle=motorcycleSteeringAngle({requested:f(f(requestedSteer)*nativeLock),previous:this.previousSteer*lock,
    lean:this.lean,lock:nativeLock,velocityX:v.x/50,velocityY:-v.z/50,forwardSpeed:speed/50,timeStep:dt*50,player,
    frontContact:motorcycleContacts.front>0,tarmacAdhesion:this.tarmacAdhesion,
    rearLoose:player&&motorcycleContacts.front>0&&speed>.5&&(rearGroup==='LOOSE'||rearGroup==='SAND'),
    traction:h.tractionMultiplier,speedSteer:this.assets.bike.speedSteer,slipSteer:this.assets.bike.slipSteer});
   this.steer=lock>0?wheelAngle/lock:0;
  }else{
   wheelAngle*=1+(this.assets.bike.speedSteer-1)*Math.min(1,Math.abs(speed)/15);
  }
  const steerAngle=-wheelAngle;
  let yaw=Math.max(-2.5,Math.min(2.5,speed*Math.tan(steerAngle)/WHEELBASE));
  if(motorcycleContacts?motorcycleContacts.front===0:!this.wheelsDown()&&!this.wheelsDown(.5)&&!this.wheelsDown(-.5)){
   yaw=airTurn?airTurn.z*50:this.body.angvel().y;
   // A ridden CBmx can keep turning with the stick in the air (CBmx::ProcessAI, iOS 0x100458ddc).
   if(bicycle&&this.occupied){
    const x=Math.max(-1,Math.min(1,input.steer)),spin=yaw/50;
    if(spin<BMX_AIR_SPIN_CAP&&x<0||spin>-BMX_AIR_SPIN_CAP&&x>0)yaw-=BMX_AIR_SPIN_RATE*x*dt*50*50;
   }
  }
  const preserveMomentum=drivenMotorcycle||motorcycleAirborne;
  const linear={x:preserveMomentum?v.x:forward.x*want,y:verticalSpeed,z:preserveMomentum?v.z:forward.z*want};
  if(bicycle&&hasDriver&&!this.onGhostRoad&&!poseBlocksPower&&this.pedalCoefficient>5&&this.rearPedalContact(at,q)){
   const power=playerPedalling?(WorldBike.playerPedalPower?.()??bmxPlayerPedalPower(0,100,0,0)):this.useCarCheats?1.25:1;
   const delta=bmxPedalVelocityDelta({x:forward.x,y:-forward.z,z:forward.y},{x:v.x/50,y:-v.z/50,z:v.y/50},this.assets.handling.maxFlatVelocity,h.mass,dt*50,power);
   linear.x+=delta.x*50;linear.z-=delta.y*50;linear.y+=delta.z*50;
  }
  if(!springContacts&&!this.onGhostRoad&&gas>.05&&speed>-.5&&!this.quad&&(this.occupied||this.autopilot))this.stepUp(forward,Math.max(0,speed)*dt);
  const roll=!this.quad&&!this.wrecked&&(this.occupied||this.autopilot)?uprightRollRate(q,forward):0;
  const angular={x:forward.x*roll,y:yaw+forward.y*roll,z:forward.z*roll};
  if(springContacts&&suspensionDown){
   const right=rotate(q,{x:1,y:0,z:0}),turn=this.body.angvel();
   const centerOfMass=nativeBikeVector(rotate(q,this.body.localCom()));
   const pitchMotion=player&&motorcycleContacts?browserBikeSpeed(dampMotorcycleTurn({
    angular:nativeBikeSpeed(turn),right:nativeBikeVector(right),forward:nativeBikeVector(forward),
    up:nativeBikeVector(rotate(q,{x:0,y:1,z:0})),centerOfMass,turnMass:h.turnMass,timeStep:Math.fround(dt*50),
    compression:motorcycleContacts.ratios,rearContact:rearContactBeforeStep,skill:WorldBike.ridingSkill?.()??0,
    ...this.motorcyclePitchTargets,
   })):turn;
   const pitch=pitchMotion.x*right.x+pitchMotion.y*right.y+pitchMotion.z*right.z;
   angular.x+=right.x*pitch;angular.y+=right.y*pitch;angular.z+=right.z*pitch;
   const loadedSprings=springContacts.some(Boolean);
   if(loadedSprings||drivenMotorcycle){
    let motion:MotorcycleMotion={linear:nativeBikeSpeed(linear),angular:nativeBikeSpeed(angular)};
    if(loadedSprings){
     motion=stepNativeBikeSuspension({...motion,centerOfMass,down:nativeBikeVector(suspensionDown),contacts:springContacts,
      mass:h.mass,turnMass:h.turnMass,forceLevel:h.suspensionForce,bias:h.suspensionBias,damping:h.suspensionDamping,timeStep:Math.fround(dt*50)});
     Object.assign(angular,browserBikeSpeed(motion.angular));
    }
    // CBike applies both tyre forces to the motion already updated by the springs.
    const drivenLinear=drivenMotorcycle?this.stepMotorcycleTyres(dt,q,nativeBikeVector(forward),motion,centerOfMass,
     drivenMotorcycle,steerAngle,thrust,nativeBrake,this.brake||!!input.disabled,burnout&&!this.brake,player):motion.linear;
    Object.assign(linear,browserBikeSpeed(drivenLinear));
   }
  }
  this.body.setLinvel(linear,!this.onGhostRoad);
  this.body.setAngvel(angular,!this.onGhostRoad);
  // CPhysical::ApplySpeed: an abandoned bike lying on its side (|up.z| < 0.707) that is all but still (move speed
  // under 0.05, turn speed under 0.01 a frame) has its move speed halved every frame.
  if(!this.occupied&&!this.quad){const up=rotate(q,{x:0,y:1,z:0}),m=this.body.linvel(),w=this.body.angvel();
   if(Math.abs(up.y)<.707&&(m.x*m.x+m.y*m.y+m.z*m.z)/2500<.0025&&(w.x*w.x+w.y*w.y+w.z*w.z)/2500<.0001){const k=Math.pow(.5,dt*50);this.body.setLinvel({x:m.x*k,y:m.y*k,z:m.z*k},true);}}
  this.lastCollisionSeconds+=dt;
  // Native lean caps with an authored rate; quads stay level.
  if(!this.standLean(dt)){
   const target=this.quad?0:bikeLeanTarget(requestedSteer,Math.abs(speed),this.assets.bike.maxLean);
   this.lean=approachBikeLean(this.lean,target,this.assets.bike.desLean,dt);
  }
  // CQuadBike::ProcessAI leaves this vehicle-owned lean untouched for NPC/empty quads.
  if(this.quad&&this.occupied){const f=Math.fround,full=f(f(this.assets.bike.fullAnimLean)*f(Math.PI/180));this.riderLean=quadRiderLean(this.riderLean,steerAngle,h.steeringLock,full,this.assets.bike.desLean,f(dt*50));}
  if(ghostRoad!==undefined&&ghostYaw!==undefined){
   // ApplySpeed on the synthetic road. Rapier handles the integration again once terrain collision is available.
   const angle=ghostYaw+yaw*dt;
   this.body.setTranslation({x:at.x+linear.x*dt,y:ghostRoad+this.roadClearance,z:at.z+linear.z*dt},false);
   this.body.setRotation({x:0,y:Math.sin(angle/2),z:0,w:Math.cos(angle/2)},false);
  }else this.floatOnWater(dt);
  this.stepVelocity={...this.body.linvel()};this.stepTurn={...this.body.angvel()};
  this.mountTimer=Math.max(0,this.mountTimer-dt);
  this.engine01=(this.modelId===481||this.modelId===510||this.modelId===509)?Math.min(1,Math.abs(this.throttle)):Math.min(1,Math.abs(want)/Math.max(1,top));
  if(this.occupied||this.autopilot)this.stepWheelState(dt,speed,gas,braking,burnout&&!this.brake,!!motorcycleContacts);
 }
 private stepWheelState(dt:number,speed:number,gas:number,braking:number,burnout:boolean,updatedGear:boolean){
  const a=this.audio,front=this.wheelsDown(.5)?1:0,rear=this.wheelsDown(-.5)?1:0,timeStep=dt*50,locked=braking>.5&&rear&&Math.abs(speed)>.04*50;
  let rate:number;a.driveOnGroundLastFrame=a.driveOnGround;
  if(this.quad){
   // CAutomobile::ProcessControl's rate over four wheels: a driven wheel off the ground under more than half gas races.
   const q=this.quadWheels,drive=this.assets.handling.values.driveType;rate=0;a.driveOnGround=0;
   for(let i=0;i<4;i++){
    const isFront=i===0||i===2,down=isFront?front:rear,driven=drive==='4'||isFront&&drive==='F'||!isFront&&drive==='R';
    q.counts[i]=down;q.states[i]=down&&driven&&burnout?'spinning':!isFront&&locked?'fixed':'normal';
    if(down&&driven)a.driveOnGround++;
    if(driven&&(!down&&Math.abs(gas)>.5||q.states[i]==='spinning'))rate+=10;
   }
   rate*=drive==='4'?.25:.5;a.contactWheels=2*(front+rear);
  }else{
   a.counts[0]=front;a.counts[1]=rear;
   a.states[0]=updatedGear?MOTORCYCLE_WHEEL_STATES[this.tyreStates[0]]:'normal';
   a.states[1]=updatedGear?MOTORCYCLE_WHEEL_STATES[this.tyreStates[1]]:rear&&burnout?'spinning':locked?'fixed':'normal';
   // CAutomobile::ProcessControl's rate for the one driven wheel: off the ground under more than half gas it races.
   rate=!rear&&Math.abs(gas)>.5||a.states[1]==='spinning'?5:0;a.driveOnGround=rear;
   a.contactWheels=this.bikeContactFrame?this.bikeContactFrame.front+this.bikeContactFrame.rear:front+rear;
  }
  const k=Math.pow(rate>=a.spinForAudio?.95:.7,timeStep);a.spinForAudio=a.spinForAudio*k+(1-k)*rate;a.brake=braking;
  this.freewheeling=!this.motorbike&&front+rear>0&&braking<=.5&&Math.abs(gas)<=.05;
  const velocity=speed/50,h=this.assets.handling;
  if(!updatedGear&&velocity>=h.maxReverseVelocity&&velocity<=h.values.maxVelocity&&timeStep<=3){
   try{this.gear=stepNativeTransmission(h,{gear:this.gear},{velocity,throttle:Math.max(-1,Math.min(1,gas)),timeStep,hasDriveWheelContact:rear>0}).state.gear;}catch{/* The gear stays. */}
  }
 }
 /** CBmx::ProcessBunnyHop (0x6C0590) and LaunchBunnyHopCB (0x6C0390): holding the hop button charges up to 25 steps,
  * letting go plays the hop out, and then, with a front and a rear wheel down, the bike jumps
  * 0.06 x (1 + charge/25) units a frame along its up axis. The gas is cut while the hop pose holds. The turn force
  * that tips the nose is left out: this controller keeps the bike from pitching. */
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
  if(result.cutGas){this.throttle=0;this.playerPedals=undefined;}
 }
 private launchBunnyHop(charge:number){
  // CBmx::LaunchBunnyHopCB: both axles must touch. STAT_MOD_6 is a retail stub; the cheat multiplies power by five.
  const power=(Math.min(charge/25,1)+1)*(CHEATS.isActive('hugeBunnyHop')?5:1);
  if(this.wheelsDown(.5)&&this.wheelsDown(-.5)){const up=rotate(this.body.rotation(),{x:0,y:1,z:0}),v=this.body.linvel(),dv=.06*power*50;this.body.setLinvel({x:v.x+up.x*dv,y:v.y+up.y*dv,z:v.z+up.z*dv},true);}
 }
 /** Fixed ground or water under the bike. An unloaded area uses the autopilot's road height when available. */
 private groundCheck={seconds:0,loaded:true};
 settleSpawnGround?:()=>boolean;
 private collisionLoaded(dt:number){
  // Looked at every tenth of a second while it moves (a ridden bike covers six units in half a second), and only forty
  // units down: a ray five hundred long found a structure far under a road not yet streamed in, and a homie's BMX
  // rode off the window's edge and fell to it. Water under it counts as somewhere to be. The player's own bike is
  // always inside the window (the terrain hold sees to that) and may fall far off a roof, so it looks all the way.
  const g=this.groundCheck,v=this.body.linvel();g.seconds-=dt;if(g.seconds>0)return g.loaded;g.seconds=Math.hypot(v.x,v.z)>1?.1:.5;
  const p=this.body.translation();
  g.loaded=!!this.sim.world.castRay(new RAPIER.Ray({x:p.x,y:p.y+2,z:p.z},{x:0,y:-1,z:0}),this.occupied?500:40,true,RAPIER.QueryFilterFlags.ONLY_FIXED)||this.waterLevel?.(p.x,-p.z)!==undefined;
  return g.loaded;
 }
 /** Use the same four line results for suspension, wheel contact time and per-line compression. */
 private sampleSuspension(p:WorldPoint,q:RAPIER.Rotation,down:WorldPoint,dt:number,sources?:ReadonlyMap<number,InstalledCollisionSource>){
  const {body,sim}=this,{world,playerCollider}=sim;
  const contacts=this.suspensionLines.map((line,index):MotorcycleContact|undefined=>{
   const o=rotate(q,{x:line.x,y:line.z,z:-line.y}),origin={x:p.x+o.x,y:p.y+o.y,z:p.z+o.z};
   // Native wheel lines intersect the model's surface. A line beginning inside a box can cross its exit face.
   const hit=world.castRayAndGetNormal(new RAPIER.Ray(origin,down),line.length,false,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,playerCollider,body,bikeGround);
   if(!hit||hit.timeOfImpact>=line.length)return;
   const compression=nativeSuspensionCompression(hit.timeOfImpact/line.length,this.suspensionTravel,line.length);
   if(compression>=1)return;
   const source=sources?.get(hit.collider.handle)?.source;
   const surface=source&&nativeCollisionSurface(source,hit);
   const material=this.lineMaterials[index]=surface?.material??0;
   if(surface)this.collisionLighting[index]=surface.light;
   const d=hit.timeOfImpact,point={x:o.x+down.x*d,y:o.y+down.y*d,z:o.z+down.z*d};
   const groundSpeed=hit.collider.parent()?.velocityAtPoint({x:p.x+point.x,y:p.y+point.y,z:p.z+point.z})??{x:0,y:0,z:0};
   return {compression,point:nativeBikeVector(point),normal:nativeBikeVector(hit.normal),groundSpeed:nativeBikeSpeed(groundSpeed),material};
  });
  const ratios:BikeSuspensionLines=[contacts[0]?.compression??1,contacts[1]?.compression??1,contacts[2]?.compression??1,contacts[3]?.compression??1];
  const {front,rear}=stepNativeBikeContactTimers(this.suspensionTimers,ratios,dt*50);
  this.bikeContactFrame={ratios,front,rear};
  // A missed line retains its last surface while the contact timer is still active.
  this.tyreContacts[0]=front?contacts[ratios[0]<ratios[1]?0:1]??this.tyreContacts[0]:undefined;
  this.tyreContacts[1]=rear?contacts[ratios[2]<ratios[3]?2:3]??this.tyreContacts[1]:undefined;
  return contacts;
 }
 private clearSuspensionContacts(){
  if(!this.bikeContactFrame)return;
  this.bikeContactFrame=undefined;this.suspensionTimers.fill(0);this.lineMaterials.fill(0);this.tyreContacts.fill(undefined);this.tyreStates.fill(0);
 }

 /** The rear tyre samples the motion after the front tyre's impulse, as it does in CBike::ProcessControl. */
 private stepMotorcycleTyres(dt:number,q:RAPIER.Rotation,forward:WorldPoint,motion:MotorcycleMotion,centerOfMass:WorldPoint,
  frame:NonNullable<WorldBike['bikeContactFrame']>,steering:number,thrust:number,pedalBrake:number,handbrake:boolean,burnout:boolean,player:boolean){
  if(!this.tyreContacts[0]&&!this.tyreContacts[1])return motion.linear;
  const f=Math.fround,h=this.assets.handling.values,timeStep=f(dt*50),gas=f(this.gasPedal);
  const wheelSurface=this.road?.records?.get(NATIVE_WHEELBASE_SURFACE);
  const chassis={right:nativeBikeVector(rotate(q,{x:1,y:0,z:0})),forward};
  const brake=f(f(f(pedalBrake)*h.brakeDeceleration)*timeStep),grip=f(f(f(.0039999997)*h.tractionMultiplier)*.25);
  let skidding=motorcycleSkidding.has(this.sim);
  for(const axle of [0,1] as const){
   const tyre=this.tyreContacts[axle];
   if(!tyre)continue;
   const rear=axle===1,index=axle*2;
   const surface=this.road?.records?.get(tyre.material);
   const wet=player&&surface?nativeWetMultiplier(nativeWetGripByte(surface.wetGrip),this.wetRoads):1;
   const adhesive=surface&&wheelSurface&&this.road?surfaceAdhesiveLimit(this.road.rows,wheelSurface,surface):this.tarmacAdhesion;
   const burst=this.audio.burst[axle];
   const tractionBias=player?f(2*(rear?f(1-h.tractionBias):h.tractionBias)):1;
   const adhesion=rear&&burnout?0:f(f(f(grip*adhesive)*wet)*(burst?f(.4):1));
   const brakeBias=player?f(2*(rear?f(1-h.brakeBias):h.brakeBias)):1;

   // The native contact lever uses the leading line at the front and the trailing line at the rear.
   const line=this.suspensionLines[rear?3:0],ratio=Math.min(frame.ratios[index],frame.ratios[index+1]);
   const z=f(f(line.z-f(ratio*this.suspensionTravel))-f(this.wheelSupports[axle].radius));
   const point=nativeBikeVector(rotate(q,{x:0,y:z,z:-line.y}));
   const basis=motorcycleWheelBasis(chassis,tyre.normal,rear?0:steering);
   const result=stepMotorcycleTyre({...basis,chassis,motion,point,centerOfMass,
    relativeSpeed:motorcycleWheelSpeed(motion,point,centerOfMass,tyre.groundSpeed),
    mass:h.mass,turnMass:h.turnMass,rear,gas,thrust:rear?thrust:0,
    brake:f((rear&&handbrake?20000:rear&&burnout?0:brake)*brakeBias),coastBrake:this.coastBrake,
    adhesion:f(adhesion*tractionBias),tractionLoss:h.tractionLoss,sideGrip:1,timeStep,
    previousState:this.tyreStates[axle],skidding,mode:axle,burstRoll:burst?motorcycleBurstRoll:undefined});
   motion=result.motion;this.tyreStates[axle]=result.state;skidding=result.skidding;
  }
  if(skidding)motorcycleSkidding.add(this.sim);
  return motion.linear;
 }
 /** The sphere-supported bicycle controller lifts across low steps, including the collision mesh seam near Market Station. */
 private stepUp(forward:{x:number;y:number;z:number},ahead:number){
  // The road it stands on, straight down from the body (the collision bounds reach below the tyres).
  const MAX_STEP=.35,p=this.body.translation(),b=this.assets.collision.bounds;
  const under=this.sim.world.castRay(new RAPIER.Ray({x:p.x,y:p.y,z:p.z},{x:0,y:-1,z:0}),1.5,true,RAPIER.QueryFilterFlags.ONLY_FIXED);if(!under)return;
  const bottom=p.y-under.timeOfImpact;
  // From the tail of the bike to just past its nose: the rear wheel catches on a step the front has climbed.
  const h=Math.hypot(forward.x,forward.z);if(h<.5)return;const fx=forward.x/h,fz=forward.z/h,reach=b.max[1]-b.min[1]+ahead+.15;
  const o={x:p.x+fx*b.min[1],z:p.z+fz*b.min[1]};
  const ray=(y:number)=>this.sim.world.castRayAndGetNormal(new RAPIER.Ray({x:o.x,y,z:o.z},{x:fx,y:0,z:fz}),reach,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  // A face near vertical is a step; a hill's road is not.
  const low=ray(bottom+.05);if(!low||Math.abs(low.normal.y)>.5)return;
  // How high it reaches: the forward ray raised five hundredths at a time until it passes over (a sliver has no top
  // face to find from above); still blocked at MAX_STEP, it is a wall.
  let lift=0;
  for(let rise=.1;rise<=MAX_STEP+1e-6;rise+=.05){const r=ray(bottom+rise);if(!r||r.timeOfImpact>low.timeOfImpact+.2){lift=rise;break;}}
  if(!lift)return;
  this.body.setTranslation({x:p.x,y:p.y+lift+.02,z:p.z},true);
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
  this.lean=keep*this.lean-(1-keep)*(Math.asin(right.y)+SIDE_STAND_LEAN);
  return true;
 }
 private fakeForce={x:0,y:0,z:0};private fakeTorque={x:0,y:0,z:0};private fakeFrames=0;
 /** physicalFlags.bCarriedByRope: a crane's hook holds it. */
 carriedByRope=false;
 private get abandoned(){return !(this.occupied||this.autopilot||this.scriptDriven||this.mountTimer>0||WorldBike.hasDriverPed?.(this)||this.inWater);}
 /** CPlaceable::SetHeading or SetPosn on a bike at rest (SET_CAR_HEADING turning a script's bike where it stands): the
  * new matrix is all there is to it, as its physics stay skipped, though a wheel the turn sinks a little into a slope
  * would have the solver throw a woken body out of it. TWAR7's PCJ-600, turned in the yard behind the Ballas' house,
  * was thrown up and rolled away so. A bike someone rides or drives is placed and goes on. */
 place(position:{x:number;y:number;z:number},rotation:{x:number;y:number;z:number;w:number}){
  const body=this.body;
  this.clearSuspensionContacts();
  body.setTranslation(position,false);body.setRotation(rotation,false);body.setLinvel({x:0,y:0,z:0},false);body.setAngvel({x:0,y:0,z:0},false);
  // Idle needs a wheel on the ground (the suspension not at full stretch): one set down in the air comes down first.
  if(this.abandoned&&!this.wrecked&&this.tyreOnGround()){this.fakeFrames=10;this.stepVelocity={x:0,y:0,z:0};this.stepTurn={x:0,y:0,z:0};body.sleep();}
  else{this.fakeFrames=0;body.wakeUp();}
 }
 private skipPhysics(dt:number){
  const body=this.body;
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
 /** A tyre on the ground (its suspension not at full stretch): the ground within a few centimetres under a wheel ball,
  * which the idle rest asks for. wheelsDown's reach is a ride's (it finds the road a metre under a bike in a hop). */
 private tyreOnGround(){
  // The wheels from the body's own pose: a collider's world place lags a body just set down until the next step.
  const p=this.body.translation(),q=this.body.rotation();
  for(const wheel of this.wheelSupports){
   // As a suspension line, from above the wheel to a little under the tyre: a tyre sunk into a slope it was set down on
   // is on the ground too.
   const {center,radius:r}=wheel,o=rotate(q,{x:center.x,y:center.z,z:-center.y}),t={x:p.x+o.x,y:p.y+o.y,z:p.z+o.z};
   if(this.sim.world.castRay(new RAPIER.Ray({x:t.x,y:t.y+r,z:t.z},{x:0,y:-1,z:0}),2*r+.15,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.body))return true;
  }
  return false;
 }
 private wheelsDown(along=0){
  if(this.onGhostRoad)return true;
  const contacts=this.bikeContactFrame;
  if(contacts)return along>0?contacts.front>0:along<0?contacts.rear>0:contacts.front+contacts.rear>0;
  const p=this.body.translation(),f=rotate(this.body.rotation(),{x:0,y:0,z:-1});
  const hit=this.sim.world.castRay(new RAPIER.Ray({x:p.x+f.x*along,y:p.y+.2+f.y*along,z:p.z+f.z*along},{x:0,y:-1,z:0}),1.4,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.body);
  return !!hit;
 }
 /** Either of the rear suspension lines can transmit the burst. */
 private rearPedalContact(position:RAPIER.Vector,rotation:RAPIER.Rotation){
  const rays=this.rearPedalRays;if(!rays)return false;
  const down=rotate(rotation,{x:0,y:-1,z:0});
  const touches=(y:number)=>{
   const offset=rotate(rotation,{x:rays.x,y:rays.z,z:-y});
   const hit=this.sim.world.castRay(new RAPIER.Ray({x:position.x+offset.x,y:position.y+offset.y,z:position.z+offset.z},down),rays.length,true,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.body);
   return hit!==null&&hit.timeOfImpact<rays.length;
  };
  return touches(rays.forward)||touches(rays.backward);
 }
 assertTerrainSupport(handles:Iterable<number>){
  return assertNativeVehicleTerrainSupport(this.sim.world,handles,this.body,
   this.wheelSupports.map(wheel=>({start:wheel.center,lineLength:wheel.radius})));
 }
 /** Pin the embarked player to the bike; knock-offs eject through the reversed force formula. */
 afterStep(){
  if(this.wheelRoll&&this.wheelStepSeconds>0){
   const dt=this.wheelStepSeconds;this.wheelStepSeconds=0;
   if(this.body.isEnabled()){
    this.advanceWheelRoll(dt);
    if(this.motorbike&&(this.occupied||this.ambientRider||WorldBike.hasDriverPed?.(this))){
     const block=this.assets.vehicle.animation,duration=(id:number)=>WorldBike.riderClipSeconds?.(block,bikeRiderClipName(block,id));
     if(this.riderAnimation||[194,195,196,197,198,199,200,202,203,204].every(id=>(duration(id)??0)>0)){
      const owner=this.riderAnimation??=new NativeBikeRiderController(id=>duration(id)!),full=Math.fround(Math.fround(this.assets.bike.fullAnimLean)*Math.fround(Math.PI/180));
      owner.step(dt,{speed:this.speed()/50,lean:this.quad?this.riderLean:this.lean,leanFwd:0,fullAnimLean:full,maxFlatVelocity:this.assets.handling.maxFlatVelocity,maxReverseVelocity:this.assets.handling.maxReverseVelocity,gas:this.gasPedal,brake:this.brakePedal,player:this.occupied,passenger:!!this.pillion||!!WorldBike.hasPassengerPed?.(this),quad:this.quad},this.riderDriveBy);
      this.riderDriveByReady=owner.driveByShotReady;this.rideTime=owner.time;
     }
    }
    if(this.pedals&&(this.occupied||WorldBike.hasDriverPed?.(this))){
     if(!this.motorbike){
      const block=this.assets.vehicle.animation,duration=(id:number)=>WorldBike.riderClipSeconds?.(block,bikeRiderClipName(block,id));
      if(this.bicycleRider||[194,195,196,197,198,199,200,202,203,204,206,207,208].every(id=>(duration(id)??0)>0)){
       const clock=this.bicycleRider??=new NativeBicycleRider(id=>duration(id)!),full=Math.fround(Math.fround(this.assets.bike.fullAnimLean)*Math.fround(Math.PI/180));
       clock.step(dt,{model:this.modelId,speed:this.speed()/50,coefficient:this.pedalCoefficient,gear:this.gear,maxFlatVelocity:this.assets.handling.maxFlatVelocity,maxReverseVelocity:this.assets.handling.maxReverseVelocity,fullAnimLean:full,lean:this.lean,leanFwd:0,gas:this.gasPedal,brake:this.brakePedal,player:this.occupied,passenger:!!this.pillion||!!WorldBike.hasPassengerPed?.(this),status:this.occupied?0:3},!!this.hopState?.animation,this.crankAngle,this.riderDriveBy);
       this.riderDriveByReady=clock.driveByShotReady;this.rideTime=clock.time;
      }
     }
     this.crankAngle=this.bicycleRider?.crank!=null&&!this.hopState?.animation?this.bicycleRider.crank:stepBicycleCrank(this.crankAngle,dt*50,undefined,this.hopState?.animation?.amount);
    }
   }
  }
  // A new step: its pairs are read when first asked for (a resting bike with no step speed has no props pass).
  this.stepPairsRead=false;
  let impactOverrides:ReadonlyMap<number,VehicleContactImpact|null>|undefined;
  if(this.body.isEnabled()){
   const props=!!this.propFor&&!!this.stepVelocity&&!!this.stepTurn&&!this.wrecked;
   const out=resolveVehicleProps({world:this.sim.world,body:this.body,playerColliderHandle:this.sim.playerCollider.handle,pre:this.stepVelocity,preTurn:this.stepTurn,
    mass:this.assets.handling.values.mass,turnMass:this.assets.handling.values.turnMass,occupied:this.occupied,wrecked:this.wrecked,bike:true,propFor:this.propFor,pairs:props?this.contactPairs():undefined});
   this.propsSmashed+=out.smashed;this.propsUprooted+=out.uprooted;
   impactOverrides=out.impactOverrides;
  }
  this.collisionKnockOff(impactOverrides);
  if(this.pendingExplosion){this.pendingExplosion=false;return true;}
  if(!this.playersVehicle)return false;
  const up=rotate(this.body.rotation(),{x:0,y:1,z:0});
  if(up.y<0){this.finishExit();this.message='The bike tipped over.';return false;}
  this.syncPlayer();return false;
 }
 private advanceWheelRoll(dt:number){
  const frontCount=this.assets.wheelFrames.front.length,front=this.wheelsDown(.5),rear=this.wheelsDown(-.5),speed=this.speed()/50;
  const driven=!!(this.occupied||this.autopilot);
  this.wheelPoses=this.wheelPoses.map((p,i)=>{
   const isFront=i<frontCount,contact=isFront?front:rear,radius=(isFront?this.assets.vehicle.frontWheelSize??this.assets.vehicle.rearWheelSize??.6:this.assets.vehicle.rearWheelSize??this.assets.vehicle.frontWheelSize??.6)/2;
   const state=!driven?'normal':this.quad?this.quadWheels.states[isFront?0:1]:this.audio.states[isFront?0:1];
   if(!this.quad)return stepBikeWheelRoll(p,state,speed,radius,contact,dt*50);
   const drive=this.assets.handling.values.driveType,powered=drive==='4'||(isFront?drive==='F':drive==='R');
   // The quad shares the automobile's wheel update, including its driven airborne branch. Suspension remains the bike controller's axle probes.
   return stepWheelAnimation({...p,steering:0,height:0},{timeStep:dt*50,state,forwardSpeed:speed,radius,contactCount:contact?1:0,driven:powered,acceleration:driven?this.gasPedal:0,steering:0,startHeight:0,springLength:1,compression:0});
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
 /** CBike::ProcessBuoyancy over WATER.DAT surfaces, at native gravity (unscaled). The controller keeps the
  * bike from pitching or rolling, so of the turn force only the yaw damping stays. Drowning with CJ on board, he loses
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
 /** Knock-off from the velocity change the contact solver applied during the world step. */
 private collisionKnockOff(impactOverrides:ReadonlyMap<number,VehicleContactImpact|null>|undefined){
  const before=this.stepVelocity;this.stepVelocity=undefined;
  if(!before||!this.body.isEnabled())return;
  const v=this.body.linvel(),dx=v.x-before.x,dy=v.y-before.y,dz=v.z-before.z,change=Math.hypot(dx,dy,dz);
  if(change<.5)return;
  this.lastCollisionSeconds=0;
  const hit=this.strongestCollision(impactOverrides);
  // CBike::VehicleDamage (iOS 0x100450e04): a collision of 1 or more, which ScalePlayerVehicleDamage leaves as it is for
  // any bike but the player's own, knocks the bike off its side stand past 20, and it goes over.
  if(hit&&this.onSideStand&&hit.intensity>=1&&(this.occupied?playerVehicleDamage(hit.intensity):hit.intensity)>20)this.onSideStand=false;
  // CBike::DamageKnockOffRider: a rider the script keeps on (CANT_BE_KNOCKED_OFF_NEVER) is never thrown, and the
  // force is zeroed for the player on stairs (CamStairsForPlayer and a stairs zone holding him).
  const mass=this.assets.handling.values.mass;let knocked=false;
  if(hit&&this.playersVehicle&&!WorldBike.riderStaysOn?.()&&!WorldBike.playerOnStairs?.()){
   const q=this.body.rotation(),right=rotate(q,{x:1,y:0,z:0}),forward=rotate(q,{x:0,y:0,z:-1}),up=rotate(q,{x:0,y:1,z:0}),n=hit.normal;
   const dir={fwd:n.x*forward.x+n.y*forward.y+n.z*forward.z,up:n.x*up.x+n.y*up.y+n.z*up.z,right:n.x*right.x+n.y*right.y+n.z*right.z};
   const force=knockOffForce({intensity:hit.intensity,mass,player:true,skill:WorldBike.ridingSkill?.()??0,dir,worldZ:n.y,upZ:up.y,sanchez:this.modelId===468,quad:this.quad});
   knocked=knocksOffRider(force)&&(!this.occupied||!WorldBike.scriptPassengerStaysOn?.(this));
  }
  // CQuadBike is a CAutomobile: CAutomobile::VehicleDamage returns as soon as DamageKnockOffRider throws the rider,
  // before the health loss; otherwise the collision comes out of its health, ridden or not (half of it with CJ
  // aboard, a quarter otherwise), and the hit that would empty it leaves 1.
  if(hit&&this.quad&&!this.wrecked&&!knocked){
   // The player's own quad: iOS ScalePlayerVehicleDamage on the intensity, as for a car.
   const h=this.assets.handling.values,loss=collisionHealthLoss({intensity:this.occupied?playerVehicleDamage(hit.intensity):hit.intensity,mass:h.mass,collisionDamageMultiplier:h.collisionDamageMultiplier,playerVehicle:this.occupied,hitByPlayerVehicle:false,modelId:this.modelId});
   if(loss>0){const previous=this.health;this.health-=loss;if(this.health<=0&&previous>0)this.health=1;}
  }
  if(knocked)this.knockOff(v,{x:dx,y:dy,z:dz},change);
 }
 /** CPhysical's m_fDamageIntensity and m_vecLastCollisionImpactVelocity: of the step's contacts, the one with the
  * largest impulse (mass times units a frame: the solver's kg·m/s over 50) and its normal into the bike. Only the
  * collision model counts. CBike's wheels are suspension lines, which raise no collision, so a tyre ball's contact
  * is ground the suspension takes (a kerb or bump it climbs) unless it meets the tyre side-on, below 0.3 of the
  * bike's up (an obstacle as tall as the axle: a wall, a car), where the frame's spheres would have struck. */
 private strongestCollision(impactOverrides:ReadonlyMap<number,VehicleContactImpact|null>|undefined){
  const up=rotate(this.body.rotation(),{x:0,y:1,z:0});let best:{intensity:number;normal:{x:number;y:number;z:number}}|undefined;
  for(const [collider,other] of this.contactPairs()){
   if((other as {removed?:boolean}).removed||other.isSensor()||other.handle===this.sim.playerCollider.handle)continue;
   const owner=other.parent()?.handle;
   if(owner===this.body.handle||owner!==undefined&&impactOverrides?.get(owner)===null)continue;
   const wheel=this.wheelColliders.has(collider.handle);
   this.sim.world.contactPair(collider,other,(manifold,flipped)=>{
    if(!manifold.numContacts())return;
    const m=manifold.normal(),normal=flipped?{x:m.x,y:m.y,z:m.z}:{x:-m.x,y:-m.y,z:-m.z};
    if(wheel&&normal.x*up.x+normal.y*up.y+normal.z*up.z>=.3)return;
    let impulse=0;for(let c=0;c<manifold.numContacts();c++)impulse+=manifold.contactImpulse(c);
    const intensity=impulse/50;
    if(intensity>0&&(!best||intensity>best.intensity))best={intensity,normal};
   });
  }
  return best;
 }
 /** Seconds since the last collision the contact solver registered (m_nLastCollisionTime). */
 lastCollisionSeconds=Infinity;
 get collisionAge(){return this.lastCollisionSeconds;}
 /** CVehicle::CanPedJumpOutCar's automobile branch for the quad: tipped past up.z 0.3 and hit within the last second,
  * the plain speed window gives way to a roll-off at any speed from 0.1 units a frame. */
 get tippedAfterCrash(){return this.quad&&rotate(this.body.rotation(),{x:0,y:1,z:0}).y<.3&&this.lastCollisionSeconds<1;}
 /** CEventKnockOffBike with KNOCK_OFF_TYPE_SKIDBACKFRONT (the only type CBike::DamageKnockOffRider raises). The rider
  * keeps the bike's move speed and takes -0.3 (a BMX -0.2) of the collision's velocity change flat, plus 3 to 5 (a
  * BMX 6) / 70 units a frame up; the clip is the one for the side the hit came from (GetLocalDirection of the
  * reversed impact: KO_SKID_BACK in front, KD_RIGHT left, KO_SKID_FRONT behind, KD_LEFT right). A rider with nowhere
  * clear to go (SetPedSafePosition fails) stays on. */
 private knockOff(velocity:{x:number;y:number;z:number},impact:{x:number;y:number;z:number},change:number){
  const spot=this.knockOffSpot(),driver=this.occupied;
  const player=this.sim.player,factor=this.motorbike?-.3:-.2;
  const up=(3+Math.random()*((this.motorbike?5:6)-3))/70*50;
  const launch={x:velocity.x+factor*impact.x,y:velocity.y+up,z:velocity.z+factor*impact.z};
  const direction=change>0?browserLocalDirection(player.heading,-impact.x,-impact.z):0;
  const clip=(['ko_skid_back','kd_right','ko_skid_front','kd_left'] as const)[direction];
  if(spot){
   this.leave(spot);
   this.sim.collisionPush={x:launch.x,z:launch.z};
   player.verticalSpeed=launch.y;player.grounded=false;player.speed=0;this.sim.exitCarriesSpeed=true;
   this.sim.ignoreVehicleOnExit(this.body);
   WorldBike.onKnockedOff?.(clip);
   this.message='Knocked off the bike!';
  }
  // DamageKnockOffRider sends the same impact to the pillion. Each seat checks for a safe exit independently.
  if(driver)WorldBike.onScriptPassengerKnockedOff?.(this,clip,launch);
 }
 /** CTaskSimpleBikeJacked on the rider, after its BIKE_HIT (BikeMount.jacked): BIKE_FALL_OFF (the jacker is at a
  * front door) and a forced CEventKnockOffBike of type 55 (KNOCK_OFF_TYPE_NONE_1): he leaves with the bike's move
  * speed and no push of his own. */
 pulledOff(){
  if(!this.occupied)return false;
  const spot=this.knockOffSpot();if(!spot)return false;
  const v={...this.body.linvel()};this.leave(spot);
  const player=this.sim.player;
  this.sim.collisionPush={x:v.x,z:v.z};player.verticalSpeed=v.y;player.grounded=false;player.speed=0;this.sim.exitCarriesSpeed=true;
  this.sim.ignoreVehicleOnExit(this.body);
  WorldBike.onKnockedOff?.('bike_fall_off');
  return true;
 }
 /** CEventKnockOffBike with KNOCK_OFF_TYPE_EXPLOSION, which CWorld::TriggerExplosionSectorList gives a BMX's rider.
  * Its knock-off direction is 0: BIKE_FALLR, and on a bike moving under 0.3 units a frame a push of 6 back along the
  * bike and 5 up it over his 70 kg (ApplyMoveForce); faster, he keeps the ride's speed. It is not forced, so a rider
  * the script keeps on stays on. Returns whether he came off. */
 explosionKnockOff(){
  if(!this.playersVehicle||WorldBike.riderStaysOn?.())return false;
  const spot=this.knockOffSpot();if(!spot)return false;
  const v={...this.body.linvel()};this.leave(spot);
  if(Math.hypot(v.x,v.y,v.z)/50<.3){
   const q=this.body.rotation(),forward=rotate(q,{x:0,y:0,z:-1}),up=rotate(q,{x:0,y:1,z:0}),k=50/70;
   v.x+=(forward.x*-6+up.x*5)*k;v.y+=(forward.y*-6+up.y*5)*k;v.z+=(forward.z*-6+up.z*5)*k;
  }
  const player=this.sim.player;
  this.sim.collisionPush={x:v.x,z:v.z};player.verticalSpeed=v.y;player.grounded=false;player.speed=0;this.sim.exitCarriesSpeed=true;
  this.sim.ignoreVehicleOnExit(this.body);
  WorldBike.onKnockedOff?.('bike_fallr');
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
 private knockOffSpot(seat=this.body.translation()){
  const p=this.body.translation();
  const clear=(foot:{x:number;y:number;z:number})=>{
   const center={x:foot.x,y:foot.y+.9,z:foot.z};
   if(this.sim.world.intersectionWithShape(center,{x:0,y:0,z:0,w:1},new RAPIER.Capsule(.6,.3),RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.body))return false;
   const dx=center.x-p.x,dy=center.y-p.y,dz=center.z-p.z,length=Math.hypot(dx,dy,dz);
   return length<1e-3||!this.sim.world.castRay(new RAPIER.Ray(p,{x:dx/length,y:dy/length,z:dz/length}),length,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS|RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,undefined,this.sim.playerCollider,this.body);
  };
  if(clear(seat)){const lifted={...seat,y:seat.y+.5};return clear(lifted)?lifted:seat;}
  for(const dy of [.6,-.6]){const tried={...seat,y:seat.y+dy};if(clear(tried))return tried;}
  return this.exitFoot();
 }
 /** CTaskSimpleCarSetPedOut: the rider is off the bike at `spot`. */
 private leave(spot:{x:number;y:number;z:number}){
  if(this.playerPassengerSeat){this.setPlayerOutAsPassenger(spot);return;}
  this.playerPedals=undefined;
  this.occupied=false;this.throttle=0;this.steer=0;this.rawSteer=0;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);this.sim.player.position=spot;this.sim.player.previous={...spot};this.sim.playerBody.setTranslation({x:spot.x,y:spot.y+.9,z:spot.z},true);this.sim.playerBody.setNextKinematicTranslation({x:spot.x,y:spot.y+.9,z:spot.z});this.sim.playerCollider.setTranslation({x:spot.x,y:spot.y+.9,z:spot.z});
 }
 update(alpha:number){
  // Match the physics wheel angle, which negates the right-positive rider input.
  this.forkSteering?.update(-(this.previousSteer+(this.steer-this.previousSteer)*alpha)*this.assets.handling.values.steeringLock*Math.PI/180);
  this.wheelRoll?.update(this.previousWheelAngles,this.wheelPoses.map(p=>p.rotation),alpha);
  this.pedals?.update(this.previousCrankAngle,this.crankAngle,alpha);
  interpolateVehicleTransform(this.root,{body:this.body,previous:this.previous,previousRotation:this.previousRotation},alpha);
  this.renderBodyPosition.copy(this.root.position);
  const lit=this.lightsOn&&!this.wrecked;
  if(this.lamp)this.lamp.visible=lit;
  if(this.tailLamp){this.tailLamp.visible=lit;this.tailLamp.scale.setScalar(this.brake?0.45:0.3);}
  // CalculateLeanMatrix: GetMatrix() × RotateY(lean) × RotateX(−0.05·|lean|), so the nose dips a twentieth of the
  // lean before the roll about the forward axis, then the wheels drop (1-cos) × bbox min.
  const up=new Vector3(0,1,0).applyQuaternion(this.root.quaternion);
  this.root.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-this.lean)).multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-.05*Math.abs(this.lean)));
  this.root.position.addScaledVector(up,bikeLeanDrop(this.lean,this.assets.collision!.bounds.min[2]));
  // Publish the final leaned pose before the camera and rider read its world transforms.
  composeVehicleRoot(this.root);
 }
 /** Rider animation selection for the player model (IFP block + clip names). */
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
  const lean=this.quad?this.riderLean:this.lean,amount=bikeRiderLean(lean,this.assets.bike.fullAnimLean),right=this.quad?lean>0:this.steer>0;
  return {block:prefix,seat:this.seat(),time:this.rideTime,baseTime:bicycle?this.bicycleRider?.baseTime:this.riderAnimation?.time,idle:prefix?idle.toLowerCase():idle,partials,passenger:`${clipPrefix}_${bicycle?'ride':'passenger'}`.toLowerCase(),overlay:!owner&&amount>.05?{clip:`${clipPrefix}_${right?'right':'left'}`.toLowerCase(),amount}:undefined,hop:bicycle&&hop?{clip:`${clipPrefix}_bunnyhop`,seconds:hop.seconds,amount:hop.amount}:undefined};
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
  this.night=night;this.visual?.setNight(night);
 }
 snapshot(){return {modelId:this.modelId,name:this.name,health:this.health,wrecked:this.wrecked,onFire:this.onFire,occupied:this.occupied,lean:+this.lean.toFixed(3),speed:+this.speed().toFixed(2),heading:+this.heading().toFixed(3),position:{...this.body.translation()},velocity:{...this.body.linvel()}};}
 /** What the script's vehicle host reads of any vehicle: the body under `car`, and whether it has gone (heading() is
  * the bike's own). */
 readonly car:{body:RAPIER.RigidBody;root:Group};disposed=false;
 /** A script's vehicle (CVehicle's MISSION_VEHICLE creation): the population never removes it; the script lets it go. */
 missionCar=false;
 partOfConvoy?:boolean;
 forcedRandomRouteSeed?:number;
 /** CVehicle::bConsideredByPlayer, which SET_VEHICLE_IS_CONSIDERED_BY_PLAYER clears: the player's enter search passes it over. */
 consideredByPlayer=true;
 dispose(){this.disposed=true;this.root.removeFromParent();this.visual?.dispose();this.physical.dispose();}
}
/** The roll rate (rad/s, about the forward axis) that brings a body's up axis back to the vertical plane through its
 * forward axis within about a fifth of a second: the signed angle from its up to world up with the forward part taken
 * out, times five a second. */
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
