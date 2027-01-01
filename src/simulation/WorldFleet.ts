import {CAR_EXTINGUISHED_HEALTH,extinguishEngine} from './nativeCarDamage';
import type {NativeOcclusion} from '../world/nativeOcclusion';
import type {ObjectClearance} from './nativeObjectIntersection';
import {scriptPlateText} from '../vehicle/nativeCarPlates';
import {VehicleScanIndex,vehicleSectorCenter} from './VehicleScanIndex';
import {trainScanContains,trainScanWindow,type TrainScanWindow} from './nativeTrainScan';
import {VehicleMembers,VehiclePool} from './VehiclePool';
import {NativeVehicleSlots,VEHICLE_SLOT_CAPACITY} from './nativeVehicleSlots';
import {vehicleInsideFireSphere} from './nativeVehicleFire';
import {chooseVehicleColors,carColorVariationCount,carPaintGrid,carPaintRgb} from '../assets/carColors';
/** CVehicleModelInfo::ChooseVehicleColour: the model's colour rotation picks the variation. */
function rotatedPaint(catalog:{colors:Parameters<typeof carColorVariationCount>[0];colourRotation:{choose(model:string,count:number,o?:object):number}},model:string){
 const count=carColorVariationCount(catalog.colors,model);
 return chooseVehicleColors(catalog.colors,model,count?catalog.colourRotation.choose(model,count):0);
}
/** CWorld's MAP_Z_LOW_LIMIT: a script coordinate at or under this asks for the ground instead. */
const MAP_Z_LOW_LIMIT=-100;
import {WorldPlane,PLAYABLE_PLANES} from './WorldPlane';
import {aircraftBaseOffset} from './nativeAircraftBase';
import {fixedGroundDistance,findGroundZForCoord,GROUND_Z_FALLBACK,resolveDeferredScriptGround,type DeferredScriptGround} from './fixedGround';
import {WorldBoat,PLAYABLE_BOATS} from './WorldBoat';
import {worldZoneAt,worldLevelAt,type WorldZone,type WorldZones} from '../assets/worldZones';
import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3,type Scene} from 'three';
import {rcBanditHitsCarWheels} from './nativeRcBandit';
import type {Simulation} from './Simulation';
import {WorldCar} from './WorldCar';
import {openStaticWorld} from '../assets/staticWorldArchive';
import {requireAsset} from '../assets/binary';
import {openStaticWorldVehicles} from '../assets/staticWorldVehicles';
import {loadFixedWorldCar,isBuildableCar} from '../assets/fixedWorldCar';
import {bikeRestBottom} from '../vehicle/nativeBikeWheels';
import {vehicleFitsStaticSpawn} from './nativeVehicleBody';
import type {ColModel} from '../assets/col';
import {vehicleExtraFrames,type TakeVehicleExtraSlots} from '../vehicle/nativeVehicleExtras';
import {loadFixedWorldBike} from '../assets/fixedWorldBike';
import {WorldBike,PLAYABLE_BIKES} from './WorldBike';
import {WEATHER_REGION,nativeWeatherRegion} from '../world/weatherRegion';
import {rollDoorLock,rollAlarm,generatorFlags,parkedCarLimit,generatorInRange,GENERATOR_RANGE,GENERATOR_BOAT_VISIBLE_RANGE,GENERATOR_HEIGHT,GENERATE_EVEN_IF_CLOSE_FRAMES,GENERATOR_TAKEN_WAIT_MS,GENERATOR_PROCESS_MS} from '../assets/worldCarGenerators';
import {populationCycleAt,pickPopulationCarModel,pickCarModelFromGroup,gangCarShare,trafficGang,copCarShare,dealerStreamingSlot,populationTargets} from '../assets/populationCycle';
import {CHEATS} from './nativeCheats';
// StreamOneNewCar checks these independently: the last enabled group wins.
const TRAFFIC_THEME_GROUPS=[['funhouse',33],['ninja',32],['fastTraffic',31],['cheapTraffic',30],['countryTraffic',3],['beachParty',4]] as const;
import {GangCarRoster} from './nativePedRoster';
import { trafficDriverBudget, clampBudget } from '../world/popcycle';
import {ScmCarGenerators} from '../engine/ScmCarGenerators';
import type {GeneratorTiming,WorldCarGenerator} from '../assets/worldCarGenerators';
import {PLAYER_ENTER_SPEED_LIMIT} from '../vehicle/entry';
import type {TrainPassengerHost} from './nativeTrainPassengers';
import {TrainCabEntry,TrainCabExit} from './nativeTrainCab';
import {WorldTrain,trainCarriageModel} from './WorldTrain';
import {clearVehicleTeleportMotion} from './nativeFrozenVehicle';
import type {ScriptVehiclePlacement} from './ScmVehiclePool';
import {TRAIN_TYPES,TRAIN_TRACK_FILES,readTrainTrack,stationDistances,type TrainTrack} from './nativeTrainTracks';
import {type TrainControls,createAmbientTrain,createMissionTrain,nextStation,setTrainCruiseSpeed,setTrainSpeed,skipTrainToAllowedStation,trainStationControl,NativeTrainCarriage,type TrainLighting} from './nativeTrain';
import {nativeMatrixOf} from './recordingBody';
import {NativeTrainPopulation,type AmbientTrainPlan} from './nativeTrainPopulation';
import {AmbientAircraft,ambientAircraftBeyondRange,beyondVehicleRange,type AircraftConditions} from './ambientAircraft';
import {ambientAircraftPosition} from './ambientAircraftPosition';
import type {AmbientHeliFollow} from './ambientAircraftTarget';
import type {NativeVec} from './nativeFlyingControl';
import {MISSION_PLANE_ATTACK_PLAYER_POLICE} from './nativePlaneAI';
import {RailGroundQuery,type RailGroundSources} from './railGroundQuery';
import {nativeDayNightBalance} from '../world/nativeDayNight';
import type {loadWorldRoadMaterials} from '../assets/worldRoadMaterials';
import {detonateStickyBomb} from '../vehicle/nativeCarBomb';
import {VehiclesOfInterest} from '../vehicle/vehiclesOfInterest';
import {damagedPositionFrame,EXHAUST_NODE,isValidModForVehicle,REPLACED_COMPONENT_FRAMES,upgradePositionFrame,vehicleModSlot,WHEEL_NODE} from '../vehicle/nativeVehicleUpgrades';
import {isRemapMaterial,remapColours,remapName,unpackStoredPaintjob} from '../vehicle/nativeVehicleRemap';
import {TexturePool} from '../assets/TexturePool';
import {MODEL_FLAG} from './nativeDoor';
import type {ModelTexture} from '../assets/modelTextures';
import type {StoredCar} from '../engine/ScmGarages';
import type {NativeCarAssets} from './installNativeCar';
import {PED_SOLVER_GROUPS} from './solverGroups';
import {PED_BOUND_RADIUS} from '../ped/nativePedScanner';
import {repeatSectorSearch,type ObjectSectorBounds} from './nativeObjectSearch';

export type FleetVehicle=WorldCar|WorldBike|WorldBoat|WorldPlane|WorldTrain;
type ScriptSpawnPoint={x:number;y:number;z:number;missionCleanup?:true};
type VehicleReservation=ReturnType<NativeVehicleSlots<FleetVehicle>['reserve']>;
export interface RoadblockClearance {
 keepVehicle:(vehicle:FleetVehicle)=>boolean;
 temporaryObjects?:()=>Iterable<{bodyHandle:number;position:RAPIER.Vector;radius:number;sectorBounds?:ObjectSectorBounds;remove:()=>void}>;
}
const MISSION_CLEAR_LIMIT=16;
const CHEAT_ROAD_TURNS=[0,-Math.PI/4,Math.PI/4,-Math.PI/2,Math.PI/2,-3*Math.PI/4,3*Math.PI/4,Math.PI];
const vehicleCollision=(vehicle:FleetVehicle)=>(vehicle instanceof WorldTrain?vehicle.asset:vehicle.assets)?.collision;
/** CCarCtrl::PruneVehiclesOfInterest drops a vehicle of interest 180000 ms after it was last registered. */
const VEHICLE_OF_INTEREST_MS=180000;
const TRAIN_SCAN_RADIUS=3;
// MarkSurroundingEntitiesForCollisionWithTrain predicts each coordinate in float32.
function predictedNose(origin:number,nose:number,forward:number,timeStep:number,speed:number){
 const f=Math.fround;
 return f(f(f(origin)+f(f(nose)*f(forward)))+f(f(timeStep)*f(speed)));
}
/** Resolve one random-model generator against a membership pool (CCarGenerator
 * model -1): uniform pick, keeping the record identity for once-per-session
 * ownership. Empty pools leave the generator for a later window. */
export function resolveRandomParkedRecord(record:WorldCarGenerator,pool:readonly number[],random:()=>number=Math.random,info?:(modelId:number)=>PickableCar|undefined){
 if(record.modelId!==-1||!pool.length)return undefined;
 const modelId=info?pickRandomCar(pool,info,random,true,true):pool[Math.floor(random()*pool.length)%pool.length];
 return modelId===undefined?undefined:{...record,modelId};
}
/** What CLoadedCarGroup::PickRandomCar reads of a model: its vehicles.ide class and frequency, whether the script
 * suppressed it, and how many of it are in the world (m_nRefCount). */
export interface PickableCar {vehicleClass:string;frequency:number;suppressed:boolean;instances:number}
/** CLoadedCarGroup::PickRandomCar (0x611C50): up to ten draws weighted by frequency (a draw in [0, sum) walks the
 * list, taking the first model whose frequency reaches what is left); a draw of a suppressed model, or of one with
 * more than two in the world when `notTooMany`, is thrown away. With `onlyNormal` only the normal, poor family,
 * rich family and motorbike classes take part. */
export function pickRandomCar(pool:readonly number[],info:(modelId:number)=>PickableCar|undefined,random:()=>number,notTooMany:boolean,onlyNormal:boolean){
 const choices=pool.filter(id=>{const i=info(id);return !!i&&(!onlyNormal||['normal','poorfamily','richfamily','motorbike'].includes(i.vehicleClass.toLowerCase()));});
 if(!choices.length)return undefined;
 const sum=choices.reduce((total,id)=>total+info(id)!.frequency,0);
 for(let tries=0;tries<10;tries++){
  let draw=Math.floor(random()*sum),picked=choices[choices.length-1];
  for(const id of choices){const frequency=info(id)!.frequency;if(frequency>=draw){picked=id;break;}draw-=frequency;}
  const i=info(picked)!;
  if(!i.suppressed&&(!notTooMany||i.instances<=2))return picked;
 }
 return undefined;
}
// Allow five metres of movement while a model loads.
// The generator measures horizontal distance
// independently of elevation, including on hills and raised roads.
function inGeneratorRange(focus:{x:number;y:number;z:number},x:number,y:number,z:number,multiplier:number,visibleBoat=false){
 const radius=visibleBoat?GENERATOR_BOAT_VISIBLE_RANGE:GENERATOR_RANGE;
 return Math.abs(y-focus.y)<=GENERATOR_HEIGHT+5&&Math.hypot(x-focus.x,z-focus.z)<radius*multiplier+5;
}

// Script generator headings have already been expanded from the packed byte.
// Truncating those radians again can turn a boat by an extra 1/256 of a circle.
export function parkedHeading({source,angle}:WorldCarGenerator){
 return source==='script'?angle:Math.trunc(angle*256/(Math.PI*2))*Math.PI*2/256;
}

/** CCarGenerator::DoInternalProcessing uses the surface below the recorded
 * elevation, even under a hangar. The two amphibious helicopters use the
 * boat rule and keep their authored water level. */
function aircraftGeneratorBase(record:WorldCarGenerator,groundAt:(record:WorldCarGenerator)=>RAPIER.RayColliderHit|null){
 const z=record.position[2];
 if((record.modelId===417||record.modelId===447)&&z>MAP_Z_LOW_LIMIT)return z;
 const hit=groundAt(record);
 if(hit)return (z>MAP_Z_LOW_LIMIT?z+1:1000)-hit.timeOfImpact;
}

/** Native parked cars: fixed-model records plus random-model generators resolved through the popcycle car
 * membership, scheduled as CCarGenerator::Process does (the 140 to 160 unit approach band, the start window, the
 * day and night parked limits, a minute's wait after the player takes the car, regeneration once the car is gone)
 * and fitted with the record's door lock and alarm chances. */
export class WorldFleet {
 private readonly slots=new NativeVehicleSlots<FleetVehicle>();
 onVehicleRemoved?:(vehicle:FleetVehicle)=>void;
 readonly vehicleSectors=new VehicleScanIndex(vehicle=>vehicleCollision(vehicle)?.bounds,vehicle=>this.onVehicleRemoved?.(vehicle));
 /** Physical CVehicle slot. Script handles can exist before the vehicle loads. */
 vehicleSlot(vehicle:FleetVehicle){return this.slots.indexOf(vehicle);}
 releaseLoadHolds(){this.slots.releaseLoadHolds();}
 onVehicleAdded?:(vehicle:WorldCar|WorldBike|WorldBoat|WorldPlane)=>void;
 private readonly vehicleAdded=(vehicle:WorldCar|WorldBike|WorldBoat|WorldPlane)=>this.onVehicleAdded?.(vehicle);
 private readonly carPool=new VehiclePool<WorldCar>(this.vehicleAdded,this.slots,this.vehicleSectors);
 readonly cars:Set<WorldCar>=this.carPool;
 keepConvoyVehicle?:(vehicle:WorldCar|WorldBike)=>boolean;
 /** CPlayerInfo::m_pRemoteVehicle, separate from every occupied getter. */
 remoteVehicle?:WorldCar|WorldPlane;
 private remoteWasMission=false;
 setRemoteVehicle(vehicle:WorldCar|WorldPlane|undefined){
  if(this.remoteVehicle){
   const old=this.remoteVehicle;
   old.remoteControlled=false;old.missionCar=this.remoteWasMission;
   if(old instanceof WorldPlane&&!old.helicopter)old.scriptStatus=old.occupied?0:4;
  }
  this.remoteVehicle=vehicle;
  if(!vehicle)return;
  this.remoteWasMission=vehicle.missionCar;vehicle.remoteControlled=true;vehicle.missionCar=true;
  if(vehicle instanceof WorldCar){vehicle.autopilot=undefined;vehicle.scriptDriven=false;vehicle.driverInput=true;}
  else{
   if(!vehicle.helicopter){vehicle.scriptStatus=8;vehicle.engineRunning=!vehicle.engineBroken&&!vehicle.wrecked;}
   vehicle.autopilot=undefined;if(vehicle.planePilot)vehicle.planePilot.mission=0;if(vehicle.heliPilot)vehicle.heliPilot.mission=0;
  }
 }
 get controlledPlane(){
  const plane=this.remoteVehicle??this.occupiedPlane;
  return plane instanceof WorldPlane&&(plane.helicopter||plane.playerFlightControl)?plane:undefined;
 }
 /** RcbanditCheckHitWheels: each candidate once, with GetWheelPosn transformed into the Bandit's local frame. */
 remoteBanditTouchesWheels(simple:(car:WorldCar)=>boolean=()=>false){
  const bandit=this.remoteVehicle;if(!(bandit instanceof WorldCar)||bandit.modelId!==441||bandit.disposed)return false;
  const origin=bandit.car.body.translation(),inverse=new Quaternion().copy(bandit.car.body.rotation()).invert(),box=bandit.nativeBody;
  for(const car of this.cars){
   if(car===bandit||car.disposed||car.assets.vehicle.type!=='car'||car.modelId===441)continue;
   const p=car.car.body.translation(),dx=origin.x-p.x,dy=p.z-origin.z;if(Math.abs(dx)>=10||Math.abs(dy)>=10)continue;
   const rotation=new Quaternion().copy(car.car.body.rotation());
   const wheels=['wheel_lf_dummy','wheel_lb_dummy','wheel_rf_dummy','wheel_rb_dummy'].map(name=>{
    const pos=car.car.nativeFramePosition(name);if(!pos)return undefined;
    const local=new Vector3(pos.x,pos.z,-pos.y).applyQuaternion(rotation).add(p).sub(origin as Vector3).applyQuaternion(inverse);
    return {x:local.x,y:-local.z,z:local.y};
   });
   if(rcBanditHitsCarWheels(box.boundsMin,box.boundsMax,{modelId:car.modelId,automobile:true,deltaX:dx,deltaY:dy,
    simple:simple(car),compression:car.suspensionCompression,frontWheelSize:car.assets.vehicle.frontWheelSize??0,wheels}))return true;
  }
  return false;
 }
 /** CWeather's rainy state, for the ONLY_WHEN_RAINING extra component rule. */
 raining?:()=>boolean;
 /** The player's own vehicle paint, which ChooseVehicleColour avoids repeating on a new car of the same model. */
 private playerColours(){const car=this.occupied;const indices=car?.assets.colourIndices;return car&&indices?{model:car.assets.vehicle.model,indices}:undefined;}
 private readonly planePool=new VehiclePool<WorldPlane>(this.vehicleAdded,this.slots,this.vehicleSectors);
 readonly planes:Set<WorldPlane>=this.planePool;
 private readonly boatPool=new VehiclePool<WorldBoat>(this.vehicleAdded,this.slots,this.vehicleSectors);
 readonly boats:Set<WorldBoat>=this.boatPool;
 private readonly bikePool=new VehiclePool<WorldBike>(this.vehicleAdded,this.slots,this.vehicleSectors);
 readonly bikes:Set<WorldBike>=this.bikePool;
 /** The live members of the native vehicle pool, across all supported classes. */
 *nativeVehicles(){
  for(const vehicle of this.cars)if(!vehicle.disposed)yield{vehicle,automobile:true};
  for(const vehicle of this.bikes)if(!vehicle.disposed)yield{vehicle,automobile:vehicle.quad};
  for(const vehicle of this.boats)if(!vehicle.disposed)yield{vehicle,automobile:false};
  for(const vehicle of this.planes)if(!vehicle.disposed)yield{vehicle,automobile:true};
  for(const vehicle of this.trains)if(!vehicle.disposed)yield{vehicle,automobile:false};
 }
 /** Script queries can run in the same instruction batch as creation or a teleport.
  * The broad phase still indexes the previous locations. Sync collider poses without
  * stepping physics, then test the live vehicle pool including frozen vehicles. */
 private anyVehicleCollider(origin:RAPIER.Vector,reach:number,hit:(collider:RAPIER.Collider)=>boolean){
  this.sim.world.propagateModifiedBodyPositionsToColliders();
  for(const {vehicle} of this.nativeVehicles()){
   const body=vehicle.car.body;
   if(!body.isValid()||!body.isEnabled())continue;
   const p=body.translation(),{center:[x,y,z],radius}=vehicleCollision(vehicle).bounds;
   const range=reach+radius+Math.hypot(x,y,z);
   if((p.x-origin.x)**2+(p.y-origin.y)**2+(p.z-origin.z)**2>range*range)continue;
   for(let i=0;i<body.numColliders();i++){
    const c=body.collider(i);
    if(c.isEnabled()&&!c.isSensor()&&hit(c))return true;
   }
  }
  return false;
 }
 /** Physical checks for an unassigned driver (CCarEnterExit::IsVehicleStealable).
  * CVehicle::CanBeDriven needs a front seat and excludes trailers and RC models. */
 canTakeVehicle(car:WorldCar|WorldBike){
  if(car.health<=600||car.onFire||car.upsideDownForCheck())return false;
  if(car instanceof WorldCar&&(car.isTrailer||car.remoteControlled||car.modelId===441||car.modelId===564))return false;
  const seat=car instanceof WorldCar?car.seat('left'):car.seat();
  if(!seat||!(seat.x||seat.y||seat.z))return false;
  const q=car.car.body.rotation(),up=1-2*(q.x*q.x+q.z*q.z),right=2*(q.x*q.y+q.w*q.z);
  return up>-.9&&Math.abs(right)<.8;
 }
 /** CCarEnterExit::IsClearToDriveAway traces back from 1.5 m ahead of the nose.
  * Stop at the first hit on the candidate so a wall behind it cannot block entry. */
 clearToDriveAway(car:WorldCar|WorldBike,buildingBlocks:(ray:RAPIER.Ray,length:number)=>boolean){
  const {boundsMin,boundsMax}=car.nativeBody,length=(boundsMax.y-boundsMin.y)*.5+1.5;
  const start=car.worldPoint({x:0,y:length,z:0}),end=car.car.body.translation();
  const ray=new RAPIER.Ray(start,{x:(end.x-start.x)/length,y:(end.y-start.y)/length,z:(end.z-start.z)/length});
  let limit=length,blocked=false;
  this.anyVehicleCollider(start,length,c=>{
   const t=c.castRay(ray,limit,true);
   if(t>=0&&t<=limit){
    limit=t;blocked=c.parent()?.handle!==car.car.body.handle;
   }
   return false;
  });
  return !blocked&&!buildingBlocks(ray,limit);
 }
 vehicleBlocksRay(ray:RAPIER.Ray,length:number){
  return this.anyVehicleCollider(ray.origin,length,c=>c.intersectsRay(ray,length));
 }
 vehicleInSphere(center:RAPIER.Vector,radius:number){
  const sphere=new RAPIER.Ball(radius),rotation={x:0,y:0,z:0,w:1};
  return this.anyVehicleCollider(center,radius,c=>c.intersectsShape(sphere,center,rotation));
 }
 /** FindObjectsIntersectingCube tests the model radius about the body origin on each axis. */
 vehicleInBox(min:RAPIER.Vector,max:RAPIER.Vector){
  for(const {vehicle} of this.nativeVehicles()){
   const body=vehicle.car.body;
   if(!body.isValid()||!body.isEnabled())continue;
   const p=body.translation(),r=vehicleCollision(vehicle).bounds.radius;
   if(p.x+r>=min.x&&p.x-r<=max.x&&p.y+r>=min.y&&p.y-r<=max.y&&p.z+r>=min.z&&p.z-r<=max.z)return true;
  }
  return false;
 }
 vehicleBodyHandles(){
  const ids=new Set<number>();
  for(const {vehicle} of this.nativeVehicles())ids.add(vehicle.car.body.handle);
  return ids;
 }
 /** StopAllLawEnforcersInTheirTracks changes the current move speed only. */
 stopAllLawEnforcers(){
  for(const car of this.cars){
   if(car.lawEnforcer&&!car.disposed&&car.body.isValid())car.body.setLinvel({x:0,y:0,z:0},true);
  }
 }
 /** CWorld::SetAllCarsCanBeDamaged (PC 0x5668F0, iOS 0x100276910): current valid pool entries only. */
 setAllCanBeDamaged(enabled:boolean){for(const {vehicle}of this.nativeVehicles())vehicle.canBeDamaged=enabled;}
 /** CVehicle::ExtinguishCarFire also clears engine fire and its timer on automobiles. */
 extinguishVehicleFiresInArea(center:{x:number;y:number;z:number},radius:number,stopFire:(vehicle:object)=>void){
  for(const {vehicle,automobile}of this.nativeVehicles()){
   if(!vehicleInsideFireSphere(vehicle.car.body.translation(),center,radius))continue;
   if(!vehicle.wrecked)vehicle.health=Math.max(CAR_EXTINGUISHED_HEALTH,Math.fround(vehicle.health));
   if(automobile){
    extinguishEngine(vehicle);
    (vehicle as WorldCar|WorldPlane|WorldBike).burnTimer=0;
   }
   stopFire(vehicle);
  }
 }
 /** The trains' carriages (CTrain), engine first within each train, and the tracks they run on. */
 readonly trains:Set<WorldTrain>=new VehicleMembers<WorldTrain>(this.slots,this.vehicleSectors);
 railLightingSources?:()=>RailGroundSources|undefined;
 private readonly trainGround:RailGroundQuery;
 private readonly trainCollisionWindows:TrainScanWindow[]=[];
 private tracks?:Promise<TrainTrack[]>;
 private loadedTracks?:TrainTrack[];
 private nextAmbientTrackLoadMs=0;
 trainPassengerHost?:TrainPassengerHost;
 onPlayerTrainDoorSound?:TrainCabEntry['onDoorSound'];
 trainClips?:Pick<import('../assets/vehicleAnimations').VehicleAnimationLibrary,'load'|'slot'>;
 createTrainDriver?:(train:WorldTrain)=>WorldTrain['engineDriver'];
 trainDriverPending?:(train:WorldTrain)=>boolean;
 trainPassengerRandom=()=>Math.floor(Math.random()*65536);
 private readonly trainPopulation=new NativeTrainPopulation();
 private pendingTrain?:{plan:AmbientTrainPlan;loading?:boolean;assets?:Awaited<ReturnType<WorldFleet['loadTrainAssets']>>};
 private readonly trainOf=new Map<NativeTrainCarriage,WorldTrain>();
 private catalogReady:Promise<Awaited<ReturnType<typeof openStaticWorldVehicles>>>;
 private zones?:WorldZones;
 private populationZone?:WorldZone;
 private currentZone?:{infoLabel:string;textLabel:string;zoneInfoIndex:number;level:number;populationType?:number;livePopulationType?:number;gangStrength?:readonly number[];dealerStrength?:number;noCops?:boolean;races?:number};
 private gangCars?:GangCarRoster;
 setZones(zones:WorldZones){
  if(this.zones!==zones){this.populationZone=undefined;this.currentZone=undefined;}
  this.zones=zones;
 }
  /** SUPPRESS_CAR_MODEL: the models CStreaming is told not to bring in for traffic, which the script sets and
   * clears. A suppressed model is passed over when a civilian car is drawn, as CStreaming would not have it
   * in memory to draw. */
  suppressedModels:()=>ReadonlySet<number|string>=()=>new Set();
  /** CTheZones' info record for a zone, as the running script has it. The browser's own copy was read out of
   * the script's bytes before anything ran them, so it is a new game's profile and nothing later; this is the
   * live one, and it answers first wherever it has a record. */
  scriptZoneInfo?:(zoneInfoIndex:number)=>{popType:number;gangStrength:readonly number[];dealerStrength:number;noCops:boolean;popRaces:number}|undefined;
  /** CPopCycle::Update keeps the zone pointer and sampled population type at 950 or higher. */
  updatePopulationZone(){
   if(!this.zones)return;
   const p=this.sim.worldFocus,point:[number,number,number]=[p.x,-p.z,p.y];
   const refresh=p.y<950||!this.populationZone;
   const zone=this.populationZone=refresh?worldZoneAt(this.zones,point):this.populationZone!;
   const live=this.scriptZoneInfo?.(zone.zoneInfoIndex),stored=this.zones.population?.[zone.zoneInfoIndex];
   const livePopulationType=live?.popType??stored?.popType;
   this.currentZone={infoLabel:zone.infoLabel,textLabel:zone.textLabel,zoneInfoIndex:zone.zoneInfoIndex,
    level:worldLevelAt(this.zones,point),
    populationType:refresh?livePopulationType:this.currentZone?.populationType,livePopulationType,
    gangStrength:live?.gangStrength??stored?.gangStrength,
    dealerStrength:live?.dealerStrength??stored?.dealerStrength,
    noCops:live?.noCops??stored?.noCops,
    races:live?.popRaces??stored?.races};
  }
  populationGangStrengths(){return this.currentZone?.gangStrength;}
  /** GET_CURRENT_POPULATION_ZONE_TYPE reads CPopCycle's sample, even if the live roster changes. */
  populationZoneType(){return this.currentZone?.populationType??0;}
  populationZoneIndex(){return this.populationZone?.zoneInfoIndex;}
  private livePopulationType(){return this.currentZone?.livePopulationType??this.currentZone?.populationType;}
  /** Native-coordinate WATER.DAT height query shared with spawned aircraft. */
  waterLevel?:(x:number,y:number,z?:number,touchingWater?:boolean,normal?:number[])=>number|undefined;
  /** Native popcycle traffic models for the current zone, weekday and clock (a car group drawn by its
   * popcycle percentage, then a random model of it); the fixed trio covers missing zones, calendars and
   * unloadable models. */
  trafficModel(){return this.trafficPick().modelId;}
  pendingVehicleModels(){return this.catalog?.pendingVehicleModels()??0;}
  /** The gang vehicle roster follows the same streaming pass as the gang ped mask. */
  streamGangCars(needed:number){
   const catalog=this.catalog;if(!catalog)return;
   this.gangCars??=new GangCarRoster(catalog.carGroups,Math.random,id=>isBuildableCar(catalog,catalog.definitions.find(v=>v.id===id)));
   this.gangCars.update(needed);
  }
  gangCarModel(gang:number){return this.gangCars?.model(gang);}
  riotRoadblockFallback(){
   const catalog=this.catalog;if(!catalog)return undefined;
   const residents=[...new Set([...this.cars].filter(car=>car.trafficOrigin&&!car.lawEnforcer).map(car=>car.modelId))].reverse();
   const type=this.livePopulationType();
   const appropriate=new Set(type!==undefined&&type>=0&&type<20?catalog.populationCarModelsAt(type,this.sim.weekDay,Math.floor(this.sim.timeMinutes/60)%24):[]);
   for(const inZone of [true,false]){
    for(const id of residents){
     const def=catalog.definitions.find(v=>v.id===id);
     if(appropriate.has(id)===inZone&&isBuildableCar(catalog,def)&&!['big','moped','motorbike'].includes(def?.vehicleClass?.toLowerCase()??''))return id;
    }
   }
  }
  dontCreateRandomGangMembers?:()=>boolean;
  trafficGangModel(gang:number){
   if(this.dontCreateRandomGangMembers?.())return;
   const model=this.gangCarModel(gang);
   if(model!==undefined&&!this.suppressedModels().has(model))return model;
  }
  /** Keep the browser's traffic share and single streamed car per gang.
   * A failed gang draw skips this attempt before the civilian override. */
  trafficGangPick(random:()=>number=Math.random){
   const row=this.popRow(),strengths=this.currentZone?.gangStrength;
   if(!row||!strengths||random()>=gangCarShare(row,strengths,this.livePopulationType()??-1,this.currentZone?.dealerStrength)*this.populationCarTargetScale())return;
   if(this.dontCreateRandomGangMembers?.())return {modelId:undefined,gang:undefined};
   const gang=trafficGang(strengths,random);
   return {gang,modelId:this.trafficGangModel(gang)};
  }
  trafficPick(random:()=>number=Math.random):{modelId:number|undefined;gang?:number}{
   const pick=this.trafficGangPick(random);
   if(pick)return pick;
   const forced=this.forceRandomCarModel();
   return {modelId:forced===-1?this.civilianTrafficModel():forced};
  }
  private civilianTrafficModel(){
   const catalog=this.catalog;
   if(catalog&&this.currentZone){
    const theme=TRAFFIC_THEME_GROUPS.find(([cheat])=>CHEATS.isActive(cheat));
    if(theme){
     const suppressed=this.suppressedModels();
     return pickCarModelFromGroup(catalog.carGroups[theme[1]]?.models,Math.random,id=>this.eligibleCivilianVehicle(catalog,id,suppressed));
    }
   }
   return this.civilianModelInMemory();
  }
  private eligibleCivilianVehicle(catalog:NonNullable<WorldFleet['catalog']>,id:number,suppressed:ReadonlySet<number|string>){
   return !suppressed.has(id)&&(this.isTrafficMotorcycle(id)||isBuildableCar(catalog,catalog.definitions.find(v=>v.id===id)));
  }
  /** Whether the next traffic car is a cruising patrol car: the popcycle's cop share of the zone's cars, drawn per
   * car (CCarCtrl::ChooseModel is a retail stub); never in a zone INITIAL marks no-cops. */
  patrolCarDue(){
   const row=this.popRow(),zone=this.currentZone,type=this.livePopulationType();
   if(!row||!zone||zone.noCops||type===undefined)return false;
   return Math.random()<copCarShare(row,type,zone.gangStrength,zone.dealerStrength)*this.populationCarTargetScale();
  }
  /** CTheScripts::ForceRandomCarModel, shared by civilian ChooseModel only (iOS 0x100190410). */
  forceRandomCarModel:()=>number=()=>-1;
  isTrafficMotorcycle(modelId:number){
   return !!PLAYABLE_BIKES[modelId]&&this.vehicleIdeType(modelId)==='bike';
  }
  /** Existing resident/popcycle draw, also used by car parks; it does not read the traffic override. */
  civilianModelInMemory(){
   const catalog=this.catalog;
   let models:number[]|undefined;
   const popType=this.livePopulationType();
   const suppressed=this.suppressedModels();
   const drivable=(id:number)=>!!catalog&&this.eligibleCivilianVehicle(catalog,id,suppressed);
   if(catalog&&Number.isInteger(popType)&&popType!>=0&&popType!<20){
    // CStreaming::LoadZoneVehicle: a car group drawn by its popcycle percentage, then a random model of it.
    try{const row=populationCycleAt(catalog.populationCycle,popType!,this.sim.weekDay,Math.floor(this.sim.timeMinutes/60)%24);const weighted=pickPopulationCarModel(row,catalog.carGroups,Math.random,drivable);if(weighted!==undefined)return weighted;}catch{}
    try{models=[...catalog.populationCarModelsAt(popType!,this.sim.weekDay,Math.floor(this.sim.timeMinutes/60)%24)].filter(drivable);}catch{models=undefined;}
   }
   const fallback=[492,404,551].filter(id=>!suppressed.has(id));
   const pool=models?.length?models:fallback.length?fallback:[492,404,551];
   return pool[(this.trafficCursor++)%pool.length];
  }
  private trafficCursor=0;
  /** The fleet car whose rigid body has the handle, for vehicle collision records. */
  carByBody(handle:number){for(const c of this.cars)if(!c.disposed&&c.car.body.handle===handle)return c;return undefined;}
  /** A bike or boat by body handle (BlowUpCarsInPath touches every vehicle type). */
  vehicleByBody(handle:number){for(const b of this.bikes)if(!b.disposed&&b.body.handle===handle)return b;for(const b of this.boats)if(b.body.handle===handle)return b;return undefined;}
  /** VEHICLES.IDE class of a model (normal, poorfamily, executive, big, ...), once the catalog has loaded. */
  vehicleClass(modelId:number){return this.catalog?.definitions.find(v=>v.id===modelId)?.vehicleClass;}
  get cheatFlightHandling(){return this.catalog?.flyingHandling.get('SEAPLANE')?.values;}
  /** The catalog's upgrade tables by vehicle model id, for the mod shops' script questions; undefined until it is in. */
  upgradeTables(){
   const catalog=this.catalog;if(!catalog)return undefined;
   const name=(model:number)=>catalog.definitions.find(v=>v.id===model)?.model;
   return {
    upgradesOf:(model:number)=>{const n=name(model);return n?catalog.upgrades.upgradesOf(n):[];},
    modSlotOf:(model:number)=>vehicleModSlot(catalog.upgrades.placeOf(model)),
    remapCount:(model:number)=>{const n=name(model);return n?catalog.upgrades.remapsOf(n).length:0;},
    colourCount:(model:number)=>{const n=name(model);return n?carColorVariationCount(catalog.colors,n):0;},
    /** IsValidModForVehicle of an upgrade for a vehicle model. */
    isValidMod:(upgrade:number,model:number)=>{
     const n=name(model),definition=catalog.definitions.find(v=>v.id===model),set=definition?.wheelUpgradeClass;
     const wheels=set!==undefined&&set>=0?(catalog.upgrades.carMods.wheels.get(set)??[]).map(w=>catalog.upgrades.idOf(w)).filter((id):id is number=>id!==undefined):undefined;
     return isValidModForVehicle(upgrade,catalog.upgrades.placeOf(upgrade),n?catalog.upgrades.upgradesOf(n):[],wheels);
    },
    /** An upgrade's name (veh_mods.ide) and place. */
    upgradeId:(name:string)=>catalog.upgrades.idOf(name),
    upgradeName:(upgrade:number)=>catalog.upgrades.nameOf(upgrade),
    upgradePlace:(upgrade:number)=>catalog.upgrades.placeOf(upgrade),
   };
  }
  /** Request or release both models in CStreaming's linked upgrade pair. A request can precede the catalog. */
  setUpgradeRequired(model:number|string,required:boolean){
   const update=({upgrades}:Awaited<typeof this.catalogReady>)=>{
    if(this.disposed)return;
    const id=typeof model==='number'?model:upgrades.idOf(model);
    if(id===undefined)return;
    const linked=upgrades.linkedPart(id);
    for(const part of linked===undefined?[id]:[id,linked]){
     if(required)void upgrades.partAsset(part,true).catch(error=>this.failures.set(`upgrade:${part}`,String(error)));
     else upgrades.releasePart(part);
    }
   };
   if(this.catalog)update(this.catalog);
   else void this.catalogReady.then(update).catch(()=>{});
  }
  /** The iOS streaming check only succeeds when the model and its linked upgrade are resident. */
  upgradeLoaded(model:number|string){
   const upgrades=this.catalog?.upgrades;
   if(!upgrades||this.disposed)return false;
   const id=typeof model==='number'?model:upgrades.idOf(model);
   if(id===undefined||!upgrades.loadedPart(id))return false;
   const linked=upgrades.linkedPart(id);
   return linked===undefined||!!upgrades.loadedPart(linked);
  }
  /** Uncrewed random vehicles, including car parks and cars left after a defensive gang war. */
  private carParkCars=new Set<WorldCar|WorldBike>();
  private readonly defendingCars=new Set<WorldCar>();
  /** CreateDefendingGroup leaves these cars empty and mission-owned until the fight ends. */
  async spawnDefendingCar(modelId:number,position:RAPIER.Vector,heading:number,canPublish:()=>boolean){
   const car=await this.spawnTrafficCar(modelId,position,heading,canPublish);
   if(!car||car.disposed)return;
   if(!canPublish()){this.removeTrafficCar(car);return;}
   car.trafficOrigin=false;car.driverless=true;car.missionCar=true;
   this.defendingCars.add(car);
  }
  releaseDefendingCars(){
   for(const car of this.defendingCars){
    if(car.disposed)continue;
    car.missionCar=false;
    this.carParkCars.add(car);
   }
   this.defendingCars.clear();
  }
  /** CCarCtrl::NumRandomCars: the traffic and the car parks' cars (the generators' are NumParkedCars). */
  get numRandomCars(){let n=this.carParkCars.size;for(const car of this.cars)if(car.trafficOrigin&&!car.disposed)n++;for(const bike of this.bikes)if(bike.ambientRider&&!bike.disposed)n++;return n;}
  /** CREATE_RANDOM_CAR_FOR_CAR_PARK (the iOS executable's, 0x1001d95ac): with 44 random cars or fewer about, a car
   * CStreaming::ms_vehiclesLoaded.PickRandomCar gives (any number of it in the world, the normal, family and motorbike
   * classes only; here a draw from the zone's traffic cars, up to ten tries) set down at the point (renderer axes) its
   * base on it, turned to `heading` (CreateCarForScript's convention), the space cleared for it, RANDOM_VEHICLE and
   * STATUS_ABANDONED, engine off, bIsCarParkVehicle; a motorbike as a bike. Undefined when none is made. */
  async spawnCarParkCar(position:{x:number;y:number;z:number},heading:number){
   if(this.numRandomCars>44)return undefined;
   let model:number|undefined;
   for(let tries=0;tries<10&&model===undefined;tries++){
    const draw=this.civilianModelInMemory(),vehicleClass=draw===undefined?undefined:this.vehicleClass(draw)?.toLowerCase();
    if(draw!==undefined&&vehicleClass&&['normal','poorfamily','richfamily','motorbike'].includes(vehicleClass))model=draw;
   }
   if(model===undefined)return undefined;
   const vehicle=await this.spawnScriptVehicle(model,position,heading).catch(()=>undefined);
   if(!vehicle||!(vehicle instanceof WorldCar||vehicle instanceof WorldBike))return undefined;
   vehicle.missionCar=false;if(vehicle instanceof WorldCar)vehicle.driverless=true;
   this.carParkCars.add(vehicle);this.markUnowned(vehicle);return vehicle;
  }
  /** VEHICLES.IDE model name of a model id, once the catalog has loaded. */
  modelName(modelId:number){return this.catalog?.definitions.find(v=>v.id===modelId)?.model;}
  async trafficCarBounds(modelId:number){
   return (await this.catalogReady).collisionBounds(modelId);
  }
  private liveModelHasPlate(id:number){
   // A live vehicle keeps its model resident after a script releases its streaming request.
   for(const pool of [this.cars,this.bikes])for(const vehicle of pool){
    if(!vehicle.disposed&&vehicle.modelId===id&&vehicle.assets.plate)return true;
   }
   return false;
  }
  vehicleModelHasPlate(model:number|string){
   const id=typeof model==='number'?model:this.vehicleDefinition(model)?.id;
   return id!==undefined&&(this.catalog?.retainedModelHasPlate(id)||this.liveModelHasPlate(id));
  }
  // Vehicles come from vehicles.ide, separate from the map's placement
  // records. Numeric SCM requests may arrive before the catalog opens.
  scriptVehicleModel(model:number|string){
   const id=typeof model==='number'?model:this.vehicleDefinition(model)?.id;
   if(id===undefined||id<400||id>611)return undefined;
   return {
    id,
    resident:()=>{
     if(this.catalog?.retainedModelReady(id))return true;
     for(const {vehicle} of this.nativeVehicles())if(vehicle.modelId===id)return true;
     return false;
    },
    retain:(owner:object)=>this.catalog?this.catalog.retainModel(id,owner):this.catalogReady.then(catalog=>catalog.retainModel(id,owner)),
    release:(owner:object)=>{
     if(this.catalog)this.catalog.releaseModel(id,owner);
     else void this.catalogReady.then(catalog=>catalog.releaseModel(id,owner),()=>{});
    },
   };
  }
  /** UpdateHelis checks global model residency, including a script's retained
   * model or an existing aircraft. Avoid walking the entire traffic pool. */
  helicopterModelResident(modelId:number){
   if(this.catalog?.retainedModelReady(modelId))return true;
   for(const plane of this.planes)if(!plane.disposed&&plane.modelId===modelId)return true;
   return false;
  }
  async retainPoliceVehicle(modelId:number){await (await this.catalogReady).retainModel(modelId);}
  releasePoliceVehicle(modelId:number){this.catalog?.releaseModel(modelId);}
  /** CColModel::m_boundBox of a vehicle model (GET_MODEL_DIMENSIONS), native: read once from the loaded model and
   * kept; undefined while it loads (the first ask starts it), null for a model that is no vehicle. */
  private modelBoxes=new Map<number,{min:{x:number;y:number;z:number};max:{x:number;y:number;z:number}}|null|'loading'>();
  modelBounds(modelId:number){
   const known=this.modelBoxes.get(modelId);if(known!==undefined)return known==='loading'?undefined:known;
   const catalog=this.catalog;if(!catalog)return undefined;
   if(!catalog.definitions.some(v=>v.id===modelId)){this.modelBoxes.set(modelId,null);return null;}
   this.modelBoxes.set(modelId,'loading');
   void catalog.collisionBounds(modelId).then(b=>{this.modelBoxes.set(modelId,{min:{x:b.min[0],y:b.min[1],z:b.min[2]},max:{x:b.max[0],y:b.max[1],z:b.max[2]}});})
    .catch(error=>{this.modelBoxes.delete(modelId);this.failures.set(`bounds:${modelId}`,String(error));});
   return undefined;
  }
  private vehicleDefinition(model:number|string){
   const name=typeof model==='string'?model.toLowerCase():undefined;
   return this.catalog?.definitions.find(v=>name===undefined?v.id===model:v.model.toLowerCase()===name);
  }
  /** CVehicleModelInfo::m_nVehicleType as vehicles.ide spells it (car, mtruck, quad, heli, plane, boat, train, bike,
   * bmx, trailer), by id or by dff name; undefined for a model that is no vehicle, null until the catalog loads. */
  vehicleIdeType(model:number|string){
   if(!this.catalog)return null;
   return this.vehicleDefinition(model)?.type;
  }
  /** cHandlingDataMgr's nMonetaryValue for a vehicle model (its IDE row's handling name), 0 for none. */
  modelMonetaryValue(model:number|string){
   if(!this.catalog)return 0;
   const definition=this.vehicleDefinition(model);
   return definition?this.catalog.handling.records.find(r=>r.name===definition.handling)?.values.monetaryValue??0:0;
  }
  /** The player's zone level: 0 countryside, 1 Los Santos, 2 San Fierro, 3 Las Venturas. */
  zoneLevel(){return this.currentZone?.level??0;}
  private popRow(popType=this.currentZone?.populationType){
   const catalog=this.catalog;
   if(!catalog||!Number.isInteger(popType)||popType!<0||popType!>=20)return undefined;
   try{return populationCycleAt(catalog.populationCycle,popType!,this.sim.weekDay,Math.floor(this.sim.timeMinutes/60)%24);}catch{return undefined;}
  }
  /** PC PopCycle.cpp applies the riot floor before calculating the population
   * targets. AddToPopulation budgets against those targets. Using the smaller
   * district row here could fill the street before a gang party gets a turn. */
  private populationPedBudget(maxPeds:number){return this.riotsHere?.()?Math.max(20,maxPeds):maxPeds;}
  /** Popcycle density caps for the current zone and clock (native maxPeds/maxCars
   * ratios with a 36/44 device clamp; denser native peaks thin by distance band). */
  pedLimits(){
   const row=this.popRow();
   if(!row)return undefined;
   const maxPeds=this.populationPedBudget(row.maxPeds);
   const { peds } = clampBudget(maxPeds, maxPeds + 8);
   return {civilians: peds,total: Math.min(44,peds+8)};
  }
  /** CWeather::Rain for the popcycle's other-peds damping (main wires the weather). */
  rain?:()=>number;
  /** CPopCycle::UpdatePercentages changes population targets during a local riot. */
  riotsHere?:()=>boolean;
  private populationCarTargetScale(){return this.riotsHere?.()?0.75:1;}
  /** CCarCtrl::CarDensityMultiplier (SET_CAR_DENSITY_MULTIPLIER; main wires the script's). */
  carDensity?:()=>number;
  /** CPopCycle::Update's ped targets for the zone and clock, with the zone's gang strengths for the gang picker. */
  pedTargets(){
   const row=this.popRow(),zone=this.currentZone,type=this.livePopulationType();
   if(!row||!zone||type===undefined)return undefined;
   const maxPeds=this.populationPedBudget(row.maxPeds);
   return {...populationTargets(row,type,zone.gangStrength,zone.dealerStrength,this.rain?.()??0,maxPeds),gangStrengths:zone.gangStrength,noCops:!!zone.noCops};
  }
  dealerSlot(){
   const targets=this.pedTargets(),zone=this.currentZone;
   if(!targets||!zone||!this.outside())return undefined;
   const p=this.sim.player.position;
   return dealerStreamingSlot(targets.dealers,nativeWeatherRegion(p.x,-p.z)===WEATHER_REGION.sf,zone.races??0);
  }
  /** The popcycle zone type, city and group percentages for the civilian roster. CPopulation::CurrentWorldZone comes
   * from CWeather::WeatherRegion: San Fierro 1, Las Venturas 2, and Los Santos, the desert and the countryside 0. */
  pedZone(){
   const type=this.livePopulationType(),zone=this.currentZone;if(type===undefined||!zone)return undefined;
   const row=this.popRow(type);if(!row)return undefined;
   const region=nativeWeatherRegion(this.sim.player.position.x,-this.sim.player.position.z);
   const city=(region===WEATHER_REGION.sf?1:region===WEATHER_REGION.lv?2:0) as 0|1|2;
   return {zoneType:row.zoneType,city,groups:row.groups,races:zone.races};
  }
  /** The browser's own population scale for traffic (the touch controls' Population setting; 1 elsewhere). */
  trafficScale=1;
  /** Ambient traffic driver cap: the popcycle car maximum for the zone and hour, ceiling 14, by trafficScale and the
   * script's car density. CCarCtrl::GenerateOneRandomCar makes no car once the random cars reach
   * CarDensityMultiplier × MaxNumberOfCarsInUse (iOS 0x10018e044), so a density of 0 stops new traffic. */
  trafficDrivers(){
   const density=this.carDensity?.()??1;if(density<=0)return 0;
   const row=this.popRow();
   if(!row)return undefined;
   return Math.max(2,Math.round(trafficDriverBudget(row.maxCars)*this.trafficScale*density));
  }
  private randomParkedRecord(candidates:readonly WorldCarGenerator[],groundAt:(record:WorldCarGenerator)=>unknown){
  const record=candidates.find(record=>record.modelId===-1&&groundAt(record));
  if(!record)return undefined;
  // DoInternalProcessing keeps the model it picked (-actualModelId) for the next time, until the player takes the car,
  // and the colours its first car got.
  const kept=this.randomModels.get(record.id);
  if(kept)return {...record,modelId:kept.model,primaryColor:kept.colours?.[0]??-1,secondaryColor:kept.colours?.[1]??-1};
  const catalog=this.catalog,suppressed=this.suppressedModels();
  const info=(id:number):PickableCar|undefined=>{const v=catalog?.definitions.find(d=>d.id===id);if(!v)return undefined;
   let instances=0;for(const vehicle of [...this.cars,...this.bikes])if(vehicle.modelId===id)instances++;
   return {vehicleClass:v.vehicleClass,frequency:v.frequency,suppressed:suppressed.has(id)||suppressed.has(v.model.toLowerCase()),instances};};
  const resolved=resolveRandomParkedRecord(record,this.parkedPool(),Math.random,info);
  if(resolved)this.randomModels.set(record.id,{model:resolved.modelId});
  return resolved&&{...resolved,primaryColor:-1,secondaryColor:-1};
 }
 /** Current popcycle car membership for parked picks (fixed trio fallback). */
 private parkedPool(){
  const catalog=this.catalog,popType=this.currentZone?.populationType;
  try{
   if(catalog&&Number.isInteger(popType)&&popType!>=0&&popType!<20){
    const models=[...catalog.populationCarModelsAt(popType!,this.sim.weekDay,Math.floor(this.sim.timeMinutes/60)%24)].filter(id=>!!PLAYABLE_BIKES[id]||isBuildableCar(catalog,catalog.definitions.find(v=>v.id===id)));
    if(models.length)return models;
   }
  }catch{/* fall through to the fixed trio */}
  return [492,404,551];
 }
 private records:readonly WorldCarGenerator[]=[];
 /** Records mid-spawn (their asset load is pending). */
 private pendingGenerators=new Map<string,{record:WorldCarGenerator;cleared:boolean}>();
 /** A live vehicle occupies one parking slot and owns its generator until taken or removed. */
 private generated=new Map<WorldCar|WorldBike|WorldBoat|WorldPlane,string>();
 // CreateCarForScript supplies an owned vehicle. Traffic, car parks and
 // generators supply unowned vehicles unless the generator says otherwise.
 private markUnowned(vehicle:WorldCar|WorldBike|WorldBoat|WorldPlane){
  vehicle.onFirstPlayerEntry=()=>this.onVehicleTaken?.(vehicle.car.body.handle);
 }
 onVehicleTaken?:(handle:number)=>void;
 private registerGenerated(vehicle:WorldCar|WorldBike|WorldBoat|WorldPlane,record:WorldCarGenerator,now:number){
  this.generated.set(vehicle,record.id);
  if(!record.alreadyOwned?.())this.markUnowned(vehicle);
  this.timing(record.id).nextGenTime=ScmCarGenerators.calcNextGen(now);
 }
 /** The cars the player has driven (not the traffic's), with the last time he sat in it: the culling's side of CCarCtrl's
  * vehicles of interest, kept from removal for three minutes (PruneVehiclesOfInterest) and then an ordinary abandoned
  * car, removed far off. */
 private driven=new Map<WorldCar,number>();
 /** CCarCtrl's apCarsToKeep: the two vehicles he was last in, any kind and however made (the cull list above is the
  * port's own). */
 readonly vehiclesOfInterest=new VehiclesOfInterest<WorldCar|WorldBike|WorldBoat|WorldPlane>();
 /** CCarCtrl::IsThisVehicleInteresting. */
 isVehicleOfInterest(vehicle:WorldCar|WorldBike|WorldBoat|WorldPlane){return !vehicle.disposed&&this.vehiclesOfInterest.has(vehicle);}
 /** CCarCtrl::ClearInterestingVehicleList. */
 clearInterestingVehicleList(){this.vehiclesOfInterest.clear();}
 /** CWorld::RemoveVehicleAndItsOccupants's CGarages::StoreCarInNearestImpoundingGarage: a car or bike of interest an
  * area clear takes goes to the impound (then RemoveFromInterestingVehicleList). */
 onImpound?:(vehicle:WorldCar|WorldBike)=>void;
 private impoundIfInteresting(vehicle:WorldCar|WorldBike){if(this.isVehicleOfInterest(vehicle))this.onImpound?.(vehicle);this.vehiclesOfInterest.remove(vehicle);}
 /** CCarGenerator's m_nNextGenTime and bWaitUntilFarFromPlayer per record. */
 private generatorState=new Map<string,GeneratorTiming>();
 private timing(id:string){
  let state=this.generatorState.get(id);
  if(!state){
   state={nextGenTime:0,waitUntilFarFromPlayer:false};
   this.generatorState.set(id,state);
  }
  return state;
 }
 private deferGenerator(id:string,delay:number){
  const state=this.timing(id);
  state.nextGenTime=(state.nextGenTime+delay)>>>0;
  state.waitUntilFarFromPlayer=true;
 }
 /** CTheCarGenerators::GenerateEvenIfPlayerIsCloseCounter: the start window lets nearby generators fill at once. */
 private closeCounter=GENERATE_EVEN_IF_CLOSE_FRAMES;
 /** CCarCtrl::ReInit sets CountDownToCarsAtStart separately. A save
  * loaded indoors waits for two eligible outdoor frames before nearby
  * street parking can fill, even if the initial window has expired. */
 private carsAtStart=2;
 private generatorCutscene=false;
 /** Vehicle interest persists through a film. CTheCarGenerators::Process
  * skips both films and train rides, including a passenger coach.
  * Count down the nearby window only after processing. */
 tickFrame(frame=0,timeMs=0,passengerOf?:WorldCar|WorldPlane|WorldBike,cutscene=false,trafficPaused=false){
  const ridden=this.occupied??this.occupiedBike??this.occupiedBoat??this.occupiedPlane??passengerOf;
  if(ridden)this.vehiclesOfInterest.register(ridden,timeMs);
  this.vehiclesOfInterest.prune(timeMs,frame,this.sim.player.position.y);
  this.generatorCutscene=cutscene;
  const skipGenerators=cutscene||!!this.occupiedTrain;
  this.update(timeMs,skipGenerators);
  if(!skipGenerators&&this.closeCounter>0)this.closeCounter--;
  // CCarCtrl::GenerateRandomCars runs after CTheCarGenerators::Process.
  if(cutscene)this.carsAtStart=2;
  else if(this.carsAtStart>0&&!trafficPaused&&this.outside()&&this.numRandomCars<45){
   this.carsAtStart--;
   if(this.carsAtStart===0)this.generateEvenIfClose();
  }
 }
 /** The model a random-model generator picked (saved as -actualModelId), kept until the player takes its car, and the
  * colours its first car got (m_nPrimaryColor and m_nSecondaryColor, from -1). */
 private randomModels=new Map<string,{model:number;colours?:[number,number]}>();
 /** Reopen the start window (a teleport or a fresh spawn), as CCarCtrl::GenerateRandomCars does at the start. */
 generateEvenIfClose(){this.closeCounter=GENERATE_EVEN_IF_CLOSE_FRAMES;}
 private failures=new Map<string,string>();
 /** Generators whose spawn is still loading. */
 private get busy(){return this.pendingGenerators.size>0;}
 private disposed=false;
 private nextCheck=0;
 private catalog?:Awaited<ReturnType<typeof openStaticWorldVehicles>>;
 constructor(private sim:Simulation,private scene:Scene,private road:Awaited<ReturnType<typeof loadWorldRoadMaterials>>,starter:WorldCar|undefined,private readonly base:string,checkpointSlots:readonly number[]=[]){
  // The browser starter also occupies a physical slot. Keep space for it
  // if a full native pool was saved, without taking the driver's index.
  this.slots.holdForLoad(starter?checkpointSlots.slice(0,VEHICLE_SLOT_CAPACITY-1):checkpointSlots);
  this.trainGround=new RailGroundQuery(sim.world);
  if(starter){starter.playerVehicle=()=>this.occupied;starter.playerBikeBody=()=>this.occupiedBike?.body.handle;this.trackCar(starter);}
  this.catalogReady=openStaticWorld(base).then(source=>openStaticWorldVehicles(source,{
   starter:starter?.assets,
   live:id=>this.liveModelHasPlate(id),
   reset:id=>this.resetCustomPlate?.(id),
   region:()=>this.plateWeatherRegion?.()??nativeWeatherRegion(this.sim.player.position.x,-this.sim.player.position.z),
  }));
  void this.catalogReady.then(catalog=>{if(!this.disposed)this.catalog=catalog;}).catch(error=>this.failures.set('catalog',String(error)));
 }
 private trackCar(car:WorldCar){
  car.otherTrain=handle=>{for(const t of this.trains)if(!t.disposed&&t.body.handle===handle)return t;return undefined;};
  car.trainCollisionActive=this.trainCollisionActive;
  this.cars.add(car);
 }
 private readonly trainCollisionActive=(car:WorldCar,{x,z}:{x:number;z:number})=>{
  return trainScanContains(this.trainCollisionWindows,car.assets.collision.bounds,{x,z},car.car.body.rotation())&&
   (this.sim.collisionLoaded?.(x,z)??true);
 };
 get trainObjectWindows():readonly TrainScanWindow[]{return this.trainCollisionWindows;}
 canChangePopulation:(point:{x:number;y:number;z:number},radius:number)=>boolean=()=>true;
 /** The centres of the peds around, for CCarGenerator::CheckForBlockage (main wires the pedestrians). */
 pedCentres:()=>readonly {x:number;y:number;z:number}[]=()=>[];
 /** CCarGenerator::CheckForBlockage (0x6F32E0): a vehicle or ped whose bounding sphere reaches the new car's in 2D
  * (FindObjectsKindaColliding) and whose box comes within a unit of the new car's height span. Native point and bounds;
  * a ped stands in as a unit sphere with its box a unit either side of its centre. */
 private blocked(point:readonly [number,number,number],bounds:{radius:number;min:readonly number[];max:readonly number[]}){
  const hit=(p:{x:number;y:number;z:number},radius:number,minZ:number,maxZ:number)=>
   Math.hypot(p.x-point[0],-p.z-point[1])<bounds.radius+radius&&p.y+maxZ+1>point[2]+bounds.min[2]&&p.y+minZ-1<point[2]+bounds.max[2];
  for(const vehicle of [...this.cars,...this.bikes,...this.boats,...this.planes]){
   // FindObjectsKindaColliding scans world entities. A vehicle waiting for its terrain still occupies the spot.
   const b=vehicle.assets.collision?.bounds;
   if(!b||vehicle.disposed)continue;
   // FindObjectsKindaColliding uses GetBoundCentre for XY (Android 0x4cf1cc).
   // CheckForBlockage still measures the box heights from the body origin.
   const body=vehicle.car.body,p=body.translation();
   const center=b.center?.some(Boolean)?vehicleSectorCenter(p,body.rotation(),b.center):undefined;
   if(hit(center?{x:center.x,y:p.y,z:-center.y}:p,b.radius,b.min[2],b.max[2]))return true;
  }
  const player=this.sim.player.position;
  if(hit({x:player.x,y:player.y+1,z:player.z},1,-1,1))return true;
  return this.pedCentres().some(p=>hit(p,1,-1,1));
 }
 resetCustomPlate?:(modelId:number)=>void;
 takeCustomPlate?:(modelId:number)=>string|undefined;
 /** Stock vehicle models use the current weather region. Fitted bumpers can override it via SCM 0771. */
 plateWeatherRegion?:()=>number;
 customPlateDesign?:(modelId:number)=>number|undefined;
 /** CVehicle's constructor consumes the model's pending text only if this instance has a plate material. */
 private installCustomPlate(assets:Pick<NativeCarAssets,'vehicle'|'plate'|'textures'>,takePlate?:(()=>string|undefined)|null,generatorText?:string){
  if(!assets.plate)return;
  const pending=takePlate===undefined?this.takeCustomPlate?.(assets.vehicle.id):takePlate?.();
  // CCarGenerator's special text replaces the model's pending text for this spawn.
  // Older browser saves kept the script's underscore padding in the generator table.
  const text=generatorText?scriptPlateText(generatorText):pending;
  if(text!==undefined)this.catalog?.setPlateText(assets,text);
 }
 prepareTrafficDriver?:(modelId:number)=>void;
 /** Test the selected model at its actual heading. Keep the bottom just
  * above the road, as at the final physics spawn. */
 trafficSpaceBlocked(position:RAPIER.Vector,heading:number,bounds:ColModel['bounds']){
  const {min,max}=bounds,rotation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),heading);
  const halfHeight=(max[2]-min[2])/2;
  const centre=new Vector3((min[0]+max[0])/2,halfHeight+.1,-(min[1]+max[1])/2).applyQuaternion(rotation).add(position);
  const shape=new RAPIER.Cuboid((max[0]-min[0])/2,halfHeight,(max[1]-min[1])/2);
  return !!this.sim.world.intersectionWithShape(centre,rotation,shape);
 }
 async spawnTrafficCar(modelId:number,position:{x:number;y:number;z:number},heading:number,canPublish:()=>boolean=()=>true,roadblock?:RoadblockClearance){
  const catalog=await this.catalogReady;
  if(!roadblock)this.prepareTrafficDriver?.(modelId);
  const assets=await loadFixedWorldCar(catalog,{modelId,primaryColor:-1,secondaryColor:-1,raining:this.raining?.()??false,playerColours:this.playerColours()});
  if(this.disposed)throw new Error('World fleet disposed.');
  if(!canPublish()||!this.slots.hasSpace())return;
  // Asset loading can cross a terrain-streaming update; recheck support and
  // spawn clearance immediately before allocating physics and render resources.
  const top=position.y+3,hit=this.sim.world.castRayAndGetNormal(new RAPIER.Ray({...position,y:top},{x:0,y:-1,z:0}),6,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  if(!hit||(!roadblock&&hit.normal.y<.8))return;
  const ground=top-hit.timeOfImpact;
  const at={...position,y:ground-assets.collision.bounds.min[2]+.1};
  if(roadblock?!this.clearRoadblockSpace(at,heading,assets.collision.bounds,roadblock):
   this.trafficSpaceBlocked({...position,y:ground},heading,assets.collision.bounds))return;
   this.installCustomPlate(assets);
   const car=new WorldCar(this.sim,this.scene,assets,at,this.road,heading);
   if(roadblock){
    // CRoadBlocks tests the seated car's up vector, not the surface normal at its centre.
    car.placeOnRoadProperly(this.isScriptGround);
    const q=car.car.body.rotation();
    if(1-2*(q.x*q.x+q.z*q.z)<=.94){car.dispose();return;}
   }
   car.fadeIn();car.otherCar=handle=>this.carByBody(handle);car.otherVehicle=handle=>this.vehicleByBody(handle);
   this.markUnowned(car);car.trafficOrigin=true;car.playerVehicle=()=>this.occupied;car.playerBikeBody=()=>this.occupiedBike?.body.handle;car.waterLevel=this.waterLevel;this.trackCar(car);return car;
 }
 async spawnTrafficMotorcycle(modelId:number,position:{x:number;y:number;z:number},heading:number,canPublish:()=>boolean){
  const catalog=await this.catalogReady;
  this.prepareTrafficDriver?.(modelId);
  const assets=await loadFixedWorldBike(catalog,{modelId,primaryColor:-1,secondaryColor:-1});
  if(this.disposed||!canPublish()||!this.slots.hasSpace())return undefined;
  const top=position.y+3,hit=this.sim.world.castRayAndGetNormal(new RAPIER.Ray({...position,y:top},{x:0,y:-1,z:0}),6,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  if(!hit||hit.normal.y<.8)return undefined;
  const {bounds}=assets.collision,y=top-hit.timeOfImpact-bikeRestBottom(assets.model,assets.wheelFrames,bounds.min[2],assets.vehicle.frontWheelSize,assets.vehicle.rearWheelSize);
  if(this.blocked([position.x,-position.z,y],bounds))return undefined;
  this.installCustomPlate(assets);
  const bike=new WorldBike(this.sim,this.scene,assets,{...position,y},heading,this.road);
  bike.waterLevel=this.waterLevel;this.markUnowned(bike);bike.ambientRider=true;bike.setClumpAlpha(0);this.bikes.add(bike);return bike;
 }
 isScriptGround?:(collider:RAPIER.Collider)=>boolean;
 isRoadblockMapGeometry?:(collider:RAPIER.Collider)=>boolean;
 roadblockPeds?:()=>Iterable<{handle:number;position:RAPIER.Vector}>;
 roadblockObjects?:()=>Iterable<{key:string;bodyHandle?:number;position:RAPIER.Vector;radius:number;sectorBounds?:ObjectSectorBounds}>;
 scriptGroundReady?:(x:number,z:number)=>boolean;
 private scriptSpawnGroundReady(x:number,z:number){return this.scriptGroundReady?.(x,z)??this.sim.collisionLoaded?.(x,z)??true;}
 private scriptSpawnGround({x,y,z}:{x:number;y:number;z:number}){
  if(y>MAP_Z_LOW_LIMIT)return {height:y,deferred:false};
  const ready=this.scriptSpawnGroundReady(x,z);
  return {height:ready?findGroundZForCoord(this.sim.world,x,z,this.isScriptGround):GROUND_Z_FALLBACK,deferred:!ready};
 }
 /** CreateCarForScript allocates before clearing the new vehicle's bounds
  * (0x3cc7d4, 0x3cc8b8). A vehicle removed there can move the pool cursor. */
 private clearNewVehicleSpace(vehicle:WorldCar|WorldBike|WorldBoat|WorldPlane){
  this.slots.allocate(vehicle);
  try{this.clearSpaceFor(vehicle);}
  catch(error){this.slots.release(vehicle);throw error;}
 }
 /** The browser can return a handle before the destination terrain enters the physics world. */
 private clearScriptSpawnSpace(vehicle:WorldCar|WorldBike|WorldBoat|WorldPlane,deferred:boolean,offset:number,placeOnRoad=false,reservation?:VehicleReservation){
  if(deferred)this.deferScriptVehicleGround(vehicle,offset,undefined,{placeOnRoad});
  else if(placeOnRoad&&(vehicle instanceof WorldCar||vehicle instanceof WorldBike))this.placeScriptVehicleOnRoad(vehicle);
  reservation?.claim(vehicle);
  if(!deferred)this.clearNewVehicleSpace(vehicle);
 }
 /** Keep the vehicle static until the destination is in the physics world. A later move supersedes this one. */
 private deferScriptPlacement(vehicle:FleetVehicle,place:(at:{x:number;y:number;z:number})=>void){
  const body=vehicle.car.body,start=body.translation();
  body.setEnabled(false);
  vehicle.settleSpawnGround=()=>{
   const at=body.translation();
   const stillAtSpawn=at.x===start.x&&at.y===start.y&&at.z===start.z;
   if(stillAtSpawn&&!this.scriptSpawnGroundReady(at.x,at.z))return false;
   vehicle.settleSpawnGround=undefined;
   // A warp or recording can take ownership of the pose before the terrain arrives.
   if(vehicle instanceof WorldTrain)body.setEnabled(this.sim.vehicleInArea?.(vehicle)??true);
   if(stillAtSpawn)place(at);
   return true;
  };
  return vehicle.settleSpawnGround;
 }
 /** 0587 can release the post-heading collision wait. A low-Z lookup or
  * a later teleport owns a different callback and still needs its ground. */
 private readonly bikeCollisionWaits=new WeakSet<()=>boolean>();
 setScriptBikeCollisionWait(bike:WorldBike,waiting:boolean){
  const pending=bike.settleSpawnGround;
  if(!waiting){
   if(pending&&this.bikeCollisionWaits.has(pending))bike.settleSpawnGround=undefined;
   return;
  }
  if(pending)return;
  this.bikeCollisionWaits.add(this.deferScriptPlacement(bike,()=>{
   if(!bike.frozen&&bike.recordingSlot<0&&!bike.body.isKinematic())bike.placeOnRoadProperly(this.isScriptGround);
  }));
 }
 /** CCarCtrl::SetCoordsOfScriptCar runs the wheel probes after the teleport.
  * Only query the destination once its colliders are in the broad phase. */
 placeScriptVehicleOnRoad(vehicle:WorldCar|WorldBike|WorldPlane,afterStream?:()=>void){
  const p=vehicle.car.body.translation();
  if(vehicle.frozen||vehicle.recordingSlot>=0)return;
  // Only a player transfer guarantees a new terrain window. An offscreen AI
  // car must rejoin its route even if no collision will ever stream here.
  if(!afterStream){
   if(this.scriptSpawnGroundReady(p.x,p.z))vehicle.placeOnRoadProperly(this.isScriptGround);
   return;
  }
  if(vehicle instanceof WorldCar)vehicle.waitingForCollision=false;
  this.deferScriptPlacement(vehicle,()=>{
   if(!vehicle.frozen&&vehicle.recordingSlot<0)vehicle.placeOnRoadProperly(this.isScriptGround);
   this.clearSpaceFor(vehicle);
   afterStream();
  });
 }
 deferScriptVehicleGround(vehicle:FleetVehicle,offset:number,destination?:DeferredScriptGround,placement?:{placeOnRoad?:boolean;onSettled?:()=>void}){
  if(destination&&vehicle instanceof WorldCar)vehicle.waitingForCollision=false;
  this.deferScriptPlacement(vehicle,at=>{
   const ground=destination?(resolveDeferredScriptGround(this.sim.world,destination)??GROUND_Z_FALLBACK):
    findGroundZForCoord(this.sim.world,at.x,at.z,this.isScriptGround);
   const pose={x:at.x,y:ground+offset,z:at.z},body=vehicle.car.body;
   body.setTranslation(pose,true);
   if(body.isKinematic())body.setNextKinematicTranslation(pose);
   if(vehicle instanceof WorldTrain){
    vehicle.carriage.position=[at.x,-at.z,Math.fround(pose.y)];
    if(vehicle.occupied)this.syncTrainDriver(true);
   }
   if(placement?.placeOnRoad&&(vehicle instanceof WorldCar||vehicle instanceof WorldBike||vehicle instanceof WorldPlane))this.placeScriptVehicleOnRoad(vehicle);
   this.clearSpaceFor(vehicle);
   placement?.onSettled?.();
  });
 }
 /** CCarCtrl::CreateCarForScript (0x431F80): the model loaded and the car set down where the script says, with
  * a z at or below the map's low limit dropped to the ground first, lifted off the base of its model, kept from
  * removal, engine off and abandoned. Unlike the traffic spawn it does not refuse a spot that is taken: the original
  * clears the space with CTheScripts::ClearSpaceForMissionEntity rather than declining to make the car. */
 async spawnScriptCar(modelId:number,position:ScriptSpawnPoint,heading:number,takeComponents?:TakeVehicleExtraSlots,takePlate?:(()=>string|undefined)|null,placeOnRoad=false,permit?:()=>boolean,reservation?:VehicleReservation){
  // Capture the retained read before a same-tick MARK_MODEL_AS_NO_LONGER_NEEDED.
  const catalog=this.catalog??await this.catalogReady;
  const assets=await loadFixedWorldCar(catalog,{modelId,primaryColor:-1,secondaryColor:-1,raining:this.raining?.()??false,playerColours:this.playerColours()});
  if(this.disposed||permit&&!permit()||!reservation&&!this.slots.hasSpace())return undefined;
  const ground=this.scriptSpawnGround(position),offset=-assets.collision.bounds.min[2];
  const at={...position,y:ground.height+offset};
  // CreateCarForScript's CTheScripts::ClearSpaceForMissionEntity: SWEET1 makes Sweet's Greenwood where his switched-off
  // generator's own Greenwood stands, 10.2 units from the centre of its CLEAR_AREA of 10, and the two were forced apart
  // into the side yard.
  // CreateCarForScript sets no clump alpha: only CCarGenerator starts its car at 0 and fades it in. Faded, INTRO's
  // police car stood half-seen while its collision streamed in and then snapped solid.
  this.installCustomPlate(assets,takePlate);
  const car=new WorldCar(this.sim,this.scene,assets,at,this.road,heading,takeComponents);
  car.otherCar=handle=>this.carByBody(handle);car.otherVehicle=handle=>this.vehicleByBody(handle);
  car.playerVehicle=()=>this.occupied;car.playerBikeBody=()=>this.occupiedBike?.body.handle;car.waterLevel=this.waterLevel;
  // vehicleFlags.bIsLocked, which keeps the car from being removed (missionCar), and STATUS_ABANDONED: nobody drives
  // it. Its doors (m_nDoorLock) are left as they are, CARLOCK_UNLOCKED, for LOCK_CAR_DOORS to change.
  car.missionCar=true;car.driverless=true;
  if(position.y>MAP_Z_LOW_LIMIT)car.waitForCollision(false,false,undefined,position.missionCleanup);
  const occupied=this.occupied;
  if(occupied&&!ground.deferred)car.protectOccupiedSpawn(occupied);
  this.clearScriptSpawnSpace(car,ground.deferred,offset,placeOnRoad,reservation);
  this.trackCar(car);return car;
 }
 /** CCarCtrl::CreateCarForScript for any vehicle the script names: a bike, boat, plane or helicopter goes through
  * its own class, set down the same way as a car (a point at or below the map's low limit dropped to the ground,
  * then lifted off the base of its model) and kept as the mission's. Other kinds (trains are made by
  * CREATE_MISSION_TRAIN) are not built. */
 spawnScriptVehicle(modelId:number,position:ScriptSpawnPoint&{vehicleSlot?:number},heading:number,takeComponents?:TakeVehicleExtraSlots,takePlate?:(()=>string|undefined)|null,placeOnRoad=false,permit?:()=>boolean){
  const {vehicleSlot,...point}=position;
  // Reserve the saved slot synchronously. Old saves and an already
  // occupied index use the ordinary allocator without displacing a vehicle.
  const reservation=vehicleSlot===undefined?undefined:this.slots.reserve(vehicleSlot);
  const spawn=this.loadScriptVehicle(modelId,point,heading,takeComponents,takePlate,placeOnRoad,permit,reservation);
  return reservation?spawn.finally(reservation.cancel):spawn;
 }
 private async loadScriptVehicle(modelId:number,position:ScriptSpawnPoint,heading:number,takeComponents?:TakeVehicleExtraSlots,takePlate?:(()=>string|undefined)|null,placeOnRoad=false,permit?:()=>boolean,reservation?:VehicleReservation){
  const catalog=this.catalog??await this.catalogReady,definition=catalog.definitions.find(v=>v.id===modelId);
  if(!definition||!(PLAYABLE_BIKES[modelId]||PLAYABLE_BOATS[modelId]||PLAYABLE_PLANES[modelId]))return this.spawnScriptCar(modelId,position,heading,takeComponents,takePlate,placeOnRoad,permit,reservation);
  const assets=PLAYABLE_BIKES[modelId]?await loadFixedWorldBike(catalog,{modelId,primaryColor:-1,secondaryColor:-1}):await catalog.load(modelId);
  if(this.disposed||permit&&!permit()||!reservation&&!this.slots.hasSpace())return undefined;
  const bounds=assets.collision?.bounds;if(!bounds)return undefined;
  const ground=this.scriptSpawnGround(position);
  // CreateCarForScript: ClearSpaceForMissionEntity for a bike, boat or aircraft too.
  if(takeComponents&&vehicleExtraFrames(assets.model.frames).length)takeComponents();
  this.installCustomPlate(assets,takePlate);
  if(PLAYABLE_BIKES[modelId]){
   const b=assets as Awaited<ReturnType<typeof loadFixedWorldBike>>;
   const offset=-bikeRestBottom(b.model,b.wheelFrames,bounds.min[2],b.vehicle.frontWheelSize,b.vehicle.rearWheelSize);
   const bike=new WorldBike(this.sim,this.scene,b,{...position,y:ground.height+offset},heading,this.road);
   bike.missionCar=true;bike.waterLevel=this.waterLevel;
   // CMissionCleanup::CheckIfCollisionHasLoadedForMissionObjects (PC 0x4652D0,
   // Android 0x40DED4) settles a bike after CREATE_CAR and SET_CAR_HEADING.
   // Otherwise a parked bike can sleep inside the road until a rider wakes it.
   if(position.missionCleanup&&bike.isBike){
    this.clearScriptSpawnSpace(bike,ground.deferred,offset,ground.deferred,reservation);
    if(!ground.deferred)this.setScriptBikeCollisionWait(bike,true);
   }else this.clearScriptSpawnSpace(bike,ground.deferred,offset,placeOnRoad,reservation);
   this.bikes.add(bike);return bike;
  }
  if(PLAYABLE_BOATS[modelId]){
   const offset=-bounds.min[2];
   const boat=this.makeBoat(catalog,assets as ConstructorParameters<typeof WorldBoat>[2],{...position,y:ground.height+offset},heading);
   boat.waterLevel=this.waterLevel;boat.missionCar=true;
   this.clearScriptSpawnSpace(boat,ground.deferred,offset,false,reservation);this.boats.add(boat);return boat;
  }
  const offset=aircraftBaseOffset(assets.model.frames,bounds.min[2],assets.handling.values.suspensionLowerLimit,assets.vehicle.frontWheelSize,assets.vehicle.type==='plane');
  const plane=this.makePlane(catalog,assets as ConstructorParameters<typeof WorldPlane>[2],{...position,y:ground.height+offset},heading);
  plane.missionCar=true;
  // CreateCarForScript (3cca04, 3cca24) starts a fixed-wing aircraft
  // abandoned and unpowered. A throttle setting alone cannot start it.
  if(!plane.helicopter){plane.scriptStatus=4;plane.engineRunning=false;}
  this.clearScriptSpawnSpace(plane,ground.deferred,offset,false,reservation);this.planes.add(plane);return plane;
 }
 /** The shop previews the same palette entries that are applied to each car. */
 paintGrid(){return this.catalog?carPaintGrid(this.catalog.colors.palette):[];}
 paintColour(index:number){return this.catalog&&carPaintRgb(this.catalog.colors.palette,index);}
 /** CHANGE_CAR_COLOUR and SET_EXTRA_CAR_COLOURS each write one pair. */
 recolourCar(car:WorldCar|WorldBike|WorldBoat|WorldPlane,primary:number,secondary:number,first:0|2=0){
  return this.paintCar(car,[primary,secondary],first);
 }
 /** A Pay 'n' Spray's new paint (CGarage::Update's respray, iOS 0x1001b4c30): ChooseVehicleColour once, and the car
  * takes the colours when any of its four differs. (re3's III and VC case asked again up to ten times for new main
  * colours; SA does not.) True when they changed. */
 resprayCar(car:WorldCar|WorldBike){
  const catalog=this.catalog;if(!catalog)return false;
  const model=car.assets.vehicle.model,count=carColorVariationCount(catalog.colors,model),before=car.assets.colourIndices;
  const variation=count?catalog.colourRotation.choose(model,count):0,chosen=chooseVehicleColors(catalog.colors,model,variation);
  const changed=!before||chosen.indices.some((index,i)=>index!==before[i]);
  if(!changed)return false;
  car.assets.colors=chosen.colors;car.assets.colourIndices=chosen.indices;car.assets.colourVariation=variation;car.car.setColors(chosen.colors);
  return true;
 }
 /** CStoredCar::RestoreCar (iOS 0x1001b7f20): a hideout's kept vehicle made again where it stood, at its stored
  * place and turn, with no ClearSpaceForMissionEntity (it is not a script's), RANDOM_VEHICLE and abandoned, its paint
  * back. Undefined once the fleet is gone or for an unsupported model. */
 async restoreStoredVehicle(stored:Pick<StoredCar,'model'|'colours'|'components'|'mods'|'paintjob'>,at:{x:number;y:number;z:number},rotation:{x:number;y:number;z:number;w:number},placeOnRoad=false){
  const {model:modelId,colours,components}=stored;
  const catalog=await this.catalogReady;
  const definition=catalog.definitions.find(v=>v.id===modelId);
  if(!definition||PLAYABLE_BOATS[modelId])return undefined;
  if(PLAYABLE_PLANES[modelId]){
   // Android CStoredCar::RestoreCar constructs both planes and helicopters
   // (0x3f78c0, 0x3f7940) at the saved transform, even under a hangar roof.
   const assets=await catalog.load(modelId);
   if(this.disposed)return undefined;
   if(!this.slots.hasSpace())throw new Error('Vehicle pool full.');
   if(!assets.collision)throw new Error('Missing plane collision.');
   this.installCustomPlate(assets);
   const plane=this.makePlane(catalog,assets,at,0,colours);
   plane.body.setRotation(rotation,true);
   this.planes.add(plane);
   return plane;
  }
  let vehicle:WorldCar|WorldBike;
  if(PLAYABLE_BIKES[modelId]){
   const paint=colours[0]>=0&&colours[1]>=0&&catalog.colors.palette[colours[0]]&&catalog.colors.palette[colours[1]];
   const assets=await loadFixedWorldBike(catalog,{modelId,primaryColor:paint?colours[0]:-1,secondaryColor:paint?colours[1]:-1});
   if(this.disposed)return undefined;
   this.installCustomPlate(assets);
   if(!this.slots.hasSpace())throw new Error('Vehicle pool full.');
   const bike=new WorldBike(this.sim,this.scene,assets,at,0,this.road);bike.waterLevel=this.waterLevel;this.bikes.add(bike);vehicle=bike;
  }else{
   // A failed download must leave the stored slot available for retry. Wait before publishing a live car.
   const {upgrades}=catalog,parts=new Set(stored.mods);
   for(const id of stored.mods??[]){
    const linked=upgrades.linkedPart(id);if(linked!==undefined)parts.add(linked);
   }
   const name=remapName(upgrades.remapsOf(definition.model),unpackStoredPaintjob(stored.paintjob??255));
   const [assets]=await Promise.all([
    loadFixedWorldCar(catalog,{modelId,primaryColor:-1,secondaryColor:-1,raining:this.raining?.()??false,playerColours:this.playerColours()}),
    name?upgrades.remapTexture(name):undefined,
    ...Array.from(parts,id=>upgrades.partAsset(id))
   ]);
   if(this.disposed)return undefined;
   assets.componentsToUse=components;
   this.installCustomPlate(assets);
   if(!this.slots.hasSpace())throw new Error('Vehicle pool full.');
   const car=new WorldCar(this.sim,this.scene,assets,at,this.road,0);
   car.otherCar=handle=>this.carByBody(handle);car.otherVehicle=handle=>this.vehicleByBody(handle);
   car.playerVehicle=()=>this.occupied;car.playerBikeBody=()=>this.occupiedBike?.body.handle;car.waterLevel=this.waterLevel;
   // An impound's car waits for the floor under it and is then set on it, looked for from two units up (not from the
   // sky: the impounds lie under buildings).
   car.driverless=true;car.waitForCollision(placeOnRoad,false,placeOnRoad?at.y+2:undefined);this.trackCar(car);this.paintCar(car,colours);vehicle=car;
  }
  // An impound's car is set on its wheels (CAutomobile and CBike::PlaceOnRoadProperly): the ground under its middle,
  // looked for from two units up, under the base of its model.
  if(placeOnRoad){
   const hit=this.sim.world.castRay(new RAPIER.Ray({x:at.x,y:at.y+2,z:at.z},{x:0,y:-1,z:0}),20,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
   const lift=vehicle instanceof WorldCar?-vehicle.assets.collision.bounds.min[2]:vehicle.baseOffset;
   if(hit)at={...at,y:at.y+2-hit.timeOfImpact+lift};
  }
  vehicle.car.body.setTranslation(at,true);vehicle.car.body.setRotation(rotation,true);
  return vehicle;
 }
 /** The paintjob textures the cars wear, held while worn; each material's own texture, to put back. */
 private readonly remapPool=new TexturePool();
 private readonly remapped=new WeakMap<WorldCar,{texture:ModelTexture;map:unknown}>();
 private readonly remapOriginals=new WeakMap<object,unknown>();
 /** CVehicle::SetRemap (iOS 0x1004763c4) and CVehicle::PreRender's remap: the model's paintjob `index` (-1, or one
  * past its remaps, takes it off), its dictionary read and its texture put on every remappable material
  * (SetEditableMaterialsCB), the primary colour then white unless bDontSetColourWhenRemapping protects a garage restore.
  * GetRemapIndex answers the new index at once rather than once the dictionary has loaded. */
 setRemap(car:WorldCar,index:number,keepColours=false){
  const catalog=this.catalog;if(!catalog)return;
  const name=remapName(catalog.upgrades.remapsOf(car.assets.vehicle.model),index);
  car.paintjob=name?index:-1;
  if(!name){this.applyRemap(car,undefined);return;}
  void catalog.upgrades.remapTexture(name).then(texture=>{
   if(car.disposed||car.paintjob!==index||!texture)return;
   this.applyRemap(car,texture);
   const indices=car.assets.colourIndices;if(indices&&!keepColours)this.paintCar(car,remapColours(indices));
  }).catch(()=>{});
 }
 private applyRemap(car:WorldCar,texture:ModelTexture|undefined){
  const before=this.remapped.get(car);if(before?.texture===texture)return;
  const map=texture?this.remapPool.acquire(texture):undefined;
  this.remapMaterials(car,map);
  if(before)this.remapPool.release(before.texture);
  if(!texture){this.remapped.delete(car);return;}
  if(!before)car.whenDisposed(()=>{const worn=this.remapped.get(car);if(worn){this.remapPool.release(worn.texture);this.remapped.delete(car);}});
  this.remapped.set(car,{texture,map});
 }
 /** SetEditableMaterialsCB over the whole clump, the car's own atomics and its tuning parts: the remap texture on every
  * remappable material, or each one's own back. */
 private remapMaterials(car:WorldCar,map:unknown){
  for(const binding of car.car.materialBindings?.()??[]){
   if(!isRemapMaterial(binding.source.texture,binding.texture?.sourceDictionary))continue;
   const material=binding.material as {map:unknown};
   if(!this.remapOriginals.has(material))this.remapOriginals.set(material,material.map);
   material.map=map??this.remapOriginals.get(material)??null;
  }
 }
 /** The tuning parts drawn on each car, by upgrade model id: the frame they stand at (an upgrade position, or the
  * component they replace), and the calls that take them off once drawn (a part still being read is cancelled). */
 private readonly drawnParts=new WeakMap<WorldCar,Map<number,{frame:string;removes:(()=>void)[];cancelled?:boolean}>>();
 /** CVehicle::AddVehicleUpgrade's drawing (iOS 0x100480908): the upgrade, and the other half of a linked pair
  * (CLinkedUpgradeList::FindOtherUpgrade). A chassis part is drawn by CVehicle::AddUpgrade (0x100480f70) at the car's
  * upgrade position, which first takes off whatever part stood there (RemoveUpgradeCB, by position); a dummy part
  * (bUsesVehDummy) by 0x100480d44 in place of the component its CarMod names, whose own atomics (and an earlier
  * part's) it destroys, with a second, mirrored exhaust on a double-exhaust model. Nothing for a car without the
  * position or component, for the hydraulics or stereo, or (not yet) for wheels. */
 drawUpgradePart(car:WorldCar,id:number){
  const catalog=this.catalog;if(!catalog)return;
  for(const model of this.withLinkedUpgrade(id)){
   const place=catalog.upgrades.placeOf(model),replace=!!place?.dummy,wheels=replace&&place!.place===WHEEL_NODE;
   // A wheel set stands at the four wheel frames, which it takes as one position.
   const frame=wheels?'wheels':replace?REPLACED_COMPONENT_FRAMES[place!.place]:upgradePositionFrame(place);
   const frames=wheels?Object.values(car.car.wheelFrameNames()).filter(name=>name&&car.car.hasFrame(name)):frame?[frame]:[];
   if(!frame||!frames.length||!wheels&&!car.car.hasFrame(frame))continue;
   let drawn=this.drawnParts.get(car);if(!drawn){drawn=new Map();this.drawnParts.set(car,drawn);}
   for(const [fitted,part] of drawn)if(part.frame===frame){for(const remove of part.removes)remove();part.cancelled=true;drawn.delete(fitted);}
   const part:{frame:string;removes:(()=>void)[];cancelled?:boolean}={frame,removes:[]};drawn.set(model,part);
   // CVehicle::AddVehicleUpgrade: upgrade wheels are unit wheels, m_fWheelScale the front wheel size scaling them.
   if(wheels){car.wheelScale=car.assets.vehicle.frontWheelSize??1;this.applyWheelScales(car);}
   // DOUBLE_EXHAUST (the handling's model flag 0x2000): the exhaust once more on a frame of its own, at -2 times the
   // exhaust frame's x, which puts it on the other side.
   const copies:{replace:boolean;offsetX?:number;damagedFrame?:string}[]=[{replace,damagedFrame:replace?undefined:damagedPositionFrame(place)}];
   if(replace&&place!.place===EXHAUST_NODE&&car.modelFlags&MODEL_FLAG.doubleExhaust){const x=car.car.nativeFramePosition(frame)?.x;if(x!==undefined)copies.push({replace:false,offsetX:-2*x});}
   // The iOS plate pass keeps the fitted foreground and replaces `carpback` placeholders. A stock background
   // already carries the name `plateback1..3`, so it stays the same when a part is fitted or removed.
   const plate=car.assets.plate&&(frame==='bump_front_dummy'||frame==='bump_rear_dummy')&&car.assets.textures;
   const plateBack=plate?catalog.plateBackground(this.plateWeatherRegion?.()??nativeWeatherRegion(this.sim.player.position.x,-this.sim.player.position.z),this.customPlateDesign?.(car.modelId)):undefined;
   void catalog.upgrades.partAsset(model).then(asset=>{
    if(!asset||part.cancelled||car.disposed)return;
    const textures=plate?asset.textures.map(texture=>{
     switch(texture.name.toLowerCase()){
      case 'carplate':return plate.find(t=>t.name==='carplate')??texture;
      case 'carpback':return plateBack??texture;
      default:return texture;
     }
    }):asset.textures;
    if(wheels)for(const name of frames){const remove=car.car.attachPart(asset.model,textures,name,{replace:true,everyDetail:true});if(remove)part.removes.push(remove);}
    else for(const copy of copies){const remove=car.car.attachPart(asset.model,textures,frame,copy);if(remove)part.removes.push(remove);}
    // A paintjob worn reaches the part's remappable materials too.
    const worn=this.remapped.get(car);if(worn)this.remapMaterials(car,worn.map);
   }).catch(()=>{});
  }
 }
 /** CVehicle::RemoveVehicleUpgrade's drawing: the part, and the other half of its pair, taken off (a replaced
  * component's own atomics shown again). */
 removeUpgradePart(car:WorldCar,id:number){
  const drawn=this.drawnParts.get(car);if(!drawn)return;
  for(const model of this.withLinkedUpgrade(id)){
   const part=drawn.get(model);if(!part)continue;for(const remove of part.removes)remove();part.cancelled=true;drawn.delete(model);
   // RemoveVehicleUpgrade (0x100481218): the car's own wheels back at m_fWheelScale 1.
   if(part.frame==='wheels'){car.wheelScale=1;this.applyWheelScales(car);}
  }
 }
 /** The car's wheel frames to its m_fWheelScale (CAutomobile::PreRender, nativeWheelScale). */
 private applyWheelScales(car:WorldCar){car.car.setWheelScale?.(car.wheelScale);}
 /** The tuning parts drawn on a car, by upgrade model id. */
 drawnUpgradeParts(car:WorldCar){return [...(this.drawnParts.get(car)?.keys()??[])];}
 private withLinkedUpgrade(id:number){
  const otherId=this.catalog?.upgrades.linkedPart(id);
  return otherId!==undefined?[id,otherId]:[id];
 }
 /** Keep the script indices and displayed paint in sync. Missing or invalid
  * entries leave the old colour intact, including during a partial repaint. */
 paintCar(car:WorldCar|WorldBike|WorldBoat|WorldPlane,indices:readonly number[],first:0|2=0){
  const palette=this.catalog?.colors.palette,colors=car.assets.colors;if(!palette||!colors)return false;
  const rows:[...typeof colors]=[...colors];
  const before=car.assets.colourIndices,kept=before&&[...before] as [number,number,number,number];
  for(let i=0;i<indices.length&&first+i<4;i++){
   const rgb=carPaintRgb(palette,indices[i]);if(!rgb)continue;
   rows[first+i]=[...rgb];
   if(kept)kept[first+i]=indices[i];
  }
  if(kept)car.assets.colourIndices=kept;
  car.assets.colors=rows;car.car.setColors(rows);return true;
 }
 /** CWorld::UseDetonator's vehicle pass (0x5660B0) for the player: every car carrying a sticky bomb he had fitted
  * loses it and blows up half a second on, his doing. */
 useDetonator(){for(const car of this.cars)if(car.bombInstalledByPlayer&&detonateStickyBomb(car))car.bombDetonatedByPlayer=true;}
 /** CWorld::Remove of a vehicle the streamer or a generator may own, as the area clears take one. */
 removeVehicle(vehicle:FleetVehicle){
  if(vehicle instanceof WorldTrain){if(this.trains.has(vehicle))this.removeTrainCarriage(vehicle);return;}
  this.vehiclesOfInterest.remove(vehicle);
  if(vehicle instanceof WorldPlane){if(this.planes.has(vehicle))this.removePlane(vehicle);return;}
  if(this.remoteVehicle===vehicle)this.setRemoteVehicle(undefined);
  if(vehicle instanceof WorldCar){
   if(this.cars.delete(vehicle)){this.generated.delete(vehicle);this.driven.delete(vehicle);this.carParkCars.delete(vehicle);vehicle.dispose();}
   return;
  }
  const removed=vehicle instanceof WorldBike?this.bikes.delete(vehicle):this.boats.delete(vehicle);
  if(removed){this.generated.delete(vehicle);if(vehicle instanceof WorldBike)this.carParkCars.delete(vehicle);vehicle.dispose();}
 }
 /** Takes an aircraft out of the world. A generator's own aircraft frees its generator to make another (CCarGenerator
  * finds its vehicle handle gone from the pool). */
 removePlane(plane:WorldPlane){
  if(this.remoteVehicle===plane)this.setRemoteVehicle(undefined);
  // The player still in the getout is set down where it ends (his collider back on) before the aircraft goes.
  plane.cancelEntry();plane.dispose();this.planes.delete(plane);
  this.generated.delete(plane);
 }
 /** CCheat::VehicleCheat (0x43A0B0): the model loaded and set down its bounding radius + 2 ahead of the player (renderer
  * position, heading), turned to face across the player's path (m_fCurrentRotation + π/2), abandoned and unlocked.
  * CTheScripts::ClearSpaceForMissionEntity removes deletable vehicles and pedestrians
  * whose collision models intersect the new vehicle. */
 async spawnCheatVehicle(modelId:number,player:{x:number;y:number;z:number},heading:number){
  try{return await this.placeCheatVehicle(modelId,player,heading);}
  catch(error){this.failures.set(`cheat:${modelId}`,error instanceof Error?error.message:String(error));return undefined;}
 }
 private async placeCheatVehicle(modelId:number,player:{x:number;y:number;z:number},heading:number){
  // Android 0x3e1938–1ad8 counts occupied CVehicle slots before requesting
  // any model. Recheck after streaming in case another spawn finished first.
  const overLimit=()=>this.slots.count>50;
  if(overLimit())return;
  const catalog=await this.catalogReady,forward={x:Math.sin(heading),z:Math.cos(heading)},rotZ=heading+Math.PI*1.5;
  if(overLimit())return;
  if(PLAYABLE_PLANES[modelId]){
   const assets=await catalog.load(modelId),d=(assets.collision?.bounds.radius??0)+2;
   if(this.disposed)throw new Error('World fleet disposed.');
   if(overLimit())return;
   const plane=this.installPlane(catalog,assets,player.x+forward.x*d,player.z+forward.z*d,rotZ);
   if(plane)this.clearSpaceFor(plane);
   return plane;
  }
  if(PLAYABLE_BIKES[modelId]){
   const assets=await loadFixedWorldBike(catalog,{modelId,primaryColor:-1,secondaryColor:-1});
   if(this.disposed)throw new Error('World fleet disposed.');
   if(overLimit())return;
   const model=assets.collision,bottom=bikeRestBottom(assets.model,assets.wheelFrames,model.bounds.min[2],assets.vehicle.frontWheelSize,assets.vehicle.rearWheelSize);
   const ground=this.cheatRoadPosition(player,heading,model,bottom,(x,z)=>this.groundNear(x,z,player.y));
   if(!ground)throw new Error('No bike terrain near the spawn.');
   return this.placeBikeOnGround(assets,ground,rotZ,bottom);
  }
  const assets=await loadFixedWorldCar(catalog,{modelId,primaryColor:-1,secondaryColor:-1,raining:this.raining?.()??false,playerColours:this.playerColours()});
  if(this.disposed)throw new Error('World fleet disposed.');
  if(overLimit())return;
  const model=assets.collision,bottom=model.bounds.min[2];
  const ground=this.cheatRoadPosition(player,heading,model,bottom,(x,z)=>this.spawnSurface(x,player.y+4,z,10)??this.groundNear(x,z,player.y));
  if(!ground)return undefined;
  const at={...ground,y:ground.y-bottom+.1};
  // CCheat::VehicleCheat sets no clump alpha either.
  this.installCustomPlate(assets);
  const car=new WorldCar(this.sim,this.scene,assets,at,this.road,rotZ);car.otherCar=handle=>this.carByBody(handle);car.otherVehicle=handle=>this.vehicleByBody(handle);
  // CCheat::VehicleCheat leaves it STATUS_ABANDONED, as CCarGenerator does its parked cars.
  car.driverless=true;car.playerVehicle=()=>this.occupied;car.playerBikeBody=()=>this.occupiedBike?.body.handle;car.waterLevel=this.waterLevel;
  this.clearNewVehicleSpace(car);this.trackCar(car);return car;
 }
 /** Try the authored placement first, then nearby positions where the vehicle fits on the ground. */
 private cheatRoadPosition(player:{x:number;z:number},heading:number,model:ColModel,bottom:number,groundAt:(x:number,z:number)=>number|undefined){
  const fits=vehicleFitsStaticSpawn(this.sim.world,model,heading+Math.PI*1.5);
  for(const spacing of [2,4,6]){
   const distance=model.bounds.radius+spacing;
   for(const turn of CHEAT_ROAD_TURNS){
    const angle=heading+turn,x=player.x+Math.sin(angle)*distance,z=player.z+Math.cos(angle)*distance,y=groundAt(x,z);
    if(y!==undefined&&fits({x,y:y-bottom+.1,z}))return {x,y,z};
   }
  }
 }
 /** Removes a street ped by its collider handle (CPopulation::RemovePed for ClearSpaceForMissionEntity). */
 clearPed?:(colliderHandle:number)=>boolean;
 canClearPed?:(colliderHandle:number)=>boolean;
 /** Roadblock clearance only reserves space for at most two existing entities.
  * Query the placement's actual rotated bounds rather than the generic traffic footprint. */
 clearRoadblockSpace(position:RAPIER.Vector,heading:number,bounds:ColModel['bounds'],options:RoadblockClearance,roll=0){
  const {min,max}=bounds,rotation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),heading);
  if(roll)rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),roll));
  const center=new Vector3((min[0]+max[0])/2,(min[2]+max[2])/2,-(min[1]+max[1])/2).applyQuaternion(rotation).add(position);
  const shape=new RAPIER.Cuboid((max[0]-min[0])/2,Math.max(.01,(max[2]-min[2])/2-.03),(max[1]-min[1])/2);
  const inverse=rotation.clone().invert();
  const cornerA=new Vector3(min[0],min[2],-min[1]).applyQuaternion(inverse).add(position);
  const cornerB=new Vector3(max[0],max[2],-max[1]).applyQuaternion(inverse).add(position);
  const inside=(p:RAPIER.Vector,r:number)=>p.x+r>=cornerA.x&&p.x-r<=cornerB.x&&p.y+r>=cornerA.y&&p.y-r<=cornerB.y&&p.z+r>=cornerB.z&&p.z-r<=cornerA.z;
  const vehicles=new Set<number>();
  const overlaps=new Map<string,{category:number;x:number;y:number;order:number;remove:(()=>void)|false|null}>();
  const scan=repeatSectorSearch({minX:cornerA.x,minY:-cornerA.z,maxX:cornerB.x,maxY:-cornerB.z});
  const add=(key:string,category:number,p:RAPIER.Vector,r:number,remove:(()=>void)|false|null,sectorBounds?:ObjectSectorBounds)=>{
   const native={x:p.x,y:-p.z,z:p.y};
   const sector=scan(native,sectorBounds??{minX:native.x-r,minY:native.y-r,maxX:native.x+r,maxY:native.y+r});
   if(sector)overlaps.set(key,{...sector,category,order:overlaps.size,remove});
  };
  const boundCentre=new Vector3();
  // FindObjectsIntersectingCube tests the COL radius about the entity origin, not its physical collision shapes.
  for(const {vehicle} of this.nativeVehicles()){
   const body=vehicle.car.body;
   if(!body.isValid())continue;
   const id=body.handle;vehicles.add(id);
   const p=body.translation(),{radius,center:local}=vehicleCollision(vehicle).bounds;
   if(!inside(p,radius))continue;
   const [cx,cy,cz]=local;
   boundCentre.set(cx,cz,-cy).applyQuaternion(new Quaternion().copy(body.rotation())).add(p);
   const protectedVehicle=vehicle.missionCar||vehicle.occupied||'playersVehicle' in vehicle&&vehicle.playersVehicle
    ||vehicle instanceof WorldPlane&&vehicle.entryBusy||this.vehicleClearanceProtected?.(vehicle);
   add(`body:${id}`,0,boundCentre,radius,protectedVehicle?false:options.keepVehicle(vehicle)?null:()=>this.removeVehicle(vehicle));
   if(overlaps.size>2)return false;
  }
  for(const {handle,position} of this.roadblockPeds?.()??[]){
   if(!inside(position,PED_BOUND_RADIUS))continue;
   add(`ped:${handle}`,1,position,PED_BOUND_RADIUS,handle!==this.sim.playerCollider.handle&&this.canClearPed?.(handle)?()=>this.clearPed?.(handle):false);
   if(overlaps.size>2)return false;
  }
  const props=new Set<number>();
  for(const {key,bodyHandle,position,radius,sectorBounds} of this.roadblockObjects?.()??[]){
   if(bodyHandle!==undefined)props.add(bodyHandle);
   if(!inside(position,radius))continue;
   add(key,2,position,radius,false,sectorBounds);
   if(overlaps.size>2)return false;
  }
  for(const {bodyHandle,position,radius,remove,sectorBounds} of options.temporaryObjects?.()??[]){
   props.add(bodyHandle);
   if(!inside(position,radius))continue;
   add(`body:${bodyHandle}`,2,position,radius,remove,sectorBounds);
   if(overlaps.size>2)return false;
  }
  this.sim.world.intersectionsWithShape(center,rotation,shape,collider=>{
   // FindObjectsIntersectingCube scans vehicles, peds and objects, not buildings or dummies.
   if(collider.solverGroups()===PED_SOLVER_GROUPS||this.isRoadblockMapGeometry?.(collider))return true;
   const body=collider.parent(),id=body?.handle??collider.handle;
   const key=`${body?'body':'collider'}:${id}`;
   if(overlaps.has(key)||body&&(vehicles.has(id)||props.has(id)))return true;
   add(key,2,collider.translation(),0,false);
   return overlaps.size<=2;
  },RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  if(overlaps.size>2)return false;
  // Each repeat-sector list is visited newest-first; provider order stands in for native insertion.
  for(const {remove} of [...overlaps.values()].sort((a,b)=>a.y-b.y||a.x-b.x||a.category-b.category||b.order-a.order)){
   if(remove===false)return false;
   remove?.();
  }
  return true;
 }
 /** Dev: the last clearSpaceFor result. */
 lastClear?:{cars:number;peds:number;center:RAPIER.Vector;half:RAPIER.Vector};
 /** Seated mission peds and unfinished enter/leave tasks are tracked by the host. */
 vehicleClearanceProtected?:(vehicle:FleetVehicle,clear?:'area'|'box'|'query')=>boolean;
 /** The random-car commands test CVehicle::CanBeDeleted before handing
  * a vehicle to another script. NO_SAVE changes ownership handling only.
  * A released car can still have mission occupants or a seat in transition. */
 scriptCarCandidate(v:WorldCar|WorldBike,model:number,includeLaw:boolean){
  if(v.disposed||v.missionCar||v.playersVehicle||model>=0&&v.modelId!==model)return false;
  if(!includeLaw&&(v instanceof WorldCar?v.lawEnforcer:v.modelId===523&&v.ambientRider))return false;
  return !this.vehicleClearanceProtected?.(v,'query');
 }
 /** CTheScripts::ClearSpaceForMissionEntity (iOS 0x1001dfb5c) gathers candidates around the requested point,
  * then tests the entities' current collision models with suspension lines disabled. */
 clearSpaceFor(entity:FleetVehicle|RAPIER.RigidBody,point?:RAPIER.Vector){
  const owner='car' in entity?entity:undefined,source='car' in entity?entity.car.body:entity;
  const radius=(owner&&vehicleCollision(owner)?.bounds.radius)??PED_BOUND_RADIUS;
  return this.clearMissionSpace(point??source.translation(),radius,{body:source,owner},!point);
 }
 /** 01BC/0815 test the moved prop at its new script pose, even when the body is still at the previous one. */
 clearSpaceForObject(source:ObjectClearance){
  return this.clearMissionSpace(source.position,source.geometry.boundRadius,source,false);
 }
 private clearMissionSpace(center:RAPIER.Vector,radius:number,
  mover:ObjectClearance|{body:RAPIER.RigidBody;owner?:FleetVehicle},clearGenerators:boolean){
  const half={x:radius,y:radius,z:radius},vehicles=new Map<number,FleetVehicle>();
  for(const {vehicle} of this.nativeVehicles())vehicles.set(vehicle.car.body.handle,vehicle);
  const candidates=new Map<number,{body:RAPIER.RigidBody;vehicle?:FleetVehicle;ped?:RAPIER.Collider}>();
  const offset=new Vector3();
  this.sim.world.collidersWithAabbIntersectingAabb(center,half,collider=>{
   const body=collider.parent();
   if(!body||candidates.has(body.handle)||collider.isSensor())return true;
   const vehicle=vehicles.get(body.handle);
   const ped=collider.solverGroups()===PED_SOLVER_GROUPS?collider:undefined;
   if(!vehicle&&!ped)return true;
   const bounds=vehicle&&vehicleCollision(vehicle)?.bounds;
   const [x,y,z]=bounds?.center??[0,0,0];
   offset.set(x,z,-y).applyQuaternion(body.rotation()).add(body.translation());
   if(offset.distanceToSquared(center)>=(radius+(bounds?.radius??PED_BOUND_RADIUS))**2)return true;
   candidates.set(body.handle,{body,vehicle,ped});
   return candidates.size<MISSION_CLEAR_LIMIT;
  });
  const parts:{shape:RAPIER.Shape;position:Vector3;rotation:Quaternion;spherical:boolean}[]=[];
  if(candidates.size&&'geometry' in mover){
   const {geometry,rotation,position}=mover;
   for(const s of geometry.shapes)parts.push({shape:s.shape,spherical:s.sphere,rotation,
    position:new Vector3().copy(s.center).applyQuaternion(rotation).add(position)});
  }else if(candidates.size&&'body' in mover){
   const {body:source,owner}=mover,origin=source.translation(),rotation=new Quaternion().copy(source.rotation());
   for(let i=0;i<source.numColliders();i++){
    const collider=source.collider(i);
    if(collider.isSensor()||owner instanceof WorldBike&&owner.isTyreCollider(collider.handle))continue;
    const localPosition=collider.translationWrtParent(),localRotation=collider.rotationWrtParent();
    if(!localPosition||!localRotation)continue;
    const position=new Vector3().copy(localPosition).applyQuaternion(rotation).add(origin);
    parts.push({shape:collider.shape,position,rotation:new Quaternion().copy(localRotation).premultiply(rotation),
     spherical:collider.shapeType()===RAPIER.ShapeType.Ball||!owner});
   }
  }
  let cars=0,peds=0;
  for(const {body,vehicle,ped} of candidates.values()){
   if(('body' in mover&&body.handle===mover.body.handle)||ped?.handle===this.sim.playerCollider.handle)continue;
   if(vehicle&&(vehicle.missionCar||vehicle.occupied||'playersVehicle' in vehicle&&vehicle.playersVehicle
    ||vehicle instanceof WorldPlane&&vehicle.entryBusy||this.vehicleClearanceProtected?.(vehicle)))continue;
   for(let i=0;i<body.numColliders();i++){
    const collider=body.collider(i);
    if(collider.isSensor()||vehicle instanceof WorldBike&&vehicle.isTyreCollider(collider.handle))continue;
    // The native model test pairs either model's spheres with the other model's spheres, boxes and triangles.
    const spherical=collider.shapeType()===RAPIER.ShapeType.Ball||!!ped;
    if(!parts.some(part=>(part.spherical||spherical)&&collider.intersectsShape(part.shape,part.position,part.rotation)))continue;
    if(vehicle){this.removeVehicle(vehicle);cars++;}
    else if(ped&&this.clearPed?.(ped.handle))peds++;
    break;
   }
  }
  // A generator car still loading onto the spot would have been there, and removed, in the original.
  if(clearGenerators)this.clearPendingGenerators(at=>Math.hypot(at.x-center.x,at.z-center.z)<radius+2);
  this.lastClear={cars,peds,center,half};
  return this.lastClear;
 }
 /** CGarages::IsPointWithinHideOutGarage for a car's spot, in browser coordinates. */
 insideHideOutGarage?:(at:{x:number;y:number;z:number})=>boolean;
 /** Keep pending placements in the same coordinate system as live vehicles.
  * The active generator list can change before a model finishes loading. */
 private clearPendingGenerators(contains:(at:{x:number;y:number;z:number})=>boolean){
  for(const pending of this.pendingGenerators.values()){
   const [x,y,z]=pending.record.position;
   if(contains({x,y:z,z:-y}))pending.cleared=true;
  }
 }
 /** CWorld::ClearExcitingStuffFromArea preserves cars in safehouse garages. */
 clearCarsInArea(point:{x:number;z:number},radius:number){
  // The garage test is by position, including motorcycles and pending generator placements.
  return this.clearVehiclesMatching('area',at=>Math.hypot(at.x-point.x,at.z-point.z)<radius&&!this.insideHideOutGarage?.(at));
 }
 /** CWorld::ClearCarsFromArea (CLEAR_AREA_OF_CARS), in renderer coordinates. */
 clearCarsInBox(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number}){
  const lo={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),z:Math.min(a.z,b.z)},hi={x:Math.max(a.x,b.x),y:Math.max(a.y,b.y),z:Math.max(a.z,b.z)};
  return this.clearVehiclesMatching('box',at=>at.x>=lo.x&&at.x<=hi.x&&at.y>=lo.y&&at.y<=hi.y&&at.z>=lo.z&&at.z<=hi.z);
 }
 private clearVehiclesMatching(clear:'area'|'box',contains:(at:{x:number;y:number;z:number})=>boolean){
  this.clearPendingGenerators(contains);
  let removed=0;
  for(const pool of [this.cars,this.bikes,this.boats,this.planes]){
   for(const vehicle of pool){
    if(vehicle.occupied||vehicle.missionCar||vehicle.disposed)continue;
    if(vehicle instanceof WorldPlane&&vehicle.entryBusy)continue;
    const at=vehicle.car.body.translation();
    if(!contains(at))continue;
    if(vehicle instanceof WorldCar&&vehicle.locked)continue;
    if('playersVehicle' in vehicle&&vehicle.playersVehicle||this.vehicleClearanceProtected?.(vehicle,clear))continue;
    // Both native area clears skip a boat in contact with the player, even away from the helm.
    if(vehicle instanceof WorldBoat&&vehicle.playerAboardOrTouching())continue;
    if(vehicle instanceof WorldCar||vehicle instanceof WorldBike)this.impoundIfInteresting(vehicle);
    this.removeVehicle(vehicle);
    removed++;
   }
  }
  return removed;
 }
 /** A generator whose own model is the hot-dog van made one (CCarGenerator::DoInternalProcessing adds its vendor). */
 onHotdogVan?:(car:WorldCar)=>void;
 startFarmTraffic?:(car:WorldCar)=>boolean;
 removeTrafficCar(car:WorldCar){if(car.trafficOrigin&&this.cars.delete(car))car.dispose();}
 setGenerators(records:readonly WorldCarGenerator[]){
  // A restored script can remove or replace slots while their assets load.
  // Keep IPL timers and rebind the live script records by identity.
  const previous=this.records;
  this.records=records;
  for(const old of previous)if(old.timing)this.generatorState.delete(old.id);
  for(const record of records)if(record.timing)this.generatorState.set(record.id,record.timing);
  const replaced=new Set<string>();
  for(const old of previous){
   if(!old.timing||old.timing===this.generatorState.get(old.id))continue;
   replaced.add(old.id);
   this.randomModels.delete(old.id);
   this.failures.delete(old.id);
  }
  if(!replaced.size)return;
  for(const [vehicle,id] of this.generated){
   if(!replaced.has(id))continue;
   this.generated.delete(vehicle);
   const riding=vehicle instanceof WorldBoat?vehicle.occupied:vehicle.playersVehicle;
   if(!riding&&!vehicle.missionCar&&vehicle!==this.remoteVehicle)this.removeVehicle(vehicle);
  }
 }
  get entryPlane(){for(const plane of this.planes)if(plane.entryBusy)return plane;return undefined;}
  get occupiedPlane(){return this.planePool.occupied;}
  /** The nearest plane; `forEntry` passes over one a script took out of the player's consideration. */
  nearestPlane(forEntry=false){
    const occupied=this.occupiedPlane;
    if(occupied)return occupied;
    let best:WorldPlane|undefined;
    let bestDist=Infinity;
    for(const plane of this.planes){if(forEntry&&plane.consideredByPlayer===false)continue;const d=plane.distance();if(d<bestDist){bestDist=d;best=plane;}}
    return best;
  }
  async spawnPlane(modelId:number,x:number,z:number,heading:number,plateText?:string,airborneY?:number){
   const catalog=await this.catalogReady,assets=await catalog.load(modelId);if(this.disposed)throw new Error('World fleet disposed.');
   return this.installPlane(catalog,assets,x,z,heading,plateText,undefined,airborneY);
  }
 private installPlane(catalog:Awaited<typeof this.catalogReady>,assets:Awaited<ReturnType<typeof catalog.load>>,x:number,z:number,heading:number,plateText?:string,generatorBase?:number,airborneY?:number){
  if(!this.slots.hasSpace())throw new Error('Vehicle pool full.');
  if(!assets.collision)throw new Error('Missing plane collision.');
  let y:number;
  if(airborneY!==undefined){
   // CHeli::GenerateHeli can create a response outside streamed terrain. FindGroundZForCoord still returns 20 there.
   y=Math.max(airborneY,findGroundZForCoord(this.sim.world,x,z)+20);
  }else if(generatorBase===undefined){
   // Direct spawns have no authored height and can occur while paused.
   const groundDistance=fixedGroundDistance(this.sim.world,x,z);
   if(groundDistance===undefined)throw new Error('No runway terrain beneath the plane.');
   y=1000-groundDistance-assets.collision.bounds.min[2]+1;
  }else{
   y=generatorBase+aircraftBaseOffset(assets.model.frames,assets.collision.bounds.min[2],assets.handling.values.suspensionLowerLimit,assets.vehicle.frontWheelSize,assets.vehicle.type==='plane');
  }
  this.installCustomPlate(assets,undefined,plateText);
  const plane=this.makePlane(catalog,assets,{x,y,z},heading);
  if(airborneY!==undefined){plane.grounded=false;plane.startsInAir();}
  this.planes.add(plane);return plane;
 }
 // The catalog model can be shared. Keep all four colours on the spawned
 // vehicle so CHANGE_CAR_COLOUR and GET_CAR_COLOURS see the same paint.
 private makeBoat(catalog:Awaited<typeof this.catalogReady>,assets:Awaited<ReturnType<typeof catalog.load>>,position:RAPIER.Vector,heading:number){
  const {indices,colors}=rotatedPaint(catalog,assets.vehicle.model);
  return new WorldBoat(this.sim,this.scene,{...assets,colourIndices:indices,colors},position,heading,colors);
 }
 private makePlane(catalog:Awaited<typeof this.catalogReady>,assets:Awaited<ReturnType<typeof catalog.load>>,position:RAPIER.Vector,heading:number,saved?:readonly number[]){
  const paint=rotatedPaint(catalog,assets.vehicle.model),colourIndices=[...paint.indices],colors:[...typeof paint.colors]=[...paint.colors];
  for(let i=0;saved&&i<4;i++){
   const rgb=carPaintRgb(catalog.colors.palette,saved[i]);
   if(rgb){colourIndices[i]=saved[i];colors[i]=[...rgb];}
  }
  const plane=new WorldPlane(this.sim,this.scene,{...assets,colourIndices,colors},position,heading,colors);
  plane.waterLevel=this.waterLevel;
  return plane;
 }
  get occupied(){return this.carPool.occupied;}
  /** The car a snapshot id names ('starter', a generator id or `traffic:<handle>`). */
  carById(id:string){for(const car of this.cars)if(`handle:${car.car.body.handle}`===id||(this.generated.get(car)??(car.trafficOrigin?`traffic:${car.car.body.handle}`:'starter'))===id)return car;return undefined;}
  nearest(){
    const occupied=this.occupied;
    if(occupied)return occupied;
    let best:WorldCar|undefined;
    let bestDist=Infinity;
    for(const car of this.cars){const d=car.distance();if(d<bestDist){bestDist=d;best=car;}}
    return best;
  }
  get occupiedBoat(){return this.boatPool.occupied;}
  /** The nearest boat; `forEntry` passes over one a script took out of the player's consideration. */
  nearestBoat(forEntry=false){
    const occupied=this.occupiedBoat;
    if(occupied)return occupied;
    let best:WorldBoat|undefined;
    let bestDist=Infinity;
    for(const boat of this.boats){if(forEntry&&boat.consideredByPlayer===false)continue;const d=boat.distance();if(d<bestDist){bestDist=d;best=boat;}}
    return best;
  }
  get occupiedBike(){return this.bikePool.occupied;}
  /** The nearest bike; `forEntry` passes over one a script took out of the player's consideration, and `skip` over
   * any other the caller cannot board (a script ped's saddle), so a free bike parked beside a ridden one is found. */
  nearestBike(forEntry=false,skip?:(bike:WorldBike)=>boolean){
    const occupied=this.occupiedBike;
    if(occupied)return occupied;
    let best:WorldBike|undefined;
    let bestDist=Infinity;
    for(const bike of this.bikes){if(forEntry&&bike.consideredByPlayer===false||skip?.(bike))continue;const d=bike.distance();if(d<bestDist){bestDist=d;best=bike;}}
    return best;
  }
 /** CCarGenerator::DoInternalProcessing for a bike or boat record. A boat sits at the generator's own height (or the
  * ground under it when that is below the map), a bike on the ground ProcessVerticalLine finds a unit above the record
  * (from 1000 when the record is below the map); either turns to the record's angle in 256ths of a circle, and a spot
  * CheckForBlockage finds taken waits four more milliseconds, far from the player. */
 private async generateBikeOrBoat(record:WorldCarGenerator,groundAt:(record:WorldCarGenerator)=>RAPIER.RayColliderHit|null,now:number){
  const catalog=this.catalog!;
  const boat=!!PLAYABLE_BOATS[record.modelId],assets=boat?await catalog.load(record.modelId):await loadFixedWorldBike(catalog,record);
  if(!this.canPublishGenerator(record,now))return;
  const [x,nativeY,nativeZ]=record.position,z=-nativeY;
  if(!inGeneratorRange(this.sim.worldFocus,x,nativeZ,z,this.generationMultiplier(),this.visibleBoat(record)))return;
  const bounds=assets.collision?.bounds;if(!bounds)throw new Error('Generated vehicle has no collision bounds.');
  if(this.blocked(record.position,bounds)){this.deferGenerator(record.id,4);return;}
  const angle=parkedHeading(record);
  let base:number;
  if(boat&&nativeZ>-100)base=nativeZ;
  else{const hit=groundAt(record);if(!hit)return;base=(nativeZ>-100?nativeZ+1:1000)-hit.timeOfImpact;}
  // A bike stands on its tyres (CBike::PlaceOnRoadProperly), a boat on its collision bottom.
  const b=boat?undefined:assets as Awaited<ReturnType<typeof loadFixedWorldBike>>;
  const at={x,y:base-(b?bikeRestBottom(b.model,b.wheelFrames,bounds.min[2],b.vehicle.frontWheelSize,b.vehicle.rearWheelSize):bounds.min[2]),z};
  this.installCustomPlate(assets,undefined,record.plateText?.());
  const vehicle=boat?this.makeBoat(catalog,assets as ConstructorParameters<typeof WorldBoat>[2],at,angle):new WorldBike(this.sim,this.scene,assets as Awaited<ReturnType<typeof loadFixedWorldBike>>,at,angle,this.road);
  vehicle.waterLevel=this.waterLevel;if(vehicle instanceof WorldBoat)this.boats.add(vehicle);else this.bikes.add(vehicle);
  this.registerGenerated(vehicle,record,now);
 }
 /** Place a bike at a supplied point, on the surface near its reference height. */
 async spawnBike(modelId:number,x:number,z:number,heading:number,height?:number){
  const catalog=await this.catalogReady,assets=await loadFixedWorldBike(catalog,{modelId,primaryColor:-1,secondaryColor:-1});if(this.disposed)throw new Error('World fleet disposed.');
  const ground=this.groundNear(x,z,height);
  if(ground===undefined)throw new Error('No bike terrain beneath the spawn.');
  return this.placeBikeOnGround(assets,{x,y:ground,z},heading);
 }
 private placeBikeOnGround(assets:Awaited<ReturnType<typeof loadFixedWorldBike>>,ground:{x:number;y:number;z:number},heading:number,
  bottom=bikeRestBottom(assets.model,assets.wheelFrames,assets.collision.bounds.min[2],assets.vehicle.frontWheelSize,assets.vehicle.rearWheelSize)){
  const at={...ground,y:ground.y-bottom+.1};
  this.installCustomPlate(assets);
  if(!this.slots.hasSpace())throw new Error('Vehicle pool full.');
  const bike=new WorldBike(this.sim,this.scene,assets,at,heading,this.road);bike.waterLevel=this.waterLevel;this.clearNewVehicleSpace(bike);this.bikes.add(bike);return bike;
 }
 private spawnSurface(x:number,y:number,z:number,length:number,direction=-1){
  const hit=this.sim.world.castRay(new RAPIER.Ray({x,y,z},{x:0,y:direction,z:0}),length,true,
   RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  // A solid ray starting inside a collider hits at zero, which does not identify a surface.
  return hit&&hit.timeOfImpact>0?y+direction*hit.timeOfImpact:undefined;
 }
 /** With a reference height, look for support within five units and confirm an upper hit from above. */
 private groundNear(x:number,z:number,height?:number){
  if(height===undefined)return this.spawnSurface(x,1000,z,2000);
  const below=this.spawnSurface(x,height+.05,z,5.05);
  const above=this.spawnSurface(x,height,z,Math.abs((below??height-5)-height),1);
  return above===undefined?below:this.spawnSurface(x,above+.05,z,.1)??below;
 }
 trafficBoatModels(){
  const suppressed=this.suppressedModels();
  return this.catalog?.carGroups[29]?.models.filter(id=>PLAYABLE_BOATS[id]&&!suppressed.has(id))??[];
 }
 /** Recheck placement after the model and textures arrive. */
 async spawnTrafficBoat(modelId:number,position:RAPIER.Vector,heading:number,canPublish:()=>boolean){
  const catalog=await this.catalogReady,assets=await catalog.load(modelId);
  if(this.disposed||assets.vehicle.type!=='boat'||!this.slots.hasSpace()||!canPublish())return;
  const boat=this.makeBoat(catalog,assets,position,heading);
  boat.waterLevel=this.waterLevel;this.boats.add(boat);
  return boat;
 }
 /** Recheck the water path and the pursuit budget after streaming the hull. */
 async spawnPatrolBoat(position:RAPIER.Vector,heading:number,canPublish:()=>boolean){
  const boat=await this.spawnTrafficBoat(430,position,heading,canPublish);
  if(boat)boat.lawEnforcer=true;
  return boat;
 }
 async spawnBoat(modelId:number,x:number,z:number,heading:number){
  const catalog=await this.catalogReady,assets=await catalog.load(modelId);if(this.disposed)throw new Error('World fleet disposed.');
  if(!this.slots.hasSpace())throw new Error('Vehicle pool full.');
  if(assets.vehicle.type!=='boat')throw new Error('Not a boat definition.');
  this.installCustomPlate(assets);
  const boat=this.makeBoat(catalog,assets,{x,y:1,z},heading);boat.waterLevel=this.waterLevel;this.boats.add(boat);return boat;
 }
  snapshot(){return {lastClear:this.lastClear??null,gangCars:this.gangCars?.loaded??[],planes:[...this.planes].map(p=>p.snapshot()),boats:[...this.boats].map(b=>b.snapshot()),bikes:[...this.bikes].map(b=>b.snapshot()),zone:this.currentZone??null,records:this.records.length,pending:this.busy,failures:[...this.failures].map(([id,message])=>({id,message})),closeCounter:this.closeCounter,parkedLimit:parkedCarLimit(Math.floor(this.sim.timeMinutes/60)%24),cars:[...this.cars].map(car=>({handle:car.car.body.handle,plate:car.assets.plate??null,alarm:+car.alarm.toFixed(2),alarmArmed:car.alarmArmed,id:this.generated.get(car)??(car.trafficOrigin?`traffic:${car.car.body.handle}`:'starter'),modelId:car.modelId,name:car.name,health:car.health,wrecked:car.wrecked,locked:car.locked,onFire:car.onFire,damage:{panels:[...car.damageState.panels],doors:[...car.damageState.doors]},autopilot:!!car.autopilot,occupied:car.occupied,position:{...car.car.body.translation()},heading:+(q=>Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.z*q.z)))(car.car.body.rotation()).toFixed(3)}))};}
 /** CGame::CanSeeOutSideFromCurrArea: nothing generates inside an interior. */
 outside:()=>boolean=()=>true;
 /** Standalone scenes without a camera use unscaled generator ranges. */
 generationMultiplier():number{return 1;}
 cameraFrontZ?:()=>number;
 vehicleOnScreen?:(vehicle:WorldCar|WorldPlane|WorldBike|WorldBoat)=>boolean;
 /** TheCamera.IsSphereVisible for a boat generator's origin (browser coordinates), for the 240-unit visible range. */
 sphereVisible?:(x:number,y:number,z:number)=>boolean;
 occlusion?:Pick<NativeOcclusion,'positionOccluded'>;
 // CheckIfWithinRangeOfAnyPlayers grants boats the extended range only if
 // the camera sees the origin and no IPL occluder hides it (Android 0x6c4104).
 private visibleBoat(record:WorldCarGenerator){
  const [x,y,z]=record.position;
  return !!PLAYABLE_BOATS[record.modelId]&&!!this.sphereVisible?.(x,z,-y)&&!this.occlusion?.positionOccluded(record.position,0);
 }
 update(now:number,skipGenerators=!!this.occupiedTrain){
  if(this.disposed||now<this.nextCheck)return;
  // Game timestamps are whole milliseconds. Four 30 Hz frames span
  // 133 or 134 ms. Requiring 133.33 ms sometimes skipped the fourth.
  this.nextCheck=now+Math.floor(GENERATOR_PROCESS_MS);
  const focus=this.sim.worldFocus,distanceToFocus=(vehicle:{car:{body:Pick<RAPIER.RigidBody,'translation'>}})=>{const p=vehicle.car.body.translation();return Math.hypot(p.x-focus.x,p.y-focus.y,p.z-focus.z);};
  // A car park's car the player has not taken goes far off as a generator's does (one he has taken is his to keep a while).
  for(const car of this.carParkCars){
   if(car.disposed||car.occupied||car instanceof WorldCar&&this.driven.has(car)){this.carParkCars.delete(car);continue;}
   const at=car.car.body.translation();
   if(distanceToFocus(car)>140&&!this.keepConvoyVehicle?.(car)&&this.canChangePopulation(at,6)){this.carParkCars.delete(car);this.removeVehicle(car);}
  }
  const generation=this.generationMultiplier(),frontZ=this.cameraFrontZ?.()??0;
  for(const [car,id] of this.generated){
   // CCarGenerator::Process: the player took the car, so the generator waits a minute and until he is far away.
   if(car.occupied||car.disposed){
    this.generated.delete(car);
    if(car.occupied){
     if(car instanceof WorldCar)car.farmTraffic=false;
     this.deferGenerator(id,GENERATOR_TAKEN_WAIT_MS);this.randomModels.delete(id);
    }
    continue;
   }
   if(car.missionCar||car===this.remoteVehicle||'playersVehicle' in car&&car.playersVehicle)continue;
   if(car instanceof WorldPlane&&(car.entryBusy||car.ambientFlight||car.policeHeli))continue;
   if((car instanceof WorldBike||car instanceof WorldCar)&&this.keepConvoyVehicle?.(car))continue;
   // DoInternalProcessing (0x6c3500–35dc) gives boats and the water-based
   // aircraft 255 units of extended removal range. A farm generator's
   // roaming vehicle keeps that range until the player takes it.
   const extended=car instanceof WorldBoat||car.modelId===417||car.modelId===447||car.modelId===460||
    car instanceof WorldCar&&car.farmTraffic?255:0;
   const at=car.car.body.translation();
   if(!beyondVehicleRange(at.x-focus.x,at.z-focus.z,extended,frontZ,generation))continue;
   if(this.isVehicleOfInterest(car)||this.insideHideOutGarage?.(at)||!this.canChangePopulation(at,6)||this.vehicleOnScreen?.(car))continue;
   if(car instanceof WorldBoat&&car.playerAboardOrTouching())continue;
   this.removeVehicle(car);
  }
  for(const car of this.cars)if(car.occupied&&!car.missionCar&&!car.trafficOrigin&&!this.generated.has(car))this.driven.set(car,now);
  for(const [car,last] of this.driven){
   if(car.disposed||!this.cars.has(car)||car.missionCar){this.driven.delete(car);continue;}
   if(!car.occupied&&now-last>VEHICLE_OF_INTEREST_MS&&distanceToFocus(car)>140&&!this.keepConvoyVehicle?.(car)&&this.canChangePopulation(car.car.body.translation(),6)){this.cars.delete(car);this.driven.delete(car);car.dispose();}
  }
  // CWorld::RemoveFallenCars (World.cpp:1341): a car through the map (MAP_Z_LOW_LIMIT) that a script made (and is not
  // burnt out) or that the player is in goes three units over the nearest pedestrian node (to 0 where there is none)
  // with its speed gone; a random or parked one is removed.
  for(const car of [...this.cars]){
   if(car.disposed)continue;
   const body=car.car.body,t=body.translation();if(t.y>MAP_Z_LOW_LIMIT)continue;
   if(car.missionCar&&!car.wrecked||car.occupied){
    const node=this.sim.nearestPedNode?.({x:t.x,y:t.y,z:t.z}),to=node?{x:node.x,y:node.y+3,z:node.z}:{x:t.x,y:0,z:t.z};
    body.setTranslation(to,true);body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);
   }else if(!car.missionCar){this.cars.delete(car);this.generated.delete(car);this.driven.delete(car);car.dispose();}
  }
  // A script's vehicles stay, however far off, until the script deletes them or lets them go (INTRO1 parks a homie's
  // BMX out of the way and uses it again; it used to be culled from under the script).
  // Parked vehicles already used the camera range and visibility checks
  // above. Keep the old cleanup for unrelated abandoned vehicles only.
  const abandoned=(v:WorldPlane|WorldBoat|WorldBike)=>!v.missionCar&&!v.occupied&&!this.generated.has(v)&&
   v!==this.remoteVehicle&&(!('playersVehicle' in v)||!v.playersVehicle)&&distanceToFocus(v)>350&&!this.vehiclesOfInterest?.has(v);
  for(const plane of [...this.planes])if(!plane.ambientFlight&&!plane.policeHeli&&!plane.entryBusy&&abandoned(plane))this.removePlane(plane);
  for(const boat of this.boats)if(abandoned(boat)){boat.dispose();this.boats.delete(boat);}
  for(const bike of this.bikes)if(abandoned(bike)&&!this.keepConvoyVehicle?.(bike)){bike.dispose();this.bikes.delete(bike);}
  if(!skipGenerators)this.processGenerators(now);
 }
 private processGenerators(now:number){
  if(!this.catalog)return;
  // CCarGenerator::Process: generators under 950 work while the player is outside, those at 950 or higher (the
  // interiors) while he is inside.
  const outside=this.outside();
  const p=this.sim.worldFocus,catalog=this.catalog,multiplier=this.generationMultiplier();
  // FindPlayerSpeed reads any occupied vehicle's velocity, even on the
  // first frame in a new seat. An RC can set the focus but not this speed.
  const occ=this.occupied??this.occupiedBike??this.occupiedBoat??this.occupiedPlane;
  const body=this.sim.playerVehicleBody?.()??(occ&&!occ.disposed?occ.car.body:undefined);
  const vel=body?.linvel()??this.sim.playerVelocity();
  const live=new Set(this.generated.values()),speed={x:vel.x,y:-vel.z};
  // CCarCtrl::NumParkedCars includes bikes, boats and aircraft too, and the spawns
  // still loading stand for the cars they will be.
  const parkedLimit=parkedCarLimit(Math.floor(this.sim.timeMinutes/60)%24);let parked=this.generated.size+this.pendingGenerators.size;
  // Generator ownership survives the change from PARKED to RANDOM.
  for(const v of this.generated.keys())if(v instanceof WorldCar&&v.farmTraffic)parked--;
  const candidates=this.records.filter(record=>{
   if(this.pendingGenerators.has(record.id)||live.has(record.id))return false;
   if((record.position[2]<950)!==outside)return false;
   // A script generator runs only while its count is not 0 (off until SWITCH_CAR_GENERATOR turns it on).
   if(record.generateCount&&record.generateCount()===0)return false;
   const state=this.generatorState.get(record.id);
   // The start window lets a generator spawn whatever its timer says.
   if(state&&state.nextGenTime>now&&this.closeCounter===0)return false;
   const flags=generatorFlags(record.flags);
   // A boat generator the camera sees is in range out to 240 units (CheckIfWithinRangeOfAnyPlayers' bVisible).
   const boatVisible=this.visibleBoat(record);
   const range=generatorInRange({x:p.x-record.position[0],y:-p.z-record.position[1]},p.y-record.position[2],speed,state?.waitUntilFarFromPlayer??false,flags.forceSpawn,this.closeCounter,multiplier,boatVisible);
   if(state)state.waitUntilFarFromPlayer=range.waitFar;
   return range.eligible;
  }).sort((a,b)=>Math.hypot(a.position[0]-p.x,-a.position[1]-p.z)-Math.hypot(b.position[0]-p.x,-b.position[1]-p.z));
  const groundAt=(record:WorldCarGenerator)=>{
   const [x,y,z]=record.position,top=z>-100?z+1:1000;
   return this.sim.world.castRay(new RAPIER.Ray({x,y:top,z:-y},{x:0,y:-1,z:0}),top+1000,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  };
  // CTheCarGenerators::Process runs every generator in range this pass: each spawns unless the parked cap holds it
  // (DoInternalProcessing's 5 by day, 10 by night, which an ignore-population-limit record passes).
  if(!this.slots.hasSpace())return;
  for(const candidate of candidates){
   if(!generatorFlags(candidate.flags).ignorePopulationLimit&&parked>=parkedLimit)continue;
   const chosen=candidate.modelId===-1?this.randomParkedRecord([candidate],groundAt):candidate;
   if(!chosen)continue;
   const model=chosen.modelId;
   if(PLAYABLE_PLANES[model]){
    if(aircraftGeneratorBase(chosen,groundAt)===undefined)continue;
   }else if(!PLAYABLE_BIKES[model]&&!PLAYABLE_BOATS[model]&&candidate.modelId!==-1){
    // Fixed generators include the Monster and Dune stadium prizes. Keep
    // monster trucks out of random parking and traffic selection.
    if(!isBuildableCar(catalog,catalog.definitions.find(v=>v.id===model),true)||!groundAt(chosen))continue;
   }
   parked++;
   void this.generateVehicle(chosen,groundAt,now);
  }
 }
 // INTRO2 switches a generator off and clears the driveway before creating
 // its mission car. A pending model must respect both operations.
 private canPublishGenerator(record:WorldCarGenerator,now:number){
  if(this.disposed||record.timing&&record.timing!==this.generatorState.get(record.id))return false;
  // SwitchOff only clears the count. An explicit clear also holds the
  // driveway vacant while the mission places its own vehicle.
  // A model requested on foot can finish loading during a film, on a
  // train, or after a door changed which set of generators is active.
  if(!this.pendingGenerators.get(record.id)?.cleared){
   return !this.generatorCutscene&&!this.occupiedTrain&&(record.position[2]<950)===this.outside()&&this.slots.hasSpace()&&record.generateCount?.()!==0;
  }
  const state=this.timing(record.id);
  state.nextGenTime=now+GENERATOR_TAKEN_WAIT_MS;
  state.waitUntilFarFromPlayer=true;
  return false;
 }
 private async generateVehicle(chosen:WorldCarGenerator,groundAt:(record:WorldCarGenerator)=>RAPIER.RayColliderHit|null,now:number){
  const catalog=this.catalog!,model=chosen.modelId;
  const [x,nativeY,nativeZ]=chosen.position,z=-nativeY;
  this.pendingGenerators.set(chosen.id,{record:chosen,cleared:false});
  try{
   if(PLAYABLE_PLANES[model]){
    const assets=await catalog.load(model);
    if(!this.canPublishGenerator(chosen,now)||!inGeneratorRange(this.sim.worldFocus,x,nativeZ,z,this.generationMultiplier()))return;
    // Streaming may have replaced the collision window while the model loaded.
    const base=aircraftGeneratorBase(chosen,groundAt);if(base===undefined)return;
    const plane=this.installPlane(catalog,assets,x,z,chosen.angle,chosen.plateText?.(),base);
    this.registerGenerated(plane,chosen,now);
   }else if(PLAYABLE_BIKES[model]||PLAYABLE_BOATS[model]){
    await this.generateBikeOrBoat(chosen,groundAt,now);
   }else{
    const assets=await loadFixedWorldCar(catalog,chosen);
    if(!this.canPublishGenerator(chosen,now))return;
    // Query around the native elevation so bridges and garages keep their own floor.
    const top=nativeZ>-100?nativeZ+1:1000;
    // A fresh random pick longer than 8 units (its bounding box's y extent) is dropped, to be picked again.
    const random=this.randomModels.get(chosen.id);
    if(random&&!random.colours){const b=assets.collision.bounds;if(b.max[1]-b.min[1]>8){this.randomModels.delete(chosen.id);return;}}
    const hit=groundAt(chosen);if(!hit)return;
    const y=top-hit.timeOfImpact-assets.collision.bounds.min[2];
    if(!inGeneratorRange(this.sim.worldFocus,x,y,z,this.generationMultiplier()))return;
    // Something stands where the car would go: try again 4 ms on, once the player has been far away.
    if(this.blocked(chosen.position,assets.collision.bounds)){this.deferGenerator(chosen.id,4);return;}
    const angle=parkedHeading(chosen);
    this.installCustomPlate(assets,undefined,chosen.plateText?.());
    const car=new WorldCar(this.sim,this.scene,assets,{x,y,z},this.road,angle);car.fadeIn();car.otherCar=handle=>this.carByBody(handle);car.otherVehicle=handle=>this.vehicleByBody(handle);
    car.driverless=true;car.playerVehicle=()=>this.occupied;car.playerBikeBody=()=>this.occupiedBike?.body.handle;
    car.waterLevel=this.waterLevel;car.locked=rollDoorLock(chosen.doorLockChance);car.alarmArmed=rollAlarm(chosen.alarmChance);
    const colours=assets.colourIndices;
    if(random&&!random.colours&&colours)random.colours=[colours[0],colours[1]];
    this.trackCar(car);this.registerGenerated(car,chosen,now);
    if(model===588&&car.modelId===588)this.onHotdogVan?.(car);
    if(car.modelId===531||car.modelId===532){
     const hour=Math.floor(this.sim.timeMinutes/60)%24;
     if(hour>=7&&hour<=21&&this.startFarmTraffic?.(car))this.timing(chosen.id).waitUntilFarFromPlayer=true;
    }
   }
  }catch(error){
   if(this.disposed)return;
   this.failures.set(chosen.id,error instanceof Error?error.message:String(error));
   if(PLAYABLE_PLANES[model]){
    const state=this.timing(chosen.id);
    state.nextGenTime=now+GENERATOR_TAKEN_WAIT_MS;
    state.waitUntilFarFromPlayer=false;
   }
  }finally{
   this.pendingGenerators.delete(chosen.id);
  }
 }
 readonly ambientAircraft=new AmbientAircraft();
 private aircraftRequest?:{model:number;assets?:Awaited<ReturnType<Awaited<WorldFleet['catalogReady']>['load']>>};
 ambientBuilding?:(collider:RAPIER.Collider)=>boolean;
 ambientWanted?:()=>number;
 ambientNoRain?:()=>boolean;
 ambientHeliTarget?:(plane:WorldPlane,from:NativeVec,player:NativeVec,ped:boolean)=>AmbientHeliFollow|undefined;
 /** SwitchAmbientPlanes removes RANDOM_VEHICLE airframes immediately.
  * The selected model and the clock survive the switch. */
 removeAmbientAircraft(){
  for(const plane of this.planes)if(plane.ambientFlight&&!plane.missionCar&&!plane.occupied)this.removePlane(plane);
  // The Vortex uses WorldCar suspension here but is a CPlane on Android.
  for(const car of this.cars)if(car.modelId===539&&car.trafficOrigin&&!car.missionCar&&!car.occupied)this.removeTrafficCar(car);
 }
 private async requestAircraft(model:number){
  const catalog=this.catalog;
  if(!catalog||this.aircraftRequest?.model===model)return;
  this.releaseAircraftRequest();
  const request:NonNullable<typeof this.aircraftRequest>={model};
  this.aircraftRequest=request;
  try{
   await catalog.retainModel(model,request);
   if(this.aircraftRequest!==request)return;
   const assets=await catalog.load(model);
   if(this.aircraftRequest===request)request.assets=assets;
  }catch(error){
   if(this.aircraftRequest!==request)return;
   this.failures.set('ambient-aircraft',String(error));
   this.releaseAircraftRequest();
  }
 }
 private releaseAircraftRequest(){
  const request=this.aircraftRequest;
  if(request)this.catalog?.releaseModel(request.model,request);
  this.aircraftRequest=undefined;
 }
 private readonly flightBlocked=(from:NativeVec,to:NativeVec,radius:number)=>{
  const origin={x:from[0],y:from[2],z:-from[1]},dx=to[0]-from[0],dy=to[2]-from[2],dz=from[1]-to[1];
  const length=Math.hypot(dx,dy,dz),flags=RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
  if(length>0&&this.sim.world.castRay(new RAPIER.Ray(origin,{x:dx/length,y:dy/length,z:dz/length}),length,true,
    flags,undefined,undefined,undefined,this.ambientBuilding))return true;
  return !!this.sim.world.intersectionWithShape(origin,{x:0,y:0,z:0,w:1},new RAPIER.Ball(radius),
   flags,undefined,undefined,undefined,this.ambientBuilding);
 };
 stepAmbientAircraft(frame:number,now:number,enabled:boolean,state:AircraftConditions,player:NativeVec,front:NativeVec){
  if(this.disposed||!enabled||(frame&31)!==30)return;
  let count=0,interceptors=0;
  for(const car of this.cars)if(car.modelId===539&&!car.disposed)count++;
  for(const plane of this.planes)if(!plane.disposed){
   count++;
   if(plane.planePilot?.mission===MISSION_PLANE_ATTACK_PLAYER_POLICE)interceptors++;
  }
  const manager=this.ambientAircraft,before=manager.pendingModel;
  const model=manager.step(frame,now,enabled,{...state,count,interceptors});
  if(model===undefined){
   // A resident model needs no streaming pass. Prepare a private copy
   // now so it can enter the pool at the very next generation check.
   const selected=manager.pendingModel;
   if(before===undefined&&selected!==undefined&&this.helicopterModelResident(selected))void this.requestAircraft(selected);
   return;
  }
  const catalog=this.catalog;
  if(!catalog)return;
  void this.requestAircraft(model);
  const assets=this.aircraftRequest?.assets;
  if(!assets||!this.slots.hasSpace())return;
  const {position,heading,altitude}=ambientAircraftPosition(model,player,front,manager.rand,this.flightBlocked);
  const [x,y,z]=position;
  // The placement search has already checked clearance. The police
  // helicopter's separate runway/ground snap would change this altitude.
  const plane=this.makePlane(catalog,assets,{x,y:z,z:-y},heading-Math.PI/2);
  try{
   const follow=model===497?this.ambientHeliTarget?.(plane,position,player,!!(manager.rand()&1)):undefined;
   plane.ambientWanted=this.ambientWanted;
   plane.startAmbientFlight(heading,altitude,follow?.target,follow?.onApproach,follow?.velocity,this.ambientNoRain);
   this.planes.add(plane);
   manager.published(now);
   this.failures.delete('ambient-aircraft');
  }catch(error){
   this.planes.delete(plane);plane.dispose();throw error;
  }finally{this.releaseAircraftRequest();}
 }
 retireAmbientAircraft(frontZ:number,fov:number,visible:(plane:WorldPlane)=>boolean){
  const focus=this.sim.worldFocus;
  for(const plane of this.planes){
   if(!plane.ambientFlight||plane.occupied||plane.missionCar||plane.disposed)continue;
   if(plane.ambientFading&&!plane.alpha){this.removePlane(plane);continue;}
   const p=plane.body.translation();
   if(!ambientAircraftBeyondRange(p.x-focus.x,p.z-focus.z,plane.ambientRange,plane.planePilot?.mission,frontZ,fov))continue;
   if(visible(plane))plane.ambientFading=true;
   else this.removePlane(plane);
  }
 }
 /** CTrain::InitTrains' four track files, shared by ambient and script-created trains. */
 trainTracks(){
  return this.tracks??=openStaticWorld(this.base).then(source=>Promise.all(TRAIN_TRACK_FILES.map(async file=>{
   const path=`data/paths/${file}`,resource=source.manifest.resources.find(r=>r.path===path);
   requireAsset(resource,`Missing native track resource: ${path}`);
   return readTrainTrack(await (await source.resource(resource)).text());
  }))).then(tracks=>{
   this.failures.delete('train-tracks');
   return this.loadedTracks=tracks;
  },error=>{
   this.tracks=undefined;
   if(!this.disposed)this.failures.set('train-tracks',String(error));
   throw error;
  });
 }
 private async loadTrainAssets(layout:readonly number[]){
  const catalog=await this.catalogReady;
  const models=new Map(await Promise.all([...new Set(layout)].map(async id=>[id,await catalog.load(id)] as const)));
  const clips=this.trainClips;
  if(clips)await Promise.all([(models.get(537)??models.get(538))?.animGroup,models.get(570)?.animGroup]
   .map(group=>group&&clips.load(group).catch(error=>this.failures.set('train-entry',String(error)))));
  return {catalog,models};
 }
 private installTrainCarriage(c:NativeTrainCarriage,track:TrainTrack,{catalog,models}:Awaited<ReturnType<WorldFleet['loadTrainAssets']>>,reservation?:VehicleReservation,colours?:readonly number[]){
  const asset=models.get(c.model.model)!;
  const paint=colours?undefined:rotatedPaint(catalog,asset.vehicle.model);
  const indices=colours?[...colours]:paint!.indices;
  const rgb=(slot:number)=>carPaintRgb(catalog.colors.palette,indices[slot])??catalog.colors.palette[0].rgb!;
  const t=new WorldTrain(this.sim.world,this.scene,asset,c,track,paint?.colors??[rgb(0),rgb(1),rgb(2),rgb(3)],indices);
  reservation?.claim(t);
  this.trains.add(t);this.trainOf.set(c,t);
  return t;
 }
 private installTrain(carriages:NativeTrainCarriage[],tracks:readonly TrainTrack[],assets:Awaited<ReturnType<WorldFleet['loadTrainAssets']>>){
  // Never materialize a partial consist if the pool filled during streaming.
  if(!this.slots.hasSpace(carriages.length))return;
  const head=carriages.map(c=>this.installTrainCarriage(c,tracks[c.trackId],assets))[0];
  // CreateMissionTrain (6d69c0–6a08) is also used by ambient generation.
  // Only the first engine gets a pilot. LoadVehiclePool restores a single
  // carriage directly and therefore never reaches this call.
  if(head&&(head.modelId===537||head.modelId===538))head.engineDriver=this.createTrainDriver?.(head);
  return head;
 }
 private beginTrainLightingStep():TrainLighting{
  this.trainGround.beginTrainLightingStep(this.railLightingSources?.());
  return {night:nativeDayNightBalance(this.sim.timeMinutes),lightAt:this.trainGround.lightAtTrainNode};
 }
 /** LoadVehiclePool restores the occupied carriage alone. The browser also retains
  * the rear rail coordinate so the first control tick follows the saved track. */
 async spawnSavedTrain(model:number,position:ScriptVehiclePlacement,permit:()=>boolean):Promise<WorldTrain|undefined>{
  const {x,y,z,train,vehicleSlot}=position;
  if(this.disposed||!permit()||!train)return;
  if(model===570?train.isFront!==false||typeof train.isLast!=='boolean':
   (model!==537&&model!==538)||train.isFront!==undefined||train.isLast!==undefined)return;
  const {trackId,railDistance,clockwise,missionTrain,stopsAtStations,forceSlowDown,colours}=train;
  if(!Number.isInteger(trackId)||trackId<0||trackId>=TRAIN_TRACK_FILES.length||railDistance<0||
   ![x,y,z,railDistance].every(Number.isFinite)||![clockwise,missionTrain,stopsAtStations,forceSlowDown].every(b=>typeof b==='boolean'))return;
  if(colours&&(!Array.isArray(colours)||colours.length!==4||colours.some(i=>!Number.isInteger(i)||i<0||i>255)))return;
  const reservation=vehicleSlot===undefined?undefined:this.slots.reserve(vehicleSlot);
  try{
   const [tracks,assets]=await Promise.all([this.trainTracks(),this.loadTrainAssets([model])]);
   if(this.disposed||!permit()||(!reservation&&!this.slots.hasSpace()))return;
   const track=tracks[trackId],asset=assets.models.get(model);
   if(!track||!(railDistance<track.totalLength)||!asset?.collision)return;
   const c=new NativeTrainCarriage(trainCarriageModel(asset));
   c.trackId=trackId;c.railDistance=railDistance;c.clockwise=clockwise;
   // A coach with no restored predecessor coasts at zero speed. It must
   // never become a controllable engine (0x6d4650).
   c.isFront=model!==570;c.isLast=train.isLast??true;c.missionTrain=missionTrain;c.stopsAtStations=stopsAtStations;
   // Neutral player input avoids the AI station timetable during projection.
   c.forceSlowDown=false;
   c.processControl(tracks,1,0,0,undefined,this.beginTrainLightingStep(),{accelerate:0,brake:0});
   c.forceSlowDown=forceSlowDown;c.moveSpeed=[0,0,0];c.turnSpeed=0;
   // A saved physics pose may lag the rail update by a tick. Reject a
   // mismatched route that would place the driver outside the saved engine.
   const [cx,cy,cz]=c.position;
   if(!(Math.hypot(cx-x,cy-y,cz-z)<=c.model.boxLength))return;
   return this.installTrainCarriage(c,track,assets,reservation,colours);
  }finally{reservation?.cancel();}
 }
 /** CreateMissionTrain: the type's carriages on the track nearest the native point, the engine returned. */
 async spawnMissionTrain(type:number,point:{x:number;y:number;z:number},clockwise:boolean,nowMs:number){
  const layout=TRAIN_TYPES[type];if(!layout)return undefined;
  const [tracks,assets]=await Promise.all([this.trainTracks(),this.loadTrainAssets(layout)]);
  if(this.disposed)return undefined;
  const carriages=createMissionTrain(tracks,point,clockwise,type,id=>trainCarriageModel(assets.models.get(id)!));
  const lighting=this.beginTrainLightingStep();
  for(const c of carriages){
   c.processControl(tracks,1,nowMs,0,undefined,lighting);
   // This first projection establishes the pose. SetNewTrainPosition would
   // otherwise inherit the displacement from the spawn point as motion.
   c.moveSpeed=[0,0,0];c.turnSpeed=0;
  }
  return this.installTrain(carriages,tracks,assets);
 }
 /** CTrain::DoTrainGenerationAndRemoval: cull before the disable gate; creation waits for the selected models. */
 stepAmbientTrains(previousMs:number,nowMs:number,player:readonly [number,number,number],camera:readonly [number,number,number],
  region:number,disabled:boolean,cityUnlocked:number,tunnelFlags:(point:readonly [number,number,number])=>number){
  if(!this.trainPopulation.due(previousMs,nowMs,player))return;
  let found=false;
  for(const t of this.trains){
   // A restored Streak coach has no predecessor but retains isFront=false.
   // Scan each linked consist once, including this lone carriage.
   if(t.carriage.missionTrain||t.carriage.prev)continue;
   found=true;
   let retain=false;
   for(let c:NativeTrainCarriage|undefined=t.carriage;c;c=c.next){
    if(this.trainOf.get(c)?.occupied||Math.hypot(c.position[0]-camera[0],c.position[1]-camera[1])<220){retain=true;break;}
   }
   if(!retain)this.removeMissionTrain(t);
  }
  if(disabled)return;
  const tracks=this.loadedTracks;
  if(!tracks){
   if(!this.tracks&&nowMs>=this.nextAmbientTrackLoadMs){
    this.nextAmbientTrackLoadMs=nowMs+5000;
    void this.trainTracks().catch(()=>{});
   }
   return;
  }
  const pending=this.pendingTrain;
  if(!pending){
   const plan=!found&&this.trainPopulation.choose(tracks,camera,player,region,tunnelFlags);
   if(plan)this.pendingTrain={plan};
   return;
  }
  const {plan,assets}=pending;
  if(!assets){
   if(!pending.loading){
    pending.loading=true;
    void this.loadTrainAssets(TRAIN_TYPES[plan.type]).then(loaded=>{pending.assets=loaded;})
     .catch(error=>{if(!this.disposed)this.failures.set('ambient-train',String(error));this.pendingTrain=undefined;});
   }
   return;
  }
  this.pendingTrain=undefined;
  if(!this.trainPopulation.canMaterialize(plan,tracks,camera))return;
  const carriages=createAmbientTrain(tracks,plan.track,plan.node,plan.clockwise,plan.type,id=>trainCarriageModel(assets.models.get(id)!));
  const stations=this.stationDist??=stationDistances(tracks);
  const lighting=this.beginTrainLightingStep();
  for(const c of carriages)c.processControl(tracks,1,nowMs,cityUnlocked,stations,lighting);
  const engine=carriages[0],cruise=this.trainPopulation.cruise(plan,tracks);
  setTrainSpeed(engine,Math.min(cruise,trainStationControl(engine,tracks[plan.track].totalLength,stations).speed));
  setTrainCruiseSpeed(engine,cruise);
  this.installTrain(carriages,tracks,assets);
 }
 /** CTrain::IsNextStationAllowed's station for a carriage's train, from its engine; undefined before the tracks load. */
 trainNextStation(carriage:NativeTrainCarriage){
  let engine=carriage;while(engine.prev)engine=engine.prev;
  const tracks=this.loadedTracks;if(!tracks)return undefined;
  this.stationDist??=stationDistances(tracks);
  return nextStation(engine.railDistance,engine.clockwise,this.stationDist);
 }
 private stationDist?:number[];
 /** Undefined while tracks load, null if no station is allowed, otherwise the native engine update. */
 skipTrainToAllowedStation(carriage:NativeTrainCarriage,allowed:(station:number)=>boolean){
  const tracks=this.loadedTracks;if(!tracks)return undefined;
  this.stationDist??=stationDistances(tracks);
  return skipTrainToAllowedStation(carriage,this.stationDist,allowed)??null;
 }
 /** The browser's carriage for a CTrain. */
 trainFor(carriage:NativeTrainCarriage|undefined){return carriage&&this.trainOf.get(carriage);}
 occupiedTrain?:WorldTrain;
 entryTrain?:WorldTrain;
 beginTrainEntry(train:WorldTrain,rightBlocked=false){
  if(this.entryTrain||this.trainForEntry(train)!==train)return false;
  const entry=this.trainClips&&TrainCabEntry.create(train,this.sim.player.position,this.trainClips,rightBlocked);
  if(!entry)return this.boardTrain(train);
  entry.onDoorSound=this.onPlayerTrainDoorSound;
  train.cabEntry=entry;this.entryTrain=train;
  return true;
 }
 cancelTrainEntry(reason:'cancel'|'remove'|'immediate'='cancel'){
  const train=this.entryTrain,entry=train?.cabEntry;
  if(!train||!entry)return;
  train.cabEntry=undefined;this.entryTrain=undefined;
  if(reason!=='remove')entry.cancel(reason==='immediate');
  if(entry.pinned&&!this.occupiedTrain){
   this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);
   this.sim.player.grounded=false;
  }
 }
 stepTrainEntry(dt:number,input:Parameters<TrainCabEntry['approach']>[2],quit:boolean){
  const train=this.entryTrain,entry=train?.cabEntry;
  if(!train||!entry)return;
  if(quit||!entry.valid()||this.trainDriverPending?.(train)){this.cancelTrainEntry();return;}
  if(entry.phase==='approach'){
   const move=entry.approach(dt,this.sim.player,input);
   if(!move){this.cancelTrainEntry();return;}
   if(entry.pinned){
    if(train.passengerCoach)train.turnover.clear('player');
    this.sim.setCrouched(false);this.sim.seatPlayer(train.body);
    this.sim.player.speed=this.sim.player.moveBlend=0;
   }
   return move;
  }
  const entering=entry.pinned;
  entry.advance(dt);
  if(entering&&entry.phase==='seated'&&!this.boardTrain(train)){this.cancelTrainEntry();return;}
  if(entry.finished){train.cabEntry=undefined;this.entryTrain=undefined;}
 }
 syncTrainEntry(){
  const train=this.entryTrain,entry=train?.cabEntry;
  if(!train||!entry?.pinned)return;
  const p=this.sim.player,at=entry.doorPoint();
  p.previous={...p.position};p.position=at;p.position.y=entry.feetHeight();
  p.heading=train.heading();
  const center={...p.position,y:p.position.y+.9};
  this.sim.playerBody.setTranslation(center,true);this.sim.playerBody.setNextKinematicTranslation(center);
 }
 /** CPlayerInfo::FindClosestCarSectorList tests against the collision base.
  * CJ's position already denotes his feet. Restrict the initial search to the side. */
 trainForEntry(shown?:WorldTrain){
   if(this.occupiedTrain||this.entryTrain)return;
   const p=this.sim.player.position;
   let nearest=Infinity,train:WorldTrain|undefined;
   for(const t of this.trains){
    const c=t.carriage;
    if(shown&&shown!==t||t.disposed||!c.isFront&&!t.passengerCoach||c.notOnARailRoad||c.trackId!==0||
       t.locked||t.frozen||t.wrecked||t.onFire||t.health<=0||t.recordingSlot>=0||!t.body.isEnabled())continue;
    if(c.up[2]<=.3||Math.abs(p.y-(c.position[2]+c.model.boxMinZ))>=2)continue;
    if(t.engineDriver&&!t.engineDriver.canDisplace()||this.trainDriverPending?.(t))continue;
    // EnterCar 635710–734 takes XY move speed, independent of vertical travel or rail sign.
    if(c.planarSpeed>Math.fround(PLAYER_ENTER_SPEED_LIMIT))continue;
    const dx=p.x-c.position[0],dy=-p.z-c.position[1];
    const side=Math.abs(dx*c.right[0]+dy*c.right[1]),along=Math.abs(dx*c.forward[0]+dy*c.forward[1]);
    const distance=dx*dx+dy*dy;
    if(distance<=100&&side<=t.nativeBody.boundsMax.x+2&&along<=c.model.boxLength/2&&distance<nearest){
     train=t;nearest=distance;
    }
   }
   return train;
 }
 boardTrain(train=this.trainForEntry(),warp=false){
  if(this.occupiedTrain||!train||train.disposed||!train.carriage.isFront&&!train.passengerCoach||train.carriage.notOnARailRoad||!this.trains.has(train))return false;
  if(!warp&&this.trainDriverPending?.(train))return false;
  if(train.engineDriver){
   if(!warp&&!train.engineDriver.canDisplace())return false;
   // A right-hand entry finishes the shuffle before the old driver's
   // exit clip ends. Keep rendering that actor for the remaining frames.
   if(train.cabEntry?.occupant!==train.engineDriver.actor)train.engineDriver.setOut();
  }
  // Both front seats on the 570 share one dummy. Yield an ambient seat
  // to CJ before installing the player as the driver of this carriage.
  if(train.passengerCoach)train.turnover.clear('player');
  train.occupied=true;this.occupiedTrain=train;
  this.sim.setCrouched(false);this.sim.seatPlayer(train.body);
  this.syncTrainDriver(true);return true;
 }
 syncTrainDriver(initial=false){
  const train=this.occupiedTrain;if(!train)return;
  const p=this.sim.player,t=train.body.translation();
  p.previous={...(initial?t:p.position)};p.position={...t};p.heading=train.heading();
  p.moveBlend=0;p.speed=p.verticalSpeed=0;p.jumpMomentum={x:0,z:0};
  this.sim.playerBody.setTranslation(t,true);this.sim.playerBody.setNextKinematicTranslation(t);
 }
 private trainExitClear(train:WorldTrain,p:{x:number;y:number;z:number}){
  return !this.sim.world.intersectionWithShape({...p,y:p.y+.95},{x:0,y:0,z:0,w:1},
   new RAPIER.Capsule(.6,.3),RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,train.body);
 }
 trainExitLanding(t:WorldTrain,exit?:TrainCabExit){
  // The timetable can move a cab past a platform edge during the exit.
  // Recheck the current doorway at release, then look immediately beside
  // it on the same side. Prefer supported ground over a missing ray.
  const origin=exit?.doorPoint()??t.coachDoorLocal(),side=origin.x<0?-1:1;
  const {foot,supported}=t.doorSurface(this.sim.world,origin);
  // An alighter can materialize while CJ is approaching or already
  // climbing through this door. Keep the walker off that shared point.
  const player=this.sim.player.position;
  const clear=(p:typeof foot)=>(exit||Math.hypot(p.x-player.x,p.z-player.z)>.85)&&this.trainExitClear(t,p);
  const reserved=!exit&&t.cabEntry?.side===(side<0?'left':'right');
  if(!reserved&&supported&&clear(foot))return foot;
  for(const step of exit?[.65,1.3]:[1,1.6]){
   for(const [out,along] of [[0,-step],[0,step],[step,0],[step,-step],[step,step]]){
    const q=t.doorSurface(this.sim.world,{...origin,x:origin.x+side*out,y:origin.y+along});
    if(q.supported&&clear(q.foot)&&(!supported||Math.abs(q.foot.y-foot.y)<.5))return q.foot;
   }
  }
  return clear(foot)?foot:t.exitFoot(this.sim.world,side);
 }
 beginTrainExit(rightBlocked:boolean){
  const t=this.occupiedTrain;
  if(!t||t.cabExit||t.jumpSeconds!==undefined)return;
  if(this.entryTrain===t)this.cancelTrainEntry();
  if(!t.carriage.notOnARailRoad&&this.trainClips){
   // ComputeTargetDoorToExit tests driver door 10 first, then 8.
   for(const side of ['left','right'] as const){
    if(side==='right'&&rightBlocked)break;
    const exit=TrainCabExit.create(t,this.trainClips,side);
    if(!exit)break;
    const p=t.doorFoot(this.sim.world,exit.doorPoint());
    if(!this.trainExitClear(t,p))continue;
    exit.setGround(p.y);
    exit.onDoorSound=this.onPlayerTrainDoorSound;
    t.cabExit=exit;
    return exit;
   }
  }
  this.leaveTrain();
 }
 stepTrainExit(dt:number,skipClose:boolean){
  const t=this.occupiedTrain,exit=t?.cabExit;
  if(!t||!exit)return;
  if(t.carriage.notOnARailRoad||this.sim.player.health<=0){
   exit.cancel();t.cabExit=undefined;return;
  }
  if(exit.advance(dt,skipClose)){
   t.cabExit=undefined;this.leaveTrain(this.trainExitLanding(t,exit));
  }
 }
 leaveTrain(at?:{x:number;y:number;z:number}){
  const train=this.occupiedTrain;if(!train)return;
  if(this.entryTrain===train)this.cancelTrainEntry();
  train.cabExit?.cancel();train.cabExit=undefined;
  const foot=at??train.exitFoot(this.sim.world);
  this.occupiedTrain=undefined;train.occupied=false;train.jumpSeconds=undefined;
  this.sim.cameraExcludedBody=undefined;this.sim.playerCollider.setEnabled(true);
  const p=this.sim.player;p.position={...foot};p.previous={...foot};p.speed=p.verticalSpeed=0;p.grounded=false;
  const center={...foot,y:foot.y+.9};
  this.sim.playerBody.setTranslation(center,true);this.sim.playerBody.setNextKinematicTranslation(center);
 }
 private trainInTunnel(engine:NativeTrainCarriage){
  for(let c:NativeTrainCarriage|undefined=engine;c;c=c.next){
   if(this.trainGround.trainRoof(...c.position))return true;
  }
  return false;
 }
 stepTrains(timeStep:number,nowMs:number,cityUnlocked:number,controls?:TrainControls){
  this.trainCollisionWindows.length=0;
  const tracks=this.loadedTracks;if(!tracks||!this.trains.size)return;
  const lighting=this.beginTrainLightingStep();
  for(const t of this.trains){
   if(!t.carriage.isFront&&t.carriage.prev)continue;
   for(let c:NativeTrainCarriage|undefined=t.carriage;c;c=c.next){
    const train=this.trainOf.get(c);if(!train)continue;
    if(train.settleSpawnGround?.()===false)continue;
    const active=this.sim.vehicleInArea?.(train);
    if(active!==undefined&&active!==train.body.isEnabled())train.body.setEnabled(active);
    if(c.notOnARailRoad){
     const pose=nativeMatrixOf(train.body.rotation(),train.body.translation()),v=train.body.linvel();
     c.position=pose.position;c.right=pose.right;c.forward=pose.forward;c.up=pose.up;
     c.moveSpeed=[v.x/50,-v.z/50,v.y/50];c.turnSpeed=train.body.angvel().y/50;continue;
    }
    // PrepareVehicleForPedExit (63a6d8) returns train control to the
    // timetable at 813. Its CJ driver pointer remains until 816.
    const driving=train.occupied&&c.isFront&&!train.cabExit;
    const derailing=!train.frozen&&c.processControl(tracks,timeStep,nowMs,cityUnlocked,this.stationDist,lighting,
     driving?controls:undefined,driving?()=>this.trainInTunnel(train.carriage):undefined);
    if(derailing){
     for(let car:NativeTrainCarriage|undefined=c;car;car=car.next)this.trainOf.get(car)?.derail();
     break;
    }
    train.applyPose();
    if(train.passengerCoach&&this.trainPassengerHost&&!train.frozen&&train.recordingSlot<0&&active!==false)
     train.turnover.step(train,timeStep/50,this.trainPassengerHost,this.trainPassengerRandom);
    if(active===false||!c.isFront&&!c.isLast)continue;
    // MarkSurroundingEntitiesForCollisionWithTrain scans around the predicted nose of each end carriage.
    const nose=train.nativeBody.boundsMax.y;
    const x=predictedNose(c.position[0],nose,c.forward[0],timeStep,c.moveSpeed[0]);
    const y=predictedNose(c.position[1],nose,c.forward[1],timeStep,c.moveSpeed[1]),r=TRAIN_SCAN_RADIUS;
    const window=trainScanWindow(x,y,r);
    if(window)this.trainCollisionWindows.push(window);
   }
  }
 }
 /** Android SetNewTrainPosition (0x6d7d00) projects onto the track. The generic
  * CTrain::Teleport (0x6d7d54) resets body motion and leaves rail progress alone.
  * Both change position even if the carriage is no longer on the rails. */
 setTrainPosition(train:WorldTrain,point:{x:number;y:number;z:number},mode:'mission'|'teleport'='mission'){
  const c=train.carriage,body=train.body;
  // Even the same coordinates can replace an outstanding low-Z ground lookup.
  if(train.settleSpawnGround){
   train.settleSpawnGround=undefined;
   body.setEnabled(this.sim.vehicleInArea?.(train)??true);
  }
  if(mode==='teleport'){
   c.position=[Math.fround(point.x),Math.fround(point.y),Math.fround(point.z)];
   c.moveSpeed=[0,0,0];c.turnSpeed=0;
   clearVehicleTeleportMotion(body);
  }else{
   const track=this.loadedTracks?.[c.trackId];if(!track)return;
   c.setPositionOnTrack(track,point);
  }
  const [x,y,z]=c.position,at={x,y:z,z:-y};
  body.setTranslation(at,true);
  if(body.isKinematic())body.setNextKinematicTranslation(at);
  if(mode==='teleport')this.vehicleSectors.teleport(train);
  if(train.occupied)this.syncTrainDriver(true);
 }
 /** A carriage leaves the world (CWorld::Remove and delete); its neighbours let go of it. */
 removeTrainCarriage(train:WorldTrain){
  if(this.entryTrain===train)this.cancelTrainEntry('remove');
  if(this.occupiedTrain===train)this.leaveTrain();
  const c=train.carriage;
  if(c.prev)c.prev.next=undefined;
  if(c.next){c.next.prev=undefined;}
  this.trains.delete(train);this.trainOf.delete(c);train.dispose();
 }
 /** RemoveOneMissionTrain: this carriage and every one behind it. */
 removeMissionTrain(train:WorldTrain){
  for(let c:NativeTrainCarriage|undefined=train.carriage;c;){const next:NativeTrainCarriage|undefined=c.next;const t=this.trainOf.get(c);if(t)this.removeTrainCarriage(t);c=next;}
 }
 /** RemoveMissionTrains: every mission train's carriages (except the player's carriage). */
 removeMissionTrains(){for(const t of [...this.trains])if(!t.occupied&&t.carriage.missionTrain)this.removeTrainCarriage(t);}
 /** ReleaseOneMissionTrain and ReleaseMissionTrains: the carriages stop being the mission's. */
 releaseMissionTrain(train:WorldTrain){for(let c:NativeTrainCarriage|undefined=train.carriage;c;c=c.next)c.missionTrain=false;}
 releaseMissionTrains(){for(const t of this.trains)if(!t.occupied)t.carriage.missionTrain=false;}
 /** CTrain::RemoveAllTrains protects every carriage connected to the player. */
 removeAllTrains(){
  const keep=new Set<NativeTrainCarriage>();
  const player=this.occupiedTrain?.carriage;
  for(let c=player;c;c=c.prev)keep.add(c);
  for(let c=player?.next;c;c=c.next)keep.add(c);
  for(const t of [...this.trains])if(!keep.has(t.carriage))this.removeTrainCarriage(t);
 }
 dispose(){this.setRemoteVehicle(undefined);this.releaseAircraftRequest();this.disposed=true;
  this.releaseLoadHolds();
  this.cancelTrainEntry('remove');
  for(const train of this.trains){train.occupied=false;train.dispose();}
  this.trains.clear();this.trainOf.clear();this.occupiedTrain=undefined;
  for(const plane of this.planes)plane.dispose();this.planes.clear();for(const boat of this.boats)boat.dispose();this.boats.clear();for(const bike of this.bikes)bike.dispose();this.bikes.clear();for(const car of this.cars)car.dispose();this.cars.clear();this.generated.clear();this.catalog=undefined;}
}
