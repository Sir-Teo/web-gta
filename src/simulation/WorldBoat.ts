import {stepCheatFlight} from './nativeCheatFlight';
import {CHEATS} from './nativeCheats';
import type {Vec3} from '../core/math';
import {MODEL_FLAG} from './nativeDoor';
import {CarExitSpace} from './nativeCarExit';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import type {PedestrianHit} from './vehiclePedContact';
import {vehicleSolverGroups} from './solverGroups';
import {DrivableVehicle} from './VehiclePool';
import {setVehicleRenderRange} from './vehicleVisibility';
import {applyScriptVehicleForce,type ScriptVehicleForceBasis} from './nativeScriptVehicleForce';
import {NativeClumpAlpha} from './nativeClumpAlpha';
import {bindClumpAlpha} from '../render/nativeClumpAlpha';
import {bindNativeBoatComponents} from '../render/nativeBoatComponents';
import {attachBoatWaterDepth} from '../render/boatWaterDepth';
import type {BoatFlapMotion} from './nativeBoatFlap';
import {wholeFrameMs} from '../core/nativeTimeStep';
import {boatFireControl,boatFirePosition} from './nativeBoatFire';
import {bindNativeCarDirt} from '../render/nativeCarDirt';
import {NativeCarReflection} from '../assets/nativeCarEnvMap';
import {randomSeed} from './nativeVehicleLights';
import {bindNativeCarPaint,type NativeCarColors} from '../render/nativeCarPaint';
import RAPIER from '@dimforge/rapier3d-compat';
import {carriedByRecording,syncFrozenVehicle} from './nativeFrozenVehicle';
import {usesRecordingMotion,type RecordedVehicle} from './recordingBody';
import {NativeDrivingAnims} from './nativeDrivingAnims';
import {vehicleDestroyed} from './vehicleDestroyed';
import {canPedStepOutCar} from '../vehicle/nativeDieInCar';
import {boatDriverNeedsBreath,boatSubmerged} from './playerBreath';
import {splitThrottle,type VehiclePedals} from '../input/vehiclePedals';
import {padSteeringAxis} from './nativeSteeringInput';
import {Group,Quaternion,Vector3,type Scene} from 'three';
import type {Simulation} from './Simulation';
import type {openStaticWorldVehicles} from '../assets/staticWorldVehicles';
import {readBoatHandling,type BoatHandlingData} from '../assets/boatHandling';
import {modelObject} from '../assets/ModelObjects';
import {nativePhysicalAmbientState,setNativePhysicalLighting} from '../assets/nativeMaterial';
import {nativeContactLightMultiplier} from './nativeContactLighting';
import type {NativePointLights} from '../world/nativePointLights';
import {nativeEnvCoefficients} from '../assets/nativeEnvMap';
import {installNativeVehicleBody,isVehicleCollisionPart} from './nativeVehicleBody';
import type {AircraftImpactFrame} from './AircraftImpactFrame';
import {strongestAircraftVehicleImpact} from './nativeAircraftImpact';
import {prepareHandling} from './nativeHandling';
import {interpolateVehiclePose} from '../render/vehiclePose';
import {requireAsset} from '../assets/binary';
import {addWakePoint,applyNativeBoatBuoyancy,createWakeTrail,pruneWakeTrail,nativeBuoyancySplashEdges,nativeSplashParticles,type NativeBoatBody,type NativeVec} from './nativeBuoyancy';
import {NATIVE_GRAVITY_MS2} from './nativeGravity';
import type {PhysicalProofs} from '../combat/nativePhysicalProofs';
import {finishBikeOrBoatHit,carDamageHost,playerVehicleDamage,recordVehicleDamage,vehicleRefusesWeaponDamage,type VehicleDamager} from './carDamageHost';
import {stepBombTimer} from '../vehicle/nativeCarBomb';
import {nativeBoatDrive} from './nativeBoatDrive';
import {DEFAULT_CRUISE_SPEED,MISSION_NONE,MISSION_GOTOCOORDINATES_ASTHECROWSWIMS,boatCruiseSpeed,boatGotoCoords,boatStop,steerAIBoat,type BoatAIControls,type BoatPilot} from './nativeBoatAI';
const IDLE_CONTROL_RANGE=150,BOAT_STREAM_RANGE=250,BOAT_CONTROL_FRAMES_PER_SECOND=30;
/** CBoat::PreRender sets the physical contact brightness to .5 (iOS 0x10045b26c). */
const BOAT_CONTACT_BRIGHTNESS=.5;
const ZERO_VELOCITY={x:0,y:0,z:0};
export const PLAYABLE_BOATS:Readonly<Record<number,string>>={430:'Predator',446:'Squalo',452:'Speeder',453:'Reefer',454:'Tropic',472:'Coastguard',473:'Dinghy',484:'Marquis',493:'Jetmax',595:'Launch'};
type Assets=Awaited<ReturnType<Awaited<ReturnType<typeof openStaticWorldVehicles>>['load']>>&{colourIndices?:readonly number[];colors?:NativeCarColors};
type BoatImpact={intensity:number;rising:boolean;source?:RAPIER.RigidBody};

/** Drivable hulls over WATER.DAT. Buoyancy, wake trail, spray, drive forces,
 * seated driver pose, engine audio speed and swim-push boarding follow the
 * reversed boat sources; entry clips arrive with the animation set. */
export class WorldBoat extends DrivableVehicle {
 inRenderRange=true;
 private readonly alphaBinding=bindClumpAlpha(()=>this.visual?.materialBindings??[],material=>this.components?.opacity(material));
 private components?:ReturnType<typeof bindNativeBoatComponents>;
 private waterDepth?:ReturnType<typeof attachBoatWaterDepth>;
 private componentSeconds=0;
 private readonly clumpAlpha=new NativeClumpAlpha(alpha=>{
  this.alphaBinding(alpha);
  this.waterDepth?.setVisible(alpha>0);
 });
 get alpha(){return this.clumpAlpha.value;}
 setClumpAlpha(value:number){this.clumpAlpha.set(value);}
 readonly body:RAPIER.RigidBody;readonly root=new Group();
 recordingSlot=-1;recordingControls?:RecordedVehicle['recordingControls'];
 /** CCustomCarEnvMapPipeline's reflection state (every vehicle model uses the car pipeline). */
 readonly reflection=new NativeCarReflection();readonly name:string;readonly modelId:number;
 readonly boatHandling:BoatHandlingData;
 /** Ped contacts use the same half turn mass as the buoyancy and hull solver. */
 readonly nativeBody:{mass:number;turnMass:number;boundsMin:Vec3;boundsMax:Vec3};
 readonly boundRadius:number;
 /** Native-coordinate water height query (WATER.DAT). */
 waterLevel?:(x:number,y:number,z?:number,touchingWater?:boolean,normal?:number[])=>number|undefined;
 /** bTouchingWater, which CBoat's constructor sets and nothing clears, and m_fBuoyancyConstant. */
 private water={touching:true,buoyancy:0};inWater=false;immersion=0;
 private physical:ReturnType<typeof installNativeVehicleBody>;
 private handling:ReturnType<typeof prepareHandling>;
 get maxFlatVelocity(){return this.handling.maxFlatVelocity;}
 private visual:ReturnType<typeof modelObject>|undefined;private ambient=nativePhysicalAmbientState();
 /** Stern wake trail (PruneWakeTrail/AddWakePoint) and buoyancy spray for FX/audio. */
 readonly wake=createWakeTrail();
 readonly splashes:{position:NativeVec;velocity:NativeVec}[]=[];splashReport?:NativeVec;private splashClock=0;
 /** Native hull health: 1000, burning below 250, then BlowUpCar after 5000 ms. */
 lawEnforcer=false;
 health=1000;burnTimer=0;wrecked=false;
 /** Set by BlowUpCar until the weapon system spawns its explosion. */
 pendingExplosion=false;
 /** Seated driver pose clip and engine speed for audio. */
 driverPose='car_sit';engine01=0;
 /** The ped_frontseat dummy in native model space, as it is: GetSeatPositionInVehicle (iOS 0x10032bdd0) mirrors a
  * driver's seat to the left for every vehicle but a boat or a bike (vehicle type 5 or 9 at +0x734). The Squalo,
  * Speeder, Predator, Reefer and Launch put the wheel on the right. */
 seat(){const frame=this.assets.model?.frames.find(f=>f.name.toLowerCase()==='ped_frontseat');return frame?{x:frame.matrix[12],y:frame.matrix[13],z:frame.matrix[14]}:undefined;}
 /** Handling's model flags (m_bSitInBoat is 0x400). */
 get modelFlags(){return this.assets.handling.values.modelFlags??0;}
 /** The driver's steering and look-back clips (ProcessDrivingAnims). */
 readonly driving=new NativeDrivingAnims();
 private stepVelocity?:{x:number;y:number;z:number};
 aircraftImpacts?:AircraftImpactFrame;
 private ignitionVehicle?:RAPIER.RigidBody;
 private pedestrianImpact?:BoatImpact;
 private pendingImpact?:BoatImpact;
 private deferImpact=false;
 recordPedestrianImpact(other:RAPIER.Collider,hit:PedestrianHit){
  const intensity=hit.impact.vehicleIntensity;
  if(!this.wrecked&&intensity>(this.pedestrianImpact?.intensity??0)){
   this.pedestrianImpact={intensity,rising:hit.normal.y>Math.fround(.1),source:other.parent()??undefined};
  }
 }
 takeLessDamage=false;
 canBeDamaged=true;onlyDamagedByPlayer=false;proofs?:PhysicalProofs;
 lastWeaponDamage=-1;lastDamagedBy?:VehicleDamager;
 /** CVehicle::InflictDamage (iOS 0x1004781b4) for a boat, with WorldCar.damage's arguments:
  * - the player's own one, once burning under 250, refuses blasts, rounds and the molotov (CanVehicleBeDamaged), and
  *   otherwise takes playerVehicleDamage's share;
  * - only health left is taken. Damage that takes the last of it destroys the vehicle and returns true. A blast's
  *   victim waits on the bomb timer; anything else blows it up at once (BlowUpCar). */
 damage(amount:number,_collider?:number,explosive=false,_shotDir?:unknown,options:{kind?:'bullet'|'fire'|'melee';byPlayer?:boolean;weapon?:number;by?:VehicleDamager|null}={}){
  const weapon=options.weapon??(explosive?51:options.kind==='fire'?37:options.kind==='melee'?0:22);
  if(this.wrecked||vehicleRefusesWeaponDamage(this,weapon,options.byPlayer))return false;
  recordVehicleDamage(this,options.weapon??(explosive?51:options.kind==='fire'?37:-1),options.byPlayer,options.by);
  return finishBikeOrBoatHit(this,amount,explosive,options.byPlayer,options.by);
 }
 /** m_wBombTimer (ms): a blast's victim blows up when ProcessDelayedExplosion has counted it down. */
 bombTimerMs=0;bombDetonatedByPlayer=false;explosionByPlayer=false;
 /** CBoat::BlowUpCar: the hull is scorched and thrown up 0.13 units a frame, and the occupant is killed with it. */
 blowUp(byPlayer=false){
  if(this.wrecked||this.canBeDamaged===false)return;this.lawEnforcer=false;this.explosionByPlayer=byPlayer;this.wrecked=true;this.engineRunning=false;this.health=0;this.bombTimerMs=0;this.pendingExplosion=true;vehicleDestroyed.report?.('boat',this);
  const v=this.body.linvel();this.body.setLinvel({x:v.x,y:v.y+.13*50,z:v.z},true);
  this.scorch();
  if(this.occupied){this.occupied=false;this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);this.sim.vehicleOccupantDied();}
 }
 get onFire(){return !this.wrecked&&this.health<250;}
 /** The crime victim key the wanted system knows this boat by. */
 get crimeKey(){return `boat:${this.body.handle}`;}
 /** CBoat::ProcessControl's fire section: the blow-up timer is cleared only above 460 health or once wrecked; below
  * that it holds, and under 250 health, with the hull within 200 units of the camera along each ground axis (the
   * standalone caller may use the player as its camera), it accumulates whole milliseconds until the timer exceeds 5000 ms. */
 private processFire(dt:number,camera=this.sim.player.position){
  const p=this.body.translation(),state=boatFireControl(this.health,this.wrecked,[p.x,-p.z,p.y],[camera.x,-camera.z,camera.y]);
  if(state.reset){this.burnTimer=0;this.ignitionVehicle=undefined;return;}
  if(!state.burning)return;
  // PC boat.cpp:568 and Timer.h:100. Truncate each increment before adding to the float timer.
  this.burnTimer=Math.fround(Math.fround(this.burnTimer*1000)+wholeFrameMs(dt*1000))/1000;
  if(this.burnTimer*1000>5000){
   // CBoat::ProcessControl (0x6c1e98) passes the saved fire source to BlowUpCar.
   const source=this.ignitionVehicle;
   this.blowUp(!!source?.isValid()&&source.handle===carDamageHost.playerVehicleBody());
  }
 }
 /** CBoat's per-model PC burn position, independent of engine/exhaust model frames. */
 fireDummy():{x:number;y:number;z:number}{
  const [x,y,z]=boatFirePosition(this.modelId);return {x,y,z};
 }
 private previous:{x:number;y:number;z:number};private previousRotation:RAPIER.Rotation;
 /** `colors`: CVehicleModelInfo::ChooseVehicleColour's paint for the hull's colour-coded materials, as for any vehicle. */
 constructor(private sim:Simulation,scene:Scene,readonly assets:Assets,position:{x:number;y:number;z:number},heading=0,colors?:NativeCarColors){
  super();
  requireAsset(PLAYABLE_BOATS[assets.vehicle.id]&&assets.collision,'Unresolved boat resources.');
  const boat=readBoatHandling(assets.supplements).get(assets.vehicle.handling);
  requireAsset(boat,`Unresolved boat handling: ${assets.vehicle.handling}.`);
  this.boatHandling=boat!;
  this.modelId=assets.vehicle.id;this.name=PLAYABLE_BOATS[this.modelId];
  // The table index only feeds unused gear/speed outputs for hulls (no drivetrain).
  this.handling=prepareHandling(assets.handling,0);this.water.buoyancy=this.handling.buoyancy;
  // CBoat's constructor: m_fTurnMass is half the handling's turn mass (0x6F2940), so the hull rolls and yaws twice as
  // readily as the rigid body its handling line describes.
  this.handling.values.turnMass=Math.fround(this.handling.values.turnMass*.5);
  this.physical=installNativeVehicleBody(sim.world,assets.collision!,this.handling,{position,rotation:{x:0,y:Math.sin(heading/2),z:0,w:Math.cos(heading/2)}},{friction:.05,restitution:0});this.body=this.physical.body;this.car={body:this.body,root:this.root,setColors:colors=>this.paint?.setColors(colors)};
  const {min,max}=assets.collision.bounds,{mass,turnMass}=this.handling.values;
  this.nativeBody={mass,turnMass,boundsMin:{x:min[0],y:min[1],z:min[2]},boundsMax:{x:max[0],y:max[1],z:max[2]}};
  this.boundRadius=Math.hypot(Math.max(-min[0],max[0]),Math.max(-min[1],max[1]),Math.max(-min[2],max[2]));
  for(let i=0;i<this.body.numColliders();i++){
   const part=this.body.collider(i);
   part.setSolverGroups(vehicleSolverGroups(part));
  }
  if(assets.model&&!assets.missingTextures.length){
   try{
    this.visual=modelObject(assets.model,assets.textures,undefined,undefined,{worldLighting:true,ambient:this.ambient,carEnv:this.reflection.state});
    bindNativeCarDirt(this.visual.materialBindings).setLevel(randomSeed()%15);
    this.paint=bindNativeCarPaint(this.visual.materialBindings,assets.textures.find(t=>t.name==='vehiclelights128'));
    if(colors)this.paint.setColors(colors);
    this.root.add(this.visual.root);this.components=bindNativeBoatComponents(this.visual.root,this.modelId);
   }catch{this.visual=undefined;}
  }
  if(this.visual)this.waterDepth=attachBoatWaterDepth(this.root,this.modelId);
  scene.add(this.root);
  this.previous={...position};this.previousRotation={...this.body.rotation()};this.update(1);
 }
 distance(){const p=this.sim.player.position,b=this.body.translation();return Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z);}
 /** '' when the player may board, otherwise the refusal reason. */
 enterCheck(){
  if(this.sim.player.health<=0)return '';
  if(this.wrecked)return 'This boat is destroyed.';
  if(this.distance()>Math.max(5,this.assets.collision!.bounds.radius))return `Move closer to the ${this.name}.`;
  // CTaskComplexEnterBoatAsDriver::CreateFirstSubTask: only a ped standing on the boat or touching it
  // (m_standingOnEntity, m_pContactEntity) goes to the wheel; from the dock beside it he must get aboard first.
  if(!this.playerAboardOrTouching())return `Get onto the ${this.name} first.`;
  return '';
 }
 /** The Squalo has a narrow seam between its aft tread and cockpit.
  * A centre ray through it reaches the keel. Require support on both
  * sides of that seam, within the player's foot radius and step height. */
 deckSupport(p:Vec3){
  const floor=(x:number,z:number)=>{
   const top=p.y+.38;
   const hit=this.sim.world.castRayAndGetNormal(new RAPIER.Ray({x,y:top,z},{x:0,y:-1,z:0}),
    .8,false,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,undefined,
    c=>c.parent()?.handle===this.body.handle);
   if(hit&&hit.normal.y>=Math.SQRT1_2)return top-hit.timeOfImpact;
  };
  const centre=floor(p.x,p.z);
  if(centre!==undefined)return centre;
  const heading=this.heading(),dx=.19*Math.sin(heading),dz=.19*Math.cos(heading);
  const front=floor(p.x+dx,p.z+dz),back=floor(p.x-dx,p.z-dz);
  if(front!==undefined&&back!==undefined&&Math.abs(front-back)<=.36)return Math.max(front,back);
 }
 supportHelmWalk(){
  const player=this.sim.player;
  if(player.swimming||player.verticalSpeed>0)return;
  const height=this.deckSupport(player.position);
  if(height===undefined||height<player.position.y-.06)return;
  if(height>player.position.y)this.sim.alignToStreamedFloor(height+.02);
  player.grounded=true;
  return this.body.velocityAtPoint({...player.position,y:height});
 }
 playerAboardOrTouching(){
  const p=this.sim.player.position,handle=this.body.handle;
  const under=this.sim.world.castRay(new RAPIER.Ray({x:p.x,y:p.y+.3,z:p.z},{x:0,y:-1,z:0}),.8,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.sim.playerBody);
  if(under?.collider.parent()?.handle===handle)return true;
  // Touching: the ped's capsule grown by a few centimetres meets the hull.
  let touching=false;
  this.sim.world.intersectionsWithShape({x:p.x,y:p.y+.9,z:p.z},{x:0,y:0,z:0,w:1},new RAPIER.Capsule(.6,.36),collider=>{if(collider.parent()?.handle===handle){touching=true;return false;}return true;},RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.sim.playerBody);
  return touching;
 }
 /** '' when the player may release the helm, otherwise the refusal reason. */
 exitCheck(){
  if(this.sim.player.health<=0)return '';
  // CVehicle::CanPedStepOutCar: a boat can be left at any speed unless it lies on its side (|up.z| ≤ 0.1), when the
  // ordinary still-car limits apply.
  return this.canStepOut()?'':'Wait for the boat to settle before leaving it.';
 }
 canStepOut(){
  const v=this.body.linvel(),w=this.body.angvel(),s=1/50,q=this.body.rotation(),upY=1-2*(q.x*q.x+q.z*q.z);
  const native=(a:typeof v)=>({x:a.x*s,y:-a.z*s,z:a.y*s});
  return canPedStepOutCar(upY,native(v),native(w),true);
 }
 worldPoint(local:Vec3){
  return new Vector3(local.x,local.z,-local.y).applyQuaternion(this.body.rotation() as Quaternion).add(this.body.translation());
 }
 private driverOrigin(){
  const seat=this.seat();
  if(seat)return {...seat,z:seat.z+((this.modelFlags&MODEL_FLAG.sitInBoat) ? .5 : 0)};
 }
 /** CTaskSimpleCarSetPedOut::PositionPedOutOfCollision, boat branch.
  * The driver rides at ped_frontseat, while syncPlayer tracks the hull
  * origin. Convert the lifted driver origin back to standing feet. */
 helmExit(){
  const seat=this.driverOrigin(),q=this.body.rotation();
  if(!seat||this.wrecked||!this.inWater||!this.underwater&&1-2*(q.x*q.x+q.z*q.z)<=.1)return;
  const p=this.worldPoint(seat);
  p.y-=PED_ORIGIN_HEIGHT;
  const heading=this.heading(),shape=new RAPIER.Capsule(.6,.3);
  for(const nudge of [0,.3]){
   const foot={x:p.x,y:p.y,z:p.z};
   if(this.underwater){
    // A drowning boat tries straight down. A successful second try
    // returns before the standing flag and speed transfer (PC 2142–51).
    foot.y-=nudge;
   }else{
    foot.x-=nudge*Math.sin(heading);foot.z-=nudge*Math.cos(heading);
    const floor=this.deckSupport(foot);
    if(floor===undefined)continue;
    foot.y=floor+.02;
   }
   if(!this.sim.world.intersectionWithShape({...foot,y:foot.y+.9},{x:0,y:0,z:0,w:1},
    shape,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider)){
    return {foot,standing:!this.underwater||nudge===0};
   }
  }
 }
 /** PC Ped.cpp:625–835. Only commit this search when the driver is
  * leaving. Resolving a blocked exit also stops the hull's motion. */
 releaseHelm(){
  const clear=this.helmExit();
  if(clear)return {...clear,carry:clear.standing};
  const seat=this.driverOrigin();
  if(!seat||this.wrecked||!this.inWater)return;
  const space=new CarExitSpace(this.sim,this,this.sim.exitSurface);
  const foot=space.forcedBoatFoot(seat,this.sim.nearestExitNode);
  if(!foot)return;
  const level=this.waterLevel?.(foot.x,-foot.z),floor=space.ground({...foot,y:foot.y+PED_ORIGIN_HEIGHT});
  const standing=floor!==undefined&&Math.abs(foot.y-floor)<.08&&(level===undefined||foot.y>=level-.5);
  return {foot,standing,carry:false};
 }
 /** Clear disembark spot beside the hull, or null when both sides are blocked. */
 exitFoot(){
  const p=this.body.translation(),q=new Quaternion().copy(this.body.rotation());
  for(const side of [-1,1]){
   const out=new Vector3(side*(this.assets.collision!.bounds.max[0]+1.5),2,0).applyQuaternion(q).add(new Vector3().copy(p));
   const hit=this.sim.world.castRay(new RAPIER.Ray(out,{x:0,y:-1,z:0}),12,true,RAPIER.QueryFilterFlags.ONLY_FIXED);if(!hit)continue;
   const foot={x:out.x,y:out.y-hit.timeOfImpact+.04,z:out.z},center={...foot,y:foot.y+.9};
   // The seabed under deep water is no footing: that side is left to the overboard swim, as a car's door is.
   const level=this.waterLevel?.(foot.x,-foot.z);if(level!==undefined&&level>foot.y+.5)continue;
   if(this.sim.world.intersectionWithShape(center,{x:0,y:0,z:0,w:1},new RAPIER.Capsule(.6,.3),undefined,undefined,this.sim.playerCollider,this.body))continue;
   return foot;
  }
  return null;
 }
 /** The right side of the hull when the only exit is into the water. */
 exitOverboard(){
  const p=this.body.translation(),level=this.waterLevel?.(p.x,-p.z);
  if(level===undefined)return undefined;
  const side=new Vector3(this.assets.collision!.bounds.max[0]+1.2,0,0).applyQuaternion(new Quaternion().copy(this.body.rotation()));
  return {x:p.x+side.x,y:level-.8,z:p.z+side.z};
 }
 /** Take control after BoatApproach, or immediately for scripted placement. */
 finishEnter(){
  this.trafficControls=undefined;this.lawEnforcer=false;
  // At the helm the boat is STATUS_PLAYER: its autopilot keeps its settings but no longer drives it.
  if(this.pilot)this.pilot.physics=false;
  this.scriptDriverPresent=false;this.playerBrakeFrames=0;this.engineRunning=!this.engineBroken&&!this.wrecked;
  this.sim.setCrouched(false);this.occupied=true;this.driverPose='car_sit';this.driving.reset();this.sim.seatPlayer(this.body);this.syncPlayer();return `${this.name} · W/S throttle · A/D steer · Space brake · F exit`;
 }
 finishExit(foot?:Vec3){
  const helm=foot?undefined:this.releaseHelm();
  const spot=foot??helm?.foot??this.exitFoot();
  const exit=spot??this.exitOverboard();
  if(!exit)return 'No clear ground beside the boat.';
  this.occupied=false;this.throttle=0;this.playerPedals=undefined;this.steer=0;
  this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);
  this.sim.placePlayerFeet(exit.x,exit.y,exit.z);
  const player=this.sim.player;
  if(!foot)player.heading=this.heading();
  if(helm?.carry){
   const v=this.body.linvel();
   this.sim.inheritVehicleExitVelocity({x:.9*v.x,y:.9*v.y-.1*50,z:.9*v.z});
  }else{
   player.speed=player.verticalSpeed=0;
  }
  player.grounded=helm?.standing??!!spot;
  return player.grounded?'On foot':'Swimming';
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
 /** CBoat::ProcessControl's propeller (0x6F1770, reversed in gta-reversed): player and physics-controlled boats ease towards the pedal's
  * speed, CPlane's PLANE_STD_PROP_SPEED 0.18 at rest, up to PLANE_MAX_PROP_SPEED 0.34 on the gas and down to 0.05 on
  * full reverse, at PLANE_ROC_PROP_SPEED 0.01 a frame (five times that with a pedal down); other statuses decay by
  * 0.95 a frame. The four constants are exe-only (0x8D33CC to 0x8D33D8); two gta-reversed forks record them. */
 private stepPropeller(dt:number,recorded:boolean){
  const MIN=.05,STD=.18,MAX=.34,ROC=.01,timeStep=dt*50;
  if(this.wrecked||!recorded&&!this.occupied&&!this.physicsControlled){if(this.engineSpeed>0)this.engineSpeed*=Math.pow(.95,dt*30);return;}
  const gas=this.gasPedal,rate=gas!==0?ROC*5:ROC;
  // The Skimmer (a CBoat in the original) idles at the standard speed; a boat's prop stops with the pedal up.
  const target=gas===0?(this.modelId===460?STD:0):gas<0?(STD-MIN)*gas+STD:(MAX-STD)*gas+STD;
  this.engineSpeed+=(target-this.engineSpeed)*timeStep*rate;
 }
 settleSpawnGround?:()=>boolean;
 /** CBoat::ProcessControl buoyancy section for a drifting hull (no throttle yet):
  * native float, browser gravity, stern wake points and bow spray. */
 beforeStep(dt:number,input:{throttle:number;steer:number;brake:boolean;pedals?:VehiclePedals}={throttle:0,steer:0,brake:false},camera?:{x:number;y:number;z:number},gameFrameDue?:boolean){
  // The game runs two physics ticks per control frame. Standalone
  // physics steps without a frame clock settle at the end of the tick.
  this.deferImpact=gameFrameDue!==undefined;
  if(gameFrameDue!==false&&this.pendingImpact){
   this.applyHullImpact(this.pendingImpact);
   this.pendingImpact=undefined;
  }
  this.componentSeconds=(this.componentSeconds??0)+dt;
  this.clumpAlpha.step(dt);
  // ProcessControl ages the existing trail even if a script holds the hull in place.
  if(this.wake?.counters.length)pruneWakeTrail(this.wake,dt*50);
  // ProcessDelayedExplosion (CBoat::ProcessControl) runs whether or not the hull is in the world: a blast's victim
  // carried out of range still goes up on time.
  if(stepBombTimer(this,dt*50)&&!this.wrecked)this.blowUp(this.bombDetonatedByPlayer);
  // CBoat::ProcessControl, PC boat.cpp:361–374. Scorched hulls lose a
  // fixed amount per control frame, before the distant wreck early return.
  // Test the current buoyancy first, allowing one step below 80% of weight.
  if(this.wrecked&&gameFrameDue!==false){
   const f=Math.fround,mass=f(this.handling.values.mass),weight=f(mass*f(.008));
   if(this.water.buoyancy>f(f(weight*100)/125)){
    this.water.buoyancy=f(this.water.buoyancy-f(f(mass*f(.001))*f(.008)));
   }
  }
  const controlDt=gameFrameDue===undefined?dt:1/30;
  const awaitingGround=this.settleSpawnGround?.()===false;
  const focus=this.sim.worldFocus??this.sim.player.position,at=this.body.translation();
  const dx=at.x-focus.x,dy=at.y-focus.y,dz=at.z-focus.z;
  const nearby=dx*dx+dy*dy+dz*dz<BOAT_STREAM_RANGE*BOAT_STREAM_RANGE;
  const recorded=usesRecordingMotion(this.body,this.recordingSlot)||carriedByRecording(this.body);
  const controlled=!this.wrecked&&(this.occupied||this.physicsControlled);
  // BOAT_STOP retains physics status even with no route and its engine stopped.
  const held=this.sim.holdVehicleForScene?.(at,this.occupied,this);
  // MANSIO2's anchored targets can be locked and hit before their hulls
  // enter draw range. Frozen mission boats need no streamed ground support.
  const steps=recorded||!held&&!awaitingGround&&(nearby||controlled||this.missionCar&&this.frozen);
  const frozen=syncFrozenVehicle(this.body,this.frozen);
  // Clear old momentum if the focus jumps past the streaming range in one step.
  const leavingRange=!steps&&!awaitingGround&&!frozen&&this.body.isEnabled();
  this.body.setEnabled(recorded?this.sim.vehicleInArea?.(this)!==false:steps);
  const cameraNearby=this.missionCar&&camera&&Math.hypot(at.x-camera.x,at.y-camera.y,at.z-camera.z)<BOAT_STREAM_RANGE;
  setVehicleRenderRange(this,nearby||recorded||!!cameraNearby);
  if(!steps&&!leavingRange)return;
  this.previous={...at};this.previousRotation={...this.body.rotation()};
  if(frozen){if(gameFrameDue!==false)this.processFire(controlDt,camera);return;}
  // Attached to another vehicle (ATTACH_CAR_TO_CAR): a kinematic body the host sets on it after the step.
  if(this.body.bodyType()===RAPIER.RigidBodyType.KinematicPositionBased)return;
  if(recorded){
   const controls=this.recordingControls;
   this.throttle=this.gasPedal=controls?.gas??0;
   this.brakePedal=controls?.brake??0;this.brake=controls?.handbrake??false;
   this.steerAngle=controls?.steerAngle??0;this.playerPedals=undefined;
  }else{
   this.playerPedals=this.wrecked?undefined:input.pedals;
   this.throttle=this.wrecked?0:input.throttle;
   this.steer=input.steer;this.brake=input.brake;
   this.controlInputs(dt);
   // The idle status branch measures 3D distance in float32, adding native X and Y before height.
   if(!controlled){
    const f=Math.fround,x=f(dx),y=f(dz),z=f(dy);
    const distance=f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));
    if(distance>IDLE_CONTROL_RANGE){
     this.body.setLinvel(ZERO_VELOCITY,false);
     this.body.setAngvel(ZERO_VELOCITY,false);
     this.body.sleep();
     this.stepVelocity=undefined;
     this.engine01=this.waveVolume=0;
     return;
    }
   }
  }
  this.stepPropeller(dt,recorded);
  if(gameFrameDue!==false)this.processFire(controlDt,camera);
  this.floatOnWater(dt,recorded);
  if(this.sim.cheatFlight&&!recorded)stepCheatFlight(this.sim.cheatFlight,this,dt,'boat',this.occupied?0:3,true);
  if(!recorded)this.holdAnchor();
  this.stepVelocity=recorded?undefined:{...this.body.linvel()};
  const v=this.body.linvel(),speed=Math.hypot(v.x,v.z)/50;
  this.engine01=Math.min(1,Math.abs(this.throttle)*0.7+Math.min(1,speed/20)*0.3);
  // ProcessBoatControl: upright enough (up.z > −0.6), on the water, and moving over 0.05 a frame in 2D, which the gas
  // pedal past 0.05 stands in for. AddWakePoint uses the 3D speed and different trail limits for player, mission and ambient boats.
  {const q=this.body.rotation(),upZ=1-2*(q.x*q.x+q.z*q.z),move=Math.abs(this.gasPedal)>.05?1:speed;
   if(upZ>-.6&&this.onWater&&move>.05){const p=this.body.translation();addWakePoint(this.wake,{x:p.x,y:-p.z},Math.hypot(v.x,v.y,v.z)/50,this.occupied?31:this.missionCar?20:15);}}
 }
 throttle=0;steer=0;brake=false;waveVolume=0;
 private playerPedals?:VehiclePedals;
 private playerBrakeFrames=0;
 get pedalPressures(){return this.playerPedals??splitThrottle(this.throttle);}
 /** CVehicle::bGunSwitchedOff, independent of SET_PLAYER_CAN_DO_DRIVE_BY. */
 gunSwitchedOff=false;
 /** bOnWater from the last ProcessBoatControl. */
 private onWater=false;
 private underwater=false;
 /** ProcessBoatControl's physical submerged flag: buoyancy exceeds its native mass/timestep threshold. */
 get submergedInWater(){return this.onWater;}
 /** CWidgetPlayerInfo checks both vehicle flags, independent of the occupied seat. */
 get occupantsUnderwater(){return this.underwater;}
 /** Actual drawn static-propeller origins, retaining primary/secondary slots when a frame is missing. */
 propellerPositions(){return this.components?.propellerPositions()??[undefined,undefined];}
 /** m_GasPedal, m_BrakePedal, m_fRawSteerAngle and m_fSteerAngle as CBoat::ProcessControlInputs keeps them. */
 gasPedal=0;brakePedal=0;rawSteer=0;steerAngle=0;
 /** CBoat::m_EngineSpeed, the propeller's speed, which the engine sound follows. */
 engineSpeed=0;
 /** CBoat::ProcessControlInputs (iOS 0x10045beb8) scales the smoothed pad axis by the steering lock.
  * STATUS_PHYSICS takes its controls from the autopilot. */
 private controlInputs(dt:number){
  // STATUS_ABANDONED and STATUS_WRECKED replace the controls on the first idle frame.
  if(this.wrecked||!this.occupied&&!this.physicsControlled){
   this.gasPedal=this.steerAngle=0;
   this.brakePedal=.5;
   this.brake=false;
   return;
  }
  this.anchored=false;
  this.lockedHeading=undefined;
  if(!this.occupied){
   const q=this.body.rotation(),p=this.body.translation(),v=this.body.linvel(),f=new Vector3(0,0,-1).applyQuaternion(q as Quaternion);
   const c=this.trafficControls||steerAIBoat(this.autopilot(),{position:{x:p.x,y:-p.z},forward:{x:f.x,y:-f.z},moveSpeed:{x:v.x/50,y:-v.z/50}});
   this.gasPedal=c.gas;this.brakePedal=c.brake;this.steerAngle=c.steer;this.brake=c.handbrake;
   return;
  }
  const f=Math.fround,{accelerate,reverse}=this.pedalPressures;
  // The brake threshold and tenth-step lerp run together at game-frame cadence.
  const elapsed=this.playerBrakeFrames+dt*BOAT_CONTROL_FRAMES_PER_SECOND;
  const frames=Math.floor(elapsed+1e-9);
  this.playerBrakeFrames=Math.max(0,elapsed-frames);
  const pressure=f(Math.round(reverse*255)/255);
  for(let i=0;i<frames;i++){
   const brake=f(this.brakePedal+f(f(pressure-this.brakePedal)*f(.1)));
   this.brakePedal=brake>=f(.05)?Math.min(1,brake):0;
  }
  this.gasPedal=this.brakePedal>=f(.05)?f(this.brakePedal*f(-.3)):f(Math.round(accelerate*255)/255);
  const axis=-padSteeringAxis(this.steer)/128,delta=f(f(axis-this.rawSteer)*f(.2));
  this.rawSteer=Math.max(-1,Math.min(1,f(this.rawSteer+f(f(dt*50)*delta))));
  const lock=f(f(f(this.handling.values.steeringLock)*f(Math.PI))/180);
  this.steerAngle=f(this.rawSteer*lock);
 }
 private floatOnWater(dt:number,recorded:boolean){
  this.onWater=false;this.underwater=false;
  // cBuoyancy asks GetWaterLevel at the body's own height with its bTouchingWater (iOS 0x10045f9f0), so
  // limited-depth water far over it, or water far under it, is none.
  const hook=this.waterLevel;if(!hook){this.inWater=false;return;}
  const waterHeight=this.body.translation().y,level=(x:number,y:number)=>hook(x,y,waterHeight,this.water.touching);
  const p=this.body.translation(),q=new Quaternion().copy(this.body.rotation()),v=this.body.linvel(),w=this.body.angvel(),h=this.handling.values;
  const native=(x:number,y:number,z:number):NativeVec=>[x,-z,y],axis=(x:number,y:number,z:number)=>{const a=new Vector3(x,y,z).applyQuaternion(q);return native(a.x,a.y,a.z);};
  const b=this.assets.collision!.bounds;
  const state:NativeBoatBody={position:native(p.x,p.y,p.z),right:axis(1,0,0),forward:axis(0,0,-1),up:axis(0,1,0),boundsMin:[...b.min] as NativeVec,boundsMax:[...b.max] as NativeVec,modelId:this.modelId,touchingWater:this.water.touching,mass:h.mass,turnMass:h.turnMass,centerOfMass:[h.centerOfMassX,h.centerOfMassY,h.centerOfMassZ],buoyancyConstant:this.water.buoyancy,moveSpeed:native(v.x/50,v.y/50,v.z/50),turnSpeed:native(w.x/50,w.y/50,w.z/50),suspensionDamping:h.suspensionDamping};
  const sample:{sample?:{points:NativeVec[][];min:NativeVec;max:NativeVec}}={},moveSpeed=[...state.moveSpeed] as NativeVec;
  // ProcessBoatControl hands GetHasHitWall to ProcessBuoyancyBoat's last argument: against the world, the hull points'
  // turn forces are held back, and the drive turns 0.4 of the whole force at the turn point instead.
  // FindWaterLevelNorm asks each hull point's water with its swell normal, at the hull's height, touching.
  state.waterNormal=(x,y,out)=>{hook(x,y,waterHeight,true,out);};
  const result=applyNativeBoatBuoyancy(state,level,dt*50,sample,1,this.hitWall);
  this.underwater=result.inWater&&boatDriverNeedsBreath(result.force,state.mass,dt*50,state.up[2],moveSpeed[0],moveSpeed[1]);
  if(this.underwater&&this.occupied&&this.sim.player.health>0)this.sim.handlePlayerBreath(dt);
  // Bow spray from partly submerged edges once per native 30 fps frame.
  this.splashClock+=dt;
  if(sample.sample&&this.splashClock>=1/30){
   this.splashClock%=1/30;
   for(const edge of nativeBuoyancySplashEdges(sample.sample)){const particles=nativeSplashParticles({...state,moveSpeed},edge.from,edge.to);if(particles){this.splashes.push(...particles);this.splashReport=moveSpeed;}}
  }
  this.water.touching=state.touchingWater;this.inWater=result.inWater;this.immersion=result.inWater?result.immersion:0;
  const onWater=result.inWater&&boatSubmerged(result.force,state.mass,dt*50);this.onWater=onWater;
  // Recorded velocity owns the hull's motion. The buoyancy sample still drives the spray and wake.
  if(recorded){this.lastImmersion=this.immersion;return;}
  // cBuoyancy::ProcessBuoyancyBoat answers for a boat whenever the water level is known, with no force when no hull
  // point is under, so the drive still runs in the air (thrust while the propeller is near the surface, the turn
  // damping, the handbrake). With no water polygon under it at all, ProcessBoatControl stops there. bOnWater needs more
  // lift than 0.0008 x mass a step: the force is the native one, and so is the gravity it works against.
  // 099A gates the gravity increment, independently of the buoyancy sample.
  const gravity=this.applyGravity?NATIVE_GRAVITY_MS2*dt:0;
  if('noWater' in result&&result.noWater){
   this.lastImmersion=this.immersion;const [mx,my,mz]=state.moveSpeed,[tx,ty,tz]=state.turnSpeed;
   this.body.setLinvel({x:mx*50,y:mz*50-gravity,z:-my*50},true);this.body.setAngvel({x:tx*50,y:tz*50,z:-ty*50},true);return;
  }
  // ProcessBoatControl drive forces over the post-buoyancy state (engine-speed ramp and Skimmer branches omitted).
  const drive=nativeBoatDrive({
   gasPedal:this.gasPedal,steerAngle:this.steerAngle,handbrake:this.brake,player:this.occupied,
   collidedWithWorld:this.hitWall,postCollision:this.postCollision,onWater,gravityScale:1,
   upZ:state.up[2],immersionDepth:this.immersion,lastImmersionDepth:this.lastImmersion,
   buoyancyForceZ:result.inWater?result.force:0,buoyancyTurn:(result.inWater&&result.turnPoint?result.turnPoint:[0,0,0]) as NativeVec,
   move:[...state.moveSpeed] as NativeVec,turn:[...state.turnSpeed] as NativeVec,
   forward:state.forward,right:state.right,up:state.up,
   mass:state.mass,turnMass:state.turnMass,centerOfMass:state.centerOfMass,
   boundsMinY:b.min[1],boundsMinZ:b.min[2],
   position:state.position,level,timeStep:dt*50,boat:this.boatHandling,
   car:{tractionBias:h.tractionBias,tractionMultiplier:h.tractionMultiplier,tractionLoss:h.tractionLoss,suspensionLowerLimit:h.suspensionLowerLimit,suspensionForceLevel:h.suspensionForce,suspensionBiasBetweenFrontAndRear:h.suspensionBias,brakeDeceleration:h.brakeDeceleration,brakeBias:h.brakeBias,engineAcceleration:h.engineAcceleration},
  });
  // Vehicle.cpp stores the immersion every step, 0 in the air, so a landing is measured against it.
  this.lastImmersion=this.immersion;this.waveVolume=drive.waveVolume;
  const [mx,my,mz]=drive.move,[tx,ty,tz]=drive.turn;
  this.body.setLinvel({x:mx*50,y:mz*50-gravity,z:-my*50},true);this.body.setAngvel({x:tx*50,y:tz*50,z:-ty*50},true);
 }
 private lastImmersion=0;
 /** m_nBoatFlags.bLockedToXY: set by the constructor and ANCHOR_BOAT, cleared by player or script physics control (STATUS_PLAYER / STATUS_PHYSICS). */
 anchored=true;
 /** m_LockedHeading, taken the first anchored frame (-10000 in the game: unset). */
 private lockedHeading:number|undefined;
 /** CBoat::ProcessControl's tail: an anchored hull loses its speed across the water and is turned back to the
  * heading it was anchored at about its own position; the swell still lifts, pitches and rolls it. */
 private holdAnchor(){
  if(!this.anchored)return;
  const v=this.body.linvel();this.body.setLinvel({x:0,y:v.y,z:0},true);
  const heading=this.heading();
  if(this.lockedHeading===undefined){this.lockedHeading=heading;return;}
  const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),this.lockedHeading-heading);
  this.body.setRotation(turn.multiply(new Quaternion().copy(this.body.rotation())),true);
 }
 /** ANCHOR_BOAT sets the flag alone: a hull let go and anchored again swings back to the heading it first held,
  * which player or script physics control clears. */
 setAnchored(state:boolean){this.anchored=state;}
 get anchorHeading(){return this.lockedHeading;}
 update(alpha:number){
  interpolateVehiclePose(this.root,{body:this.body,previous:this.previous,previousRotation:this.previousRotation},alpha);
  const seconds=this.componentSeconds;this.componentSeconds=0;
  if(this.root.visible&&this.components){this.components.update(this.engineSpeed,this.steerAngle,seconds,this.components.needsMotion?this.componentMotion():undefined);this.alphaBinding(this.clumpAlpha.value/255);}
 }
 private componentMotion():BoatFlapMotion{
  const f=Math.fround,native=(v:{x:number;y:number;z:number},scale=1):NativeVec=>[f(v.x*scale),f(-v.z*scale),f(v.y*scale)],axis=(x:number,y:number,z:number)=>native(new Vector3(x,y,z).applyQuaternion(this.root.quaternion)),h=this.handling.values;
  return {axes:{right:axis(1,0,0),forward:axis(0,0,-1),up:axis(0,1,0)},moveSpeed:native(this.body.linvel(),1/50),turnSpeed:native(this.body.angvel(),1/50),centerOfMass:[f(h.centerOfMassX),f(h.centerOfMassY),f(h.centerOfMassZ)]};
 }
 /** Pin the embarked player to the hull; true when a blast must spawn. */
 afterStep(){
  this.collisionDamage();
  if(this.pendingExplosion){this.pendingExplosion=false;return true;}
  if(this.occupied)this.syncPlayer();
  return false;
 }
 private syncPlayer(){
  const p=this.body.translation(),q=this.body.rotation(),v=this.body.linvel(),player=this.sim.player;
  player.previous={...player.position};player.position={...p};player.heading=Math.atan2(-2*(q.x*q.z+q.w*q.y),-(1-2*(q.x*q.x+q.y*q.y)));
  player.speed=Math.hypot(v.x,v.z);player.grounded=true;
  this.sim.playerBody.setTranslation({x:p.x,y:p.y+.9,z:p.z},true);this.sim.playerBody.setNextKinematicTranslation({x:p.x,y:p.y+.9,z:p.z});
 }
 /** Use the shared pre-solver aircraft contact when present. Other steps
  * retain their velocity-change estimate. */
 private collisionDamage(){
  const before=this.stepVelocity,ped=this.pedestrianImpact;
  this.stepVelocity=undefined;this.pedestrianImpact=undefined;
  if(!before||this.wrecked||!this.body.isEnabled())return;
  const v=this.body.linvel(),change=Math.hypot(v.x-before.x,v.y-before.y,v.z-before.z);
  // bPostCollision: damage this step with the impact rising (m_vecLastCollisionImpactVelocity.z > 0.1).
  this.postCollision=change>0&&(v.y-before.y)/50>.1;
  // GetHasHitWall: the hull is touching fixed world geometry. A contact pair is only the two bounding boxes meeting (the
  // seabed's takes in a whole harbour, so it held the flag on in open water: no turn damping, and the wall's turn force
  // every step, and a boat spun on and on); the hull touches when the pair has a contact point.
  const frame=this.aircraftImpacts?.active&&!this.body.isSleeping()?this.aircraftImpacts:undefined;
  const hull=frame?.motion(this.body);
  let wall=false,vehicleContact=!!ped,strongest=ped?.intensity??0,rising=ped?.rising??false,source=ped?.source;
  for(let i=0;i<this.body.numColliders()&&(!wall||frame||ped);i++){const collider=this.body.collider(i);this.sim.world.contactPairsWith(collider,other=>{
   if(!other)return;
   const body=other.parent(),fixed=!body||body.isFixed();
   if(!frame&&!ped&&(wall||!fixed))return;
   const aircraft=body&&frame?.aircraft(body);
   const powered=body&&frame?frame.moving.impact(this.body,body):undefined;
   if(powered!==undefined){
    vehicleContact=true;
    if(powered&&powered.intensity>strongest){strongest=powered.intensity;rising=powered.normal.y>Math.fround(.1);source=body??undefined;}
    return;
   }
   this.sim.world.contactPair(collider,other,(manifold,flipped)=>{
    if(!manifold.numContacts())return;
    if(fixed)wall=true;
    if(!frame&&!ped||other.isSensor())return;
    if(aircraft){
     vehicleContact=true;
     if(!isVehicleCollisionPart(collider)||!isVehicleCollisionPart(other))return;
    }
    // CPhysical::SetDamagedPieceRecord (0x4a1040) keeps one winner. A
    // simultaneous wall or another vehicle can beat the aircraft impact.
    const n=manifold.normal(),normal=flipped?n:{x:-n.x,y:-n.y,z:-n.z};
    const motion=aircraft&&frame?.motion(body);
    let intensity=0;
    if(motion&&hull)intensity=strongestAircraftVehicleImpact(hull,motion,manifold,normal,strongest,flipped)?.intensity??0;
    else if(manifold.numSolverContacts()){
     for(let j=0;j<manifold.numContacts();j++)intensity=Math.max(intensity,manifold.contactImpulse(j)/50);
    }
    if(intensity>strongest){strongest=intensity;rising=normal.y>Math.fround(.1);source=aircraft?.body;}
   });
  });}
  this.hitWall=wall;
  // The impact vector is the signed contact normal (0x4a10a4–c0, 0x6c1eb0–dc).
  if(vehicleContact)this.postCollision=rising;
  const intensity=vehicleContact?strongest:this.handling.values.mass*change/50;
  if(intensity<=0)return;
  const hit={intensity,rising:this.postCollision,source};
  if(!this.deferImpact)this.applyHullImpact(hit);
  else if(intensity>(this.pendingImpact?.intensity??0))this.pendingImpact=hit;
 }
 private applyHullImpact({intensity,rising,source}:BoatImpact){
  if(this.wrecked)return;
  this.postCollision=rising;
  const raw=Math.fround(intensity*this.handling.values.collisionDamageMultiplier);
  // CBoat::ProcessControl: collisions only hurt a hull at 250 health or more, and never past 1; the fire below 250
  // then burns it out.
  if(raw<=25||this.health<250)return;
  // PC Boat.cpp:499 applies the completion reward after the raw power gate.
  const power=this.occupied?playerVehicleDamage(raw):raw;
  const divisor=(this.occupied?2:4)*(this.takeLessDamage?3:1);
  this.health-=(power-25)/divisor;
  // 0x6c1d2c–3c copies the damage entity only when the hull would have
  // died. It does not write the last weapon or replace the last shooter.
  if(this.health<=0){this.health=1;this.ignitionVehicle=source;}
 }
 /** GetHasHitWall and bPostCollision for the next ProcessBoatControl. */
 private hitWall=false;private postCollision=false;
 get collisionHitWall(){return this.hitWall;}
 /** bRenderScorched: lit by a 0.18 grey ambient alone (WorldReplaceNormalLightsWithScorched), no reflection pass. */
 private scorch(){
  this.ambient.color.value.set(.18,.18,.18);this.ambient.enabled.value=true;this.ambient.directMultiplier.value=0;
  this.ambient.extraLights.count.value=0;
  this.visual?.root.traverse(o=>{const m=(o as {material?:unknown}).material;for(const x of Array.isArray(m)?m:m?[m]:[]){const env=nativeEnvCoefficients.get(x);if(env)env.value=0;}});
 }
 private updateReflection(lighting:number){
  // A blown-up vehicle's atomics lose their reflection passes.
  this.reflection.state.enabled.value=!(this as {wrecked?:boolean}).wrecked;
  this.reflection.update(lighting,this.body.translation(),this.body.rotation());
 }
 contactBrightness(_night:number){return BOAT_CONTACT_BRIGHTNESS;}
 setLighting(rgb:readonly number[]|undefined,multiplier:number,night:number,lights?:NativePointLights,worldAmbient?:readonly number[]){
  this.components?.setHullHidden(CHEATS.isActive('invisibleCar'));
  const contact=worldAmbient?nativeContactLightMultiplier(worldAmbient,BOAT_CONTACT_BRIGHTNESS):1;
  const darkening=this.wrecked?1:setNativePhysicalLighting(this.ambient,rgb,multiplier*contact,contact,this.root,lights);
  if(this.reflection){
   const mean=rgb?(rgb[0]+rgb[1]+rgb[2])/3:.5;
   const reflection=worldAmbient?contact:Math.min(1.05,(mean+BOAT_CONTACT_BRIGHTNESS)*.95+.05);
   this.updateReflection(reflection*darkening);
  }
  this.visual?.setNight(night);
 }
  snapshot(){return {inWater:this.inWater,immersion:+this.immersion.toFixed(3),modelId:this.modelId,name:this.name,health:this.health,wrecked:this.wrecked,onFire:this.onFire,occupied:this.occupied,wake:this.wake.coords.length,splashes:this.splashes.length,position:{...this.body.translation()},velocity:{...this.body.linvel()}};}
 /** What the script's vehicle host reads of any vehicle: the body under `car`, the heading as WorldCar's (the
  * body's yaw turned half round), and whether it has gone. `car.root` is what the occupant renderer seats riders on. */
 private paint?:ReturnType<typeof bindNativeCarPaint>;
 readonly car:{body:RAPIER.RigidBody;root:Group;setColors:(colors:NativeCarColors)=>void};disposed=false;
 /** A script's vehicle (CVehicle's MISSION_VEHICLE creation): the population never removes it; the script lets it go. */
 missionCar=false;
 /** CVehicle::bConsideredByPlayer, which SET_VEHICLE_IS_CONSIDERED_BY_PLAYER clears: the player's enter search passes it over. */
 consideredByPlayer=true;
 /** CAutoPilot as a script sets it on a boat (nativeBoatAI.ts), made on first use; `physics` is STATUS_PHYSICS. */
 pilot?:BoatPilot&{physics:boolean};
 private scriptDriverPresent=false;
 private trafficControls?:BoatAIControls;
 setTrafficControls(mission:number,cruiseSpeed:number,controls:BoatAIControls){
  const pilot=this.autopilot();
  pilot.mission=mission;pilot.cruiseSpeed=cruiseSpeed;pilot.physics=true;
  this.engineRunning=!this.wrecked&&!this.engineBroken;
  this.trafficControls=controls;
 }
 releasePatrol(){
  this.lawEnforcer=false;
  this.releaseTraffic();
 }
 releaseTraffic(){
  this.trafficControls=undefined;
  if(this.occupied||this.wrecked||this.missionCar)return;
  this.boatStop();
  this.autopilot().physics=false;
 }
 get physicsControlled(){return this.scriptDriverPresent||this.pilot?.physics===true;}
 /** CVehicle's engine flag is independent of who is steering. */
 private engineOn?:boolean;
 engineBroken=false;
 get engineRunning(){return this.engineOn??(this.occupied||this.pilot?.engineOn===true);}
 set engineRunning(on:boolean){this.engineOn=on;if(this.pilot)this.pilot.engineOn=on;}
 /** SetPedInAsDriver starts an intact engine. Removing an NPC driver abandons the hull and stops it. */
 setScriptDriverPresent(present:boolean){
  if(!present&&!this.scriptDriverPresent)return;
  this.scriptDriverPresent=present;
  if(this.occupied)return;
  if(!present&&this.pilot)this.pilot.physics=false;
  this.engineRunning=present&&!this.engineBroken&&!this.wrecked;
 }
 private autopilot(){return this.pilot??={mission:MISSION_NONE,target:{x:0,y:0,z:0},cruiseSpeed:DEFAULT_CRUISE_SPEED,engineOn:this.engineRunning,physics:false};}
 /** BOAT_GOTO_COORDS: off to (x, y) at the cruise speed, the engine on unless the boat is wrecked (bEngineBroken). */
 tellBoatToGoToCoors(x:number,y:number,z:number){const p=this.autopilot();boatGotoCoords(p,x,y,z,this.wrecked||this.engineBroken,(x,y)=>this.waterLevel?.(x,y));this.engineRunning=p.engineOn;p.physics=true;}
 /** Scripted drivers also receive TASK_CAR_DRIVE_TO_COORD at sea (SYN5).
  * Follow the boat pilot, leaving per-frame SET_BOAT_CRUISE_SPEED changes intact. */
 startCoordinateTask(goal:{x:number;y:number;z:number},o:{cruise:number;throughPoint?:boolean;driverSeated?:()=>boolean}){
  if(o.cruise>0)this.setBoatCruiseSpeed(o.cruise);
  this.tellBoatToGoToCoors(goal.x,goal.y,goal.z);
  const pilot=this.autopilot(),target=pilot.target;
  let active=true;
  const owns=()=>active&&!this.disposed&&pilot.target===target&&pilot.mission===MISSION_GOTOCOORDINATES_ASTHECROWSWIMS;
  const cancel=()=>{
   if(owns()&&!this.occupied)this.boatStop();
   active=false;
  };
  return {cancel,running:()=>{
   if(!owns())return false;
   if(this.wrecked||this.occupied||o.driverSeated?.()===false){cancel();return false;}
   // Use horizontal distance on water. Waves pitch the hull above and below the waypoint.
   const p=this.body.translation();
   if(Math.hypot(p.x-target.x,-p.z-target.y)>=3)return true;
   if(!o.throughPoint)cancel();
   active=false;
   return false;
  }};
 }
 /** BOAT_STOP: no mission, the engine off, the cruise speed 0. */
 boatStop(){const p=this.autopilot();boatStop(p);this.engineRunning=false;p.physics=true;}
 /** SET_BOAT_CRUISE_SPEED: the autopilot's cruise speed, whatever the boat is doing. */
 setBoatCruiseSpeed(speed:number){this.autopilot().cruiseSpeed=boatCruiseSpeed(speed);}
 /** FREEZE_CAR_POSITION: the body held where it is. */
 // +64.31 for the Dinghy, the boat eligible for a magnetic hook.
 carriedByRope=false;
 frozen=false;
 private applyGravity=true;
 setScriptCollisionGravity(enabled:boolean){this.applyGravity=enabled;}
 /** APPLY_FORCE_TO_CAR reaches CPhysical for every vehicle family. */
 applyScriptForce(force:{x:number;y:number;z:number},offset:{x:number;y:number;z:number},basis?:ScriptVehicleForceBasis){
  const h=this.handling.values;applyScriptVehicleForce(this.body,h.mass,h.turnMass,force,offset,basis);
 }

 heading(){const q=this.body.rotation();return Math.atan2(-2*(q.x*q.z+q.w*q.y),-(1-2*(q.x*q.x+q.y*q.y)));}
 dispose(){this.disposed=true;this.waterDepth?.dispose();this.root.removeFromParent();this.visual?.dispose();this.physical.dispose();}
}
