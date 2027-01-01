import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {openStaticWorld} from '../../assets/staticWorldArchive';
import {readWorldFxProject} from '../../assets/fxProject';
import {decodeNamedTextures} from '../../assets/modelTextures';
import {nativeTexture} from '../../assets/nativeTexture';
import type {SurfaceInfoRecord} from '../../assets/surfaceInfo';
import type {Vec3} from '../../core/math';
import {nativeGunshell,type PedShotPose} from '../../weapons/nativeGunshell';
import {PED_BOUND_RADIUS} from '../../ped/nativePedScanner';
import type {NativeWeather} from '../../world/nativeWeather';
import {NativeFxRenderer} from '../../render/NativeFxRenderer';
import type {Simulation} from '../Simulation';
import type {WorldCar} from '../WorldCar';
import type {WorldBike} from '../WorldBike';
import {nativeMatrixOf} from '../recordingBody';
import type {FireAudioEvent} from '../../audio/native/NativeFireAudio';
import type {WorldPlane} from '../WorldPlane';
import type {WorldBoat} from '../WorldBoat';
import {boatFirePosition} from '../nativeBoatFire';
import type {InstalledCollisionSource} from '../nativeScene';
import {nativeCollisionSurface} from '../nativeWheelSurface';
import {nativeContactBrightness} from '../../assets/collisionLighting';
import {FX_PLAY,NativeFxManager,fxPrtMult,fxTranslation,type FxMatrix,type FxVec,type NativeFxSystem} from './NativeFx';
import {EXPLOSION,NativeFxEffects,SPARK,fxMatFromVec,type BulletFx} from './nativeFxEffects';
/** Browser (x, y up, z) to native (x, y north, z up). */
export const toNative=(v:Vec3):FxVec=>[v.x,-v.z,v.y];
interface GasCanister {weapon:number;position:Vec3}
/** Wading-foot splashes (Fx_c::TriggerFootSplash port): one water_splsh_sml
 * per stride travelled in 2–60 cm of water, with native gait-scaled stride
 * length (0.34 + 0.12 × speed: 0.7 m at 3 m/s). */
export interface WadeWalker {key?:object;position:Vec3;speed:number;grounded:boolean}
export const WADE={minDepth:.02,maxDepth:.6,stride:.7,minSpeed:.5} as const;
export function wadeStride(speed:number){return 0.34+Math.max(0,speed)*0.12;}
export function wadeStep(state:{distance:number},dt:number,speed:number,grounded:boolean,depth:number|undefined){
 if(!grounded||speed<WADE.minSpeed||depth===undefined||depth<WADE.minDepth||depth>WADE.maxDepth){state.distance=0;return false;}
 state.distance+=speed*dt;
 if(state.distance>=wadeStride(speed)){state.distance=0;return true;}
 return false;
}
/** Airborne feet crossing into open water throw one big splash (authored trigger). */
export function waterEntrySplash(wasWet:boolean,grounded:boolean,depth:number|undefined){
 return !grounded&&!wasWet&&depth!==undefined&&depth>.1;
}
/** A weapon/world hit the FX layer turns into CWeapon::DoBulletImpact particles. */
export interface FxHit {point:Vec3;normal:Vec3;collider:number;featureType?:number;featureId?:number;ped?:{head:boolean;dead:boolean;light?:number};vehicle?:boolean}
/** Aircraft hard points and the scripted Hunter's basis use native axes. */
type GunshotFxOptions={ped:Pick<PedShotPose,'origin'|'right'|'parent'>}|{aircraft:{plane:WorldPlane;barrel:number;offset:readonly number[]}}|{
 shell:{direction:[number,number];size:number;creator:{position:Vec3;center:Vec3;radius:number}};
 hunter?:{body:RAPIER.RigidBody;flash:boolean;forward:Vec3;right:Vec3};
};
/** The WeaponSystem's view of the native FX layer (browser coordinates). */
export interface WeaponFxHost {
 readonly ready:boolean;
 isShootThrough?(hit:Pick<RAPIER.RayColliderIntersection,'collider'|'featureType'|'featureId'>):boolean;
 isSeeThrough?(hit:Pick<RAPIER.RayColliderIntersection,'collider'|'featureType'|'featureId'>):boolean;
 explosion(type:number,position:Vec3):boolean|void;
 gunshot(origin:Vec3,direction:Vec3,weapon:number,flash:boolean,options?:GunshotFxOptions):void;
 bulletHit(hit:FxHit,amount:number):void;
 areaEffect(weapon:number,origin:Vec3,direction:Vec3):void;
}
/** CVehicleModelInfo model flags NO_EXHAUST and DOUBLE_EXHAUST. */
const MODEL_FLAG_NO_EXHAUST=0x1000,MODEL_FLAG_DOUBLE_EXHAUST=0x2000;
interface CarFx {overheat?:NativeFxSystem;fire?:NativeFxSystem;matrix:FxMatrix}
interface BikeFx extends CarFx {engine:FxVec}
function vehicleMatrix(out:FxMatrix,body:RAPIER.RigidBody,p=body.translation()){
 const m=nativeMatrixOf(body.rotation(),p);
 out.set(m.right);out.set(m.forward,3);out.set(m.up,6);out.set(m.position,9);
}
type ShotParent=NonNullable<PedShotPose['parent']>;
function shotMatrix(out:FxMatrix,parent:ShotParent){
 if(typeof parent!=='function'){
  if(!parent.isValid())return false;
  vehicleMatrix(out,parent);return true;
 }
 const pose=parent();if(!pose)return false;
 const {origin,heading}=pose,c=Math.cos(heading),s=Math.sin(heading);
 out.set([-c,-s,0,s,-c,0,0,0,1,origin.x,-origin.z,origin.y]);
 return true;
}
// FxSystem_c::DoFxAudio (Android 0x4e19a0–0x4e1c9c), keyed by the loaded system name.
const fireEvents=new Map<string,FireAudioEvent>([
 ['fire',130],['fire_med',131],['fire_large',132],['fire_car',133],['fire_bike',134],['Flame',135],['molotov_flame',136],
]);
function audioSource(system:NativeFxSystem){
 const m=system.composite();
 const state=system.playStatus===FX_PLAY.playing?'playing':system.playStatus===FX_PLAY.paused?'paused':'stopped';
 return {position:{x:m[9],y:m[10],z:m[11]},state} as const;
}
interface BoatFx {fire?:NativeFxSystem;matrix:Float64Array;propellers:{system?:NativeFxSystem;matrix:Float64Array}[]}
/** Damage ejectors and reusable barrel flashes share the airframe's transform. */
interface PlaneFx {matrix:Float64Array;systems:{overheat?:NativeFxSystem;fire?:NativeFxSystem}[];flashes?:(NativeFxSystem|undefined)[]}
interface FuelBurst {bursts:ReturnType<NativeFxEffects['fuelBursts']>;timer:number}
/** Damaged-aircraft smoke bands (per-engine ejectors): smoke below 65% health,
 * fire at or below 25%, in the car's 250–650 overheat window. */
export function planeDamageBand(health:number){return health<=0||health>=520?'none':health<=200?'fire':'smoke';}
/** Loads models/effects.fxp with effectsPC.txd and binds native FX systems to the playable world. */
export class WorldFx implements WeaponFxHost {
 manager?:NativeFxManager;effects?:NativeFxEffects;renderer?:NativeFxRenderer;error?:string;
 private textures?:Map<string,THREE.Texture>;
 /** A decoded effectsPC.txd texture by name (wincrack_32 for CGlass's shatter polys). */
 texture(name:string){return this.textures?.get(name.toLowerCase());}
 /** A glass pane landing: Fx_c::AddGlass shards at the native point. */
 glassLanding(position:FxVec){this.effects?.glassLanding(position);}
 surfaces?:ReadonlyMap<number,SurfaceInfoRecord>;
 collisionSources:()=>ReadonlyMap<number,InstalledCollisionSource>|undefined=()=>undefined;
 /** Mission objects can have the same collision surfaces as map placements. */
 bulletSource?:(handle:number)=>InstalledCollisionSource['source']|undefined;
 waterLevel:(x:number,y:number)=>number|undefined=()=>undefined;
 private cars=new Map<WorldCar,CarFx>();
 private bikes=new Map<WorldBike,BikeFx>();
 private hazards=new Map<GasCanister,NativeFxSystem|undefined>();
 private area?:{system:NativeFxSystem;weapon:number;seconds:number};
 private fuel:FuelBurst[]=[];
 private frustum=new THREE.Frustum();private projection=new THREE.Matrix4();private sphere=new THREE.Sphere();
 private weatherForward=new THREE.Vector3();
 private disposed=false;
 /** CCustomBuildingDNPipeline::m_fDNBalanceParam for CColLighting::GetCurrentLighting. */
 private dayNight=0;
 private frame=0;
 /** CEventDanger from a low aircraft (DoHeliDustEffect). */
 onDanger?:(plane:WorldPlane,radius:number)=>void;
 private updatingSystems=false;
 private refreshFrustum(){
  this.camera.updateMatrixWorld();
  this.projection.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
  this.frustum.setFromProjectionMatrix(this.projection);
 }
 private visible(x:number,y:number,z:number,radius:number){
  if(!this.updatingSystems)this.refreshFrustum();
  this.sphere.center.set(x,y,z);this.sphere.radius=radius;
  return this.frustum.intersectsSphere(this.sphere);
 }
 constructor(private scene:THREE.Scene,private sim:Simulation,private camera:THREE.PerspectiveCamera){}
 get ready(){return !!this.effects;}
 /** Fx_c::CreateEntityFx: a 2d effect particle's FX system at `position` under the entity's modelling matrix,
  * created regardless of its bounds and played until the entity goes (DestroyEntityFx kills it). */
 entityFx(name:string,position:FxVec,matrix:FxMatrix){return this.manager?.create(name,position,matrix,true)?.play();}
 async load(base:string,mobile=false){
  const source=await openStaticWorld(base),find=(path:string)=>{const r=source.manifest.resources.find(r=>r.path===path);if(!r)throw new Error(`Missing ${path}.`);return r;};
  const [text,txd]=await Promise.all([(await source.resource(find('models/effects.fxp'))).text(),(async()=>new Uint8Array(await (await source.resource(find('models/effectsPC.txd'))).arrayBuffer()))()]);
  if(this.disposed)return;
  const blueprints=readWorldFxProject(text,mobile),names=new Set(blueprints.flatMap(s=>s.prims.flatMap(p=>p.textures.filter((t):t is string=>!!t))));
  names.add('wincrack_32');
  const textures=new Map(decodeNamedTextures(names,txd).map(t=>[t.name.toLowerCase(),nativeTexture(t)]));this.textures=textures;
  const manager=new NativeFxManager(blueprints,{
   random:Math.random,
   ground:(x,y,top,bottom)=>{const hit=this.sim.world.castRayAndGetNormal(new RAPIER.Ray({x,y:top,z:-y},{x:0,y:-1,z:0}),Math.max(0,top-bottom),true,RAPIER.QueryFilterFlags.ONLY_FIXED);return hit?{z:top-hit.timeOfImpact,normal:[hit.normal.x,-hit.normal.z,hit.normal.y]}:undefined;},
   rainGround:(x,y)=>{
    const sources=this.collisionSources();
    const hit=this.sim.world.castRay(new RAPIER.Ray({x,y:40,z:-y},{x:0,y:-1,z:0}),80,true,
     RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,
     collider=>sources?.get(collider.handle)?.entityKind!=='object');
    return hit?40-hit.timeOfImpact:undefined;
   },
   waterLevel:(x,y)=>this.waterLevel(x,y),
   sphereVisible:(x,y,z,radius)=>this.visible(x,z,-y,radius),
  });
  this.manager=manager;this.effects=new NativeFxEffects(manager,()=>toNative(this.camera.position));
  this.renderer=new NativeFxRenderer(this.scene,manager,textures);
 }
 /** CExplosion::AddExplosion's FX, and the fuel bursts CExplosion::Update adds for vehicle blasts. */
 explosion(type:number,position:Vec3){
  const effects=this.effects;if(!effects)return;const at=toNative(position);
  const created=effects.explosion(type,at);
  if(type===EXPLOSION.car||type===EXPLOSION.quickCar||type===EXPLOSION.boat||type===EXPLOSION.aircraft)this.fuel.push({bursts:effects.fuelBursts(at),timer:0});
  return !!created;
 }
 /** CObject::ObjectDamage's FX: the OBJECT.DAT system along the hit normal at the
  * hit point, or at a fixed native point when no direction is given. */
 objectFx(name:string,at:FxVec,direction?:FxVec){
  const fx=this.effects?.fx;if(!fx)return false;
  return !!fx.create(name,direction?fxMatFromVec(at,direction):at)?.playAndKill();
 }
 /** Each live effect owns its sounds, including the tail after emission stops. */
 *fireAudio(){
  if(!this.manager)return;
  for(const system of this.manager.systems){
   const event=fireEvents.get(system.name);if(!event)continue;
   const {position,state}=audioSource(system);
   yield [system,position,event,state] as const;
  }
 }
 /** FxSystem_c::DoFxAudio keeps each hydrant or fountain voice pair at the effect's composite position.
  * Stopped systems remain until the last particle drains and the FX manager destroys them. */
 *hydrantAudio(){
  if(!this.manager)return;
  for(const system of this.manager.systems)if(system.name==='water_hydrant'||system.name==='water_fountain'||system.name==='water_fnt_tme'){
   const {position,state}=audioSource(system);
   yield [system,position,state] as const;
  }
 }
 /** CWaterCannon: the splash where a section's line of sight is blocked and the smoke around a pushed ped. */
 readonly waterCannon={
  splash:(position:FxVec,normal:FxVec,timeStepMs:number,random:()=>number)=>{
   const fx=this.effects?.statics;if(!fx)return;
   // CWaterCannon::Render 0x5f9e44–fe0 jitters each component separately. The slower pair is mist.
   const jitter=()=>3*(.2+random()*1.6);
   const v:FxVec=[normal[0]*jitter(),normal[1]*jitter(),normal[2]*jitter()];
   const mist:FxVec=[v[0]*.6,v[1]*.6,v[2]*.6],mult=fxPrtMult(1,1,1,.15,.75,1,.2);
   for(let n=0;n<2;n++){
    const t=n/Math.max(1,Math.trunc(timeStepMs));
    fx.prt_watersplash?.addParticle(position,v,t,mult);
    fx.prt_smokeII_3_expand?.addParticle(position,mist,t,mult);
   }
  },
  pedSmoke:(position:FxVec,velocity:FxVec)=>{this.effects?.statics.prt_smokeII_3_expand?.addParticle(position,velocity,0,fxPrtMult(1,1,1,.6,.75,0,.2));},
 };
 /** CFire::ExtinguishWithWater's steam over a fire being hosed. */
 fireSteam(position:FxVec,rise:number){this.effects?.statics.prt_smokeII_3_expand?.addParticle(position,[0,0,rise],0,fxPrtMult(1,1,1,.6,.75,0,.4));}
 /** ProcessHarvester uses the same static emitter as vehicle exhaust. */
 combineSmoke(position:FxVec,velocity:FxVec){
  this.effects?.statics.prt_smokeII_3_expand?.addParticle(position,velocity,0,fxPrtMult(.15,0,0,1,1,0,1));
 }
 /** Script coordinates and velocity already use the native axes. */
 scriptSmoke(position:FxVec,velocity:FxVec,r:number,g:number,b:number,a:number,size:number,life:number){this.effects?.scriptSmoke(position,velocity,r,g,b,a,size,life);}
 /** The particles BreakObject_c::DoCollisionResponse adds when a piece lands. */
 readonly breakFx={
  smoke:(position:FxVec,velocity:FxVec)=>{this.effects?.statics.prt_smokeII_3_expand?.addParticle(position,velocity,0,fxPrtMult(1,1,1,.1,.3,0,.15));},
  sparks:(position:FxVec,amount:number)=>{this.effects?.sparks(position,[0,0,1],2,amount,[0,0,0],SPARK.spark,.4,1);},
 };
 private shotParents=new Map<ShotParent,{matrix:FxMatrix;systems:Set<NativeFxSystem>}>();
 private triggerGunshot(muzzle:FxVec,direction:FxVec,flash:boolean,parent?:ShotParent){
  const effects=this.effects!;
  if(!parent){effects.gunshot(muzzle,direction,flash);return;}
  let entry=this.shotParents.get(parent);
  const matrix=entry?.matrix??new Float64Array(12);
  if(!shotMatrix(matrix,parent))return;
  const systems=effects.gunshot(muzzle,direction,flash,matrix);
  if(!systems)return;
  if(!entry){entry={matrix,systems:new Set()};this.shotParents.set(parent,entry);}
  for(const s of systems)if(s)entry.systems.add(s);
 }
 private updateShotParents(){
  for(const [parent,{matrix,systems}] of this.shotParents){
   for(const s of systems)if(s.destroyed||s.playStatus===FX_PLAY.stopped)systems.delete(s);
   if(!systems.size||!shotMatrix(matrix,parent)){
    // Stop new births if the creator is gone. Existing particles drain normally.
    for(const s of systems)s.kill();
    this.shotParents.delete(parent);
   }
  }
 }
 gunshot(origin:Vec3,direction:Vec3,weapon:number,flash:boolean,options?:GunshotFxOptions){
  const effects=this.effects;if(!effects)return;
  if(options&&'aircraft' in options){
   const {plane,barrel,offset}=options.aircraft,state=this.aircraftFx(plane),flashes=state.flashes??=[];
   vehicleMatrix(state.matrix,plane.body);
   flashes[barrel]=effects.planeGunFlash(flashes[barrel],offset,state.matrix);
   return;
  }
  const muzzle=toNative(origin),d=toNative(direction);
  if(options&&'shell' in options){
   const {shell,hunter}=options,c=shell.creator;
   if(!hunter||hunter.flash)this.triggerGunshot(muzzle,d,flash,hunter?.body);
   if(!this.visible(c.center.x,c.center.y,c.center.z,c.radius))return;
   const creator=toNative(c.position);
   // 0541: FireInstantHit's alternate minigun shell precedes the explicit
   // small shell at 0x429274, which also ejects on the dark shot.
   if(hunter?.flash){
    const {forward,right}=hunter,casing=nativeGunshell(weapon,muzzle,[forward.x,forward.y,forward.z]);
    effects.gunshell(casing.position,[right.x,right.y],casing.size,casing.red,creator);
   }
   effects.gunshell(muzzle,shell.direction,shell.size,false,creator);
   return;
  }
  this.triggerGunshot(muzzle,d,flash,options?.ped.parent);
  // AddGunshell checks the creator's visibility and distance, independently of smoke.
  const ped=options?.ped,p=ped?.origin??origin;
  if(!this.visible(p.x,p.y,p.z,PED_BOUND_RADIUS))return;
  const right=ped?.right??{x:-direction.z,z:direction.x},casing=nativeGunshell(weapon,muzzle,d);
  effects.gunshell(casing.position,[right.x,-right.z],casing.size,casing.red,toNative(p));
 }
 /** SurfaceInfos_c::IsShootThrough for a ray hit's collision face: CWorld::ProcessLineOfSight with doShootThroughCheck,
  * as every bullet line test passes it, skips such faces (chain-link fences, scaffold poles, see-through cloth). */
 isShootThrough(hit:Pick<RAPIER.RayColliderIntersection,'collider'|'featureType'|'featureId'>){
  return !!this.raySurfaceValues(hit)?.shootThrough;
 }
 isSeeThrough(hit:Pick<RAPIER.RayColliderIntersection,'collider'|'featureType'|'featureId'>){
  return !!this.raySurfaceValues(hit)?.seeThrough;
 }
 private raySurfaceValues(hit:Pick<RAPIER.RayColliderIntersection,'collider'|'featureType'|'featureId'>){
  const source=this.collisionSources()?.get(hit.collider.handle)?.source;
  const surface=source&&nativeCollisionSurface(source,hit);
  return surface&&this.surfaces?.get(surface.material)?.values;
 }
 meleeCarImpact(point:Vec3,normal:Vec3){this.effects?.punchImpact(toNative(point),toNative(normal));}
 /** CWeapon::DoBulletImpact: blood on peds, sparks on vehicles, the surface BULLET_FX elsewhere. */
 bulletHit(hit:FxHit,amount:number){
  const effects=this.effects;if(!effects)return;
  const point=toNative(hit.point),normal=toNative(hit.normal);
  if(hit.ped){effects.blood(point,normal,hit.ped.head?hit.ped.dead?32:16:amount,hit.ped.light??1);return;}
  let bulletFx:BulletFx='SPARKS',light=1,glass=false;
  const source=hit.vehicle?undefined:this.bulletSource?.(hit.collider)??this.collisionSources()?.get(hit.collider)?.source;
  if(source){const surface=nativeCollisionSurface(source,{featureType:hit.featureType as RAPIER.FeatureType,featureId:hit.featureId});if(surface){bulletFx=(this.surfaces?.get(surface.material)?.bulletFx as BulletFx|undefined)??'SPARKS';light=nativeContactBrightness(surface.light,this.dayNight);glass=this.surfaces?.get(surface.material)?.values.glass===1;}}
  effects.bulletImpact(point,normal,bulletFx,amount,light,glass);
 }
 /** CWeapon::DoWeaponEffect while an area weapon fires; StopWeaponEffect once it has not fired for a moment. */
 areaEffect(weapon:number,origin:Vec3,direction:Vec3){
  const effects=this.effects;if(!effects)return;
  if(this.area&&this.area.weapon!==weapon){this.area.system.kill();this.area=undefined;}
  const system=effects.weaponEffect(this.area?.system,weapon,toNative(origin),toNative(direction));
  this.area=system?{system,weapon,seconds:0}:undefined;
 }
 /** CFire::CreateFxSysForStrength per active fire: fire, fire_med or fire_large by strength,
  * recreated when the strength's integer part changes, and moved along with a burning target. */
 private fireSystems=new Map<object,{serial:number;system:NativeFxSystem}>();
 syncFires(fires:readonly {fxSerial:number;fxName:string;fxTime?:number;position:{x:number;y:number;z:number};fxPosition?:{x:number;y:number;z:number}}[]){
  const effects=this.effects;if(!effects)return;
  const live=new Set<object>(fires);
  for(const [fire,entry] of this.fireSystems)if(!live.has(fire)){entry.system.kill();this.fireSystems.delete(fire);}
  for(const fire of fires){
   const p=fire.fxPosition??fire.position,at:FxVec=[p.x,p.y,p.z];
   let entry=this.fireSystems.get(fire);
   if(entry&&entry.serial!==fire.fxSerial){entry.system.kill();this.fireSystems.delete(fire);entry=undefined;}
   if(!entry){
    const system=effects.fx.create(fire.fxName,at,undefined,true)?.play();if(!system)continue;
    entry={serial:fire.fxSerial,system};this.fireSystems.set(fire,entry);
   }else entry.system.setOffsetPos(at[0],at[1],at[2]);
   if(fire.fxTime!==undefined)entry.system.setConstTime(true,fire.fxTime);
  }
 }
 /** CProjectileInfo::AddProjectile (ARM64 0x6f7b64) tries teargasAD once at launch.
  * The local origin stays on the projectile matrix until removal, even as the canister bounces. */
 syncHazards(hazards:readonly GasCanister[]){
  const effects=this.effects;if(!effects)return;
  const live=new Set(hazards);
  for(const [hazard,system] of this.hazards)if(!live.has(hazard)){system?.kill();this.hazards.delete(hazard);}
  for(const hazard of hazards){
   if(hazard.weapon!==17)continue;
   const at=toNative(hazard.position);
   if(this.hazards.has(hazard))this.hazards.get(hazard)?.parent?.set(at,9);
   else this.hazards.set(hazard,effects.fx.create('teargasAD',[0,0,0],fxTranslation(...at))?.play());
  }
 }
 /** CVehicle::AddDamagedVehicleParticles and CAutomobile::ProcessCarOnFireAndExplode for every car. */
 private updateCars(cars:Iterable<WorldCar>,dt:number){
  const effects=this.effects!,live=new Set<WorldCar>();
  for(const car of cars){
   live.add(car);let state=this.cars.get(car);if(!state){state={matrix:new Float64Array(12)};this.cars.set(car,state);}
   const body=car.car.body,p=body.translation();
   vehicleMatrix(state.matrix,body,p);
   const v=body.linvel(),velocity:FxVec=[v.x,-v.z,v.y],engine=car.car.nativeFramePosition('engine'),dummy:FxVec=engine?[engine.x,engine.y,engine.z]:[0,1.5,.3];
   // CAutomobile::dmgDrawCarCollidingParticles at the last crash, for a car on screen (GetIsOnScreen).
   const crash=car.collisionFx;car.collisionFx=undefined;
   if(crash&&this.visible(p.x,p.y,p.z,3)){const paint=car.assets.colors?.[0];effects.carCollision([crash.position.x,-crash.position.z,crash.position.y],[p.x,-p.z,p.y],[velocity[0]/50,velocity[1]/50,velocity[2]/50],crash.force,paint?[paint[0],paint[1],paint[2]]:[128,128,128],car.contactBrightness(this.dayNight),dt*50);}
    state.overheat=effects.overheat(state.overheat,car.wrecked?0:car.health,car.assets.handling.values.engineType==='E',dummy,state.matrix,velocity,false);
    state.fire=effects.carFire(state.fire,car.onFire,dummy,state.matrix,velocity);
    // cBuoyancy::AddSplashParticles for cars in water (same prt_watersplash path as aircraft).
    for(const splash of car.splashes)effects.statics.prt_watersplash?.addParticle(splash.position,splash.velocity,0,fxPrtMult(1,1,1,.1,.5,1,.2));
    car.splashes.length=0;
   // CAutomobile::PreRender runs AddExhaustParticles for running engines.
   if(!car.wrecked&&(car.occupied||car.autopilot)&&!(car.modelFlags&MODEL_FLAG_NO_EXHAUST)&&this.visible(p.x,p.y,p.z,3)){
    const exhaust=car.car.nativeFramePosition('exhaust');
    if(exhaust)effects.exhaust({camera:toNative(this.camera.position),position:[p.x,-p.z,p.y],matrix:state.matrix,exhaust:[exhaust.x,exhaust.y,exhaust.z],doubleExhaust:(car.modelFlags&MODEL_FLAG_DOUBLE_EXHAUST)!==0,
     moveSpeed:[velocity[0]/50,velocity[1]/50,velocity[2]/50],gasPedal:car.gasPedal,gear:car.gear,frame:this.frame,modelId:car.modelId,brightness:car.contactBrightness(this.dayNight),waterLevel:(x,y)=>this.waterLevel(x,y)});
   }
  }
  for(const [car,state] of this.cars)if(!live.has(car)){state.overheat?.kill();state.fire?.kill();this.cars.delete(car);}
 }
 /** CBike::ProcessControl (0x6b8de8) attaches fire_bike to the engine. Pedal bikes have neither effect. */
 onBikeIgnition?:(bike:WorldBike)=>void;
 private updateBikes(bikes:Iterable<WorldBike>){
  const effects=this.effects!,live=new Set<WorldBike>();
  for(const bike of bikes){
   if(!bike.motorbike||bike.disposed)continue;
   let state=this.bikes.get(bike);
   if(!state){
    if(bike.wrecked||bike.health>=650)continue;
    const frame=bike.assets.model.frames.find(f=>f.name.toLowerCase()==='engine');
    const engine:FxVec=frame?[frame.matrix[12],frame.matrix[13],frame.matrix[14]]:[0,0,0];
    state={matrix:new Float64Array(12),engine};this.bikes.set(bike,state);
   }
   live.add(bike);
   vehicleMatrix(state.matrix,bike.body);
   const velocity=toNative(bike.body.linvel()),previous=state.fire;
   // CQuadBike uses CAutomobile's fire and velocity offset. CBike retains only the clump matrix.
   if(bike.quad)state.fire=effects.carFire(state.fire,bike.onFire,state.engine,state.matrix,velocity);
   else if(bike.onFire){
    if(!state.fire||state.fire.destroyed)state.fire=effects.fx.create('fire_bike',state.engine,state.matrix)?.play();
   }else if(state.fire){state.fire.kill();state.fire=undefined;}
   if(state.fire&&state.fire!==previous)this.onBikeIgnition?.(bike);
   state.overheat=effects.overheat(state.overheat,bike.wrecked?0:bike.health,bike.assets.handling.values.engineType==='E',
    state.engine,state.matrix,velocity,bike.drowning);
  }
  for(const [bike,state] of this.bikes)if(!live.has(bike)){
   if(state.fire)effects.fx.destroy(state.fire);
   if(state.overheat)effects.fx.destroy(state.overheat);
   this.bikes.delete(bike);
  }
 }
  private dust=new Map<WorldPlane,{system?:NativeFxSystem;timeConst:number}>();
 private planes=new Map<WorldPlane,PlaneFx>();
 private aircraftFx(plane:WorldPlane){
  let state=this.planes.get(plane);
  if(!state){state={matrix:new Float64Array(12),systems:[]};this.planes.set(plane,state);}
  return state;
 }
 /** Helicopters (and the Hydra hovering) run DoHeliDustEffect; rotor speed follows the browser throttle. */
 private updateAircraft(planes:Iterable<WorldPlane>){
  const effects=this.effects!,live=new Set<WorldPlane>();
  for(const plane of planes){
   live.add(plane);let state=this.dust.get(plane);if(!state){state={timeConst:0};this.dust.set(plane,state);}
   const p=plane.body.translation(),hover=plane.helicopter||plane.modelId===520&&plane.vtol;
   let groundZ:number|undefined,sand=false;
   if(hover){const hit=this.sim.world.castRayAndGetNormal(new RAPIER.Ray({x:p.x,y:p.y,z:p.z},{x:0,y:-1,z:0}),1000,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
    if(hit){groundZ=p.y-hit.timeOfImpact;const source=this.collisionSources()?.get(hit.collider.handle)?.source,surface=source&&nativeCollisionSurface(source,hit);sand=!!surface&&(this.surfaces?.get(surface.material)?.values.sand??0)!==0;}}
   // CHeli rotor speed 0.1125 of a 0.22 maximum (the Hydra's hover stands in with its throttle).
   const height=effects.heliDust(state,{camera:toNative(this.camera.position),position:[p.x,-p.z,p.y],rotorOn:hover&&plane.health>0&&(plane.helicopter?plane.rotorSpeed:plane.throttle*.22)>=.1125,groundZ,sand,waterLevel:this.waterLevel(p.x,-p.z)});
   // Every 20th frame an aircraft this low raises CEventDanger for the peds within 20 units (30 for the Hydra).
   if(height!==undefined&&this.frame%20===0){const radius=plane.modelId===520?30:20;if(height<radius)this.onDanger?.(plane,radius);}
    // cBuoyancy::AddSplashParticles: FxPrtMult_c(1, 1, 1, 0.1, 0.5, 1, 0.2) on prt_watersplash.
    for(const splash of plane.splashes)effects.statics.prt_watersplash?.addParticle(splash.position,splash.velocity,0,fxPrtMult(1,1,1,.1,.5,1,.2));
    plane.splashes.length=0;
    // ProcessCarOnFireAndExplode: a burning aircraft puts out prt_smoke_huge every other frame, within 2 across (0.7
    // for the RC toys) and drifting up to 1.5 across and 1 up (0.5 and 0.4).
    if(plane.burning&&this.frame%2===0){
     const rc=plane.modelId===464||plane.modelId===465||plane.modelId===501,r=(a:number,b:number)=>a+Math.random()*(b-a),w=rc?.7:2,s=rc?.5:1.5;
     effects.statics.prt_smoke_huge?.addParticle([p.x+r(-w,w),-p.z+r(-w,w),p.y],[r(-s,s),r(-s,s),r(0,rc?.4:1)],0,rc?fxPrtMult(0,0,.15,.4,.3,1,.3):fxPrtMult(0,0,0,.4,1,1,.3));
    }
    // Damaged-aircraft smoke from the engine ejectors (one system per ejector).
    const damage=this.aircraftFx(plane),body=plane.body;
    vehicleMatrix(damage.matrix,body,p);
    const bv=body.linvel(),bvel:FxVec=[bv.x,-bv.z,bv.y],ejectors=plane.engineEjectors?.()??[{x:0,y:0,z:0}];
    while(damage.systems.length<ejectors.length)damage.systems.push({});
    damage.systems.length=ejectors.length;
    const dmatrix=damage.matrix,slots=damage.systems;
    ejectors.forEach((ejector,i)=>{
     const dummy:FxVec=[ejector.x,ejector.y,ejector.z],slot=slots[i];
     slot.overheat=effects.overheat(slot.overheat,plane.health*1.25,false,dummy,dmatrix,bvel,plane.inWater);
     slot.fire=effects.carFire(slot.fire,planeDamageBand(plane.health)==='fire',dummy,dmatrix,bvel);
    });
   }
   for(const [plane,state] of this.dust)if(!live.has(plane)){state.system?.kill();this.dust.delete(plane);}
   for(const [plane,state] of this.planes)if(!live.has(plane)){
    for(const s of state.systems){s.overheat?.kill();s.fire?.kill();}
    state.flashes?.forEach(flash=>flash?.kill());
    this.planes.delete(plane);
   }
  }
  /** Boat spray, stern spray, wake ribbon support and CBoat's owned fire system. */
  private boatDamage=new Map<WorldBoat,BoatFx>();
  onBoatIgnition?:(boat:WorldBoat)=>void;
  private updateBoats(boats:Iterable<WorldBoat>){
   const effects=this.effects!;if(!effects)return;
   const camera=toNative(this.camera.position),live=new Set<WorldBoat>();
   for(const boat of boats){
    live.add(boat);
    for(const splash of boat.splashes)effects.statics.prt_watersplash?.addParticle(splash.position,splash.velocity,0,fxPrtMult(1,1,1,.1,.5,1,.2));
    boat.splashes.length=0;
    const body=boat.body,p=body.translation(),q=new THREE.Quaternion(body.rotation().x,body.rotation().y,body.rotation().z,body.rotation().w);
    const axis=(x:number,y:number,z:number)=>new THREE.Vector3(x,z,-y).applyQuaternion(q);
    const r=axis(1,0,0),f=axis(0,1,0),u=axis(0,0,1);
    const matrix:Float64Array=new Float64Array([r.x,-r.z,r.y,f.x,-f.z,f.y,u.x,-u.z,u.y,p.x,-p.z,p.y]);
    const v=body.linvel(),speedSq=(v.x*v.x+v.y*v.y+v.z*v.z)/2500,b=boat.assets.collision!.bounds;
    effects.boatSplash({matrix,origin:[p.x,-p.z,p.y],boundsMin:[...b.min] as FxVec,boundsMax:[...b.max] as FxVec,
     forward:[f.x,-f.z,f.y],right:[r.x,-r.z,r.y],up:[u.x,-u.z,u.y],speedSq,cameraDist:Math.hypot(p.x-camera[0],-p.z-camera[1])});
    let damage=this.boatDamage.get(boat);if(!damage){damage={matrix:new Float64Array(12),propellers:Array.from({length:2},()=>({matrix:new Float64Array(12)}))};this.boatDamage.set(boat,damage);}
    damage.matrix.set(matrix);
    if(boat.root?.visible!==false){
     const points=boat.propellerPositions?.();
     damage.propellers.forEach((slot,i)=>{const point=points?.[i];if(!point)return;slot.matrix.set(matrix);slot.matrix[9]=point.x;slot.matrix[10]=-point.z;slot.matrix[11]=point.y;slot.system=effects.boatPropeller(slot.system,slot.matrix,boat.submergedInWater,Math.sqrt(speedSq));});
    }
    const stern=boat.fireDummy?.(),burn:FxVec=stern?[stern.x,stern.y,stern.z]:boatFirePosition(boat.modelId);
    const previous=damage.fire;
    damage.fire=effects.boatFire(previous,boat.health,boat.wrecked,burn,damage.matrix);
    if(damage.fire&&damage.fire!==previous)this.onBoatIgnition?.(boat);
   }
   for(const [boat,state] of this.boatDamage)if(!live.has(boat)){state.fire?.kill();for(const slot of state.propellers)slot.system?.kill();this.boatDamage.delete(boat);}
  }
 /** Publishes weather to FX and runs CWeather::AddRain on the same game tick. */
 weather(input:Pick<NativeWeather,'rain'|'wind'|'windDir'|'underwaterness'>,sheltered:boolean){
  const manager=this.manager,effects=this.effects;if(!manager||!effects)return;
  manager.wind=input.wind;manager.windSpeed=input.wind;manager.rain=input.rain;
  const wind=manager.windDir;wind[0]=input.windDir.x;wind[1]=input.windDir.y;wind[2]=input.windDir.z;
  if(sheltered||input.underwaterness>0||this.camera.position.y>900||!effects.needsWeatherParticles(input.rain,input.wind))return;
  const forward=this.camera.getWorldDirection(this.weatherForward);
  effects.weatherParticles(toNative(this.camera.position),toNative(forward),input.rain,input.wind,wind);
 }
  /** Fx_c::Update once per draw with the game time completed since the previous draw. */
  step(dt:number,cars:Iterable<WorldCar>,hazards:readonly GasCanister[],planes:Iterable<WorldPlane>=[],walkers:readonly WadeWalker[]=[],boats:Iterable<WorldBoat>=[],bikes:Iterable<WorldBike>=[]){
   const manager=this.manager;if(!manager||!(dt>0))return;
   this.frame++;this.updateShotParents();this.syncHazards(hazards);this.updateCars(cars,dt);this.updateBikes(bikes);this.updateAircraft(planes);this.updateBoats(boats);this.updateWade(walkers,dt);
  if(this.area){this.area.seconds+=dt;if(this.area.seconds>.2){this.area.system.kill();this.area=undefined;}}
  for(const burst of this.fuel){burst.timer+=dt*1000;if(burst.timer<=200)for(const b of burst.bursts)this.effects!.stepFuelBurst(b,burst.timer);}
  this.fuel=this.fuel.filter(b=>b.timer<=200);
  // Share the camera planes across all looping effects in this update.
  this.refreshFrustum();this.updatingSystems=true;
  try{manager.update(toNative(this.camera.position),dt);}finally{this.updatingSystems=false;}
 }
  /** Wading feet, player plus pedestrians (authored TriggerFootSplash): small
   * splashes while walking through shallow water, one big splash per airborne entry. */
  private wadePlayer={distance:0,wasWet:false};
  private wadePeds=new Map<object,{distance:number;wasWet:boolean;seen:number}>();
  private updateWade(walkers:readonly WadeWalker[],dt:number){
   const effects=this.effects;if(!effects)return;
   for(const walker of walkers){
    let state:{distance:number;wasWet:boolean};
    if(walker.key){
     let entry=this.wadePeds.get(walker.key);
     if(!entry){entry={distance:0,wasWet:false,seen:this.frame};this.wadePeds.set(walker.key,entry);}
     else entry.seen=this.frame;
     state=entry;
    }else state=this.wadePlayer;
    const p=walker.position,level=this.waterLevel(p.x,-p.z),depth=level===undefined?undefined:level-p.y;
    if(waterEntrySplash(state.wasWet,walker.grounded,depth)&&level!==undefined)
     effects.waterSplash([p.x,-p.z,level],'big');
    state.wasWet=depth!==undefined&&depth>.1;
    if(wadeStep(state,dt,walker.speed,walker.grounded,depth))
     effects.waterSplash([p.x,-p.z,p.y+.05],'foot');
   }
   for(const [key,state] of this.wadePeds)if(state.seen!==this.frame)this.wadePeds.delete(key);
  }
  /** Fx_c::Render after the camera is placed; `dayNightBalance` is 1 at night. */
 draw(dayNightBalance:number){this.dayNight=dayNightBalance;this.renderer?.update(this.camera,dayNightBalance);}
 snapshot(){return this.manager?{...this.manager.snapshot(),...this.renderer!.snapshot(),cars:[...this.cars.values()].filter(c=>c.overheat||c.fire).length,hazards:[...this.hazards.values()].filter(Boolean).length,area:this.area?.system.name??null}:{error:this.error??null,loading:true};}
 dispose(){this.disposed=true;this.renderer?.dispose();this.manager?.clear();this.shotParents.clear();this.cars.clear();this.bikes.clear();this.planes.clear();this.dust.clear();this.hazards.clear();this.fireSystems.clear();for(const state of this.boatDamage.values()){state.fire?.kill();for(const slot of state.propellers)slot.system?.kill();}this.boatDamage.clear();}
}
