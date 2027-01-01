import {engineOnFire} from '../simulation/nativeCarDamage';
import {canLeanOut,driveByRayOrigin,passengerCameraPoint,type PassengerCamera,type DriveByFace} from '../simulation/passengerDriveBy';
import {vehicleGunDirection} from './nativeVehicleGun';
import {hunterGunOrigin,tigerGunOrigin,vehicleGunReady,type HunterGunMatrix} from '../simulation/nativeHunterGun';
import {nativeMatrixOf} from '../simulation/recordingBody';
import {isVehicleCollisionPart} from '../simulation/nativeVehicleBody';
import type {VehicleVisibility} from '../simulation/vehicleVisibility';
import {nativeBikeShot,type BikeShotInput} from './nativeBikeShot';
import {driveByAutoAim,type DriveByAimTarget} from './nativeDriveByAim';
import {NativeFixedMachineGuns,aimFixedMachineGun,type FixedGunAimTarget} from '../simulation/nativeFixedMachineGuns';
import {planeGunPosition} from '../simulation/nativePlaneGunPosition';
import {PLANE_GUN_SHAKE,ROCKET_SHAKE} from '../engine/nativePadShakes';
import {THROW_START_CLIP,THROW_CLIP,THROW_SECONDS,npcThrowForce,THROW_START_BLEND,THROW_BLEND,THROW_FORCE_PER_COUNTER,throwClip,throwFireTime,throwFiresNow,throwButtonCounter,type ThrowClip} from './nativeThrowProjectile';
import {Vector3,Quaternion} from 'three';
import {pedPieceAt,pedSphereHit,type PedHitSphere} from '../combat/nativePedHitSpheres';
import {BE_HIT_BLEND_RATE,PED_PIECE} from '../combat/nativeDamageAnim';
import {nativePedType,policeDontCareAboutPedType,sameNonCivilianPedType,type Acquainted} from '../ped/nativeAcquaintance';
import {OCCUPANT_HEAD_LIFT,occupantHeadHit,type SeatedShot} from '../vehicle/nativeDieInCar';
import {isInstantHitGun} from '../ped/bulletProofs';
import {pedCanBeTargettedVehicleWise} from '../ped/nativeVehicleTargeting';
import {inAimRange,type AimCandidate} from '../input/aimAssist';
/** What a seated target rides, by its body: a car, or a script's boat or aircraft (CheckForShootingVehicleOccupant
 * asks only that the line's first hit be a vehicle). */
export interface SeatedVehicle {car:{body:{handle:number;translation():Vec3;rotation():{x:number;y:number;z:number;w:number}}};pedTargetable?:boolean;occupied?:boolean;disposed?:boolean;wrecked?:boolean;driverDead?:boolean;train?:boolean}
/** A seated NPC a bullet can reach: its vehicle, seat index and seat local (native vehicle space). */
export interface SeatedTarget<V extends SeatedVehicle=import('../simulation/WorldCar').WorldCar> {car:V;seat:number;local:Vec3;kind:'traffic'|'motorcyclist'|'police'|'driveby'|'emergency'|'script'|'passenger';
 /** SetPedPositionInCar's turn relative to the vehicle, used until the rendered head node is ready. */
 headingOffset?:number;
 /** A script's ped in its seat: the host's own record of it. */
 rider?:unknown;
 /** Automatic targeting and bullet eligibility are separate pedestrian flags. */
 pedSlot?:number;bike?:boolean;testForShotInVehicle?:boolean;crew?:boolean;neverTargeted?:boolean;canBeShot?:boolean;hidden?:boolean;targetPriority?:boolean;
 /** Its head node in the world (renderer axes), where its view is drawn; else it is taken to be SEATED_HEAD_OFFSET from
  * the seat point. */
 head?:Vec3;
 neck?:Vec3;
 /** CWorld's direct rider collision, sampled lazily from the drawn native skeleton. */
 hitSpheres?:()=>readonly PedHitSphere[]|undefined;
 hitOrigin?:()=>Vec3|undefined;
 /** CPed's crime identity/type remain distinct from the vehicle and from the other people in its seats. */
 crimeVictim?:string;pedType?:string;activeDriveBy?:boolean;
 /** bNoCriticalHits (SET_CHAR_SUFFERS_CRITICAL_HITS off): a head hit does no more than the weapon's damage. */
 noCriticalHits?:boolean}
/** A ped attached to the carrier, but not in its driver or passenger list. */
export interface AttachedTarget extends Omit<SeatedTarget<SeatedVehicle>,'seat'|'local'|'kind'|'headingOffset'|'head'|'bike'|'canBeShot'>{
 kind:'attached';attachmentId:number;rider:object;
 aimOrigin?:Vec3;attachedToBike?:boolean;
 hitBounds:SkinnedPedBulletTarget['bounds'];
 hitSpheres:()=>readonly PedHitSphere[]|undefined;
}
type BulletRiderTarget=SeatedTarget<SeatedVehicle>|AttachedTarget;
/** Where a seated ped's head node sits from its seat point (the car's ped_frontseat), in the car's native axes, for an
 * occupant whose view is not drawn: measured from the drawn CAR_sit pose (0.23 back and 0.62 to 0.70 up across the
 * Landstalker, Greenwood, Voodoo and Sultan). */
export const SEATED_HEAD_OFFSET={x:0,y:-.23,z:.64} as const;
/** FindPlayerEntity/FindPlayerVehicle includes a passenger without giving that vehicle player controls. */
const carriesPlayer=(vehicle:{occupied:boolean;playerPassengerSeat?:number})=>vehicle.occupied||!!vehicle.playerPassengerSeat;
/** A point in a vehicle's native space (x right, y forward, z up) in the world (renderer axes), from its body. */
function seatWorldPoint(vehicle:SeatedVehicle,local:Vec3){
 const b=vehicle.car.body,q=b.rotation(),p=b.translation();
 return new Vector3(local.x,local.z,-local.y).applyQuaternion(new Quaternion(q.x,q.y,q.z,q.w)).add(p as Vector3);
}
export function seatedHeadPoint(target:SeatedTarget<SeatedVehicle>):Vec3{
 if(target.head)return target.head;
 const a=target.headingOffset??0,c=Math.cos(a),s=Math.sin(a),o=SEATED_HEAD_OFFSET,p=target.local;
 return seatWorldPoint(target.car,{x:p.x+o.x*c-o.y*s,y:p.y+o.x*s+o.y*c,z:p.z+o.z});
}
import type {WorldPlane} from '../simulation/WorldPlane';
import {shotgunPelletCount,shotgunPelletFrame,shotgunPelletOffset} from '../simulation/npcGun';
import {planeWeaponRequests} from '../simulation/nativePlaneWeapons';
import {heliWeaponRequests} from '../simulation/nativeHeliWeapons';
import {MISSION_HELI_ATTACK_PLAYER,MISSION_HELI_ATTACK_PLAYER_FLY_AWAY} from '../simulation/nativeHeliAI';
import {PED_ORIGIN_HEIGHT} from '../simulation/nativeSwim';
import {MISSION_PLANE_ATTACK_PLAYER,MISSION_PLANE_ATTACK_PLAYER_POLICE,MISSION_PLANE_DOG_FIGHT_PLAYER} from '../simulation/nativePlaneAI';
import RAPIER from '@dimforge/rapier3d-compat';
import {WeaponInventory} from './Inventory';
import {armedTaskDistanceSq} from '../simulation/nativeArmedTaskAction';
import {THROWN_KINDS,weaponById,type WeaponDefinition} from './catalog';
import {WEAPON_FLAG,hasWeaponFlag,nativeAimOffset,nativeWeaponInfo,nativeWeaponRadiusOnScreen,type NativeWeaponData,type NativeWeaponInfo} from './weaponData';
import type {Simulation} from '../simulation/Simulation';
import type {WorldPedestrians,Pedestrian} from '../simulation/WorldPedestrians';
import type {FleetVehicle,WorldFleet} from '../simulation/WorldFleet';
import type {Vec3} from '../core/math';
import {bulletTyreHit,pushShotVehicle} from './bulletVehicle';
import {HeatSeekLock,pickHeatSeekTarget,evaluateHeatSeekTarget,type HeatSeekCandidate} from './nativeHeatSeeker';
import {CRIME} from '../simulation/nativeWanted';
import {MELEE_MOVE_FLAG,NATIVE_MELEE_COMBOS,NATIVE_PISTOL_WHIP_STAGE,meleeComboFor,playerMeleeMoves} from '../simulation/nativeMelee';
import {PED_SOLVER_GROUPS} from '../simulation/solverGroups';
import {nextChainIndex} from '../combat/meleeChain';
import {playerMeleeDamage,playerMeleeModifier,playerMeleePower} from '../ped/damage';
import {inWhipArc,meleeSphereContact,meleePathClear,meleeCarContacts,meleeColliderContact,meleeObjectContacts,meleeStrikeProbes,type MeleeObjectContact} from '../combat/meleeContact';
import {NativeFireManager,explosionFireCount,type FireTarget,type FireWorld} from '../combat/nativeFire';
import {shotgunBodyContacts} from './shotgunObject';
import {bulletLine,pelletContact,type PelletContact} from './bulletLine';
import {pedBulletBoxHit,type PedBulletIntersection,type SkinnedPedBulletTarget} from './skinnedPedBulletLine';
import {EXPLOSION,NativeExplosionSlots,explosionDirection,explosionFalloff,explosionOnPed,explosionOnVehicle,explosionParams,type ExplosionParams} from '../combat/nativeExplosion';
import type {MeleeSwing,NativeMeleeStage} from '../simulation/nativeMelee';
import {launchVelocity,projectileAirResistance,projectileTuning,stepFallingVelocity,WEAPON_FLARE} from './nativeProjectile';
import {bounceVelocity,molotovArmed,settledElasticity,stepRocketVelocity,type SeekTarget} from './nativeProjectile';
import type {WeaponFxHost} from '../simulation/fx/WorldFx';
import {firstPersonMode,firstPersonHitWithinRange,isRocketMode,usesTargetingButton,type FirstPersonMode} from './nativeFirstPerson';
import {gameFrameUseGun,stepNativeUseGun,stepNativeUseGunAim} from './nativeUseGunStep';
import {areaWeaponAim,type AreaAimOptions} from './nativeAreaAim';
import {GUN_FLASH_START,stepGunFlash} from './nativeGunFlash';
import {NativeMuzzleLights} from './nativeMuzzleLights';
import type {PedShotPose} from './nativeGunshell';
/** How far the player's aimed rounds carry. AUTHORED: weapon.dat's range (30 to 45 units for the pistols and SMGs)
 * ended the crosshair's line and the round short of a target across a street, so a man plainly under the crosshair
 * could not be hit, and the line from the muzzle was drawn to the crosshair's point at that range rather than to the
 * target, off to one side. The player's bullets and the crosshair's line carry at least PLAYER_AIM_REACH; the shotguns
 * keep their own short range, and the AI keeps weapon.dat's. */
export const PLAYER_AIM_REACH=120;
export function playerAimReach(kind:string,info:{weaponRange:number}){return kind==='bullet'?Math.max(info.weaponRange,PLAYER_AIM_REACH):info.weaponRange;}
/** Native handheld IDs usable one-handed from a car (authored set; the gang task is not reversed). */
/** The driver's drive-by weapons: the SMG slot's Uzi, MP5 and Tec-9, the only one RemoveWeaponWhenEnteringVehicle takes up. */
const DRIVEBY_WEAPONS=new Set([28,29,32]);
/** eExplosionType values the weapon system raises (CExplosion::AddExplosion). */
const EXPLOSION_TYPE=EXPLOSION;
/** How the player damaged something, for native crime reporting. */
/** CEventDamage::ReportCriminalEvent's crime by weapon: up to the chainsaw DAMAGED_PED/COP, the rest up to the
 * detonator and the spray can DAMAGE_CAR/COP_CAR (so the dildos, flowers and cane too), anything else (the
 * extinguisher, the parachute) none. */
export function criminalEventCrime(weapon:number,cop:boolean){
 if(weapon<=9)return cop?CRIME.damagedCop:CRIME.damagedPed;
 if(weapon<=40||weapon===41)return cop?CRIME.damageCopCar:CRIME.damageCar;
 return CRIME.none;
}
/** CProjectileInfo::MAX_PROJECTILES. */
const MAX_PROJECTILES=32;
// weapons.col model 363. AddProjectile 6f79b4 keeps the model's existing
// sphere. Its centre is below the model origin along the charge's local up.
const SATCHEL_SPHERE=new RAPIER.Ball(.201000005);
const SATCHEL_CENTRE_Y=-.05451875925;
const IDENTITY={x:0,y:0,z:0,w:1};
export type DamageKind='melee'|'bullet'|'explosion'|'fire'|'spray';
/** A pedestrian hit reported back to the weapon system. */
export interface PedestrianVictim {id:number;officer:boolean;pedType?:string}
export type ShotCreator='ped'|'vehicle'|'remote';
export interface WeaponEffect {id:number;kind:'tracer'|'impact'|'explosion'|'flame'|'gas'|'spray'|'extinguisher';from:Vec3;to:Vec3;life:number;radius:number;}
type SatchelVehicleFrame=(initial:boolean)=>{position:Vec3;rotation:Quaternion;ejected?:boolean}|undefined;
export interface Projectile {id:number;slot?:number;weapon:number;position:Vec3;velocity:Vec3;fuse:number;stuck:boolean;target?:number;owner?:number;
 /** A scripted launcher can track a ped directly, even when that ped rides in a car. */
 pedTarget?:boolean;
 /** Local contact pose. Only object parents release a charge on collision loss. */
 attachment?:{handle:number;offset:Vector3;rotation:Quaternion;objectCollision?:()=>boolean;vehicleFrame?:SatchelVehicleFrame};
 collisionForceDisabled?:boolean;
 turnSpeed?:Vec3;
 rotation?:Quaternion;
 /** The launcher's crime and damage attribution, separate from the body excluded by collision tests. */
 byPlayer:boolean;
 /** Matrix forward for rockets and the tear gas canister's buoyancy samples. */
 forward?:Vec3;
 /** CProjectileInfo::Update clears the FX pointer permanently on water contact. */
 gasFxKilled?:boolean;
 /** CPhysical::m_fElasticity, which Update lowers once a thrown one settles. */
 elasticity?:number;
 /** The projectile type FireProjectile added, where it differs from the weapon's (an unlocked heat-seeker is a rocket). */
 kind?:string;}
/** CBulletInfo: a sniper bullet, with the collider handles and negative occupant keys it has already hit. */
interface SniperBullet {weapon:number;damage:number;position:Vec3;direction:Vec3;destroyAt:number;passed:Set<number>;}
/** Numeric creators are generation-bearing ped collider handles, as in CShotInfo. */
type FireCreator=number|'player'|'world';
/** CShotInfo: native area-effect particles for the flamethrower, spray can and extinguisher. */
export interface AreaShot {weapon:number;origin:Vec3;velocity:Vec3;range:number;remaining:number;executed:boolean;age:number;
 /** CShotInfo::m_pCreator for a ped's shot: its collider (none for the player's). */
 creator?:number;
 /** Where the drawn stream is: it stops at a wall, the shot itself does not. */
 shown?:Vec3;stopped?:boolean;}
const add=(a:Vec3,b:Vec3,s=1):Vec3=>({x:a.x+b.x*s,y:a.y+b.y*s,z:a.z+b.z*s});
const distance=(a:Vec3,b:Vec3)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
/** DoBulletImpact (ARM64 0x6ff7e4–830) measures from the muzzle to the ped's
 * entity origin. Square native Y first (renderer Z), then add X and height. */
function pointBlankDamage(weapon:number,muzzle:Vec3,victim:{position:Vec3;noCriticalHits?:boolean}|BulletRiderTarget|undefined,base:number){
 if(!victim||victim.noCriticalHits||weapon===25||weapon===27)return base;
 const origin='position' in victim?victim.position:victim.hitOrigin?.()??(victim.kind==='attached'?undefined:seatWorldPoint(victim.car,victim.local));
 if(!origin)return base;
 const f=Math.fround,dx=f(f(origin.x)-f(muzzle.x)),dy=f(f(origin.y)-f(muzzle.y)),dz=f(f(origin.z)-f(muzzle.z));
 return f(Math.sqrt(f(dy*dy+f(dx*dx+f(dz*dz)))))<1?150:base;
}
const normalize=(a:Vec3):Vec3=>{const l=Math.hypot(a.x,a.y,a.z)||1;return {x:a.x/l,y:a.y/l,z:a.z/l};};
type PlayerShotLine={start:Vec3;front:Vec3;end:Vec3;muzzle?:Vec3};
type ShotCamera={origin:Vec3;direction:Vec3};
function spreadPoint(point:Vec3,front:Vec3,x:number,y:number){
 const right=normalize({x:-front.z,y:0,z:front.x}),up=normalize({x:-front.y*front.x,y:front.x**2+front.z**2,z:-front.y*front.z});
 return add(add(point,right,x),up,y);
}
/** Native simulation steps are 1/50 s; CShotInfo speeds are per step. */
const NATIVE_STEP=1/50;
// assets/models/coll/weapons.col, TearGas at 0xe0. PreCalcSetup and SimpleCalcBuoyancy
// (0x6c6140, 0x6c6764) start at each minimum and add half the extent twice in float32.
const GAS_RIGHT=[-.08255376666784286,.062446244060993195,.20744624733924866];
const GAS_FORWARD=[-.10616333782672882,.03883667290210724,.1838366836309433];
const GAS_BOTTOM=-.11485578864812851;
/** The weapons that fire through CTaskSimpleUseGun's instant hit. */
const GUN_KINDS:ReadonlySet<string>=new Set(['bullet','shotgun']);
/** The port's stand-in for the gun task's end when a shot is fired without aiming: CTaskSimpleUseGun runs on while the
 * fire button is held, and the port's fire is a press per shot. */
const GUN_TASK_LINGER_MS=300;
// Pistol through the launchers, plus the short-loop and continuous associations.
const usesGunMarkers=(id:number)=>id>=22&&id<=36||gameFrameUseGun(id);
/** CShotInfo::ms_afRandTable: -0.05 to 0.045 in 0.005 steps. */
const randTable=()=>-.05+.005*Math.floor(Math.random()*20);
// DoBulletImpact 0x6ff35c–3c4 checks the vehicle before the hit, including a tyre hit.
const vehicleTrainsSkill=(v:{health:number;canBeDamaged:boolean;wrecked:boolean;proofs?:{bullet:boolean}})=>
 v.health>0&&v.canBeDamaged&&!v.wrecked&&!v.proofs?.bullet;
const rcAircraft=(plane:WorldPlane)=>plane.modelId===464||plane.modelId===465||plane.modelId===501;
// CVehicle::InflictDamage (Android 0x6db9a0–0x6dba04) treats RC aircraft as ordinary vehicles.
function aircraftDestructionCrime(plane:WorldPlane){
 if(rcAircraft(plane))return CRIME.destroyVehicle;
 return plane.helicopter?CRIME.destroyHeli:CRIME.destroyPlane;
}
type PendingStrike={remaining:number;weapon:number;damage:number;move:number;stage:NativeMeleeStage}&(
 {whip:true;target?:undefined}|{whip?:false;target?:number;combo:string}
);
export class WeaponSystem {
 readonly inventory=new WeaponInventory(kind=>this.removeGoggles(kind));
 effects:WeaponEffect[]=[];projectiles:Projectile[]=[];shots:AreaShot[]=[];
 /** WorldFx stops emission when the canister is removed or submerged. */
 get hazards(){return this.projectiles.filter(p=>p.weapon===17&&!p.gasFxKilled);}
 vision:'nightvision'|'infrared'|null=null;parachute=false;
 /** Whether player_parachute.scm flies the parachute (MAIN runs it while CJ carries one). */
 scriptParachute:()=>boolean=()=>false;photoRequested=false;ready=true;aiming=false;
 /** Melee combo chain (melee.dat hit/chain frames): stage and start time. */
 private meleeStage=0;private meleeAt=-10;private meleeWeapon=-1;private meleeCombo?:string;
 /** CTaskSimpleFight's idle time: a melee press with no target makes the fight task with 2000 ms to live, and
  * CTaskSimplePlayerOnFoot::ProcessPed hands a standing player to PlayerControlFighter while it lives. */
 private fightStanceUntilMs=-1;
 get fightStance(){return this.nowMs<this.fightStanceUntilMs;}
 /** CTaskSimpleFight's pending strike: it lands on the move's melee.dat hit frame, from where the player stands then. */
 private strike?:PendingStrike;
 /** A fight turn owns m_fAimingRotation through the swing, including while CJ is in the aimed shuffle. */
 private meleeTurn?:{heading:number;until:number};
 meleeFacing(lockedPed?:number){
  // PISTOLWHIP updates m_fAimingRotation from the gun task's live target (iOS 0x1003ada6c–0x1003adab4).
  if(this.pistolWhipping&&lockedPed!==undefined){
   const target=this.pedestrians()?.pedPosition?.(lockedPed);
   const at=lockedPed<0?this.lockedBike(lockedPed)?.hitOrigin?.():!target?.dead?target?.position:undefined;
   if(at){
    const {x,z}=this.sim.player.position,dx=at.x-x,dz=at.z-z;
    if(dx!==0||dz!==0)return Math.atan2(dx,dz);
   }
  }
  const turn=this.meleeTurn;
  return turn&&this.meleeWeapon===this.inventory.selected&&this.nowMs<turn.until?turn.heading:undefined;
 }
 /** Aborting the attack task discards both the current strike and its buffered command. */
 interruptMelee(){
  const selected=this.inventory.selected;
  if(this.meleeWeapon===selected||this.lastWhipWeapon===selected)this.inventory.cooldown=0;
  this.strike=undefined;
  this.meleeTurn=undefined;
  this.meleeQueued=undefined;
  this.fightStanceUntilMs=-1;
  this.meleeWeapon=-1;
  this.meleeAt=-Infinity;
  this.lastWhipWeapon=undefined;
 }
 /** CTaskSimpleUseGun's last command was PISTOLWHIP while firing stayed active. */
 private lastWhipWeapon?:number;
 get pistolWhipping(){return this.lastWhipWeapon===this.inventory.selected&&this.inventory.cooldown>0;}
 /** GUN_BUTT starts (crouched or standing), using the loaded association's length. */
 onPistolWhip?:(crouched:boolean)=>number|undefined;
 /** The held melee weapon's combo group and its victim clips (FIGHT_HIT_1..3), from the weapon view. */
 meleeClips?:(combo?:string)=>{group?:string;hits?:readonly import('../assets/ifp').NativeAnimation[];durations?:{attacks:readonly number[];ground?:number;moving?:number}}|undefined;
 /** The current pad input may stop a run before the locomotion step updates footMove. */
 meleeRunHeld?:()=>boolean;
 /** An attack press during a move: the next move starts at this one's chain frame. */
 /** The melee weapon a press was queued with, waiting for the move's chain frame. */
 private meleeQueued?:number;
 /** CTaskSimpleThrowProjectile on the player: WEAPON_start_throw, then the throw clip whose fire frame releases the projectile. */
 private throwState?:{clip:typeof THROW_START_CLIP|ThrowClip;elapsed:number;heldMs:number;released:boolean;fired:boolean;spentWeapon?:number;fadeAt?:number};
 /** CPad::GetWeapon this frame (the fire button held). */
 fireHeld=false;
 /** CPed::bFiringWeapon is latched for all scripts in one game frame.
  * Both physics steps can contribute a shot, including one after release. */
 firingWeapon=false;
 /** CPlayerPedData::m_fAttackButtonCounter (set by the throw task at its fire frame; the gun task's growth is a stub). */
 attackButtonCounter=0;
 /** The last throw's CWeapon::Fire force (counter × 0.0375). */
 lastThrowForce=0;
 /** The weapon view plays the throw task's clips on the player. */
 onThrowClip?:(name:string)=>void;
 onThrowAborted?:(name:string)=>void;
 /** The installed throw clips' lengths, from the weapon view. */
 throwClipSeconds?:(name:string)=>number|undefined;
 /** CTaskSimpleThrowProjectile takes its fire offset through the right hand at the release frame. */
 throwOrigin?:(clip:ThrowClip,seconds:number,offset:readonly [number,number,number])=>Vec3|undefined;
 get throwing(){return this.throwState?{clip:this.throwState.clip,fired:this.throwState.fired,heldMs:Math.round(this.throwState.heldMs),released:this.throwState.released}:null;}
 /** CAnimManager::BlendAnimation fades the previous partial association out at the incoming hit's blend rate. */
 fadeThrowOnHit(){const s=this.throwState;if(s)s.fadeAt??=s.elapsed;}
 get fadingThrowPose(){
  const s=this.throwState;
  if(!s?.fadeAt)return undefined;
  const remaining=Math.max(0,1-(s.elapsed-s.fadeAt)*BE_HIT_BLEND_RATE);
  const initialBlend=Math.min(1,s.fadeAt*(s.clip===THROW_START_CLIP?THROW_START_BLEND:THROW_BLEND));
  return {name:s.clip,time:s.elapsed,remaining,initialBlend};
 }
 /** The throwable that has already left CJ's hand during the current follow-through. */
 get throwRecoveryWeapon(){return this.throwState?.spentWeapon;}
 /** CTaskSimpleThrowProjectile::MakeAbortable drops the animation while the world owns any released projectile. */
 interruptThrow(){
  const pending=this.throwState;
  if(!pending)return;
  this.throwState=undefined;
  this.attackButtonCounter=0;
  this.onThrowAborted?.(pending.clip);
 }
 /** What the crosshair rests on while aiming a gun: m_p3rdPersonMouseTarget. With mouse and keys
  * (CCamera::m_bUseMouse3rdPerson), ProcessPlayerWeapon clears any weapon lock each frame, so shots follow the crosshair;
  * Compute3rdPersonMouseTarget is a stub, and the first ped or vehicle on the crosshair ray stands in for it. */
 lock?:{handle:number;position:Vec3};
 private lockCamera?:{origin:Vec3;direction:Vec3};
 /** DRAW_CROSSHAIR (RYDER3's crate throwing): the aiming crosshair drawn whether or not the player aims. */
 forceCrosshair=false;
 /** SET_PHOTO_CAMERA_EFFECT sets bDrawCrossHair to 2. The viewfinder
  * uses cameraCrosshair even after camera.scm removes CJ's camera. */
 photoCameraEffect=false;
 /** CPlayerPed::GetWeaponRadiusOnScreen for the held gun: the crosshair's size and the shot's spread. */
 get crosshairRadius(){const info=this.inventory.info();return info&&info.fire!=='melee'?nativeWeaponRadiusOnScreen(info,this.attackButtonCounter,this.sim.player.crouched):.2;}
 hits=0;explosions=0;aircraftShots=0;private serial=0;
 /** CVehicle::m_nGunFiringTime and m_nProjectileWeaponFiringTime: the guns and the ordnance keep their own clocks. */
 private unguidedShots=new WeakMap<WorldPlane,number>();
 private guidedShots=new WeakMap<WorldPlane,number>();
 private guidedLeft=new WeakSet<WorldPlane>();
 private aircraftScope?:{plane:WorldPlane;lock:HeatSeekLock<number>;red:boolean};
 aircraftLock?:{plane:WorldPlane;target:number;since:number;locked:boolean;point:Vec3};
 private vehicleGunTimes=new WeakMap<object,number>();
 vehicleGunRandom=()=>Math.random();
 private fixedBoatGuns=new WeakMap<object,NativeFixedMachineGuns>();
 fixedGunVolleys=0;
 private planeGunCycles=new WeakMap<object,number>();private planeGunStepSeconds=NATIVE_STEP;
 /** The camera's first-person weapon mode (the sniper, rocket or camera view), set by the caller each frame. */
 firstPerson?:FirstPersonMode;
 /** The heat seeker's lock in its camera (CPlayerPedData's HS missile fields), keyed by vehicle body handle. */
 private hsLock=new HeatSeekLock<number>();private hsCamera=false;
 /** CHeli::pHelis, the police helicopters CHeli::TestSniperCollision checks a sniper bullet against. */
 policeHelis?:()=>Iterable<WorldPlane>;
 onHeliPilotHit?:(heli:WorldPlane,rotationBalance:number)=>void;
 /** CBulletInfo::aBulletInfos: at most eight sniper bullets in flight. */
 private bullets:SniperBullet[]=[];
 lastHand:'right'|'left'='right';
 get leftHand(){return this.lastHand==='left';}
 readonly gunFlash={right:0,left:0};
 private readonly muzzleLights=new NativeMuzzleLights();
 get pointLights(){return this.muzzleLights.pointLights;}
 clearMuzzleLights(){this.muzzleLights.clear();}
 private gunFrameElapsed=0;
 clearGunFlash(){this.gunFlash.right=this.gunFlash.left=0;}
 private gunTask?:{info:NativeWeaponInfo;crouched:boolean;time:number;shot?:ShotCamera;settling?:boolean;alreadyFired?:boolean};
 get gunFiring(){return !!this.gunTask?.shot;}
 get gunPoseTime(){return this.gunTask?.info.type===this.inventory.selected?this.gunTask.time:undefined;}
 /** CPlayerPed::ProcessControl 0x5b6bd0–cfc, 0x5b72bc. The animation
  * drives the barrel even if the button is up or the clip is empty. */
 get minigunSpin(){
  const task=this.gunTask;
  if(!task||task.info.type!==38||this.inventory.selected!==38||task.time>=task.info.loop.end)return undefined;
  return this.fireHeld&&this.inventory.availableRounds&&task.time>=task.info.loop.start?'firing':'idle';
 }
 interruptGunTask(){this.gunTask=undefined;}
 gunBlocked?:(aimWithArm:boolean)=>boolean;
 private blockedGun?:number;
 get gunObstructed(){return this.blockedGun===this.inventory.selected;}
 leftGunBlocked?:()=>boolean;
 muzzle?:(left?:boolean)=>Vec3|undefined;
 handFireOffset?:(offset:readonly [number,number,number])=>Vec3|undefined;
 areaAim?:(camera:ShotCamera)=>AreaAimOptions;
 projectileObstacle?:(collider:RAPIER.Collider,short:boolean)=>boolean;
 /** The untransformed hand bone in world space, before the weapon's muzzle offset. */
 handPosition?:(left:boolean)=>Vec3|undefined;
 /** Native hand rows and ped origin at the currently sampled character pose. */
 vehicleFirePose?:()=>{handMatrix:readonly (readonly number[])[];owner:readonly number[]}|undefined;
 /** Three CGeneral draw values per drive-by ray; engine-wide CRT lifetime is a caller boundary. */
 driveByRandom=()=>Math.floor(Math.random()*32768);
 /** Ordinary player FireInstantHit ignores its unflagged occupied/attached vehicle. Drive-by fire supplies its
  * own unconditional exclusion, and sniper/projectile/area paths keep their separate native rules. */
 instantHitIgnoredBody?:()=>RAPIER.RigidBody|undefined;
 /** The seated NPCs a bullet line can reach (traffic drivers, police crews): seat locals in car space. */
 seatedPeds?:(directOnly?:boolean,bodyHandle?:number)=>readonly SeatedTarget<SeatedVehicle>[];
 attachedPeds?:(forAim?:boolean)=>readonly AttachedTarget[];
 private aimSeatKeys=new WeakMap<SeatedVehicle,Map<number|string,number>>();
 private nextAimSeatKey=-1;
 private seatKey(target:BulletRiderTarget){
  const slot=target.kind==='attached'?`attached:${target.attachmentId}`:target.seat;
  let seats=this.aimSeatKeys.get(target.car);if(!seats){seats=new Map();this.aimSeatKeys.set(target.car,seats);}
  let key=seats.get(slot);if(key===undefined){key=this.nextAimSeatKey--;seats.set(slot,key);}return key;
 }
 // SetWeaponLockOnTarget (0x591ba8–b8) registers the pedestrian.
 // Its deletion clears the reference (0x4b3c04), even if another actor
 // occupies that seat immediately. Bullet tracing still uses seatKey.
 private aimRiderKeys=new WeakMap<object,number>();
 private riderLockKey(target:BulletRiderTarget){
  const rider=target.rider;
  if(!rider||typeof rider!=='object')return this.seatKey(target);
  let key=this.aimRiderKeys.get(rider);
  if(key===undefined){key=this.nextAimSeatKey--;this.aimRiderKeys.set(rider,key);}
  return key;
 }
 appendObjectTargets?:(targets:AimCandidate[])=>void;
 /** The touch camera supplies the active weapon. Android's PedCanBeTargettedVehicleWise
  * (0x5b8fe0) always succeeds. Without it, retain the PC flag query for the same seats. */
 automaticAimTargets(touchWeapon?:Pick<NativeWeaponInfo,'targetRange'|'flags'>):AimCandidate[]{
  const targets:AimCandidate[]=[...(this.pedestrians()?.targets(false,touchWeapon?'lock':'torso')??[])];
  for(const t of this.seatedPeds?.()??[]){
   if(t.neverTargeted||t.car.occupied||t.car.disposed||t.car.wrecked||t.seat===0&&t.car.driverDead)continue;
   if(touchWeapon?t.hidden:!pedCanBeTargettedVehicleWise(true,{bike:t.bike,pedTargetable:t.car.pedTargetable}))continue;
   // TargetWeaponRangeMultiplier triples reach for occupants except class 9.
   targets.push({handle:this.riderLockKey(t),position:{...seatedHeadPoint(t)},crew:t.crew,vehicleBody:t.car.car.body.handle,
    seated:true,pedSlot:t.pedSlot,inTrain:t.car.train,origin:seatWorldPoint(t.car,t.local),neck:t.neck,rangeMultiplier:t.bike?1:3,targetPriority:touchWeapon&&t.targetPriority});
  }
  // Attached characters remain pedestrians. Their support changes the range
  // (0x6fddd8–f4), without assigning a driver's seat or its priority weight.
  if(touchWeapon)for(const t of this.attachedPeds?.(true)??[]){
   if(t.crew||t.neverTargeted||t.hidden||t.car.disposed||t.car.wrecked)continue;
   const origin=t.aimOrigin??t.hitOrigin?.();
   if(!origin)continue;
   targets.push({handle:this.riderLockKey(t),position:t.hitBounds()?.center??origin,origin,neck:t.neck,
    vehicleBody:t.car.car.body.handle,attached:true,pedSlot:t.pedSlot,rangeMultiplier:t.attachedToBike?1:3,
    mission:true,pedType:nativePedType(t.pedType),targetPriority:t.targetPriority});
  }
  this.appendObjectTargets?.(targets);
  if(touchWeapon){
   const p=this.sim.player.position,player={x:p.x,y:p.y+PED_ORIGIN_HEIGHT,z:p.z};
   const arm=hasWeaponFlag(touchWeapon,WEAPON_FLAG.aimWithArm);
   // FindWeaponLockOnTarget visits descending ped slots before objects. A strict
   // score improvement keeps the earlier slot on ties, even across seat changes.
   return targets.filter(c=>inAimRange(player,c,touchWeapon.targetRange,arm))
    .sort((a,b)=>(b.pedSlot??-1)-(a.pedSlot??-1));
  }
  return targets;
 }
 /** A seated ped hit through the window: the host applies CPed damage and CTaskComplexDieInCar. */
 /** damage retains the legacy head-death amount for ambient crews; damageFactor is the weapon amount before
  * forced death, so a retained CPed can spend armour and apply weakness before its death calculation. */
 onSeatedShot?:(target:SeatedTarget<SeatedVehicle>,damage:number,weapon:number,piece?:number,creator?:ShotCreator,damageFactor?:number)=>'hit'|'killed'|undefined;
 onAttachedShot?:(target:AttachedTarget,damage:number,weapon:number,piece:number,creator:ShotCreator)=>'hit'|'killed'|undefined;
 /** Enemy mounted guns share the NPC world/tyre/occupant query, including CJ with his physical collider off. */
 npcSeatedShot?:SeatedShot;
 /** DoBulletImpact and CBulletInfo report contact sound only for a normal facing against the normalized shot. */
 private reportPedBulletHit(point:Vec3,normal:Vec3,direction:Vec3){
  const dot=direction.x*normal.x+direction.y*normal.y+direction.z*normal.z;
  if(dot<0)this.onPedBulletHit?.(point,Math.asin(Math.max(-1,Math.min(1,-dot)))*180/Math.PI);
 }
 /** A transferred vehicle head hit or direct rider hit keeps its native piece and samples health after damage.
  * The callback's result is authoritative: protected riders produce the contact sound without blood. */
 hitNpcSeatedBullet(target:'player'|BulletRiderTarget,contact:{point:Vec3;normal:Vec3;direction:Vec3;piece:number},weapon:number,apply:()=> 'hit'|'killed'|undefined){
  const {point,normal,direction,piece}=contact;
  this.reportPedBulletHit(point,normal,direction);
  const result=apply();
  if(result)this.fx?.bulletHit({point,normal,collider:target==='player'?this.sim.playerCollider.handle:this.seatKey(target),ped:{head:piece===9,dead:result==='killed'}},weapon>=25&&weapon<=27?4:8);
  return result;
 }
 /** FireInstantHit (Android 0x6fb020–50) calls DoBulletImpact per contacting pellet. The single
  * accumulated damage event must not collapse UpdateStatsWhenWeaponHit (0x6ff3ec) into one hit. */
 private trainHits(weapon:number,count:number){
  for(let i=0;i<count;i++)this.onHit?.(weapon);
 }
 private damageSeated(target:BulletRiderTarget,damage:number,weapon:number,sniper=false,piece=9,creator:ShotCreator='ped',trainingHits=1,lockTraining?:boolean){
  // DoBulletImpact 0x6ff318–324 tests health before the damage event (including vest/proof checks).
  // Seats without a readable CPed health value still rely on the host's accepted hit.
  const health=sniper?undefined:(target.rider as {health?:number}|undefined)?.health;
  const result=target.kind==='attached'?this.onAttachedShot?.(target,damage,weapon,piece,creator):
   this.onSeatedShot?.(target,WeaponSystem.occupantDamage(target,damage,weapon,piece),weapon,piece,creator,damage);
  if(result)this.reportSeatedHit(target,weapon,creator,result,sniper?'sniper':'normal');
  if(creator==='ped'&&(lockTraining??(!target.crew&&(health===undefined?!!result:health>0))))this.trainHits(weapon,trainingHits);
  return result;
 }
 private reportSeatedHit(target:BulletRiderTarget,weapon:number,creator:ShotCreator,result:'hit'|'killed',shot?:'sniper'|'normal'){
  this.hits++;const cop=target.kind==='police'||target.pedType?.toUpperCase()==='COP',victim=target.crimeVictim??`seat:${this.seatKey(target)}`,dontCare=policeDontCareAboutPedType(target.pedType);
  // GenerateDamageEvent reports DAMAGED_PED, DoBulletImpact adds DAMAGE_CAR (CBulletInfo has a cop variant),
  // and CEventDamage queues its weapon/type-specific criminal event. The immediate calls have no cop variant otherwise.
  if(creator==='ped')this.onCrime?.(CRIME.damagedPed,victim,false,dontCare);
  const queued=criminalEventCrime(weapon,cop);
  // GenerateDamageEvent skips EventGroup::Add for a surviving TASK_SIMPLE_GANG_DRIVEBY victim.
  // IsCriminalEvent accepts a vehicle whose driver is CJ. A remotely controlled vehicle with no CJ driver is not
  // a criminal source; the two immediate reports above/below require an actual player-ped creator.
  if(creator!=='remote'&&queued!==CRIME.none&&(!target.activeDriveBy||result==='killed'))this.onCrime?.(queued,victim,true,dontCare);
  if(shot&&creator==='ped')this.onCrime?.(shot==='sniper'&&cop?CRIME.damageCopCar:CRIME.damageCar,victim,false,dontCare);
 }
 /** CWorld::ProcessLineOfSightSectorList's bIncludeBikers path: these ped spheres can precede any vehicle hit. */
 bikerHit(source:Vec3,direction:Vec3,range:number,except?:unknown,passed?:ReadonlySet<number>){
  const own=except as {handle?:number;car?:{body?:{handle:number}}}|undefined,ownHandle=own?.car?.body?.handle??own?.handle;
  let nearest:ReturnType<typeof pedSphereHit>&{target:SeatedTarget<SeatedVehicle>}|undefined;
  for(const target of this.seatedPeds?.(true)??[]){
   if(!(target.testForShotInVehicle??target.bike)||target.canBeShot===false||target.car.disposed||target.car.wrecked||target.car.car.body.handle===ownHandle||passed?.has(this.seatKey(target)))continue;
   const spheres=target.hitSpheres?.();if(!spheres)continue;
   const hit=pedSphereHit(source,direction,nearest?.t??range,spheres);if(hit&&(!nearest||hit.t<nearest.t))nearest={...hit,target};
  }
  return nearest;
 }
 /** CWorld also tests the skinned model of a ped with m_pAttachedTo, independently of the carrier's seats. */
 directRiderHit(source:Vec3,direction:Vec3,range:number,except?:unknown,passed?:ReadonlySet<number>,shooter?:object){
  let nearest:ReturnType<typeof pedSphereHit>&{target:BulletRiderTarget}|undefined=this.bikerHit(source,direction,range,except,passed);
  for(const target of this.attachedPeds?.()??[]){
   if(target.rider===shooter||target.car.disposed||target.car.wrecked||passed?.has(this.seatKey(target)))continue;
   const limit=nearest?.t??range,bounds=target.hitBounds();
   if(!bounds||!pedBulletBoxHit(source,direction,limit,bounds))continue;
   const spheres=target.hitSpheres(),hit=spheres&&pedSphereHit(source,direction,limit,spheres);
   if(hit&&(!nearest||hit.t<nearest.t))nearest={...hit,target};
  }
  return nearest;
 }
 /** CWeapon::CheckForShootingVehicleOccupant (iOS 0x100498190): with the line's first hit a car (`hitBody`), the
  * nearest of that car's occupants whose head sphere the line enters within `range`, with the entry distance. The
  * shooter's own car (`except`) is never one. */
 seatedHit(source:Vec3,direction:Vec3,range:number,hitBody:unknown,except?:unknown,passed?:ReadonlySet<number>){
  // Bodies by handle: Rapier's collider.parent() may hand back a fresh wrapper for the same body.
  const hit=(hitBody as {handle?:number}|undefined)?.handle;if(hit===undefined)return undefined;
  const own=(except as {handle?:number;car?:{body?:{handle:number}}}|undefined);const ownHandle=own?.car?.body?.handle??own?.handle;
  if(hit===ownHandle)return undefined;
  const targets=(this.seatedPeds?.(false,hit)??[]).filter(t=>t.canBeShot!==false&&t.car.car.body.handle===hit&&(!passed||!passed.has(this.seatKey(t))));
  const heads=targets.map(t=>{const h=seatedHeadPoint(t);return {x:h.x,y:h.y+OCCUPANT_HEAD_LIFT,z:h.z};});
  const found=occupantHeadHit(source,direction,heads,range);
  return found&&{target:targets[found.index],t:found.t};
 }
 /** The windscreen part of CheckForShootingVehicleOccupant runs once for the
  * first vehicle on a fired line, even when no head was hit. Aim queries stay read-only. */
 private shootWindscreen(source:Vec3,direction:Vec3,range:number,body:number|undefined){
  if(body===undefined)return;
  for(const car of this.fleet()?.cars??[])if(car.car.body.handle===body){
   car.shootWindscreen(source,direction,range);
   return;
  }
 }
 /** The damage a head hit on an occupant does: CPedDamageResponseCalculator::ComputeWillForceDeath kills outright with an
  * instant-hit gun unless the ped is spared critical hits. */
 static occupantDamage(target:Pick<SeatedTarget<SeatedVehicle>,'noCriticalHits'>,damage:number,weapon:number,piece=9){return piece===9&&!target.noCriticalHits&&isInstantHitGun(weapon)?Math.max(damage,1000):damage;}
 /** CAECollisionAudioEntity::ReportBulletHit: the struck collider, the hit point and asin(-dir·normal) in degrees. */
 onBulletHit?:(hit:RAPIER.RayColliderIntersection,point:Vec3,angle:number,vehicleHint?:boolean)=>void;
 /** A seated ped has no enabled collider of its own; its transferred contact still uses SURFACE_PED. */
 onPedBulletHit?:(point:Vec3,angle:number)=>void;
 /** FireOneInstantHitRound's missed-line water fallback: SURFACE_WATER_SHALLOW, at the sampled surface. */
 onWaterBulletHit?:(point:Vec3)=>void;
 /** DoBulletImpact / CBulletInfo::Update with a player ped creator; the world checks ENTITY_TYPE_BUILDING. */
 onPlayerBulletImpact?:(collider:number)=>void;
 /** AE_MISSILE_LOCK, once per guided update targeting the player's vehicle. */
 onMissileLock?:()=>void;
 /** CPed::bInVehicle is independent of collision, e.g. while attached to a moving object. */
 playerInVehicle?:()=>boolean;
 onSound?:(event:import('../assets/nativeCombatAudio').CombatSound,weapon:number,position:Vec3,source?:import('../audio/native/NativeAudioEngine').NativeCombatSource,shooter?:{id:string;position:()=>Vec3|undefined})=>void;
 private reloadSoundId=-1;private reloadSoundA=false;private reloadSoundB=false;
 onUse?:(w:WeaponDefinition)=>void;
 /** CWeapon::TakePhotograph counts the accepted shutter press before checking subjects. */
 onPhotograph?:()=>void;
 onFireStarted?:()=>void;
 /** Water surface height at a native x/y, when there is water there. */
 waterLevel?:(x:number,y:number,z?:number,touchingWater?:boolean)=>number|undefined;
 waterLevelNoWaves?:(x:number,y:number,z:number)=>number|undefined;
 /** TriggerExplosion's object pass, for the scene's OBJECT.DAT props. Renderer-frame point. */
 onExplosion?:(point:Vec3,params:ExplosionParams,byPlayer:boolean)=>void;
 /** The active game camera, including fixed shots and free look when no weapon is aimed. */
 cameraPosition?:()=>Vec3;
 /** CCamera::CamShake from an explosion (normally 0.6, a molotov 0.2, at its point) and CamShakeNoPos from a sniper shot (0.2). */
 onCamShake?:(strength:number,from?:Vec3)=>void;
 /** CPad::StartShake_Distance for the player's pad: an explosion's (300 ms at 128) and the player's own shot's (240 at
  * 128), felt within 70 units of the camera. */
 onPadShake?:(time:number,frequency:number,from:Vec3)=>void;
 /** CPad::StartShake for the player's pad, whatever the distance: an aircraft's guns and rockets. */
 onMountedRecoil?:(horizontal:number,vertical:number)=>void;
 onPadShakeDirect?:(time:number,frequency:number)=>void;
 /** CExplosion::AddExplosion's CShadows::AddPermanentShadow scorch, for every explosion. */
 onScorch?:(point:Vec3)=>void;
 /** DoBulletImpact on a prop. The host returns the number of skill-eligible contacts
  * sampled before each ObjectDamage, which can remove the prop partway through a shell. */
 onObjectShot?:(hit:RAPIER.RayColliderIntersection,point:Vec3,incremental:boolean,sniper:boolean,weapon:number,byPlayer?:boolean,pelletHits?:readonly PelletContact[],lockTraining?:boolean)=>number|void;
 /** DoBulletImpact 0x6ff2ec–f4 tests the shooter's registered target for practice.
  * Return undefined to use the actual victim, including a direct hit on the locked prop. */
 lockedTargetTrains?:(hitColliderHandle?:number)=>boolean|undefined;
 onObjectFireDamage?:FireWorld['damageObjects'];
 onMeleeCarImpact?:(point:Vec3,normal:Vec3)=>void;
 meleeRiders?:()=>Iterable<SeatedTarget<SeatedVehicle>>;
 private lockedBike(handle:number){
  return this.seatedPeds?.().find(t=>t.bike&&this.riderLockKey(t)===handle);
 }
 private canWhipRider(feet:Vec3,heading:number,locked?:number){
  if(locked!==undefined&&locked>=0&&this.pedestrians()?.pedPosition?.(locked))return false;
  const targets=locked!==undefined&&locked<0?[this.lockedBike(locked)]:this.meleeRiders?.();
  if(!targets)return false;
  const sin=Math.sin(heading),cos=Math.cos(heading),base=feet.y+PED_ORIGIN_HEIGHT;
  for(const t of targets){
   const q=t?.hitOrigin?.(),head=t?.head;
   if(q&&head&&head.y>base&&head.y<base+1.5&&inWhipArc(q.x-feet.x,q.z-feet.z,sin,cos))return true;
  }
  return false;
 }
 meleeVehicles?:()=>readonly (FleetVehicle|undefined)[];
 meleeAttachedTo?:(vehicle:FleetVehicle)=>boolean;
 playerBuild?:()=>{fat:number;muscle:number}|undefined;
 onMeleeGlass?:(probe:Vec3,radius:number)=>void;
 isMeleeObject?:(collider:number)=>boolean;
 /** FightHitObj receives the original move byte. Return true for an object contact even when proofed. */
 onMeleeObject?:(hit:MeleeObjectContact,base:number,weapon:number)=>boolean;
 /** FightStrike's quiet event is independent of audible playback and damage acceptance. */
 onMeleeNoise?:(level:40|55,position:Vec3)=>void;
 onMeleeSwing?:(w:WeaponDefinition,swing:MeleeSwing,combo?:string)=>void;
 onHit?:(weapon:number)=>void;
 /** CCrime::ReportCrime (`queued` false) and CWanted::RegisterCrime from CEventDamage::ReportCriminalEvent (`queued` true). */
 onCrime?:(type:number,victim:string|undefined,queued?:boolean,dontCare?:boolean)=>void;
 /** CTaskSimpleStealthKill (keepTargetAlive): the attacker's KILL_Knife_Player sequence. */
 stealth?:{id:number;remaining:number;target:()=>Vec3|undefined};
 /** Seconds the KILL_Partial ready pose has been held on the current victim. */
 stealthReady=0;private stealthCandidate?:number;
 onStealth?:(seconds:number)=>void;
 onStealthAborted?:()=>void;
 stealthClipSeconds=2.67;
 interruptStealth(){
  const active=this.stealth;
  this.stealth=undefined;
  this.stealthReady=0;this.stealthCandidate=undefined;
  if(active)this.onStealthAborted?.();
 }
 /** CTaskSimpleStealthKill applies its shift in the attacker's local forward axis, through the ped's motion step. */
 stealthMotion(dt:number){
  const target=this.stealth?.target();if(!target)return;
  const p=this.sim.player.position,dx=target.x-p.x,dz=target.z-p.z;
  const gap=Math.hypot(dx,target.y-p.y,dz)-1;
  const shift=Math.abs(gap)>.02?Math.min(.05*dt/NATIVE_STEP,gap):0;
  return {facing:undefined,meleeFacing:Math.atan2(dx,dz),animationMotion:{x:0,z:shift},animationMotionSpace:'actor' as const};
 }
 /** Pending goggles_put_on animation before vision toggles. */
 goggles?:{kind:'nightvision'|'infrared';remaining:number;putOn:boolean};
 gogglesClipSeconds=.8;
 private wornGoggles?:'nightvision'|'infrared';
 /** GiveWeapon (5873d0–f0) removes the old model on a slot-11 replacement.
  * RemoveGogglesModel (58d908–95c) only clears the worn model's own effect. */
 private removeGoggles(kind:'nightvision'|'infrared'){
  if(this.goggles?.kind===kind)this.goggles=undefined;
  if(this.wornGoggles===kind){this.setVisionEffect(kind,false);this.wornGoggles=undefined;}
 }
 /** CPostEffects::SetNightVision and SetInfraredVision (iOS 0x100384da8, 0x100384dcc), as SET_NIGHT_VISION and
  * SET_INFRARED_VISION call them: on sets the one and clears the other; off clears only the one. */
 setVisionEffect(kind:'nightvision'|'infrared',on:boolean){if(on)this.vision=kind;else if(this.vision===kind)this.vision=null;}
 /** PLAYER_TAKE_OFF_GOGGLES (iOS 0x1002056d8): with goggles on, `animate` runs CTaskComplexUseGoggles (the clip, then
  * TakeOffGoggles) unless a clip is already running; otherwise CPed::TakeOffGoggles at once. */
 takeOffGoggles(animate:boolean){
  if(animate){if(this.vision&&!this.goggles)this.goggles={kind:this.vision,remaining:this.gogglesClipSeconds,putOn:false};}
  else{this.vision=null;this.goggles=undefined;this.wornGoggles=undefined;}
 }
 /** The player's move blend ratio and sprint state, from the movement associations. */
 playerMove?:()=>{blendRatio:number;sprinting:boolean}|undefined;
 /** ProcessPlayerWeapon's KILL_Partial gate: the target button held with a weapon whose anim group is loaded (only the
  * knife's row names one, stealth_kn), a move blend ratio under 1.9, no sprint and no attack task running. */
 stealthTarget(){
  const info=this.inventory.info();if(!this.aiming||this.stealth||!info||info.animGroup!=='stealth_kn'||this.sim.player.health<=0||!this.sim.player.grounded)return undefined;
  const move=this.playerMove?.();if(move?move.blendRatio>=1.9||move.sprinting:this.sim.player.speed>=3)return undefined;
  // No attack task running: CTaskSimpleFight lives 2000 ms after a swing (fightStance), not just the swing itself.
  if(this.strike||this.inventory.cooldown>0||this.fightStance)return undefined;
  return this.pedestrians()?.stealthTarget?.(this.sim.player.position,this.lockCamera);
 }
 /** FIRE_SINGLE_BULLET's FireOneInstantHitRound: CBulletTraces::AddTrace(start, end, 0.02, 750, 150) and no gunshot
  * particles or impact effect. */
 singleRound(from:Vec3,to:Vec3){this.tracer(from,to,'aircraft',.75);}
 /** FireOneInstantHitRound: anonymous WEAPON_UZI_DRIVEBY damage to living peds, MICRO_UZI to vehicles.
  * No held-weapon ammo, player crime/skill credit, gunshot particles or DoBulletImpact blood. */
 fireInstantHitRound(from:Vec3,to:Vec3,intensity:number){
  this.muzzleLights.round(from);
  const direction=new Vector3(to.x-from.x,to.y-from.y,to.z-from.z),range=direction.length();if(!(range>0&&Number.isFinite(range)))return;
  // Android FireOneInstantHitRound (0x7013b4–0x7013ec) checks see-through surfaces.
  // Ordinary weapon traces use the separate shoot-through flag.
  direction.divideScalar(range);const crowd=this.pedestrians(),options={isShootThrough:(hit:RAPIER.RayColliderIntersection)=>!!this.fx?.isSeeThrough?.(hit)};
  const hit:PedBulletIntersection|null|undefined=crowd?.bulletLine?crowd.bulletLine(from,direction,range,options):bulletLine(this.sim.world,from,direction,range,options),end=new Vector3(from.x,from.y,from.z).addScaledVector(direction,hit?.timeOfImpact??range);
  this.singleRound(from,end);
  if(!hit){const water=this.waterLevel?.(to.x,-to.z,to.y+10,true);if(water!==undefined)this.onWaterBulletHit?.({x:to.x,y:water,z:to.z});return;}
  let ped=false,vehicle=false;
  try{
   if(hit.collider.handle===this.sim.playerCollider.handle){ped=true;if(this.sim.player.health>0)this.sim.damagePlayer(intensity,false,{weapon:52,from});return;}
   if(crowd?.instantHitRound?.(hit.collider.handle,intensity,{x:direction.x,z:direction.z},end,hit.pedPiece)){ped=true;return;}
   const fleet=this.fleet(),body=hit.collider.parent()?.handle;
   const car=[...fleet?.cars??[]].find(c=>c.car.body.handle===body);
   if(car){vehicle=true;car.damage(intensity,undefined,false,undefined,{weapon:28,byPlayer:false,by:null});this.releaseExplosions();return;}
   for(const target of [...fleet?.boats??[],...fleet?.bikes??[]])if(target.body.handle===body){vehicle=true;target.damage(intensity,undefined,false,undefined,{weapon:28,byPlayer:false,by:null});return;}
   const plane=[...fleet?.planes??[]].find(p=>p.body.handle===body);if(plane){vehicle=true;if(plane.damage(intensity,28,false,null)&&!plane.bombTimerMs)this.aircraftExplosion(plane,false);return;}
   vehicle=[...fleet?.trains??[]].some(t=>t.body.handle===body);
   if(!crowd?.instantHitRound)ped=!!crowd?.damageCollider(hit.collider.handle,intensity,direction,'bullet',{weapon:52,point:end,piece:hit.pedPiece,noSource:true,byPlayer:false});
  }finally{
   if(ped)this.reportPedBulletHit(end,hit.normal,direction);
   else{const dot=direction.x*hit.normal.x+direction.y*hit.normal.y+direction.z*hit.normal.z;if(dot<0)this.onBulletHit?.(hit,end,Math.asin(Math.max(-1,Math.min(1,-dot)))*180/Math.PI,vehicle);}
  }
 }
 npcShot(from:Vec3,to:Vec3,weapon=22,hit=true,pose?:PedShotPose){
  const loop=this.native&&nativeWeaponInfo(this.native,weapon,1)?.loop;
  if(this.muzzleLights.instantHit(weapon,from,loop)&&this.fx){
   const direction=normalize(add(pose?.aim??to,pose?.start??from,-1));
   this.fx.gunshot(from,direction,weapon,false,pose?{ped:pose}:undefined);
  }
  this.tracer(from,to,'ped',.09);if(hit)this.effect('impact',to);
 }
 /** Native FX (effects.fxp); the sphere effects remain as the fallback while it loads or when it is unavailable. */
 fx?:WeaponFxHost;
  constructor(readonly sim:Simulation,private pedestrians:()=>({damageCollider(handle:number,damage:number,direction:{x:number;z:number},kind?:DamageKind,hit?:{weapon?:number;point?:Vec3;piece?:number;noSource?:boolean;byPlayer?:boolean;sourcePed?:Pedestrian;aimed?:boolean}):boolean|PedestrianVictim}&Pick<WorldPedestrians,'targets'|'frighten'>&Partial<Pick<WorldPedestrians,'stealthTarget'|'stealthKill'|'gunShot'|'mountedGunShot'|'pedPosition'|'scanPeds'|'projectilePedSource'|'projectilePedOrigin'|'bulletLine'|'bulletImpact'|'bodyHandles'|'trainsSkill'|'instantHitRound'|'driveByAimCandidates'|'groundMeleeTarget'|'standingMeleeHeading'|'canPistolWhip'|'meleePedContacts'|'tryPedMeleeBlock'>>)|undefined,private fleet:()=>(Pick<WorldFleet,'cars'|'boats'>&Partial<Pick<WorldFleet,'planes'|'bikes'|'trains'|'useDetonator'|'vehicleSlot'>>)|undefined){}
 installNative(data:NativeWeaponData){this.inventory.installNative(data);}
 get native(){return this.inventory.native;}
 /** AddProjectile (Android 0x6f78a8) reuses the first free slot. Update and detonation visit slots in order. */
 private addProjectile(p:Projectile){
  let slot=0;
  while(slot<this.projectiles.length&&(this.projectiles[slot].slot??slot)===slot)slot++;
  p.slot=slot;
  this.projectiles.splice(slot,0,p);
 }
 /** CProjectileInfo::RemoveAllProjectiles: every grenade, rocket and satchel in flight or stuck is gone, unexploded. */
 removeAllProjectiles(){this.projectiles=[];this.flareTarget=undefined;}
 /** CProjectileInfo::AddProjectile of WEAPON_ROCKET_HS from something that is not a ped or a vehicle (a SAM site):
  * the site's matrix forward is the sum of its forward and up vectors (0x53ae8c).
  * It stays a guided projectile even if its vehicle or jetpack target disappears. */
 launchHeatSeeker(origin:Vec3,direction:Vec3,target:number|undefined){
  if(this.projectiles.length>=MAX_PROJECTILES)return false;
  const forward={...direction},kind='guided';
  this.addProjectile({id:this.serial++,weapon:36,position:{...origin},velocity:launchVelocity(kind,forward),fuse:projectileTuning(kind).fuse,stuck:false,target,kind,owner:-1,forward,byPlayer:false});
  return true;
 }
 snapshot(){return {...this.inventory.snapshot(),throwing:this.throwing,attackButtonCounter:+this.attackButtonCounter.toFixed(3),lastThrowForce:+this.lastThrowForce.toFixed(4),native:!!this.native,ready:this.ready,aircraftShots:this.aircraftShots,fixedGunVolleys:this.fixedGunVolleys,hits:this.hits,explosions:this.explosions,projectiles:this.projectiles.length,bullets:this.bullets.length,hazards:this.hazards.length,aircraftLock:this.aircraftLock?{target:this.aircraftLock.target,locked:this.aircraftLock.locked}:null,heatSeek:{target:this.hsLock.marked??null,locked:this.hsLock.locked(this.nowMs)},fires:this.fires.active.length,pedFires:this.fires.active.flatMap(f=>f.target?.kind==='ped'?[f.target.key as number]:[]),areaShots:this.shots.length,shotProbe:this.shots.slice(-3).map(s=>({o:[+s.origin.x.toFixed(2),+s.origin.y.toFixed(2),+s.origin.z.toFixed(2)],v:+Math.hypot(s.velocity.x,s.velocity.y,s.velocity.z).toFixed(2),range:s.range,executed:s.executed,age:+s.age.toFixed(2)})),hand:this.lastHand,lock:this.lock?.handle??null,satchels:this.projectiles.filter(p=>p.weapon===39).length,vision:this.vision,parachute:this.parachute};}
 /** Every bullet line, as CWeapon's instant-hit fire hands it to CBirds::HandleGunShot. */
 onBulletLine?:(from:Vec3,to:Vec3)=>void;
 /** CBulletTraces::AddTrace for a bullet line: `player` and `ped` shots take the weapon wrapper (0x726AF0), aircraft guns
  * FireOneInstantHitRound's heavier streak. */
 onTrace?:(from:Vec3,to:Vec3,source:'player'|'ped'|'aircraft')=>void;
 /** CWorld::SprayPaintWorld for a spray-can shot at a native point, and the chime when it finished a tag. */
 onSprayPaint?:(point:[number,number,number],radius:number)=>{state:'notFound'|'discovered'|'painted';direction:readonly [number,number,number]}|undefined;onSprayPainted?:()=>void;
 private tracer(from:Vec3,to:Vec3,source:'player'|'ped'|'aircraft',life:number){this.onTrace?.(from,to,source);this.effect('tracer',from,to,life);}
 private effect(kind:WeaponEffect['kind'],from:Vec3,to=from,life=.12,radius=.1){if(kind==='tracer')this.onBulletLine?.(from,to);this.effects.push({id:this.serial++,kind,from:{...from},to:{...to},life,radius});if(this.effects.length>128)this.effects.shift();}
 /** CPlayerPed::ProcessControl on WeaponJustDown: the sniper rifle or a rocket launcher pressed outside its camera
  * weapon mode, or out of ammo in it, clicks (AE_FRONTEND_FIRE_FAIL_SNIPERRIFFLE 41 / _ROCKET 42). */
 fireFailEvent(){
  const id=this.inventory.selected;if(id!==34&&id!==35&&id!==36)return undefined;
  const info=this.inventory.info(),mode=info?firstPersonMode(id,info):undefined,ammo=this.inventory.ammo.get(id);
  const outOfAmmo=!ammo||ammo.clip<=0&&ammo.reserve<=0;
  if(mode&&this.firstPerson===mode&&!outOfAmmo)return undefined;
  return id===34?41:42;
 }
 /** The bullet line test along `direction`, for probes: the distance to what a shot there would hit. */
 lineOfFire(from:Vec3,direction:Vec3,range:number){return this.ray(from,direction,range)?.timeOfImpact;}
 /** NPC car guns share the animated-ped trace, excluding their carrier while retaining CJ's on-foot body. */
 npcBulletLine(from:Vec3,direction:Vec3,range:number,body:RAPIER.RigidBody){return this.ray(from,direction,range,body,undefined,false);}
 /** CWeapon's line tests pass doShootThroughCheck, so a shoot-through face (a chain-link fence) is flown through. */
 private ray(from:Vec3,direction:Vec3,range:number,body:RAPIER.RigidBody|null=this.sim.playerBody,filter?:(c:RAPIER.Collider)=>boolean,byPlayer=true):PedBulletIntersection|null|undefined{
  const options={isShootThrough:(hit:RAPIER.RayColliderIntersection)=>!!this.fx?.isShootThrough?.(hit),excludeCollider:byPlayer?this.sim.playerCollider:undefined,excludeBody:body??undefined,filter},crowd=this.pedestrians();
  if(crowd?.bulletLine)return crowd.bulletLine(from,direction,range,options);
  return bulletLine(this.sim.world,from,direction,range,options);
 }
 /** CTaskSimplePlayerOnFire's timer: when the player's current fire started, in game milliseconds. */
 private playerFireSince?:number;
 /** Whether the last damage() hit trains the weapon skill (see DoBulletImpact). */
 private hitTrains=false;
 private damage(handle:number,amount:number,direction:Vec3,explosive=false,kind:DamageKind=explosive?'explosion':'bullet',hit?:{weapon?:number;point?:Vec3;piece?:number;fight?:import('../combat/nativeDamageAnim').MeleeFight;pistolWhip?:boolean;push?:{x:number;z:number};byPlayer?:boolean;sourcePed?:Pedestrian;sniper?:boolean;creator?:ShotCreator;sourceVehicle?:object}){
  // CWeapon::DoBulletImpact's test before CStats::UpdateStatsWhenWeaponHit, taken before the damage lands: a ped alive
  // and not in the player's group, a vehicle that can be damaged, is not bullet-proof and is not wrecked.
  this.hitTrains=false;
  const crowd=this.pedestrians();if(crowd?.trainsSkill)this.hitTrains=crowd.trainsSkill(handle);
  // The weapon id and hit point feed CEventDamage::ComputeAnim for pedestrians.
  // A vehicle or remote source has no CPlayerPedData free-aim bit.
  const aimed=kind==='bullet'&&this.aiming&&hit?.byPlayer!==false&&(hit?.creator??'ped')==='ped';
  const victim=crowd?.damageCollider(handle,amount,direction,kind,aimed?{...hit,aimed}:hit);
  if(victim){
   this.hits++;
   if(typeof victim==='object'){
    const id=`ped:${victim.id}`,cop=victim.pedType!==undefined?victim.pedType.toUpperCase()==='COP':victim.officer,creator=hit?.creator??'ped';
    const dontCare=victim.pedType!==undefined?policeDontCareAboutPedType(victim.pedType):undefined;
    const report=(type:number,queued=false)=>{if(dontCare!==undefined)this.onCrime?.(type,id,queued,dontCare);else if(queued)this.onCrime?.(type,id,true);else this.onCrime?.(type,id);};
    if(hit?.byPlayer!==false&&(kind==='melee'||kind==='bullet'||kind==='spray')){
     // GenerateDamageEvent reports DAMAGED_PED and adds the criminal event before the caller's impact report.
     if(creator==='ped')report(CRIME.damagedPed);
     const queued=criminalEventCrime(hit?.weapon??(kind==='melee'?0:kind==='spray'?41:22),cop);
     if(creator!=='remote'&&queued!==CRIME.none)report(queued,true);
     if(kind==='bullet'&&creator==='ped')report(hit?.sniper&&cop?CRIME.damageCopCar:CRIME.damageCar);
    }
    // CWorld::TriggerExplosion reports DAMAGE_CAR for each ped a ped's explosion reaches (WEAPON_EXPLOSION queues nothing).
    else if(kind==='explosion'&&hit?.byPlayer)report(CRIME.damageCar);
   }
   return true;
  }
  const vehicleHit={...(hit?.sourceVehicle?{by:{car:hit.sourceVehicle}}:{}),kind:kind==='melee'?'melee' as const:kind==='fire'?'fire' as const:'bullet' as const,byPlayer:hit?.byPlayer??(kind!=='explosion'),weapon:hit?.weapon};
  for(const car of this.fleet()?.cars??[])for(let i=0;i<car.car.body.numColliders();i++)if(car.car.body.collider(i).handle===handle&&!car.wrecked){
   this.hits++;const trains=vehicleTrainsSkill(car);
   // A mounted round calls InflictDamage and ApplyForce. Passing the COL
   // piece as a collision would also crush the panel or open the boot.
   const mounted=hit?.sourceVehicle!==undefined;
   if(car.damage(amount,mounted?undefined:handle,explosive,kind==='bullet'?direction:undefined,{...vehicleHit,point:kind==='bullet'?hit?.point:undefined})&&vehicleHit.byPlayer)
    this.onCrime?.(CRIME.destroyVehicle,`car:${car.car.body.handle}`);
   this.releaseExplosions();this.hitTrains=trains;return true;
  }
   for(const boat of this.fleet()?.boats??[])if(!boat.wrecked&&boat.body.numColliders()&&[...Array(boat.body.numColliders()).keys()].some(i=>boat.body.collider(i).handle===handle)){this.hits++;this.hitTrains=vehicleTrainsSkill(boat);if(boat.damage(amount,handle,explosive,undefined,vehicleHit)&&vehicleHit.byPlayer)this.onCrime?.(CRIME.destroyVehicle,`boat:${boat.body.handle}`);return true;}
   // CWeapon::DoBulletImpact harms a bike as any vehicle (CVehicle::InflictDamage).
   for(const bike of this.fleet()?.bikes??[])if(!bike.wrecked&&[...Array(bike.body.numColliders()).keys()].some(i=>bike.body.collider(i).handle===handle)){this.hits++;this.hitTrains=vehicleTrainsSkill(bike);if(bike.damage(amount,handle,explosive,undefined,vehicleHit)&&vehicleHit.byPlayer)this.onCrime?.(CRIME.destroyVehicle,`bike:${bike.body.handle}`);return true;}
  for(const plane of this.fleet()?.planes??[])for(let i=0;i<plane.body.numColliders();i++)if(plane.body.collider(i).handle===handle&&plane.health>0){
   this.hits++;const trains=vehicleTrainsSkill(plane);
   const destroyed=plane.damage(amount,explosive?51:hit?.weapon??-1,vehicleHit.byPlayer,vehicleHit.by);
   // InflictDamage reports the lethal hit before starting mission 57 or 58 or arming the blast timer.
   if(vehicleHit.byPlayer&&(destroyed||plane.crashing))this.onCrime?.(aircraftDestructionCrime(plane),`plane:${plane.body.handle}`);
   if(destroyed&&!plane.bombTimerMs)this.aircraftExplosion(plane,vehicleHit.byPlayer);
   this.hitTrains=trains;return true;
  }
  return false;
 }
 /** A thrower can disappear before a cloud, fuse or detonator takes effect.
  * Query the live ped only at impact, keeping player attribution independent. */
 private projectileCreator(byPlayer:boolean,owner?:number){
  if(byPlayer||owner===undefined||owner<0)return byPlayer;
  return this.pedestrians()?.projectilePedSource?.(owner)??false;
 }
 /** CWorld::SetPedsChoking (Android 0x4d0b34–0x4d0bc4). Every eligible ped inside the open
  * box receives a one-point torso hit. There is no line of sight test or distance falloff. */
 private setPedsChoking(position:Vec3,creator:boolean|Pedestrian){
  const byPlayer=creator===true,sourcePed=typeof creator==='object'?creator:undefined;
  const inside=(p:Vec3)=>Math.abs(p.x-position.x)<6&&Math.abs(p.z-position.z)<6&&Math.abs(p.y-position.y)<5;
  for(const person of this.pedestrians()?.targets(true,'gas')??[]){
   if(person.fireProof||this.fires.fireOn(person.handle)||!inside(person.position))continue;
   this.damage(person.handle,1,normalize(add(person.position,position,-1)),false,'spray',{weapon:17,piece:PED_PIECE.torso,byPlayer,sourcePed});
  }
  if(this.sim.player.health<=0||(this.playerInVehicle?.()??!!this.playerVehicleBody()))return;
  if(this.sim.playerProofs?.fire||this.fires.fireOn('player'))return;
  if(inside(this.playerOrigin()))this.sim.damagePlayer(1,false,{weapon:17,piece:PED_PIECE.torso,from:{x:position.x,z:position.z}},sourcePed&&{ped:sourcePed});
 }
 /** CExplosion::aExplosions, for the slot each blast takes and the script's TestForExplosionInArea. */
 readonly explosionSlots=new NativeExplosionSlots();
 /** CExplosion::AddExplosion: FX and sound, then CWorld::TriggerExplosion's one-shot damage and push. */
 private explode(position:Vec3,type:number=EXPLOSION_TYPE.grenade,victim?:object,creator:boolean|Pedestrian=false,makeSound=true,cameraShake=-1,follow?:()=>Vec3|undefined,delayMs=0){
  const byPlayer=creator===true;
  // AddExplosion makes nothing when every slot is taken.
  const fireCreator:FireCreator=typeof creator==='object'?creator.collider?.handle??'world':byPlayer?'player':'world';
  const molotov=type===EXPLOSION_TYPE.molotov;
  let origin=position;
  if(molotov){
   // Android AddExplosion 0x6f60d0, 0x6f64cc–0x6f65e4. Water cancels the entry before any effects.
   if(!this.explosionSlots.hasCapacity(this.nowMs))return;
   const y=this.explosionGround(position)??position.y;
   const water=(this.waterLevelNoWaves??this.waterLevel)?.(position.x,-position.z,y);
   if(water!==undefined&&y<water)return;
   origin={...position,y};
  }
  // The slot, sound and ignition checks keep the impact coordinates even when the FX is projected down.
  const update=this.explosionEffect(type,position,fireCreator,follow);
  const params=explosionParams(type);
  const trigger=params.force>0?()=>this.blast(position,params,victim,byPlayer,typeof creator==='object'?creator:undefined):undefined;
  if(!this.explosionSlots.add(type,this.toNative(position),this.nowMs,delayMs,update,trigger))return;
  const defaultShake=molotov?.2:.6;
  this.onCamShake?.(cameraShake===-1?defaultShake:cameraShake,origin);
  if(!molotov)this.onPadShake?.(300,128,position);
  this.explosions++;
  if(type!==EXPLOSION_TYPE.grenade||!victim){
   this.effect('explosion',origin,origin,.8,params.radius);
   const created=this.fx?.explosion(type,origin);
   if(makeSound&&(!molotov||created))this.onSound?.('explosion',molotov?-36:0,position);
  }
  this.pedestrians()?.frighten(position,45,'explosion');
  if(molotov||type===EXPLOSION_TYPE.rocket||type===EXPLOSION_TYPE.weakRocket||type===EXPLOSION_TYPE.object)this.explosionFires(position,molotov,fireCreator);
  this.onScorch?.(molotov?{...origin,y:origin.y+5}:position);
  if(!delayMs)trigger?.();
 }
 /** FindGroundZFor3DCoord includes buildings only, from the supplied Z down to -1000. */
 private explosionGround(position:Vec3){
  const y=position.y+3;if(y<=-1000)return;
  const ray=new RAPIER.Ray({...position,y},{x:0,y:-1,z:0});
  const hit=this.sim.world.castRay(ray,y+1000,true,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
   undefined,undefined,undefined,this.sim.isScriptGround);
  return hit?y-hit.timeOfImpact:undefined;
 }
 /** CWorld::TriggerExplosionSectorList over peds, the player, vehicles and (through onExplosion) props.
  * Everything whose position is inside the radius is hit; there is no line-of-sight test. */
 private blast(position:Vec3,params:ExplosionParams,victim?:object,byPlayer=false,sourcePed?:Pedestrian){
  const toNative=(v:Vec3)=>({x:v.x,y:-v.z,z:v.y}),fromNative=(v:Vec3)=>({x:v.x,y:v.z,z:-v.y}),point=toNative(position);
  for(const person of this.pedestrians()?.targets(true)??[]){
   const falloff=explosionFalloff(params.radius,distance(position,person.position));if(!falloff)continue;
   // TriggerExplosionSectorList skips entities without collision. SET_CHAR_COLLISION
   // can disable the ped's collider while leaving the body and its animation live.
   if(!this.sim.world.getCollider(person.handle)?.isEnabled())continue;
   const dir=explosionDirection(point,toNative(person.position));
   const hit=explosionOnPed({falloff,force:params.force,direction:dir,moveSpeed:{x:0,y:0,z:0},standing:!person.down});
   // ApplyMoveForce on a 70 kg ped: the horizontal velocity change in m/s.
   const push=fromNative({x:hit.impulse.x/70*50,y:hit.impulse.y/70*50,z:0});
   this.damage(person.handle,hit.damage,normalize({x:push.x||1e-4,y:0,z:push.z}),true,'explosion',{weapon:51,push:{x:push.x,z:push.z},byPlayer,sourcePed});
  }
  // TriggerExplosionSectorList skips explosion-proof entities before applying force or damage.
  if(!this.sim.playerProofs?.explosion&&this.sim.playerBody.isEnabled()&&this.sim.playerCollider.isEnabled()&&this.sim.player.health>0){
   const falloff=explosionFalloff(params.radius,distance(position,this.sim.playerBody.translation()));
   if(falloff){
    // TriggerExplosionSectorList pushes CJ as any ped: min(mass/1400·falloff·force, mass/4) along the blast, and a
    // standing ped leaves the ground with 4 more up. WEAPON_EXPLOSION is no weapon type, so no damage anim or fall task
    // follows: he flies and lands.
    const p=this.sim.playerBody.translation(),v=this.sim.player,dir=explosionDirection(point,toNative({x:p.x,y:p.y,z:p.z}));
    const hit=explosionOnPed({falloff,force:params.force,direction:dir,moveSpeed:toNative({x:v.jumpMomentum.x/50,y:v.verticalSpeed/50,z:v.jumpMomentum.z/50}),standing:v.grounded});
    const push=fromNative({x:hit.impulse.x/70*50,y:hit.impulse.y/70*50,z:hit.impulse.z/70*50});
    this.sim.collisionPush.x+=push.x;this.sim.collisionPush.z+=push.z;
    if(push.y>0){v.verticalSpeed=Math.max(v.verticalSpeed,0)+push.y;v.grounded=false;}
    this.sim.damagePlayer(250*falloff,false,{weapon:51,from:{x:position.x,z:position.z}},sourcePed&&{ped:sourcePed});
   }
  }
  for(const car of this.fleet()?.cars??[]){
   // TriggerExplosionSectorList passes an explosion-proof vehicle by before any damage or force.
   if(car.proofs?.explosion)continue;
   const body=car.car.body,at=body.translation(),falloff=explosionFalloff(params.radius,distance(position,at));if(!falloff)continue;
   const r=body.rotation(),q=new Quaternion(r.x,r.y,r.z,r.w),inv=q.clone().invert(),native=car.nativeBody;
   const localBrowser=new Vector3(position.x-at.x,position.y-at.y,position.z-at.z).applyQuaternion(inv);
   // The car model's axes: native x right, y forward (browser -z), z up (browser y).
   const local={x:localBrowser.x,y:-localBrowser.z,z:localBrowser.y};
   const toWorld=(v:Vec3)=>{const w=new Vector3(v.x,v.z,-v.y).applyQuaternion(q);return toNative({x:w.x,y:w.y,z:w.z});};
   const com=body.worldCom(),lin=body.linvel(),ang=body.angvel();
   const speedAt=(offset:Vec3)=>{const o=fromNative(offset),rel={x:at.x+o.x-com.x,y:at.y+o.y-com.y,z:at.z+o.z-com.z};return toNative({x:(lin.x+ang.y*rel.z-ang.z*rel.y)/50,y:(lin.y+ang.z*rel.x-ang.x*rel.z)/50,z:(lin.z+ang.x*rel.y-ang.y*rel.x)/50});};
   const hit=explosionOnVehicle({falloff,force:params.force,damagePercentage:params.damagePercentage,radius:params.radius,mass:native.mass,local,boundsMin:native.boundsMin,boundsMax:native.boundsMax,isVictim:car===victim,toWorld,speedAt});
   if(!car.wrecked&&car.damage(hit.damage,undefined,true,undefined,{byPlayer,by:sourcePed&&{ped:sourcePed}})&&byPlayer)this.onCrime?.(CRIME.destroyVehicle,`car:${body.handle}`);
   // ApplyTurnForce(force, point): turn speed += (point - centre of mass) x force / turn mass.
   const f=fromNative(hit.turnForce),pw=fromNative(hit.point),arm={x:at.x+pw.x-com.x,y:at.y+pw.y-com.y,z:at.z+pw.z-com.z};
   const torque={x:arm.y*f.z-arm.z*f.y,y:arm.z*f.x-arm.x*f.z,z:arm.x*f.y-arm.y*f.x},tm=native.turnMass;
   body.setAngvel({x:ang.x+torque.x/tm*50,y:ang.y+torque.y/tm*50,z:ang.z+torque.z/tm*50},true);
  }
  // CWorld::TriggerExplosionSectorList's vehicle loop reaches bikes too.
  for(const bike of this.fleet()?.bikes??[]){
   if(bike.wrecked)continue;const falloff=explosionFalloff(params.radius,distance(position,bike.body.translation()));if(!falloff)continue;
   // A BMX's rider is knocked off (KNOCK_OFF_TYPE_EXPLOSION) and takes the bike's own WEAPON_EXPLOSION damage: the
   // bike never shields him, as a motorbike's frame does.
   if(bike.motorbike===false&&bike.occupied){bike.explosionKnockOff?.();this.sim.damagePlayer(Math.trunc(1100*falloff*params.damagePercentage),false,{weapon:51,from:{x:position.x,z:position.z}},sourcePed&&{ped:sourcePed});}
   if(bike.damage(1100*falloff*params.damagePercentage,undefined,true,undefined,{byPlayer})&&byPlayer)this.onCrime?.(CRIME.destroyVehicle,`bike:${bike.body.handle}`);
  }
  for(const boat of this.fleet()?.boats??[]){if(boat.wrecked)continue;const falloff=explosionFalloff(params.radius,distance(position,boat.body.translation()));if(falloff&&boat.damage(1100*falloff*params.damagePercentage,undefined,true,undefined,{byPlayer})&&byPlayer)this.onCrime?.(CRIME.destroyVehicle,`boat:${boat.body.handle}`);}
  for(const plane of this.fleet()?.planes??[]){if(plane.health<=0)continue;const falloff=explosionFalloff(params.radius,distance(position,plane.body.translation()));if(falloff&&plane.damage(1100*falloff*params.damagePercentage,51,byPlayer)&&byPlayer){this.onCrime?.(aircraftDestructionCrime(plane),`plane:${plane.body.handle}`);}}
  this.onExplosion?.(position,params,byPlayer);
 }
 /** CHeli::BlowUpCar (Android 0x6cae30–68) and CPlane::BlowUpCar (0x6d0e4c–6c)
  * use EXPLOSION_RC_VEHICLE for the Raider, Goblin and Baron. */
 aircraftExplosion(plane:WorldPlane,byPlayer:boolean,follow:()=>Vec3|undefined=()=>plane.disposed?undefined:plane.body.translation()){
  // CExplosion::Update skips types above 9 (0x6f6af8–0x6f6b00), so the RC
  // blast has no follow-up rockets or creeping fires.
  if(rcAircraft(plane))this.explode(plane.body.translation(),EXPLOSION_TYPE.rcVehicle,undefined,byPlayer);
  else this.vehicleExplosion(plane.body.translation(),'aircraft',follow,byPlayer);
 }
 /** A plane or helicopter (EXPLOSION_AIRCRAFT, with its follow-up rockets while it lasts), a boat (EXPLOSION_BOAT) or a
  * bike blowing up. CBike::BlowUpCar is unreversed; its Vice City ancestor uses EXPLOSION_CAR. */
 vehicleExplosion(position:Vec3,kind:'aircraft'|'boat'|'bike'='aircraft',victim?:()=>Vec3|undefined,byPlayer=false){
  this.explode(position,kind==='boat'?EXPLOSION_TYPE.boat:kind==='bike'?EXPLOSION_TYPE.car:EXPLOSION_TYPE.aircraft,undefined,byPlayer,true,-1,victim);
 }
 /** CExplosion::Update keeps a molotov at the impact point but follows the
  * vehicle for aircraft rockets and ground ignition around burning wrecks. */
 private explosionEffect(type:number,position:Vec3,creator:FireCreator,follow?:()=>Vec3|undefined){
  if(type===EXPLOSION_TYPE.molotov){
   const at={...position};
   return ()=>{
    // CExplosion::Update (0x6f6d0c): full boxes for people and vehicles, small contact sphere for world geometry.
    this.setPedsOnFire(at,6,creator);this.setCarsOnFire(at,6,creator);this.setWorldOnFire(at,.1);
   };
  }
  if(!follow)return;
  let elapsed=0;
  return (dt:number)=>{
   for(elapsed+=dt;elapsed>=1/30;elapsed-=1/30){
    const at=follow();if(!at){elapsed=0;return;}
    if(type===EXPLOSION_TYPE.aircraft){
     if(Math.floor(Math.random()*100)<5)this.explode(at,EXPLOSION_TYPE.rocket,undefined,creator==='player');
    }else if(Math.floor(Math.random()*32)===0){
     // Android 0x6f6bec–0x6f6ca4 raises the ray by two above the victim.
     const x=Math.random()-.5,y=Math.random()-.5,length=Math.hypot(x,y),d=1+Math.random();
     this.fires.tryCreepingFire({x:at.x+d*(length?x/length:1),y:-at.z+d*(length?y/length:0),z:at.y+2},10,0,false,this.fireSurface());
    }
   }
  };
 }
 /** Development: add an explosion of a native type at a renderer-frame point. */
 /** CExplosion::AddExplosion from the script: no creator; `makeSound` false leaves out only the blast's sound. */
 debugExplosion(position:Vec3,type:number,makeSound=true,cameraShake=-1){this.explode(position,type,undefined,false,makeSound,cameraShake);}
 /** A script can suppress Rapier contacts without clearing the object's usesCollision flag. */
 satchelObject?:(collider:RAPIER.Collider)=>{usesCollision:()=>boolean;collisionForceDisabled:boolean}|undefined;
 satchelVehicleFrame?:(collider:RAPIER.Collider)=>SatchelVehicleFrame|undefined;
 // Sweep the physical sphere over the step in place of Android's substeps.
 // Bullet penetration flags have no bearing on physical contacts. A smashed
 // prop can still be in the broad phase until the next world step.
 private moveSatchel(p:Projectile,dir:Vec3,length:number,overdue:boolean){
  const center=new Vector3(0,SATCHEL_CENTRE_Y,0);
  if(p.rotation)center.applyQuaternion(p.rotation);
  center.add(p.position);
  const hit=this.sim.world.castShape(center,IDENTITY,dir,SATCHEL_SPHERE,0,length,false,
   RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,p.byPlayer?this.sim.playerCollider:undefined,
   this.projectileOwner(p)??undefined,c=>c.isEnabled()&&c.parent()?.isEnabled()!==false);
  p.position=add(p.position,dir,hit?.time_of_impact??length);
  if(!hit)return;
  if(!overdue)this.attachSatchel(p,hit.collider);
  else p.velocity=bounceVelocity(p.velocity,hit.normal1,p.elasticity!);
 }
 // CProjectileInfo::Update (Android 0x6f8958) supplies null offsets. Preserve
 // the current orientation even if the charge fell from a different object.
 private attachSatchel(p:Projectile,collider:RAPIER.Collider){
  p.stuck=true;p.velocity={x:0,y:0,z:0};p.turnSpeed=undefined;
  const body=collider.parent();
  if(!body)return;
  const object=this.satchelObject?.(collider);
  // 4ab740–784 inherits disabled collision force at attachment, independently of bIsStatic.
  if(object?.collisionForceDisabled)p.collisionForceDisabled=true;
  // 4ab6bc–714 binds in the fork frame but uses the unleaned bike.
  const vehicleFrame=!object&&!body.isFixed()?this.satchelVehicleFrame?.(collider):undefined;
  const frame=vehicleFrame?.(true);
  const rotation=new Quaternion().copy(frame?.rotation??body.rotation()).invert();
  const offset=new Vector3().copy(p.position).sub(frame?.position??body.translation()).applyQuaternion(rotation);
  if(p.rotation)rotation.multiply(p.rotation);
  p.attachment={handle:body.handle,offset,rotation,objectCollision:object?.usesCollision,vehicleFrame};
  this.syncSatchel(p);
 }
 /** CWorld::ProcessAttachedEntities (0x5647F0) places attached objects again
  * after their carriers have moved. This does not advance projectile time. */
 syncAttachedProjectiles(){
  for(const p of this.projectiles)if(p.attachment)this.syncSatchel(p);
 }
 private syncSatchel(p:Projectile){
  const a=p.attachment;if(!a)return;
  const body=this.sim.world.getRigidBody(a.handle);
  // A deleted parent loses its reference without restoring child collision.
  if(!body||body.handle!==a.handle){p.attachment=undefined;return;}
  const release=a.objectCollision?.()===false;
  if(!release&&!body.isEnabled()){p.attachment=undefined;return;}
  const frame=a.vehicleFrame?.(false),rotation=frame?.rotation??body.rotation();
  const {x,y,z}=a.offset.clone().applyQuaternion(rotation).add(frame?.position??body.translation());
  p.position={x,y,z};
  (p.rotation??=new Quaternion()).copy(rotation).multiply(a.rotation);
  // PositionAttachedEntity writes the final pose first (4aad0c). A live
  // object losing collision releases model 363 with its previous speeds
  // (4aadb8–4aae0c, 4ab30c–370). Disabled collision force zeros both.
  if(release){
   p.attachment=undefined;p.stuck=false;
   if(p.collisionForceDisabled){p.velocity={x:0,y:0,z:0};p.turnSpeed=undefined;}
   p.elasticity=.1; // 4ab358 restores profile 4, exactly the settling threshold.
  }else if(frame?.ejected){
   // 4ab404–428 clears the link without restoring projectile collision.
   p.attachment=undefined;p.elasticity=.1;
  }else if(a.objectCollision){
   p.velocity=body.velocityAtPoint(p.position);
   const spin=body.angvel();
   p.turnSpeed=spin.x||spin.y||spin.z?spin:undefined;
  }
 }
 /** Android UseDetonator (0x4d1a10) primes the caller's vehicle bombs.
  * RemoveDetonatorProjectiles (0x6f7da8) sets off every satchel, retaining each creator. */
 useDetonator(byPlayer=true){
  const bombs=this.projectiles.filter(p=>p.weapon===39);
  // A script can move the vehicle and detonate in the same tick. Snapshot all poses before any blast.
  for(const b of bombs)this.syncSatchel(b);
  this.projectiles=this.projectiles.filter(p=>p.weapon!==39);
  if(byPlayer)this.fleet?.()?.useDetonator?.();
  for(const b of bombs)this.explode(b.position,EXPLOSION_TYPE.grenade,undefined,this.projectileCreator(b.byPlayer,b.owner));
 }
 /** The EXPLOSION_ROCKET a burning aircraft nobody flies sets off where it is. */
 burningAircraftExplosion(position:Vec3,byPlayer=false){this.explode(position,EXPLOSION_TYPE.rocket,undefined,byPlayer);}

 /** CAutomobile::TankControl passes FindPlayerPed as the cannon blast's creator. */
 tankCannonExplosion(position:Vec3){this.explode(position,EXPLOSION_TYPE.tankFire,undefined,true);}
 /** CObject::Explode (Android 0x53c270–29c) always credits FindPlayerPed,
  * even in a chain. Only the blast waits for the 100 ms deadline. */
 objectExplosion(position:Vec3){this.explode({...position,y:position.y+.5},EXPLOSION_TYPE.object,undefined,true,true,-1,undefined,100);}
 /** CAutomobile::BlowUpCar (0x6B3780): independent box-relative offsets along the right and forward axes,
  * then subtract 0.5 to 1.5 times the box height along world up. */
 private releaseExplosions(){
  for(const car of this.fleet()?.cars??[]){
   if(!car.pendingExplosion)continue;car.pendingExplosion=false;
   // BlowUpCarCutSceneNoExtras: EXPLOSION_MOLOTOV at the car's own position.
   const cutscene=car.cutsceneExplosion;
   if(cutscene){car.cutsceneExplosion=undefined;const p=car.car.body.translation();this.explode({x:p.x,y:p.y,z:p.z},EXPLOSION_TYPE.molotov,car,false,cutscene.sound);continue;}
   const body=car.car.body,p=body.translation(),r=body.rotation(),q=new Quaternion(r.x,r.y,r.z,r.w),max=car.assets.collision?.bounds.max??[0,0,0];
   const type=car.assets.vehicle.type,spread=type==='car'||type==='quad'?.75:.1,random=()=>Math.floor(Math.random()*32768)/32767;
   const x=(random()*2-1)*spread*max[0],forward=(random()*2-1)*spread*max[1],drop=(random()+.5)*max[2];
   const at=new Vector3(x,0,-forward).applyQuaternion(q).add(p);at.y-=drop;
   // BlowUpCar's culprit: the player for a bomb he set off.
   this.explode(at,car.modelId===441||car.modelId===564?EXPLOSION_TYPE.quickCar:EXPLOSION_TYPE.car,car,car.explosionByPlayer,true,-1,
    ()=>this.fleet()?.cars.has(car)?body.translation():undefined);
   car.explosionByPlayer=false;
  }
 }
  passengerFirePose?:()=>{face:DriveByFace;matrix:import('three').Matrix4}|undefined;
  /** GangDriveBy::FireGun (0x61fd84). This is the passenger's animation
   * marker. Driver FireFromCar and its SMG cooldown do not participate. */
  firePassengerDriveby(car:import('../simulation/WorldCar').WorldCar|import('../simulation/WorldBike').WorldBike,camera:PassengerCamera){
   const inv=this.inventory,w=inv.weapon,info=inv.info();
   if(!(car.playerPassengerSeat>0)||car.disposed||car.wrecked||this.sim.player.health<1||
      info?.fire!=='instant'||!canLeanOut(car,car.playerPassengerSeat-1))return false;
   const body=car.car.body,pose=this.passengerFirePose?.();
   // A headless host has no skeleton. Full rendering supplies the right-hand
   // bone from the active drive-by association, including on a quad.
   const muzzle=pose?new Vector3(...info.fireOffset).applyMatrix4(pose.matrix):
    new Vector3().copy(this.muzzle?.(false)??body.translation());
   const face=pose?.face;
   const start=face?driveByRayOrigin(muzzle,passengerCameraPoint(camera,muzzle,20),body.translation(),body.rotation(),
    car.nativeBody,face==='left'||face==='right',face==='left'||face==='back'):muzzle;
   this.attackButtonCounter=0;
   this.gunFlash.right=GUN_FLASH_START;
   if(!inv.fireAtMarker())return false;
   this.lastHand='right';this.firingWeapon=true;
   this.onUse?.(w);
   this.onSound?.('fire',w.id,muzzle);
   this.onCrime?.(CRIME.fireWeapon,'player');
   // Three distinct points: muzzle for the trace, adjusted origin for
   // witnesses, and camera projection for collision (0x6fb120–144).
   const source=passengerCameraPoint(camera,start,0),front=normalize(camera.direction),reach=3*info.weaponRange;
   const event={start,front,end:add(source,front,reach),muzzle};
   return this.fireInstantHit(w,info,source,front,body,reach,'passenger',event);
  }
  /** A loaded player car drive-by uses its native hand/vehicle ray when an explicit look side is supplied. */
  fireDriveby(car:import('../simulation/WorldCar').WorldCar,camera:{origin:Vec3;direction:Vec3},look?:'left'|'right'){
   if(!car.occupied||car.wrecked)return false;
   return this.drivebyShot({half:car.assets.collision?.bounds.max[0]??1,body:car.car.body,position:car.car.body.translation(),look,nativeDriveBy:look?{modelId:car.modelId,vehicleType:0,subtype:0}:undefined},camera);
  }
  /** Player drive-bys from boats (CVehicle::DoDriveByShootings runs for player
   * boats too): same one-handed set over the gunwale the camera faces. */
  fireDrivebyBoat(boat:import('../simulation/WorldBoat').WorldBoat,camera:{origin:Vec3;direction:Vec3}){
   if(!boat.occupied||boat.wrecked)return false;
   return this.drivebyShot({half:boat.assets.collision!.bounds.max[0],body:boat.body,position:boat.body.translation()},camera);
  }
  /** A rider's drive-by (the same SMG set): from the rider ahead of the bike, or out of the side he looks to. */
  fireDrivebyBike(bike:import('../simulation/WorldBike').WorldBike,camera:{origin:Vec3;direction:Vec3},look:'forward'|'left'|'right'){
   if(!bike.occupied||bike.wrecked)return false;
   return this.drivebyShot({half:bike.assets.collision?.bounds.max[0]??.4,body:bike.body,position:bike.body.translation(),look,nativeDriveBy:{modelId:bike.modelId,vehicleType:bike.quad?0:9,subtype:bike.quad?2:[481,509,510].includes(bike.modelId)?10:9}},camera);
  }
  /** The two CWorld::FindObjectsInRange calls have independent 16-entry budgets.
   * Use the host pools' order and horizontal distances before native aim filters. */
  private driveByAimQuery(start:readonly number[],end:readonly number[],own:RAPIER.RigidBody,aimVehicles:boolean){
   const f=Math.fround,delta=end.map((v,i)=>f(v-start[i])),square=f(f(f(delta[0]*delta[0])+f(delta[1]*delta[1]))+f(delta[2]*delta[2])),radius=f(Math.sqrt(square)),radiusSq=f(radius*radius);
   const peds:DriveByAimTarget[]=[],vehicles:DriveByAimTarget[]=[];
   const append=(out:DriveByAimTarget[],p:Vec3,state=0,sameVehicle=false)=>{
    const position=[f(p.x),f(-p.z),f(p.y)],dx=f(position[0]-f(start[0])),dy=f(position[1]-f(start[1]));
    if(out.length<16&&f(f(dx*dx)+f(dy*dy))<=radiusSq)out.push({position,state,sameVehicle});
   };
   const crowd=this.pedestrians(),targets=crowd?.driveByAimCandidates?.()??crowd?.targets(true).map(p=>({position:p.position,state:0}))??[];
   for(const ped of targets)append(peds,ped.position,ped.state);
   for(const ped of this.seatedPeds?.()??[]){if(ped.car.disposed)continue;append(peds,ped.hitOrigin?.()??seatWorldPoint(ped.car,ped.local),0,ped.car.car.body.handle===own.handle);}
   if(aimVehicles){
    const fleet=this.fleet();
    // The script can move a vehicle to another area before its next physics update.
    const vehicle=(v:VehicleVisibility,body:RAPIER.RigidBody)=>{
     if(vehicles.length<16&&body.isEnabled()&&this.sim.vehicleInArea?.(v)!==false)append(vehicles,body.translation());
    };
    for(const car of fleet?.cars??[])if(!car.disposed)vehicle(car,car.car.body);
    for(const pool of [fleet?.bikes,fleet?.boats,fleet?.planes,fleet?.trains])
     for(const v of pool??[])if(!v.disposed)vehicle(v,v.body);
   }
   return {peds,vehicles,aimVehicles};
  }
  private drivebyShot(vehicle:{half:number;body:RAPIER.RigidBody;position:Vec3;look?:'forward'|'left'|'right';nativeDriveBy?:{modelId:number;vehicleType:number;subtype:number}},camera:{origin:Vec3;direction:Vec3}){
   const w=this.inventory.weapon;
   if(this.sim.player.health<=0||!DRIVEBY_WEAPONS.has(w.id))return false;
   if(!(vehicle.nativeDriveBy&&this.inventory.driveByActive?this.inventory.fireFromCar():this.inventory.fire()))return false;
   this.lastHand='right';
   this.gunFlash.right=GUN_FLASH_START;
   this.onUse?.(w);
   const firePose=vehicle.nativeDriveBy&&this.vehicleFirePose?.(),standard=vehicle.nativeDriveBy&&this.inventory.native&&nativeWeaponInfo(this.inventory.native,w.id,1),info=firePose&&standard?standard:this.inventory.info();
   if(vehicle.nativeDriveBy&&firePose&&standard){
    const metadata=vehicle.nativeDriveBy,body=nativeMatrixOf(vehicle.body.rotation(),vehicle.body.translation()),v=vehicle.body.linvel(),left=vehicle.look==='left',right=vehicle.look==='right';
    const input:BikeShotInput={vehicleMatrix:[body.right,body.forward,body.up,body.position],handMatrix:firePose.handMatrix,velocity:[v.x/50,-v.z/50,v.y/50],fireOffset:standard.fireOffset,range:standard.weaponRange,timeStep:Math.fround(this.planeGunStepSeconds*50),left,right,vehicleType:metadata.vehicleType,random:[this.driveByRandom(),this.driveByRandom(),this.driveByRandom()]};
    const seed=nativeBikeShot(input),targets=this.driveByAimQuery(seed.start,seed.end,vehicle.body,false),aim=driveByAutoAim({start:seed.start,end:seed.end,owner:firePose.owner,vehicle:body.position,subtype:metadata.subtype,model:metadata.modelId,hasOwner:true,...targets});
    const source={x:seed.start[0],y:seed.start[2],z:-seed.start[1]},target={x:aim.end[0],y:aim.end[2],z:-aim.end[1]},direction=normalize(add(target,source,-1)),range=distance(target,source);
    // FireInstantHitFromCar2 (0x700718) emits only CEventGunShot.
    this.onSound?.('fire',w.id,{...vehicle.position});this.pedestrians()?.gunShot?.(source,false);this.onCrime?.(CRIME.fireWeapon,'player');
    return this.fireInstantHit(w,this.inventory.info()??standard,source,direction,vehicle.body,range,'driveBy');
   }
   const p=vehicle.position,q=vehicle.body.rotation(),quat=new Quaternion(q.x,q.y,q.z,q.w);
   const right=new Vector3(1,0,0).applyQuaternion(quat),dir=normalize(camera.direction);
   const side=vehicle.look==='left'?-1:vehicle.look==='right'?1:dir.x*right.x+dir.y*right.y+dir.z*right.z>=0?1:-1;
   const ahead=new Vector3(0,0,-1).applyQuaternion(quat);
   const source=vehicle.look==='forward'?{x:p.x+ahead.x*.4,y:p.y+1.1,z:p.z+ahead.z*.4}:{x:p.x+right.x*side*(vehicle.half+.5),y:p.y+1.2,z:p.z+right.z*side*(vehicle.half+.5)};
   this.onSound?.('fire',w.id,{...p});
   const range=w.range,sight=this.ray(camera.origin,dir,range,vehicle.body),target=add(camera.origin,dir,sight?.timeOfImpact??range);
   const resolved=normalize(add(target,source,-1));
   this.pedestrians()?.gunShot?.(source,false);
   this.onCrime?.(CRIME.fireWeapon,'player');
   if(info&&(w.kind==='bullet'||w.kind==='shotgun'))
    return this.fireInstantHit(w,info,source,resolved,vehicle.body,info.weaponRange,'driveBy');
  this.muzzleLights.round(source);
  const hit=this.ray(source,resolved,range,vehicle.body),end=add(source,resolved,hit?.timeOfImpact??range);
  this.tracer(source,end,'player',.065);
  if(hit){this.effect('impact',end);if(this.damage(hit.collider.handle,w.damage,resolved,false,'bullet',{weapon:w.id,point:end})&&this.hitTrains)this.onHit?.(w.id);}
  return true;
 }
 /** CTaskSimpleThrowProjectile::ProcessPed each frame: the button counter while the button is down, the start clip
  * handing over to WEAPON_throw or WEAPON_throwu, and the projectile at the throw clip's fire frame. */
 private stepThrow(dt:number){
  const s=this.throwState;if(!s)return;
  const weapon=this.inventory.weapon;
  // ProcessPed ends the task with nothing thrown once the active weapon is not a thrown one, and MakeAbortable ends it
  // on a fall-down or fatal damage event; otherwise CWeapon::Fire throws whichever thrown weapon is active.
  if(!THROWN_KINDS.has(weapon.kind)||this.sim.knockdown>0||this.sim.player.health<=0){this.interruptThrow();return;}
  // ControlThrow receives button-up from the on-foot task. The secondary throw still advances during a physical hit.
  if(!s.released){if(this.fireHeld||s.fadeAt!==undefined)s.heldMs+=dt*1000;else s.released=true;}
  s.elapsed=Math.fround(s.elapsed+Math.fround(dt));
  const faded=s.fadeAt===0||s.fadeAt!==undefined&&s.elapsed-s.fadeAt>=1/BE_HIT_BLEND_RATE;
  const seconds=(name:keyof typeof THROW_SECONDS)=>Math.fround(this.throwClipSeconds?.(name)??THROW_SECONDS[name]);
  if(s.clip===THROW_START_CLIP){
   // Auto-removing the windup also calls its finish callback. The button state here selects the targetless throw.
   if(faded||s.elapsed>=seconds(THROW_START_CLIP)){
    s.clip=throwClip({buttonReleased:s.released,satchel:weapon.id===39});s.elapsed=0;s.fadeAt=undefined;this.onThrowClip?.(s.clip);
   }
   return;
  }
  // UpdateBlend removes a fully faded association before its animation time can cross the fire marker.
  if(faded){this.interruptThrow();return;}
  const info=this.inventory.info(),fireTime=info?throwFireTime(s.clip,info):s.clip!==THROW_CLIP?6/30:weapon.id===17?10/30:8/30;
  if(!s.fired&&throwFiresNow(fireTime,s.elapsed,dt)){
   s.fired=true;this.attackButtonCounter=throwButtonCounter(Math.round(s.heldMs));this.lastThrowForce=this.attackButtonCounter*THROW_FORCE_PER_COUNTER;
   if(this.launchThrown(weapon,info&&this.throwOrigin?.(s.clip,s.elapsed,info.fireOffset)))s.spentWeapon=weapon.id;
  }
  if(s.elapsed>=seconds(s.clip)){this.throwState=undefined;this.attackButtonCounter=0;}
 }
 /** CWeapon::Fire for the thrown projectile at the fire frame: the ammunition, the sound, the crime and the projectile. */
 private launchThrown(w:WeaponDefinition,handOrigin?:Vec3){
  if(this.sim.player.health<=0||!this.sim.playerBody.isEnabled()||!this.inventory.fire())return false;
  this.firingWeapon=true;
  this.onSound?.('fire',w.id,this.sim.player.position);
  const h=this.sim.player.heading,forward={x:Math.sin(h),y:0,z:Math.cos(h)};
  const source=handOrigin??{...this.sim.player.position,y:this.sim.player.position.y+(this.sim.player.crouched?.9:1.3)};
  const peds=this.pedestrians()?.bodyHandles;
  this.releaseThrown(w,source,this.playerOrigin(),forward,this.lastThrowForce,c=>!peds?.has(c.parent()?.handle??-1));
  // CWeapon::Fire: a thrown satchel gives the detonator a charge, and after the last satchel the hand goes to it.
  if(w.id===39){this.inventory.give(40,1);const left=this.inventory.ammo.get(39)!;if(left.clip+left.reserve<=0)this.inventory.select(40);}
  return true;
 }
 /** Android FireProjectile (0x6fc3c4–490, 0x6fc5dc–6e4, 0x6fc980–cb08).
  * The player's counter and an NPC's target distance feed the same release checks.
  * Advance the hand in place so the caller's hearing event starts there too. */
 private releaseThrown(w:WeaponDefinition,source:Vec3,centre:Vec3,forward:Vec3,force:number,
  obstacle:(collider:RAPIER.Collider)=>boolean,owner?:number){
  const byPlayer=owner===undefined;
  const shooter=byPlayer?this.sim.playerBody:this.sim.world.getRigidBody(owner)??undefined;
  const collider=byPlayer?this.sim.playerCollider:undefined;
  const ahead=(source.x-centre.x)*forward.x+(source.z-centre.z)*forward.z;
  if(ahead<.3){
   source.x+=forward.x*(.3-ahead);source.z+=forward.z*(.3-ahead);
  }
  if(byPlayer){
   this.pedestrians()?.gunShot?.(source,w.id===17);
   this.onCrime?.(CRIME.explosion,'player');
  }
  // Project the hand onto the ped's plane. Above the centre, test another .6 beyond the hand.
  const losFrom=add(source,forward,-Math.max(.3,ahead));
  const losTo=source.y>centre.y?add(source,forward,.6):source,gap=distance(losFrom,losTo);
  const hit=gap>0?this.sim.world.castRay(new RAPIER.Ray(losFrom,forward),gap+2**-23,true,
   RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,collider,shooter,obstacle):null;
  let spawn=source;
  if(hit&&hit.timeOfImpact<=Math.fround(gap)){
   // RemoveNotAdd (0x6f8064) bursts a blocked bottle, grenade or charge and drops gas silently.
   if(w.kind==='molotov'){this.explode(source,EXPLOSION_TYPE.molotov,undefined,this.projectileCreator(byPlayer,owner));return;}
   if(w.kind==='gas')return;
   const behind={x:centre.x-forward.x,y:centre.y-.4,z:centre.z-forward.z};
   const ped=this.sim.world.intersectionWithShape(behind,{x:0,y:0,z:0,w:1},new RAPIER.Ball(.3),
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,collider,shooter,c=>c.solverGroups()===PED_SOLVER_GROUPS);
   if(ped){this.explode(source,EXPLOSION_TYPE.grenade,undefined,this.projectileCreator(byPlayer,owner));return;}
   spawn=behind;force=0;
  }
  // FireProjectile still consumes the round if AddProjectile has no free slot.
  if(this.projectiles.length<MAX_PROJECTILES)this.addProjectile({id:this.serial++,weapon:w.id,kind:w.kind,position:{...spawn},
   velocity:launchVelocity(w.kind,forward,force),fuse:projectileTuning(w.kind).fuse,stuck:false,byPlayer,owner,
   forward:w.kind==='gas'?forward:undefined});
 }
 /** CProjectileInfo::IsProjectileInRange (0x739860): whether a live projectile's position lies in the native box (x, y, z
  * min to max, CBox::IsPointInside), destroying those inside when asked. Only grenades, tear gas, molotovs and rockets
  * count: a satchel is skipped. */
 projectilesInBox(min:Vec3,max:Vec3,destroy=false){
  let found=false;
  this.projectiles=this.projectiles.filter(p=>{
   if(!['grenade','gas','molotov','rocket','guided'].includes(weaponById(p.weapon)?.kind??''))return true;
   const x=p.position.x,y=-p.position.z,z=p.position.y;
   if(!(x>=min.x&&x<=max.x&&y>=min.y&&y<=max.y&&z>=min.z&&z<=max.z))return true;
   found=true;return !destroy;
  });
  return found;
 }
 /** GetPlaneWeaponFiringStatus: the flare shares the gun clock, not either rocket clock. */
 fireAircraftFlare(plane:WorldPlane){
  if(plane.modelId!==520||!plane.occupied||plane.health<=0||this.sim.player.health<=0||
   !vehicleGunReady(this.nowMs,this.vehicleGunTimes.get(plane)??0,2000))return false;
  this.vehicleGunTimes.set(plane,this.nowMs>>>0);
  if(this.projectiles.length>=MAX_PROJECTILES)return false;
  const position=new Vector3(0,-1,2.5).applyQuaternion(new Quaternion().copy(plane.body.rotation())).add(plane.body.translation());
  this.addProjectile({id:this.serial++,weapon:WEAPON_FLARE,owner:plane.body.handle,byPlayer:true,
   position,velocity:{...plane.body.linvel()},fuse:projectileTuning('flare').fuse,stuck:false});
  return true;
 }
 private flareTarget?:number;
 /** GetPlaneWeaponFiringStatus (0x6e6bb0) consumes the proximity flag alongside
  * FlareJustDown, even when the shared gun timer prevents a release. */
 updateAircraftFlare(plane:WorldPlane,pressed:boolean){
  const automatic=this.flareTarget===plane.body.handle;
  this.flareTarget=undefined;
  return (pressed||automatic)&&this.fireAircraftFlare(plane);
 }
 /** GetPlaneWeaponFiringStatus (0x6e6c60–d98) checks UseRocket before
  * GetTarget. A rocket press can use an existing lock even on aim release,
  * but cannot acquire one or advance a pending mark to red. */
 updateAircraftLock(plane?:WorldPlane,aiming=true,rocket=false){
  if(!plane||plane.modelId!==520||!plane.occupied||plane.health<=0||this.sim.player.health<=0||(!aiming&&!rocket)){
   this.aircraftScope=undefined;this.aircraftLock=undefined;return;
  }
  if(this.aircraftScope?.plane!==plane){
   this.aircraftScope={plane,lock:new HeatSeekLock<number>(),red:false};
   this.aircraftLock=undefined;
  }
  // GetTarget sets the lock value read by IsLockedOn (0x702578).
  // A failed UseRocket rescan clears the visible marker at 0x702638
  // but leaves this value and the saved target intact for the next press.
  if(!rocket)this.aircraftScope.red=this.scanAircraft(plane,this.aircraftScope.lock,false)!==undefined;
 }
 private scanAircraft(plane:WorldPlane,lock:HeatSeekLock<number>,firing:boolean){
  const from=plane.body.translation(),forward=new Vector3(0,0,-1).applyQuaternion(new Quaternion().copy(plane.body.rotation()));
  const pick=(preferred?:number)=>pickHeatSeekTarget(this.heatSeekCandidates(),from,forward,1.2,{
   ignore:plane.body.handle,planesPriority:true,preferred,
  });
  const visible=(target:number)=>this.heatSeekVisible(from,target,plane.body);
  // Use whole game milliseconds for the unsigned timer comparisons.
  const ms=Math.floor(this.nowMs+1e-6)>>>0;
  if(!firing)lock.update(ms,pick,visible);
  const target=firing?lock.scan(ms,pick(lock.lastTarget),visible):lock.marked;
  const body=target===undefined?undefined:this.heatSeekBody(target);
  if(target===undefined||!body){this.aircraftLock=undefined;return;}
  const locked=target===lock.lastTarget&&lock.locked(ms);
  this.aircraftLock={plane,target,since:lock.pressedTime,locked,point:body.translation()};
  return locked?target:undefined;
 }
 fireAircraft(plane:WorldPlane,rocket=false){
  if(!(plane.occupied||plane.remoteControlled)||plane.health<=0||!plane.armed||this.sim.player.health<=0)return false;
  const gunRate=({447:40,464:40,476:80,520:17} as Record<number,number>)[plane.modelId]??60;
  if(!rocket&&!vehicleGunReady(this.nowMs,this.vehicleGunTimes.get(plane)??0,gunRate))return false;
  // FirePlaneGuns and FireUnguidedMissile fire a fresh CWeapon each time: an aircraft's guns and rockets never run out.
  const scope=this.aircraftScope;
  const target=rocket&&scope?.plane===plane&&scope.lock.pressedTime&&scope.red
   ?this.scanAircraft(plane,scope.lock,true):undefined;
  const guided=target!==undefined,clock=guided?this.guidedShots:this.unguidedShots;
  if(rocket){
   if(!plane.rocketsArmed)return false;
   // CVehicle (0x6d8d28) initializes both ordnance clocks to zero.
   if(!vehicleGunReady(this.nowMs,clock.get(plane)??0,guided?1000:500))return false;
   clock.set(plane,this.nowMs>>>0);
  }else this.vehicleGunTimes.set(plane,this.nowMs>>>0);
  this.aircraftShots++;
  // FirePlaneGuns fires a CWeapon of WEAPON_MINIGUN (Hunter, Hydra) or WEAPON_M4 (Rustler, Seasparrow): its weapon.dat
  // damage and range.
  const q=new Quaternion().copy(plane.body.rotation()),direction=new Vector3(0,0,-1).applyQuaternion(q),position=plane.body.translation(),from=new Vector3(0,0,-Math.min(6,plane.assets.collision!.bounds.radius)).applyQuaternion(q).add(position);
  if(rocket){
   const [x,y,z]=plane.ordnancePosition(),v=plane.body.linvel(),ahead=Math.max(0,direction.dot(v))*this.planeGunStepSeconds;
   const kind=guided?'guided':'rocket',velocity=launchVelocity(kind,direction,0,Math.hypot(v.x,v.y,v.z));
   // 0x6e776c–7888 fires +X and then -X through FireProjectile. Guided
   // missiles alternate world offsets and call AddProjectile directly.
   const pod=this.guidedLeft.has(plane)?-1:1;
   for(const side of guided?[pod]:[1,-1]){
    const origin=new Vector3(x*side,z,-y);
    if(!guided)origin.applyQuaternion(q);
    origin.add(position).addScaledVector(direction,ahead);
    const blocked=!guided&&this.launcherBlocked(origin,direction,plane.body);
    if(!guided)origin.add(direction);
    // Each pod spends its shot independently, including feedback and
    // cooldown when no projectile slot remains (0x6e75bc and 0x6e7888).
    if(blocked)this.explode({...origin},EXPLOSION_TYPE.rocket,undefined,true);
    else if(this.projectiles.length<MAX_PROJECTILES)this.addProjectile({id:this.serial++,weapon:guided?36:35,kind,position:origin,velocity:{...velocity},
     fuse:projectileTuning(kind).fuse,stuck:false,owner:plane.body.handle,target,byPlayer:true,
     forward:{x:direction.x,y:direction.y,z:direction.z}});
    if(!guided){
     // FireProjectile 0x6fcb40–bc reports the driver's crime and one hearing event.
     if(plane.occupied)this.onCrime?.(CRIME.fireWeapon,'player');
     this.pedestrians()?.gunShot?.({...origin},false);
    }
   }
   if(guided){if(pod===1)this.guidedLeft.add(plane);else this.guidedLeft.delete(plane);}
  }
  else this.fireAircraftGun(plane,true);
  if(rocket)this.onSound?.('fire',guided?36:35,from,'aircraft');
  else this.onCrime?.(CRIME.fireWeapon,'player');
  // FireUnguidedMissile shakes the player's pad 240 ms at 160; FireFixedMachineGuns 240 at the model's GetModelGunInfo
  // frequency (the Hunter and Cargobob 160, the Seasparrow, RC Baron and Mavericks 92, the Rustler 225, the Hydra 123).
  const gunFrequency=PLANE_GUN_SHAKE[plane.modelId];
  if(rocket)this.onPadShakeDirect?.(240,ROCKET_SHAKE);else if(gunFrequency)this.onPadShakeDirect?.(240,gunFrequency);
  return true;
 }
 /** FirePlaneGuns through the model's gun dummy or native hard point. Enemy rounds include CJ in the line test and
  * carry their creator through damage; only the player's shots report his crimes or shake his controller. */
 private fireAircraftGun(plane:WorldPlane,byPlayer:boolean){
  const weapon=plane.modelId===476||plane.modelId===447||plane.modelId===464?31:38,q=new Quaternion().copy(plane.body.rotation());
  const position=plane.body.translation();
  const cycle=plane.modelId===476?((this.planeGunCycles.get(plane)??0)+1)%3:0;
  if(plane.modelId===476)this.planeGunCycles.set(plane,cycle);
  // FirePlaneGuns mirrors model-space X before the second transform (APK 0x6e7128).
  // Both rounds share a cycle and timestamp, each with its own aim and impact.
  const barrels=plane.modelId===476||plane.modelId===520?2:1;
  for(let i=0;i<barrels;i++){
   const [x,y,z]=plane.gunPosition?.(cycle)??planeGunPosition(plane.modelId,cycle),velocity=plane.body.linvel();
   const from=new Vector3(i===0?x:-x,z,-y).applyQuaternion(q).add(position).addScaledVector(new Vector3(velocity.x,velocity.y,velocity.z),this.planeGunStepSeconds);
   const direction=new Vector3(0,0,-1).applyQuaternion(q);
   this.muzzleLights.aircraft(from);
   const barrel=cycle*2+i;
   this.fireMountedGun(plane,plane.body,from,direction,weapon,byPlayer,{aircraft:{plane,barrel,offset:[i===0?x:-x,y,z]}},plane.occupied,plane.modelId,plane.helicopter?3:4);
  }
  // FirePlaneGuns reports one M4 event per volley, including the minigun models.
  this.reportVehicleGun(plane.body,31,'aircraft');
 }
 /** ReportWeaponEvent uses the moving vehicle as the source for both 145 and 149. */
 reportVehicleGun(body:RAPIER.RigidBody,weapon:31|38,source:'vehicle'|'aircraft'){
  this.onSound?.('fire',weapon,body.translation(),source,{id:'vehicle:'+body.handle,position:()=>body.isValid()?body.translation():undefined});
 }
 /** Player-status Predator guns; independent of the driver's drive-by permission and inventory. */
 fireBoatFixedGuns(boat:import('../simulation/WorldBoat').WorldBoat,pressed:boolean,forward:boolean,gunOff=false,nowMs=this.nowMs){
  if(boat.modelId!==430||(!boat.occupied&&!boat.lawEnforcer)||boat.wrecked)return false;
  let guns=this.fixedBoatGuns.get(boat);if(!guns){guns=new NativeFixedMachineGuns();this.fixedBoatGuns.set(boat,guns);}
  const native=(v:Vec3):[number,number,number]=>[Math.fround(v.x),Math.fround(-v.z),Math.fround(v.y)];
  const shots=guns.step(nowMs,pressed,forward,gunOff||boat.gunSwitchedOff,()=>{
   const q=new Quaternion().copy(boat.body.rotation()),axis=(x:number,y:number,z:number)=>native(new Vector3(x,y,z).applyQuaternion(q));return [...axis(1,0,0),0,...axis(0,0,-1),0,...axis(0,1,0),0,...native(boat.body.translation()),0];
  },()=>Math.floor(Math.random()*32768),shot=>{
   // Native order: first spread, aim and hit, then the second barrel's random draws and fresh target query.
   const position=native(boat.body.translation()),candidates:FixedGunAimTarget[]=[],fleet=this.fleet();
   const add=(vehicle:VehicleVisibility&{disposed?:boolean;wrecked?:boolean;assets:{collision?:{bounds:{radius:number}}|null}},body:RAPIER.RigidBody)=>{if(vehicle.disposed||!body.isEnabled()||this.sim.vehicleInArea?.(vehicle)===false)return;candidates.push({position:native(body.translation()),radius:vehicle.assets.collision?.bounds.radius??0,scorched:vehicle.wrecked,self:body.handle===boat.body.handle});};
   for(const car of fleet?.cars??[])add(car,car.car.body);for(const vehicle of [...fleet?.boats??[],...fleet?.bikes??[],...fleet?.planes??[]])add(vehicle,vehicle.body);
   // Trains occupy the query's 15-entry budget before DoTankDoomAiming rejects their status.
   for(const train of fleet?.trains??[])if(!train.disposed&&train.body.isEnabled()&&this.sim.vehicleInArea?.(train)!==false)candidates.push({position:native(train.body.translation()),radius:train.asset.collision?.bounds.radius??0,status:6});
   const end=aimFixedMachineGun(position,shot.start,shot.end,candidates);this.fireInstantHitRound({x:shot.start[0],y:shot.start[2],z:-shot.start[1]},{x:end[0],y:end[2],z:-end[1]},shot.intensity);
  });if(!shots.length)return false;
  this.fixedGunVolleys++;this.reportVehicleGun(boat.body,31,'aircraft');return true;
 }
 private fireMountedGun(sourceVehicle:object,body:RAPIER.RigidBody,from:Vector3,forward:Vector3,weapon:number,byPlayer:boolean,fxOptions:Parameters<WeaponFxHost['gunshot']>[4],playerDriver:boolean,model:number,subtype:0|3|4){
  const info=this.inventory.info(weapon),amount=info?.damage??35,range=info?.weaponRange??400;
  // FireInstantHit (0x6fa710–0x6fa9ec) adjusts the line before dispersion.
  // Only aircraft acquire vehicles. The RC car scores pedestrians against CJ.
  const direction=forward.clone();
  if(byPlayer&&model){
   const native=(p:Vec3)=>[Math.fround(p.x),Math.fround(-p.z),Math.fround(p.y)];
   const vehicle=native(body.translation()),start=native(from),end=native(from.clone().addScaledVector(direction,range));
   const aim=driveByAutoAim({start,end,vehicle,owner:native(this.playerOrigin()),hasOwner:true,subtype,model,
    ...this.driveByAimQuery(start,end,body,subtype===3||subtype===4)});
   if(aim.index!==undefined)direction.set(aim.end[0]-start[0],aim.end[2]-start[2],start[1]-aim.end[1]).normalize();
  }
  direction.copy(vehicleGunDirection(direction,model,byPlayer,this.vehicleGunRandom));
  const hit=this.ray(from,direction,range,body,undefined,byPlayer),reach=hit?.timeOfImpact??range;
  // FireInstantHit (0x6faaa4–0x6faae8) posts both events with the full
  // dispersed ray, independently of the shorter trace and the FX flags.
  this.pedestrians()?.mountedGunShot?.({...from},add(from,direction,range),body);
  const direct=byPlayer&&(this.onSeatedShot||this.onAttachedShot)?this.directRiderHit(from,direction,reach,body):undefined;
  const tyre=this.tyreHit(from,direction,direct?.t??reach,body,direct?undefined:hit?.collider.handle);
  const seatedPlayer=byPlayer&&!tyre&&!direct&&hit&&this.onSeatedShot?this.seatedHit(from,direction,range,hit.collider.parent(),body):undefined;
  const occupant=tyre?undefined:direct??seatedPlayer;
  const seated=!byPlayer?this.npcSeatedShot?.(from,direction,range,body,hit?.collider.parent(),{distance:tyre?.t??reach,tyre:!!tyre}):undefined;
  const end=from.clone().addScaledVector(direction,occupant?.t??seated?.t??tyre?.t??reach);
  this.tracer(from,end,'aircraft',.1);this.fx?.gunshot(from,forward,weapon,true,fxOptions);
  if(occupant){
   const piece='piece' in occupant?occupant.piece:9;
   const normal='normal' in occupant?occupant.normal:normalize(add(end,add(seatedHeadPoint(occupant.target),{x:0,y:OCCUPANT_HEAD_LIFT,z:0}),-1));
   this.reportPedBulletHit(end,normal,direction);
   const result=this.damageSeated(occupant.target,amount,weapon,false,piece,playerDriver?'vehicle':'remote');
   if(result)this.fx?.bulletHit({point:end,normal,collider:this.seatKey(occupant.target),ped:{head:piece===9,dead:result==='killed'}},8);
  }else if(seated)seated.hit(amount,weapon);
  else if(tyre)tyre.car.burstTyre(tyre.wheel,true,byPlayer?'player':'ped');
  else if(hit){
   const blood=this.hitFx(hit,end,8,weapon,direction,{byPlayer,playerPedCreator:false});
   if(!byPlayer&&hit.collider.handle===this.sim.playerCollider.handle){const accepted=this.sim.damagePlayer(amount,false,{weapon,from,piece:hit.pedPiece});blood?.(accepted);}
   else{
    const accepted=this.damage(hit.collider.handle,amount,direction,false,'bullet',{weapon,point:end,piece:hit.pedPiece,byPlayer,sourceVehicle,creator:byPlayer&&!playerDriver?'remote':'vehicle'});
    // DoBulletImpact 0x6ffa58–6ffbbc pushes bodywork even when damage is refused.
    this.pushShotVehicle(hit,end,weapon);blood?.(accepted);
   }
  }
 }
 /** The SCM command creates a fresh minigun, independent of the held weapon and its ammo; timestamp is shared
  * with regular plane guns, and script gunfire itself adds no player-input crime or controller shake. */
 fireHunterGun(vehicle:object,body:RAPIER.RigidBody,matrix:HunterGunMatrix,nowMs:number,timeStep:number,byPlayer:boolean,bounds?:{center:readonly number[];radius:number}){
  if(!vehicleGunReady(nowMs,this.vehicleGunTimes.get(vehicle)??0,150))return false;
  this.fireVehicleMinigun(vehicle,body,matrix,nowMs,timeStep,byPlayer,bounds,false);
  this.aircraftShots++;return true;
 }
 /** 0x6a98b8: a remotely controlled Tiger shares its last shot time with 0541.
  * The opponents in ZERO4 fire through the script's independent 06BC command. */
 fireTigerGun(car:import('../simulation/WorldCar').WorldCar,nowMs:number,stepSeconds:number){
  if(car.modelId!==564||!car.remoteControlled||car.disposed||car.wrecked||car.health<=0||
   !vehicleGunReady(nowMs,this.vehicleGunTimes.get(car)??0,60))return false;
  const body=car.car.body,m=nativeMatrixOf(body.rotation(),body.translation());
  const vec=([x,y,z]:readonly number[])=>({x,y,z});
  const matrix={right:vec(m.right),forward:vec(m.forward),up:vec(m.up),position:vec(m.position)};
  this.fireVehicleMinigun(car,body,matrix,nowMs,stepSeconds*50,true,car.assets.collision?.bounds??undefined,true);
  return true;
 }
 private fireVehicleMinigun(vehicle:object,body:RAPIER.RigidBody,matrix:HunterGunMatrix,nowMs:number,timeStep:number,byPlayer:boolean,bounds:{center:readonly number[];radius:number}|undefined,tiger:boolean){
  const v=body.linvel(),moveSpeed={x:Math.fround(v.x/50),y:Math.fround(-v.z/50),z:Math.fround(v.y/50)};
  const origin=(tiger?tigerGunOrigin:hunterGunOrigin)(matrix,moveSpeed,timeStep);
  const from=new Vector3(origin.x,origin.z,-origin.y),direction=new Vector3(matrix.forward.x,matrix.forward.z,-matrix.forward.y).normalize();
  const c=bounds?.center??[0,0,0],center={x:matrix.position.x+matrix.right.x*c[0]+matrix.forward.x*c[1]+matrix.up.x*c[2],y:matrix.position.z+matrix.right.z*c[0]+matrix.forward.z*c[1]+matrix.up.z*c[2],z:-(matrix.position.y+matrix.right.y*c[0]+matrix.forward.y*c[1]+matrix.up.y*c[2])};
  const model='modelId' in vehicle&&typeof vehicle.modelId==='number'?vehicle.modelId:0;
  const subtype='helicopter' in vehicle&&typeof vehicle.helicopter==='boolean'?(vehicle.helicopter?3:4):0;
  // Both routines fire an ordinary minigun round and independently eject a small shell.
  const flash=this.muzzleLights.instantHit(38,from,this.inventory.info(38)?.loop);
  const creator={position:{x:matrix.position.x,y:matrix.position.z,z:-matrix.position.y},center,radius:bounds?.radius??0};
  this.fireMountedGun(vehicle,body,from,direction,38,byPlayer,{
   hunter:{body,flash,forward:matrix.forward,right:matrix.right},
   shell:{direction:[0,Math.fround(.1)],size:Math.fround(.025),creator},
  },byPlayer&&(vehicle as {occupied?:boolean}).occupied===true,model,subtype);
  this.vehicleGunTimes.set(vehicle,nowMs>>>0);
  this.reportVehicleGun(body,38,tiger?'vehicle':'aircraft');
 }

 private playerVehicleBody(f=this.fleet()){
  if(!f)return;
  // FindPlayerVehicle(-1, false) (0x4afb38) includes the occupied train.
  return this.sim.playerVehicleBody?.()??[...f.cars].find(carriesPlayer)?.car.body??
   [...f.boats??[],...f.bikes??[],...f.planes??[],...f.trains??[]].find(carriesPlayer)?.body;
 }
 /** Attack missions target FindPlayerVehicle only; dogfight targets the player's vehicle or his ped.
  * The native missile check directly calls AddProjectile, independently of FireUnguidedMissile's model gates. */
 private updateAIPlaneWeapons(previousMs:number){
  if(this.sim.player.health<=0)return;
  const f=this.fleet();if(!f)return;
  const attackers=[...f.planes??[]].filter(plane=>{
   const mission=plane.planePilot?.mission;
   return plane.scriptStatus===3&&!plane.occupied&&plane.health>0&&!plane.frozen&&!plane.helicopter&&
    (mission===MISSION_PLANE_ATTACK_PLAYER||mission===MISSION_PLANE_ATTACK_PLAYER_POLICE||mission===MISSION_PLANE_DOG_FIGHT_PLAYER);
  });
  if(!attackers.length)return;
  const ride=this.playerVehicleBody(f);
  for(const plane of attackers){
   const mission=plane.planePilot!.mission;
   const target=ride??(mission===MISSION_PLANE_DOG_FIGHT_PLAYER?this.sim.playerBody:undefined);
   const q=new Quaternion().copy(plane.body.rotation()),forward=new Vector3(0,0,-1).applyQuaternion(q),position=plane.body.translation();
   // GetAIPlaneToDoDogFightAgainstPlayer (0x3d9dec) uses CJ's entity
   // origin on foot, even if crouching lowers the physics capsule.
   const pedTarget=target===this.sim.playerBody;
   const request=planeWeaponRequests(position,forward,pedTarget?this.playerOrigin():target?.translation(),plane.weaponSelection,this.nowMs,previousMs);
   const rate=({447:40,476:80,520:17} as Record<number,number>)[plane.modelId]??60;
   if(request.guns&&plane.armed&&vehicleGunReady(this.nowMs,this.vehicleGunTimes.get(plane)??0,rate)){
    this.vehicleGunTimes.set(plane,this.nowMs>>>0);this.fireAircraftGun(plane,false);this.aircraftShots++;
   }
   if(request.missile&&target&&this.projectiles.length<MAX_PROJECTILES){
    const origin=new Vector3().copy(position).addScaledVector(forward,4).addScaledVector(new Vector3(0,1,0).applyQuaternion(q),-3);
    const v=plane.body.linvel();
    this.addProjectile({id:this.serial++,weapon:36,position:origin,velocity:launchVelocity('guided',forward,1,Math.hypot(v.x,v.y,v.z)),
     fuse:projectileTuning('guided').fuse,stuck:false,target:target.handle,pedTarget,kind:'guided',owner:plane.body.handle,forward,byPlayer:false});
    this.aircraftShots++;this.onSound?.('fire',36,origin,'aircraft');
   }
  }
 }
 /** SteerAIHeliToAttackPlayer calls the shared gun check and the helicopter's unguided-rocket check.
  * FindPlayerEntity selects CJ on foot or his occupied vehicle; these helpers use native Z-up float32 order. */
 private updateAIHelicopterWeapons(previousMs:number){
  if(this.sim.player.health<=0)return;
  const fleet=this.fleet();if(!fleet)return;
  const attackers=[...fleet.planes??[]].filter(heli=>heli.helicopter&&!heli.occupied&&!heli.remoteControlled&&!heli.frozen&&heli.health>0&&
   (heli.heliPilot?.mission===MISSION_HELI_ATTACK_PLAYER||heli.heliPilot?.mission===MISSION_HELI_ATTACK_PLAYER_FLY_AWAY));
  if(!attackers.length)return;
  const ride=this.playerVehicleBody(fleet);
  const p=this.sim.player.position,target=ride?.translation()??{x:p.x,y:p.y+PED_ORIGIN_HEIGHT,z:p.z};
  const native=(v:Vec3)=>({x:v.x,y:-v.z,z:v.y});
  for(const heli of attackers){
   const q=new Quaternion().copy(heli.body.rotation()),position=heli.body.translation(),forward=new Vector3(0,0,-1).applyQuaternion(q),right=new Vector3(1,0,0).applyQuaternion(q);
   const request=heliWeaponRequests(native(position),native(right),native(forward),native(target),heli.weaponSelection,this.nowMs,previousMs),rate=heli.modelId===447?40:60;
   if(request.guns&&heli.armed&&vehicleGunReady(this.nowMs,this.vehicleGunTimes.get(heli)??0,rate)){
    this.vehicleGunTimes.set(heli,this.nowMs>>>0);this.fireAircraftGun(heli,false);this.aircraftShots++;
   }
   if(request.rocket&&this.projectiles.length<MAX_PROJECTILES){
    const r=request.rocket,origin=new Vector3(r.origin.x,r.origin.z,-r.origin.y),direction={x:r.direction.x,y:r.direction.z,z:-r.direction.y},v=heli.body.linvel();
    this.addProjectile({id:this.serial++,weapon:35,position:origin,velocity:launchVelocity('rocket',direction,1,Math.hypot(v.x,v.y,v.z)),
     fuse:projectileTuning('rocket').fuse,stuck:false,kind:'rocket',owner:heli.body.handle,forward:direction,byPlayer:false});
    this.aircraftShots++;this.onSound?.('fire',35,origin,'aircraft');
   }
  }
 }
 /** Random offset inside the native free-aim crosshair circle (CPlayerPed::GetWeaponRadiusOnScreen). */
 private aimSpread(direction:Vec3,info:NativeWeaponInfo,event?:PlayerShotLine){
  // CWeapon::FireInstantHit's third-person free aim (iOS 0x1004951c0; PC's is unreversed). The player's
  // m_nWeaponAccuracy is 95 for a gun he can aim (100 otherwise), so the spread is (100 − 95) / the row's accuracy,
  // halved ducking, and none for a shotgun. It is scaled by min(15 / range, 1) × 0.75 × m_fAttackButtonCounter: the
  // first shot is exact. The end of the 3 × range line then sits on a circle of that radius, swept once a second by
  // the game clock (not at random), and each shot adds damage / 25 to the counter.
  if(!hasWeaponFlag(info,WEAPON_FLAG.canAim)||info.type===25||info.type===26||info.type===27)return direction;
  const base=Math.fround((100-95)/info.accuracy)*(this.sim.player.crouched?.5:1);
  const radius=base*Math.min(15/info.weaponRange,1)*(.75*this.attackButtonCounter);
  this.attackButtonCounter+=info.damage/25;this.gunTaskUntilMs=this.nowMs+GUN_TASK_LINGER_MS;
  if(radius===0)return direction;
  const theta=this.nowMs*Math.fround(.0062831854),length=3*info.weaponRange;
  const x=Math.sin(theta)*radius,y=Math.cos(theta)*radius;
  if(event)event.end=spreadPoint(event.end,event.front,x,y);
  return normalize(spreadPoint(direction,direction,x/length,y/length));
 }
 /** UseGun::FireGun (0x616d3c–e50) supplies the hand and muzzle separately.
  * FireInstantHit (0x6fb120) uses the hand projected onto the camera line
  * for its full 3 × range target, even when the physical shot hits nearby. */
 private playerShotLine(camera:{origin:Vec3;direction:Vec3},info:NativeWeaponInfo,fallback:Vec3,left?:boolean):PlayerShotLine{
  const hand=left===undefined?undefined:this.handPosition?.(left),f=Math.fround;
  const start=hand?{x:hand.x,y:f(hand.y+f(info.fireOffset[2]+f(.15))),z:hand.z}:fallback;
  const front=normalize(camera.direction),delta=add(start,camera.origin,-1);
  const along=delta.x*front.x+delta.y*front.y+delta.z*front.z;
  return {start,front,end:add(camera.origin,front,along+3*info.weaponRange)};
 }
 /** Until when the gun task (CTaskSimpleUseGun) counts as running after a shot fired without aiming. */
 private gunTaskUntilMs=-Infinity;
 private cameraRound(id:number){
  // CWeapon::Fire dispatches these guns to FireM16_1stPerson in modes 34 and 45.
  // Shotguns still use FireInstantHit even when CJ is attached.
  return (this.firstPerson==='heliCannon'||this.firstPerson==='m16')&&(id>=22&&id<=24||id>=28&&id<=33||id===38);
 }
 private cameraInfo(id:number,info:NativeWeaponInfo){
  return this.native&&nativeWeaponInfo(this.native,id,1)||info;
 }
 /** FireM16_1stPerson after impact (Android 0x6fc104–0x6fc278).
  * The mount reduces recoil to 30%. The shot itself has no random spread. */
 private cameraFeedback(info:NativeWeaponInfo){
  if(this.onMountedRecoil){
   const scale=(info.type===30?.00015:info.type===31?.0003:.0002)*
    (this.firstPerson==='heliCannon'||this.sim.player.crouched?.3:1);
   const kick=()=>(Math.floor(Math.random()*128)-64)*scale;
   this.onMountedRecoil(kick(),kick());
  }
  const duration=Math.trunc((info.loop.end-info.loop.start)*900);
  const frequency=130+Math.max(0,Math.min(80,20-duration));
  this.onPadShakeDirect?.(Math.min(65535,Math.trunc(this.planeGunStepSeconds*50*20000/frequency)),frequency);
 }
 /** UseGun keeps the same association through aim, fire and recoil. A tap
  * still plays through the second marker. Only a held command renews it. */
 private stepGunTask(dt:number,camera:ShotCamera|undefined,justReloaded:boolean){
  const info=this.inventory.info(),crouched=this.sim.player.crouched;
  if(!info||!usesGunMarkers(info.type)||!this.ready||this.inventory.cooldown>0||
     this.inventory.reloading&&hasWeaponFlag(info,WEAPON_FLAG.reload)){this.interruptGunTask();return;}
  if(this.gunTask?.info!==info||this.gunTask.crouched!==crouched)this.interruptGunTask();
  const mode=firstPersonMode(info.type,info);
  const inMode=!mode||this.firstPerson===mode||mode==='m16'&&this.firstPerson==='heliCannon';
  // Releasing aim can leave a rifle's FIRE association running. At its marker
  // CWeapon::Fire falls through to FireInstantHit (0x6fa048–a4). A launcher
  // instead needs its active camera at FireProjectile (0x6fc360–3a0).
  if(!inMode&&!this.gunTask?.shot){this.interruptGunTask();return;}
  if(!this.gunTask?.shot){
   // StartAnim 0x615c9c–ce4 resumes at loop.start after command RELOAD
   // on bReload2Start rows. Holding the trigger can resume without aiming.
   if(justReloaded&&hasWeaponFlag(info,WEAPON_FLAG.reload2Start)&&(this.aiming||this.fireHeld)){
    this.gunTask={info,crouched,time:(crouched?info.loop2:info.loop).start};return;
   }
   if(!this.aiming){this.interruptGunTask();return;}
   // ProcessPlayerWeapon runs before the AIM step in the APK. In the
   // browser input follows this tick, so remember whether AIM was moving
   // when it began, including the update which first pauses at loop.start.
   if(!this.gunTask)this.gunTask={info,crouched,time:0};
   else{
    this.gunTask.settling=this.gunTask.time<(crouched?info.loop2:info.loop).start;
    this.gunTask.time=stepNativeUseGunAim(info,this.gunTask.time,dt,crouched);
   }
   return;
  }
  const task=this.gunTask,view=camera??this.gunTask.shot;
  const step=stepNativeUseGun(info,task.time,dt,{crouched,repeat:this.fireHeld&&!usesTargetingButton(info.type),aim:this.aiming,
   alreadyFired:task.alreadyFired,
   rounds:this.inventory.availableRounds,reloading:!!this.inventory.reloading,leftBlocked:this.leftGunBlocked});
  task.time=step.time;
  // SetPedPosition dispatches right then left if a long frame crossed both.
  // The Tec-9 can cross the left marker and wrap on the very same tick.
  if(step.right&&(inMode||!mode||!isRocketMode(mode))){
   task.alreadyFired=this.fireRound(view,this.sim.player.heading,info,inMode?mode:undefined,'right');
  }
  if(step.left&&this.gunTask===task&&this.inventory.info()===info)this.fireRound(view,this.sim.player.heading,info,mode,'left');
  // The pump shotgun cycles its one-shell clip within the firing animation.
  // Only bReload weapons replace the firing association with a reload clip.
  if(this.inventory.reloading&&hasWeaponFlag(info,WEAPON_FLAG.reload)||step.finished&&!this.aiming)this.interruptGunTask();
  else if(step.finished)task.shot=undefined;
 }
 /** A real trigger drives UseGun. A direct fireAt call supplies an already
  * resolved shot, except for paired guns and throws which span multiple ticks. */
 fire(camera:ShotCamera,facing=this.sim.player.heading,lockedPed?:number,source:'trigger'|'direct'='direct'){
   // Attachment disables the ped's collision, without disabling his weapon task. Seated bodies are disabled.
   const w=this.inventory.weapon;if(!this.ready||this.sim.player.health<=0||this.sim.player.swimming||!this.sim.playerBody.isEnabled())return false;
  // CWeapon::Fire does nothing with the parachute: player_parachute.scm opens it on the button the fire reads, and
  // without the script the browser's own canopy stands in for it.
  if(w.kind==='parachute'&&(this.sim.player.grounded||this.scriptParachute()))return false;
  // CTaskSimpleThrowProjectile: a throwable's press starts WEAPON_start_throw; the projectile leaves at the throw
  // clip's fire frame (stepThrow), where the ammunition is spent.
  if(THROWN_KINDS.has(w.kind)){
   if(this.throwState)return false;
   const ammo=this.inventory.ammo.get(w.id);if(this.inventory.cooldown>0||this.inventory.reloading||!ammo||this.inventory.magazine()&&ammo.clip<=0)return false;
   this.throwState={clip:THROW_START_CLIP,elapsed:0,heldMs:0,released:!this.fireHeld,fired:false};
   this.onThrowClip?.(THROW_START_CLIP);return true;
  }
  if(source==='trigger'&&usesTargetingButton(w.id)&&this.inventory.scopeReloadEnded)return false;
  const info=this.inventory.info();
  const timed=!!info&&usesGunMarkers(w.id)&&(source==='trigger'||hasWeaponFlag(info,WEAPON_FLAG.twinPistol));
  if(timed&&this.gunTask?.info===info&&(this.gunTask.shot||this.gunTask.settling&&usesTargetingButton(w.id)))return false;
  // A b1stPerson weapon only gets PlayerPassiveControlGun outside its camera weapon mode: it cannot fire.
  const mode=info?firstPersonMode(w.id,info):undefined;
  if(mode&&this.firstPerson!==mode&&!(mode==='m16'&&this.firstPerson==='heliCannon'))return false;
  if(w.kind==='melee'&&this.stealthReady>=1/16){
   // The victim is the one KILL_Partial was readied on (m_pTargetedObject), not a fresh pick at the press.
   const target=this.stealthTarget();
   // Pressing attack with KILL_Partial blended past 0.5 starts the stealth kill instead of a melee swing.
   // CTaskSimplePlayerOnFoot::ProcessPlayerWeapon reports CRIME_STAB_PED whoever the victim is.
   if(target&&target.id===this.stealthCandidate){
    const liveTarget=this.pedestrians()?.stealthKill?.(target.id,this.sim.player.position);
    if(liveTarget){
     this.stealth={id:target.id,remaining:this.stealthClipSeconds,target:liveTarget};this.stealthReady=0;
     this.onSound?.('impact',w.id,this.sim.player.position,'stealth');this.onCrime?.(CRIME.stabPed,`ped:${target.id}`);this.onStealth?.(this.stealthClipSeconds);this.onHit?.(w.id);return true;
    }
   }
  }
  // ProcessPlayerWeapon: an instant-hit or area gun fired at a ped in reach swings the butt instead (PISTOLWHIP).
  if(info&&!this.cameraRound(w.id)&&(info.fire==='instant'||info.fire==='area')&&this.inventory.cooldown<=0&&!this.inventory.reloading){
   const {position,crouched}=this.sim.player;
   if(this.lastWhipWeapon!==w.id&&(this.pedestrians()?.canPistolWhip?.(position,facing,lockedPed)||this.canWhipRider(position,facing,lockedPed))){
    const stage=NATIVE_PISTOL_WHIP_STAGE,duration=this.onPistolWhip?.(crouched)??13/30;
    this.lastWhipWeapon=w.id;
    this.strike={remaining:stage.hit,weapon:w.id,damage:stage.damage,move:crouched?1:0,stage,whip:true};
    this.inventory.cooldown=Math.max(stage.hit,duration);
    return true;
   }
   this.lastWhipWeapon=undefined;
  }
  // A press while a combo move plays waits for its chain frame (CTaskSimpleFight chains moves; ProcessPed is a stub).
  if(w.kind==='melee'&&(this.inventory.cooldown>0||this.strike?.weapon===w.id)&&info&&meleeComboFor(this.inventory.meleeCombo(w.id))){this.meleeQueued=w.id;return false;}
  // UseGun can still hand off to the gun butt while the barrel is blocked.
  if((timed||source==='trigger')&&this.gunObstructed)return false;
  if(timed){
   if(this.inventory.reloading||this.inventory.cooldown>0||!this.inventory.availableRounds)return false;
   const crouched=this.sim.player.crouched;
   const time=this.gunTask?.info===info&&this.gunTask.crouched===crouched?this.gunTask.time:0;
   this.gunTask={info,crouched,time,shot:camera};return true;
  }
  return this.fireRound(camera,facing,info,mode);
 }
 /** UseGun::FireGun 0x616ccc–e3c transforms the fire offset by the
  * right hand, falling back to the ped origin plus 0.7 when unposed. */
 private playerNozzle(info:NativeWeaponInfo){
  return this.handFireOffset?.(info.fireOffset)??add(this.playerOrigin(),{x:0,y:.7,z:0});
 }
 /** Third-person aim checks the current hand's muzzle path. Mounted bullets use the camera directly. */
 private fireRound(camera:ShotCamera,facing:number,info:NativeWeaponInfo|undefined,mode:FirstPersonMode|undefined,hand?:'left'|'right'){
  const w=this.inventory.weapon;
  if(!(hand?this.inventory.fireAtMarker():this.inventory.fire()))return false;
  this.lastHand=hand??'right';
  // FireGun tests the resulting weapon state. Emptying the clip with
  // rounds in reserve enters RELOADING before DoGunFlash.
  if((w.kind==='bullet'||w.kind==='shotgun')&&!this.inventory.reloading)this.gunFlash[this.lastHand]=GUN_FLASH_START;
  if(!hand)this.onUse?.(w);
  this.onSound?.('fire',w.id,this.sim.player.position);
  // CTaskComplexUseGoggles: goggles_put_on runs first; PutOnGoggles/TakeOffGoggles apply when it finishes.
  if(w.kind==='nightvision'||w.kind==='infrared'){if(!this.goggles)this.goggles={kind:w.kind,remaining:this.gogglesClipSeconds,putOn:this.vision!==w.kind};return true;}
  if(w.kind==='parachute'){this.parachute=true;return true;}
  if(w.kind==='camera'){this.photoRequested=true;this.onPhotograph?.();return true;}
  // CWeapon::Fire 0x6fa0dc–108 sets +0x584 bit 16 except for photographs.
  // CTaskSimpleFight and the equipment tasks do not pass through Fire.
  if(w.kind!=='melee')this.firingWeapon=true;
  // CWeapon::Fire's WEAPON_DETONATOR: CWorld::UseDetonator, then m_AmmoInClip = m_TotalAmmo = 1 and the shot's
  // decrement leaves the detonator empty, however many satchels were thrown.
  if(w.kind==='detonator'){const ammo=this.inventory.ammo.get(w.id);if(ammo){ammo.clip=0;ammo.reserve=0;}this.useDetonator();return true;}
  if(mode==='sniper'&&info)return this.fireSniper(w,info,camera);
  if(hand&&info?.fire==='area'){
   const origin=this.playerNozzle(info);
   const {target,direction}=areaWeaponAim(info,origin,facing,this.areaAim?.(camera));
   this.addAreaShot(w.id,info,origin,target,undefined,direction);
   this.fx?.areaEffect(w.id,origin,direction);
   return true;
  }
  const left=hand==='left';
  const shotBody=(w.kind==='bullet'||w.kind==='shotgun'?this.instantHitIgnoredBody?.():undefined)??this.sim.playerBody;
  const handSource=(leftHand:boolean)=>{let at={...this.sim.player.position,y:this.sim.player.position.y+(this.sim.player.crouched?.9:1.3)};
   const m=w.kind==='bullet'||w.kind==='shotgun'||info?.fire==='area'?this.muzzle?.(leftHand):undefined;
   if(m&&distance(at,m)<3&&!this.ray(at,normalize(add(m,at,-1)),distance(at,m),shotBody))at={...m};return at;};
  // The attached first-person camera is the start of the ray. A low hand
  // behind a seat must not move the shot below the visible crosshair.
  const mounted=!!info&&this.cameraRound(w.id);
  const launcher=!!mode&&isRocketMode(mode);
  let source=launcher&&info?this.playerNozzle(info):mounted?camera.origin:handSource(left);
  const range=info&&info.fire!=='melee'?playerAimReach(w.kind,info):w.range;
  let direction=normalize(camera.direction);
  if(w.kind==='melee')direction={x:Math.sin(facing),y:0,z:Math.cos(facing)};
  else if(!mounted&&!launcher){
   // CCamera::Find3rdPersonCamTargetVector: the crosshair line starts where it passes the muzzle (the camera source moved
   // along it by the muzzle's projection), so nothing between the camera and CJ is the sight, and the range counts from there.
   const along=Math.max(0,(source.x-camera.origin.x)*direction.x+(source.y-camera.origin.y)*direction.y+(source.z-camera.origin.z)*direction.z);
   const start=add(camera.origin,direction,along),sight=this.ray(start,direction,range,shotBody),reach=sight?.timeOfImpact??range;
   const rider=info&&(w.kind==='bullet'||w.kind==='shotgun')?this.bikerHit(start,direction,reach,shotBody):undefined;
   // The camera must see the same wheel as the muzzle. A motorcycle's
   // suspension rays leave empty space where the tyre is drawn.
   const wheel=info&&(w.kind==='bullet'||w.kind==='shotgun')?this.tyreHit(start,direction,rider?.t??reach,shotBody,rider?undefined:sight?.collider.handle):undefined;
   const target=add(start,direction,wheel?.t??rider?.t??reach);
   direction=normalize(add(target,source,-1));
  }
  if(w.kind==='melee'){
   // The press makes (or drives) the fight task, with 2000 ms of idle life from here.
   this.fightStanceUntilMs=this.nowMs+2000;
   const heldComboName=info?this.inventory.meleeCombo(w.id):undefined,heldCombo=meleeComboFor(heldComboName);
   if(heldComboName&&heldCombo){
    const flags=playerMeleeMoves(heldComboName,this.inventory.allowedAttackMoves);
    // ChooseAttackPlayer uses AMOVING at PEDMOVE_JOG or faster (iOS 0x1003aa6a4). The aimed shuffle is a fight stance.
    const moving=!this.aiming&&this.sim.footMove!=='still'&&this.meleeRunHeld?.()!==false;
    const crowd=this.pedestrians(),{position:feet,heading}=this.sim.player;
    const downed=moving?undefined:crowd?.groundMeleeTarget?.(feet,heading,heldCombo.ground.radius);
    const special=moving?MELEE_MOVE_FLAG.moving:downed?MELEE_MOVE_FLAG.ground:0;
    const fallback=!!special&&!(flags&special),comboName=fallback?'UNARMED':heldComboName,combo=fallback?NATIVE_MELEE_COMBOS.UNARMED:heldCombo;
    const durations=this.meleeClips?.(comboName)?.durations;
    const lastStage=flags&MELEE_MOVE_FLAG.attack3?2:flags&MELEE_MOVE_FLAG.attack2?1:0;
    const now=this.nowMs/1000;
    const chaining=!special&&w.id===this.meleeWeapon&&this.meleeCombo===comboName&&this.meleeStage<lastStage;
    this.meleeStage=chaining?nextChainIndex(this.meleeStage,now-this.meleeAt,combo.stages[this.meleeStage].chain):0;
    this.meleeWeapon=w.id;this.meleeCombo=comboName;this.meleeAt=special?-Infinity:now;
    const turn=downed?Math.atan2(downed.position.x-feet.x,downed.position.z-feet.z):crowd?.standingMeleeHeading?.(feet,heading);
    const swing:MeleeSwing=moving?{kind:'moving'}:downed?{kind:'ground'}:{kind:'attack',stage:this.meleeStage as 0|1|2};
    const move=swing.kind==='attack'?combo.stages[swing.stage]:combo[swing.kind];
    const duration=swing.kind==='attack'?durations?.attacks[swing.stage]:durations?.[swing.kind];
    const end=Math.max(move.hit,duration??move.chain);
    this.meleeTurn=turn===undefined?undefined:{heading:turn,until:this.nowMs+end*1000};
    this.onMeleeSwing?.(w,swing,comboName);
    // With no further link the native task lets the terminal attack finish its animation.
    this.inventory.cooldown=swing.kind==='attack'&&swing.stage===lastStage?end:this.nextMoveAfter(move,duration);
    this.strike={remaining:move.hit,weapon:w.id,damage:move.damage,move:moving?4:downed?3:this.meleeStage,
     stage:move,target:downed?.handle,combo:comboName};
    return true;
   }
   this.meleeWeapon=w.id;
   const hit=this.sim.world.castShape(source,{x:0,y:0,z:0,w:1},direction,new RAPIER.Ball(.45),.01,w.range,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,this.sim.playerBody);
   // Without WEAPON.DAT there is no melee.dat combo: the swing cuts whatever is in front at once.
   if(hit){this.damage(hit.collider.handle,w.damage,direction,false,'melee',{weapon:w.id});this.onSound?.('impact',w.id,source);this.effect('impact',add(source,direction,hit.time_of_impact));}
   this.onMeleeSwing?.(w,{kind:'attack',stage:0});
   return true;
  }
  // FIRE_WEAPON for each shot (FireSniper, DoBulletImpact) and EXPLOSION for CWeapon::FireProjectile; FireAreaEffect
  // (flamethrower, spray can, extinguisher) reports with no victim, which CCrime::ReportCrime ignores.
  if(!['flame','spray','extinguisher'].includes(w.kind))this.onCrime?.(['rocket','guided','grenade','molotov','satchel'].includes(w.kind)?CRIME.explosion:CRIME.fireWeapon,'player');
  if(info&&(w.kind==='bullet'||w.kind==='shotgun')){
   // FireM16_1stPerson uses the standard row and three times its range.
   const row=mounted?this.cameraInfo(w.id,info):info;
   if(!mounted){
    // FireM16_1stPerson (0x6fbe58) emits neither event. Shotguns always use FireInstantHit.
    const event=this.playerShotLine(camera,row,source,left);
    return this.fireInstantHit(w,row,source,direction,shotBody,range,'onFoot',event);
   }
   const fired=this.fireInstantHit(w,row,source,direction,shotBody,3*row.weaponRange,'mounted');
   if(fired)this.cameraFeedback(row);
   return fired;
  }
  if(['bullet','shotgun'].includes(w.kind)){
   if(!this.cameraRound(w.id)&&!(this.firstPerson==='m16'&&w.kind==='bullet')){
    this.muzzleLights.instantHit(w.id,source);
    this.pedestrians()?.gunShot?.(source,w.id===23,undefined,add(source,direction,range));
   }
   const right=normalize({x:-direction.z,y:0,z:direction.x}),up=normalize({x:-direction.y*direction.x,y:direction.x**2+direction.z**2,z:-direction.y*direction.z});
   for(let i=0;i<w.pellets;i++){const angle=i*2.399963+(this.inventory.shots%11)*.3,r=w.spread*(1-this.inventory.proficiency*.25)*(w.pellets>1?Math.sqrt((i+.5)/w.pellets):this.aiming?.2:1),dir=normalize(add(add(direction,right,Math.cos(angle)*r),up,Math.sin(angle)*r));const hit=this.ray(source,dir,w.range,shotBody),end=add(source,dir,hit?.timeOfImpact??w.range);this.tracer(source,end,'player',.065);if(hit){this.effect('impact',end);if(this.damage(hit.collider.handle,w.damage,dir,false,'bullet',{weapon:w.id,point:end})&&this.hitTrains)this.onHit?.(w.id);}}
   return true;
  }
  if(info?.fire==='area'){this.addAreaShot(w.id,info,source,add(source,direction,range));this.fx?.areaEffect(w.id,source,direction);return true;}
  if(['flame','spray','extinguisher'].includes(w.kind)){
   const hit=this.ray(source,direction,w.range),end=add(source,direction,hit?.timeOfImpact??w.range);this.effect(w.kind as 'flame'|'spray'|'extinguisher',source,end,.25,.45);
   if(hit&&w.damage)this.damage(hit.collider.handle,w.damage,direction,false,'bullet',{weapon:w.id,point:end});
   // Without WEAPON.DAT there are no CShotInfo shots: put out fires within 4 of the spray's end.
   if(w.kind==='extinguisher')this.fires.extinguishPoint(this.toNative(end),4);
   return true;
  }
  // FireProjectile tests the first metre even with a full projectile pool.
  // Both RemoveNotAdd and a failed AddProjectile still report the launch.
  const blocked=launcher&&this.launcherBlocked(source,direction,this.sim.playerBody);
  if(launcher)source=add(source,direction);
  if(blocked)this.explode({...source},EXPLOSION_TYPE.rocket,undefined,this.projectileCreator(true));
  this.pedestrians()?.gunShot?.(source,false);
  if(blocked||this.projectiles.length>=MAX_PROJECTILES)return true;
  let target:number|undefined;
  if(w.kind==='guided'&&this.hsLock.locked(this.nowMs)&&this.hsLock.pressedTime){
   // FireProjectile: once CWeaponEffects::IsLockedOn (the red crosshair's rotation), pick again from CJ's position
   // along his heading.
   target=pickHeatSeekTarget(this.heatSeekCandidates(),this.playerOrigin(),{x:Math.sin(facing),y:0,z:Math.cos(facing)},1.2,{preferred:this.hsLock.lastTarget});
   // 0x6fc904: a different vehicle has not earned the previous target's lock.
   if(target!==this.hsLock.lastTarget)target=undefined;
  }
  // With nothing picked the heat-seeker's projectile type becomes WEAPON_ROCKET, flying as a plain rocket.
  const kind=w.kind==='guided'&&target===undefined?'rocket':w.kind;
  const projectile:Projectile={id:this.serial++,weapon:w.id,position:{...source},velocity:launchVelocity(kind,direction),fuse:projectileTuning(kind).fuse,stuck:false,target,kind,forward:normalize(direction),byPlayer:true};
  this.addProjectile(projectile);return true;
 }
 /** CWeapon::FireSniper (0x73AAC0): a CBulletInfo bullet from the camera along its front at 16 units a frame with the
  * STD row's damage, a FIRE_WEAPON crime and gunshot/whizz events, with the pad's shake and CamShakeNoPos(0.2). */
 private fireSniper(w:WeaponDefinition,info:NativeWeaponInfo,camera:{origin:Vec3;direction:Vec3}){
  const source={...camera.origin},direction=normalize(camera.direction);
  this.onCrime?.(CRIME.fireWeapon,'player');
  // FireSniper (0x6fbd54) normalizes the velocity again for the whizz ray.
  // The hearing event needs only its origin.
  this.pedestrians()?.gunShot?.(source,false,undefined,add(source,direction,40));
  // CWeapon::FireSniper: CamShakeNoPos(0.2) with the pad's shake.
  this.onCamShake?.(.2);this.onPadShake?.(240,128,source);
  // CBulletInfo::AddBullet takes the first free slot; with none free the shot is lost.
  if(this.bullets.length<8)this.bullets.push({weapon:w.id,damage:info.damage,position:source,direction,destroyAt:this.nowMs+1000,passed:new Set()});
  return true;
 }
 /** CBulletInfo::Update (0x7360D0): each frame a bullet moves velocity × TimeStep / 2 (400 m/s) and the first thing on
  * that stretch takes the hit, until its second is up.
  * - A ped takes the damage event (the hit point picks the body piece) and stops the bullet at the hit point for the frame.
  * - A car takes InflictDamage, or a wheel bursts; an object or building takes the impact.
  * - The bullet then flies on through what it hit. The original restarts the line on the ped's surface; here a ped
  *   already hit is skipped. */
 private updateBullets(dt:number){
  for(let i=this.bullets.length-1;i>=0;i--){
   const b=this.bullets[i];
   if(this.nowMs>b.destroyAt){this.bullets.splice(i,1);continue;}
   const reach=400*dt;let next=add(b.position,b.direction,reach);
   // CWorld::IsInWorldBounds: ±3000 across the map.
   if(Math.abs(next.x)>=3000||Math.abs(next.z)>=3000){this.bullets.splice(i,1);continue;}
   const hit=this.ray(b.position,b.direction,reach,this.sim.playerBody,c=>!b.passed.has(c.handle));
   const direct=this.onSeatedShot||this.onAttachedShot?this.directRiderHit(b.position,b.direction,hit?.timeOfImpact??reach,this.sim.playerBody,b.passed):undefined;
   const tyre=this.tyreHit(b.position,b.direction,direct?.t??hit?.timeOfImpact??reach,undefined,direct?undefined:hit?.collider.handle);
   const seated=!tyre&&!direct&&hit&&this.onSeatedShot?this.seatedHit(b.position,b.direction,reach,hit.collider.parent(),this.sim.playerBody,b.passed):undefined;
   this.shootWindscreen(b.position,b.direction,reach,tyre?.car.car.body.handle??(direct?undefined:hit?.collider.parent()?.handle));
   if(tyre){const at=add(b.position,b.direction,tyre.t);if(tyre.car.burstTyre(tyre.wheel,true,'player'))this.onHit?.(b.weapon);this.effect('impact',at);}
   else if(direct){
    const point=add(b.position,b.direction,direct.t);b.passed.add(this.seatKey(direct.target));next=point;
    this.effect('impact',point);this.damageSeated(direct.target,b.damage,b.weapon,true,direct.piece);
    // CBulletInfo::Update emits eight blood particles for every piece; DoBulletImpact's head scaling is separate.
    this.fx?.bulletHit({point,normal:direct.normal,collider:this.seatKey(direct.target),ped:{head:false,dead:false}},8);
    this.reportPedBulletHit(point,direct.normal,b.direction);
   }
   else if(seated){
    // CBulletInfo::Update calls CheckForShootingVehicleOccupant before switching on the hit entity's type.
    const point=add(b.position,b.direction,seated.t);b.passed.add(this.seatKey(seated.target));next=point;
    const head=seatedHeadPoint(seated.target),normal=normalize(add(point,{x:head.x,y:head.y+OCCUPANT_HEAD_LIFT,z:head.z},-1));
    this.effect('impact',point);this.damageSeated(seated.target,b.damage,b.weapon,true);
    this.fx?.bulletHit({point,normal,collider:this.seatKey(seated.target),ped:{head:false,dead:false}},8);
    this.reportPedBulletHit(point,normal,b.direction);
   }
   else if(hit){
    const point=add(b.position,b.direction,hit.timeOfImpact),ped=hit.pedPiece!==undefined||this.pedestrians()?.targets(true).some(t=>t.handle===hit.collider.handle);
    const blood=this.hitFx(hit,point,8,b.weapon,b.direction,{sniper:true});
    // CBulletInfo::Update only damages what it hits (or bursts a tyre); the car push is DoBulletImpact's alone.
    if(ped){b.passed.add(hit.collider.handle);next=point;}
    const accepted=this.damage(hit.collider.handle,b.damage,b.direction,false,'bullet',{weapon:b.weapon,point,piece:hit.pedPiece,sniper:true});blood?.(accepted);
    if(accepted&&this.hitTrains)this.onHit?.(b.weapon);
   }
   if(b.weapon===34)this.testSniperCollision(b.position,next);
   b.position=next;
  }
 }
 /** CHeli::TestSniperCollision (Android 0x6ca7a4). A shallow shot within 0.8 of the pilot's seat
  * calls BlowUpCar directly, bypassing InflictDamage's crime report. The first hit starts the
  * crash. The airframe loses its remaining SWAT even if BlowUpCar refuses damage. */
 private testSniperCollision(from:Vec3,to:Vec3){
  const d={x:to.x-from.x,y:to.y-from.y,z:to.z-from.z},length=Math.hypot(d.x,d.y,d.z);
  if(d.y>=length/2||length<1e-6)return;
  for(const heli of this.policeHelis?.()??[]){
   if(heli.disposed||heli.wrecked||heli.proofs?.bullet)continue;
   const q=heli.body.rotation(),p=heli.body.translation(),seat=new Vector3(-.43,1.5,-1.49).applyQuaternion(new Quaternion(q.x,q.y,q.z,q.w)).add(new Vector3(p.x,p.y,p.z));
   // CCollision::DistToLine: to the nearest point of the segment.
   const t=Math.max(0,Math.min(1,((seat.x-from.x)*d.x+(seat.y-from.y)*d.y+(seat.z-from.z)*d.z)/(length*length)));
   if(Math.hypot(from.x+d.x*t-seat.x,from.y+d.y*t-seat.y,from.z+d.z*t-seat.z)>=.8)continue;
   const balance=Math.fround((Math.floor(Math.random()*32768)&1)?.05:-.05);
   if(heli.damage(heli.health,undefined,true))this.aircraftExplosion(heli,true);
   this.onHeliPilotHit?.(heli,balance);
  }
 }
 /** Notify a bullet impact, drawing non-ped surfaces at once. Ped blood is returned for emission after damage:
  * DoBulletImpact requires GenerateDamageEvent to accept it and samples the resulting health; CBulletInfo always
  * emits eight blood particles. Keep object/audio notifications before damage. */
 prepareNpcBulletImpact(hit:PedBulletIntersection,point:Vec3,weapon:number,direction:Vec3,shooter?:Acquainted,pelletHits?:readonly PelletContact[]){
  // DoBulletImpact's ped-type exclusion precedes audio, not just GenerateDamageEvent and its blood result.
  if(shooter){const victim=this.pedestrians()?.bulletImpact?.(hit.collider.handle,point,hit.pedPiece);if(victim&&sameNonCivilianPedType(victim,shooter))return undefined;}
  return this.hitFx(hit,point,8,weapon,direction,{byPlayer:false,deferObjectDamage:true,strictAcceptance:true,pelletHits});
 }
 private hitFx(hit:PedBulletIntersection,point:Vec3,amount:number,weapon:number,direction?:Vec3,options:{sniper?:boolean;byPlayer?:boolean;playerPedCreator?:boolean;deferObjectDamage?:boolean;strictAcceptance?:boolean;pelletHits?:readonly PelletContact[];lockTraining?:boolean}={}){
  const handle=hit.collider.handle,sniper=!!options.sniper,byPlayer=options.byPlayer??true,playerPedCreator=options.playerPedCreator??byPlayer;
  if(playerPedCreator)this.onPlayerBulletImpact?.(handle);
  if(direction)this.onBulletHit?.(hit,point,Math.asin(Math.max(-1,Math.min(1,-(direction.x*hit.normal.x+direction.y*hit.normal.y+direction.z*hit.normal.z))))*180/Math.PI);
  const crowd=this.pedestrians(),player=handle===this.sim.playerCollider?.handle;
  const state=()=>player?{head:(hit.pedPiece??pedPieceAt(this.sim.player.position,this.sim.player.heading,point))===9,dead:this.sim.player.health<=0}:crowd?.bulletImpact?.(handle,point,hit.pedPiece);
  const ped=state()??(crowd?.targets(true).some(t=>t.handle===handle)?{head:false,dead:false}:undefined);
  // DoBulletImpact (0x6ff5bc–634) asks for two particles per pellet on an
  // object, then eight at the main impact. Keep each struck surface's material.
  if(!ped&&options.pelletHits&&this.fx?.ready&&this.sim.isObjectCollider?.(handle,true)){
   for(const contact of options.pelletHits)this.fx.bulletHit(contact,2);
  }
  const objectShot=()=>{
   if(options.deferObjectDamage&&ped)return;
   const contacts=this.onObjectShot?.(hit,point,amount<8,sniper,weapon,byPlayer,options.pelletHits,options.lockTraining);
   if(!playerPedCreator||sniper||weapon<22||weapon>32)return;
   if(contacts!==undefined)this.trainHits(weapon,contacts);
   else if(options.lockTraining){
    // FireInstantHit 0x6fb070–7c sends a final centre impact on buildings too.
    // A lock can make that hit eligible even when the surface itself never trains.
    const pellets=options.pelletHits?.length;
    this.trainHits(weapon,pellets===undefined?1:pellets+(ped||isVehicleCollisionPart(hit.collider)?0:1));
   }
  };
  // NPC callers still inspect the struck physical body after preparation. Retire destructible objects afterward,
  // so their removal cannot invalidate that body/collider reference midway through damage routing.
  if(!options.deferObjectDamage)objectShot();
  const finish=(blood?:((accepted:boolean)=>void))=>options.deferObjectDamage?(accepted:boolean)=>{objectShot();blood?.(accepted);}:blood;
  if(!this.fx?.ready)return finish();
  const fx=this.fx;
  const impact={point,normal:{x:hit.normal.x,y:hit.normal.y,z:hit.normal.z},collider:handle,featureType:hit.featureType,featureId:hit.featureId};
  if(ped)return finish((accepted:boolean)=>{
   const current=state()??ped;
   // Legacy physical damage adapters gate corpse animation, while GenerateDamageEvent accepts a corpse. The
   // dedicated NPC adapter reports that acceptance itself, including the earlier same-type exclusion.
   if(!sniper&&!accepted&&(options.strictAcceptance||!current.dead))return;
   fx.bulletHit({...impact,ped:sniper?{head:false,dead:false}:current},!sniper&&weapon>=25&&weapon<=27?4:amount);
  });
  const vehicle=[...(this.fleet()?.cars??[])].some(c=>{for(let i=0;i<c.car.body.numColliders();i++)if(c.car.body.collider(i).handle===handle)return true;return false;})||[...(this.fleet()?.boats??[])].some(b=>{for(let i=0;i<b.body.numColliders();i++)if(b.body.collider(i).handle===handle)return true;return false;});
  if(options.pelletHits&&isVehicleCollisionPart(hit.collider)){
   for(const contact of options.pelletHits)fx.bulletHit({...contact,vehicle:true},2);
  }else fx.bulletHit({...impact,vehicle},amount);
  return finish();
 }
 /** FireM16_1stPerson checks the vehicle type after the occupant query.
  * Quads use the automobile branch despite sharing the bike simulation. */
 private nonBikeVehicle(handle:number|undefined,rider?:BulletRiderTarget){
  if(handle===undefined)return false;
  const fleet=this.fleet();
  for(const bike of fleet?.bikes??[])if(bike.body.handle===handle)return !!bike.quad;
  if(rider)return rider.kind==='attached'||!rider.bike;
  for(const car of fleet?.cars??[])if(car.car.body.handle===handle)return true;
  for(const pool of [fleet?.boats,fleet?.planes,fleet?.trains])
   for(const v of pool??[])if(v.body.handle===handle)return true;
  return false;
 }
 /** Instant hits (CWeapon::FireInstantHit port): weapon range, crosshair spread, WEAPON.DAT damage, the 150-point
  * point-blank player shot and SetUpPelletCol pellets counted against the first victim. */
 private fireInstantHit(w:WeaponDefinition,info:NativeWeaponInfo,source:Vec3,aim:Vec3,exclude?:RAPIER.RigidBody,reach=info.weaponRange,path:'onFoot'|'driveBy'|'mounted'|'passenger'='onFoot',event?:PlayerShotLine){
  const muzzle=event?.muzzle??source;
  // The FX direction precedes the free-aim spread applied to the hearing ray.
  const fxDirection=event&&this.fx?normalize(add(event.end,event.start,-1)):aim;
  // The player's shot shakes his pad (StartShake_Distance at the player, 240 ms at 128).
  if(path!=='mounted')this.onPadShake?.(240,128,source);
  const shotgun=w.id===25||w.id===26||w.id===27,direction=path==='onFoot'?this.aimSpread(aim,info,event):aim;
  // Android 0x6fb120–52c uses the full 3 × weapon range for the windscreen.
  // Share one first blocker with the physical round, which keeps its authored reach.
  // Shotguns still call FireInstantHit in forced modes 34 and 45, outside its camera branch.
  const forcedShotgun=path==='onFoot'&&shotgun&&(this.firstPerson==='m16'||this.firstPerson==='heliCannon');
  const screenReach=path==='driveBy'||forcedShotgun?0:path==='onFoot'?3*info.weaponRange:reach;
  const lineReach=Math.max(reach,screenReach);
  const contact=this.ray(source,direction,lineReach,exclude);
  const hit=contact&&contact.timeOfImpact<=reach?contact:undefined,end=add(source,direction,hit?.timeOfImpact??reach);
  // One hearing/whizz pair per round (0x6faaa4 and 0x6faad8), before impacts and pellets.
  if(event)this.pedestrians()?.gunShot?.(event.start,w.id===23,undefined,event.end);
  // FireInstantHitFromCar2 supplies its own light. FireM16_1stPerson skips both effects.
  if(path==='driveBy')this.muzzleLights.round(muzzle);
  else if(path!=='mounted'&&this.muzzleLights.instantHit(w.id,muzzle,info.loop)&&this.fx){
   const heading=this.sim.player.heading;
   const right=path==='passenger'&&exclude?new Vector3(1,0,0).applyQuaternion(new Quaternion().copy(exclude.rotation())):
    {x:-Math.cos(heading),y:0,z:Math.sin(heading)};
   const parent=path==='passenger'?exclude:this.playerGunParent;
   this.fx.gunshot(muzzle,fxDirection,w.id,false,{ped:{origin:this.playerOrigin(),right,parent}});
  }
  const rider=this.onSeatedShot||this.onAttachedShot?this.directRiderHit(source,direction,contact?.timeOfImpact??lineReach,exclude):undefined;
  const wheel=this.tyreHit(source,direction,rider?.t??contact?.timeOfImpact??lineReach,exclude,rider?undefined:contact?.collider.handle);
  const direct=rider&&rider.t<=reach?rider:undefined,tyre=wheel&&wheel.t<=reach?wheel:undefined;
  const seated=!tyre&&!direct&&this.onSeatedShot&&hit?this.seatedHit(source,direction,reach,hit.collider.parent(),exclude):undefined;
  // FireInstantHitFromCar2 skips this check. Pellets never repeat it.
  if(screenReach>0){
   const first=wheel?.t??(rider?undefined:contact?.timeOfImpact);
   if(first!==undefined&&first<=screenReach)this.shootWindscreen(source,direction,screenReach,wheel?.car.car.body.handle??contact?.collider.parent()?.handle);
  }
  // Sample once before damage, and only for an on-foot round with a real contact.
  // A clean miss exits at 0x6ff1e0–f8 even while the player has a lock.
  const lockTraining=path==='onFoot'&&event&&w.id>=22&&w.id<=32&&(tyre||direct||hit)?
   this.lockedTargetTrains?.(tyre||direct||seated?undefined:hit?.collider.handle):undefined;
  if((path==='mounted'||path==='passenger')&&(tyre||direct||seated||hit)){
   const target=direct??seated,at=tyre||target?add(source,direction,(tyre??target)!.t):end;
   const vehicle=tyre?!('motorbike' in tyre.car)||tyre.car.quad:
    this.nonBikeVehicle(target?.target.car.car.body.handle??hit?.collider.parent()?.handle,target?.target);
   if(!firstPersonHitWithinRange(path==='mounted'?this.firstPerson:undefined,info.weaponRange,source,at,vehicle)){
    this.tracer(muzzle,add(source,direction,reach),'player',.065);
    return true;
   }
  }
  if(tyre){
   // DoBulletImpact on a wheel piece: BurstTyre instead of vehicle damage.
   const at=add(source,direction,tyre.t);this.tracer(muzzle,at,'player',.065);this.effect('impact',at);
   const trains=vehicleTrainsSkill(tyre.car);
   const burst=tyre.car.burstTyre(tyre.wheel,true,'player');
   if(lockTraining??(burst&&trains))this.onHit?.(w.id);
   return true;
  }
  // SetUpPelletCol spreads about the first victim. Use the same rays for its damage and practice.
  const pelletContacts=(at:Vec3,t:number,contact:(dir:Vec3,length:number,i:number)=>boolean)=>{
   const depth=Math.max(.05,t*(.05/info.accuracy)*1.3),{right,up}=shotgunPelletFrame(direction,this.sim.player.heading),count=shotgunPelletCount(w.id);
   let pellets=0;
   for(let i=0;i<count;i++){
    const offset=i?shotgunPelletOffset(depth):undefined;
    const target=offset?add(add(at,right,offset.across),up,offset.up):at,dir=normalize(add(target,source,-1));
    if(contact(dir,distance(target,source)+depth*2,i))pellets++;
   }
   return pellets;
  };
  if(direct){
   const at=add(source,direction,direct.t);let pellets=1;
   if(shotgun){
    pellets=pelletContacts(at,direct.t,(dir,length,i)=>{
     const shell=this.ray(source,dir,length,exclude),ped=this.directRiderHit(source,dir,shell?.timeOfImpact??length,exclude),tyre=this.tyreHit(source,dir,ped?.t??shell?.timeOfImpact??length,exclude,ped?undefined:shell?.collider.handle);
     if(i<8)this.tracer(muzzle,add(source,dir,tyre?.t??ped?.t??shell?.timeOfImpact??length),'player',.065);
     return !tyre&&!!ped&&this.seatKey(ped.target)===this.seatKey(direct.target);
    });
   }else this.tracer(muzzle,at,'player',.065);
   this.effect('impact',at);
   if(pellets){
    const damage=pointBlankDamage(w.id,muzzle,direct.target,pellets*info.damage);
    this.reportPedBulletHit(at,direct.normal,direction);
    const result=this.damageSeated(direct.target,damage,w.id,false,direct.piece,'ped',pellets,lockTraining);
    if(result)this.fx?.bulletHit({point:at,normal:direct.normal,collider:this.seatKey(direct.target),ped:{head:direct.piece===9,dead:result==='killed'}},shotgun?4:8);
   }
   return true;
  }
  // A line whose first hit is a car may hand the hit on to one of its occupants (CheckForShootingVehicleOccupant): the
  // nearest head sphere along the whole line, whatever bodywork lies before it.
  if(seated){
   const at=add(source,direction,seated.t);this.tracer(muzzle,at,'player',.065);this.effect('impact',at);
   const head=seatedHeadPoint(seated.target),center={x:head.x,y:head.y+OCCUPANT_HEAD_LIFT,z:head.z},normal=normalize(add(at,center,-1));
   // Occupant transfer precedes SetUpPelletCol (0x6fb514–530, 0x6faf2c–58). Count only contacts on
   // that occupant, approximating its shape with the transfer sphere if no skinned spheres are available.
   let trainingHits=1;
   if(shotgun&&this.onHit&&(lockTraining??!seated.target.crew)){
    const spheres=seated.target.hitSpheres?.();
    trainingHits=pelletContacts(at,seated.t,(dir,length)=>spheres?.length?!!pedSphereHit(source,dir,length,spheres):!!occupantHeadHit(source,dir,[center],length));
   }
   this.reportPedBulletHit(at,normal,direction);
   const result=this.damageSeated(seated.target,pointBlankDamage(w.id,muzzle,seated.target,info.damage),w.id,false,9,'ped',trainingHits,lockTraining);
   if(result)this.fx?.bulletHit({point:at,normal,collider:this.seatKey(seated.target),ped:{head:true,dead:result==='killed'}},shotgun?4:8);
   return true;
  }
  if(!shotgun){
   this.tracer(muzzle,end,'player',.065);if(!hit)return true;this.effect('impact',end);
   const target=this.pedestrians()?.targets(true,'origin').find(t=>t.handle===hit.collider.handle);
   const blood=this.hitFx(hit,end,8,w.id,direction,{lockTraining});this.pushShotVehicle(hit,end,w.id);
   const accepted=this.damage(hit.collider.handle,pointBlankDamage(w.id,muzzle,target,info.damage),direction,false,'bullet',{weapon:w.id,point:end,piece:hit.pedPiece});blood?.(accepted);
   if(lockTraining===undefined&&this.hitTrains)this.onHit?.(w.id);return true;
  }
  // One model may have several panels or prop shapes. Count each line
  // once even if it crosses several shapes of the same victim.
  const model=hit&&(isVehicleCollisionPart(hit.collider)||this.sim.isObjectCollider?.(hit.collider.handle,true))?
   shotgunBodyContacts(hit,end,direction,this.sim.player.heading,info,at=>this.tracer(muzzle,at,'player',.065)):undefined;
  if(hit&&model&&isVehicleCollisionPart(hit.collider)){
   this.effect('impact',end);
   const blood=this.hitFx(hit,end,8,w.id,direction,{pelletHits:model,lockTraining});
   let accepted=false;
   for(const contact of model){
    const collider=this.sim.world.getCollider(contact.collider);
    if(!collider)continue;
    this.pushShotVehicle({collider,normal:contact.normal},contact.point,w.id);
    const applied=this.damage(contact.collider,info.damage,direction,false,'bullet',{weapon:w.id,point:contact.point});
    if(applied)accepted=true;
    if(lockTraining===undefined&&this.hitTrains)this.onHit?.(w.id);
   }
   blood?.(accepted);return true;
  }
  const pelletHits:PelletContact[]=model??[];
  const pellets=model?.length??pelletContacts(end,hit?.timeOfImpact??info.weaponRange,(dir,reach,i)=>{
   const pellet=this.ray(source,dir,reach,exclude),stop=add(source,dir,pellet?.timeOfImpact??Math.min(reach,info.weaponRange));
   if(i<8)this.tracer(muzzle,stop,'player',.065);
   if(!pellet||!hit||pellet.collider.handle!==hit.collider.handle)return false;
   pelletHits.push(pelletContact(pellet,stop));return true;
  });
  // Only the sawn-off can receive the point-blank bonus among shotguns.
  const victim=w.id===26&&hit?this.pedestrians()?.targets(true,'origin').find(t=>t.handle===hit.collider.handle):undefined;
  if(hit){
   this.effect('impact',end);const blood=this.hitFx(hit,end,8,w.id,direction,{pelletHits,lockTraining});
   if(pellets)this.pushShotVehicle(hit,end,w.id);
   const accepted=!!pellets&&this.damage(hit.collider.handle,pointBlankDamage(w.id,muzzle,victim,pellets*info.damage),direction,false,'bullet',{weapon:w.id,point:end,piece:hit.pedPiece});
   blood?.(accepted);
   if(lockTraining===undefined&&pellets&&this.hitTrains)this.trainHits(w.id,pellets);
  }
  return true;
 }
 /** DoBulletImpact applies the impulse at the point of contact, including on proofed vehicles. */
 private pushShotVehicle(hit:Pick<RAPIER.RayColliderIntersection,'collider'|'normal'>,point:Vec3,weapon:number){
  const fleet=this.fleet(),body=hit.collider.parent();
  if(!fleet||!body)return;
  for(const car of fleet.cars)if(car.car.body.handle===body.handle)return pushShotVehicle(car,hit.normal,point,weapon);
  for(const pool of [fleet.bikes,fleet.boats,fleet.planes])for(const v of pool??[]){
   if(v.body.handle===body.handle&&v.nativeBody)return pushShotVehicle(v,hit.normal,point,weapon);
  }
 }
 private tyreHit(source:Vec3,direction:Vec3,reach:number,exclude?:RAPIER.RigidBody,hitCollider?:number){
  const fleet=this.fleet();
  return bulletTyreHit(fleet?.cars??[],source,direction,reach,{bikes:fleet?.bikes,excludeBody:exclude?.handle,hitCollider});
 }
 /** CWeapon::FireAreaEffect for a ped (spray can, extinguisher, flamethrower): CShotInfo::AddShot with the ped as the
  * creator, whose shots pass it by and whose finished tags play no chime. */
 pedAreaShot(weapon:number,origin:Vec3,target:Vec3,creator:number){
  const info=this.inventory.info(weapon);if(!info||info.fire!=='area')return;
  this.addAreaShot(weapon,info,origin,target,creator);this.fx?.areaEffect(weapon,origin,normalize(add(target,origin,-1)));
 }
 /** Both the launch path and the sight check buildings, vehicles and objects. */
 private launcherFilter(obstacle=this.projectileObstacle){
  const peds=obstacle?undefined:this.pedestrians()?.bodyHandles;
  return (c:RAPIER.Collider)=>obstacle?obstacle(c,true):c.solverGroups()!==PED_SOLVER_GROUPS&&!peds?.has(c.parent()?.handle??-1);
 }
 /** FireProjectile 0x6fc970–9ac includes the endpoint and solid glass. */
 private launcherBlocked(origin:Vec3,front:Vec3,shooter?:RAPIER.RigidBody,obstacle=this.projectileObstacle){
  const hit=this.sim.world.castRay(new RAPIER.Ray(origin,front),1+2**-23,true,
   RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,shooter,this.launcherFilter(obstacle));
  return !!hit&&hit.timeOfImpact<=1;
 }
 /** CWeapon::FireProjectile for an NPC. An accepted launcher shot advances the caller's
  * muzzle copy in place for CEventGunShot (0x6fcb94–b4). Rejection leaves it unchanged. */
 pedProjectileShot(weapon:number,origin:Vec3,direction:Vec3,ownerBody:number,heading:number,
  obstacle:(collider:RAPIER.Collider,short:boolean)=>boolean,aim?:{origin:Vec3;target?:number;point?:Vec3}){
  const w=weaponById(weapon);if(!w)return false;
  const kind=w.kind;
  if(THROWN_KINDS.has(kind)){
   const centre=aim?.origin??this.pedestrians()?.projectilePedOrigin?.(ownerBody)??this.sim.world.getRigidBody(ownerBody)?.translation();
   if(!centre)return false;
   const point=aim?.point;
   const force=npcThrowForce(point&&(point.x||point.y||point.z)?armedTaskDistanceSq(centre,point):undefined);
   this.releaseThrown(w,origin,centre,{x:Math.sin(heading),y:0,z:Math.cos(heading)},force,c=>obstacle(c,true),ownerBody);
   return true;
  }
  let forward=normalize(direction),position=origin,target:number|undefined,pedTarget=false;
  // Android FireProjectile (0x6fc70c–7c8) probes eight metres from the muzzle against
  // buildings only. Even a shoot-through face blocks this line of sight.
  if(kind==='rocket'||kind==='guided'){
   // Rapier's world queries exclude the endpoint. Query one float32 step past it.
   const hit=this.sim.world.castRay(new RAPIER.Ray(origin,forward),8+2**-20,true,
    RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,c=>obstacle(c,false));
   if(hit&&hit.timeOfImpact<=8)return false;
   // 0x6fc494–4e0, 0x6fc970–9ac: test a metre along the ped's matrix forward
   // against buildings, vehicles and objects. Aim still comes from the original muzzle.
   const facing={x:Math.sin(heading),y:0,z:Math.cos(heading)};
   const shooter=this.sim.world.getRigidBody(ownerBody)??undefined;
   const blocked=this.launcherBlocked(origin,facing,shooter,obstacle);
   origin.x+=facing.x;origin.z+=facing.z;
   if(blocked){
    // RemoveNotAdd (0x6fcad4–ae8, 0x6f808c–b4) bursts both rockets at the shifted origin.
    this.explode({...origin},EXPLOSION_TYPE.rocket,undefined,this.projectileCreator(false,ownerBody));
    return true;
   }
   if(kind==='guided'){
    // FireProjectile passes a null direction and only the entity target for type 20
    // (0x6fc9b0, 0x6fcaec–cb08). AddProjectile copies the NPC's whole matrix,
    // skipping the muzzle translation (0x6f76f4 → 0x6f7d14–3c → 0x6f775c).
    forward=facing;
    position=aim?.origin??this.pedestrians()?.projectilePedOrigin?.(ownerBody)??shooter?.translation()??origin;
    target=aim?.target;
    pedTarget=target!==undefined&&(target===this.sim.playerBody.handle||!!this.pedestrians()?.bodyHandles?.has(target));
   }
  }
  // 0x6fcb08 ignores AddProjectile's return. The accepted shot still spends a round
  // and reports a gunshot when all 32 slots are occupied.
  if(this.projectiles.length>=MAX_PROJECTILES)return true;
  this.addProjectile({id:this.serial++,weapon,position:{...position},velocity:launchVelocity(kind,forward),fuse:projectileTuning(kind).fuse,stuck:false,kind,owner:ownerBody,forward,byPlayer:false,target,pedTarget});
  return true;
 }
 /** CShotInfo::AddShot. `creator` is the ped's collider for a ped's shot (none for the player's). */
 private addAreaShot(weapon:number,info:NativeWeaponInfo,origin:Vec3,target:Vec3,creator?:number,fxDirection?:Vec3){
  if(this.shots.length>=100)this.shots.shift();
  let offset=add(target,origin,-1);
  if(info.spread!==0)offset=add(offset,{x:randTable()*info.spread,y:randTable(),z:randTable()*info.spread});
  const speed=(info.speed+(hasWeaponFlag(info,WEAPON_FLAG.randSpeed)?randTable():0))/NATIVE_STEP;
  this.shots.push({weapon,origin:{...origin},velocity:add({x:0,y:0,z:0},normalize(offset),speed),range:info.radius,remaining:info.lifespan/1000,executed:false,age:0,creator});
  // Android FireAreaEffect (0x6fcd84): only a flamethrower retries on (random & 3) == 2.
  if(weapon===37&&Math.trunc(Math.random()*4)===2){
   const point=add(origin,fxDirection??normalize(add(target,origin,-1)),3.5+Math.random()*2.5);
   point.y+=.5;
   if(this.fires.tryCreepingFire(this.toNative(point),2.3,0,false,this.fireSurface()))this.onFireStarted?.();
  }
 }
 /** CFireManager: world fires and fires on peds, the player and vehicles. */
 readonly fires=new NativeFireManager();
 /** Milliseconds of simulated time, for fire burn times. */
 private nowMs=0;
 private readonly playerGunParent=()=>({origin:this.playerOrigin(),heading:this.sim.player.heading});
 /** CProjectileInfo::m_pCreator's position: the player's, or the thrower's body. */
 private playerOrigin():Vec3{
  const p=this.sim.player.position;
  return {x:p.x,y:p.y+PED_ORIGIN_HEIGHT,z:p.z};
 }
 private projectileThrower(p:Projectile):Vec3|undefined{
  if(p.owner===undefined)return p.byPlayer?this.playerOrigin():undefined;
  const body=this.projectileOwner(p);
  if(body)return this.pedestrians()?.projectilePedOrigin?.(body.handle)??body.translation();
 }
 /** SAM's -1 sentinel must not enter Rapier's handle lookup (it can alias body 0). A vanished launcher excludes
  * nothing; crime attribution and homing behavior are determined separately by byPlayer. */
 private projectileOwner(p:Projectile){
  if(p.owner===undefined)return p.byPlayer?this.sim.playerBody:null;
  if(p.owner<0)return null;
  // Rapier can return a new body from the same slot after the shooter despawns.
  const body=this.sim.world.getRigidBody(p.owner);
  return body?.handle===p.owner?body:null;
 }
 /** Pedestrian handles on fire with the seconds left to burn. */
 get burning(){const out=new Map<number,number>();for(const f of this.fires.active)if(f.target?.kind==='ped')out.set(f.target.key as number,Math.max(0,(f.timeToBurn-this.nowMs)/1000));return out;}
 private readonly toNative=(v:Vec3)=>({x:v.x,y:-v.z,z:v.y});
 /** CPed::GetPosition is at the ped origin. The simulation stores the feet. */
 private playerFirePosition(){
  const p=this.sim.player.position;
  return {x:p.x,y:-p.z,z:p.y+PED_ORIGIN_HEIGHT};
 }
 private fireSurface(){
  return {...this.fireClock(),groundBelow:(point:Vec3,depth:number)=>{
   const ray=new RAPIER.Ray({x:point.x,y:point.z,z:-point.y},{x:0,y:-1,z:0});
   const floor=this.sim.world.castRay(ray,depth,true,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
   return floor?point.z-floor.timeOfImpact:undefined;
  }};
 }
 private fireClock(){return {nowMs:this.nowMs,random:Math.random,waterLevel:this.waterLevelNoWaves??this.waterLevel};}
 roadblockFire(position:Vec3,car?:import('../simulation/WorldCar').WorldCar){
  const key=car??new Vector3(position.x,position.y,position.z);
  const fire=this.fires.startFireOn({kind:car?'vehicle':'object',key},this.toNative(position),60000,2,this.fireClock(),undefined,{fireproof:car?.proofs?.fire,engineDamaged:engineOnFire(car)});
  // The native entity overload ignores size (2.8), and vehicles override the requested 60 s duration.
  if(fire)fire.removalDistance=92;
  return ()=>{if(fire?.target?.key===key)fire.extinguish();};
 }
 /** CFireManager::StartFire on a ped (CShotInfo and CWorld::SetPedsOnFire): refused unless CPed::IsPedInControl, so a ped
  * in the air or landing never catches fire. */
 private ignitePed(handle:number,position:Vec3,generations:number,fireproof=false,inAir=false,creator:FireCreator='player'){if(this.fires.startFireOn({kind:'ped',key:handle},this.toNative(position),7000,generations,this.fireClock(),creator,{fireproof,inControl:!inAir})&&creator==='player')this.reportFireCrime({kind:'ped',key:handle});}
 /** CFire::Start on an entity reports CRIME_SET_COP_PED_ON_FIRE or CRIME_SET_PED_ON_FIRE for a ped, CRIME_SET_CAR_ON_FIRE
  * for a vehicle, with the fire's creator as the offender (here only the player's fires are reported). */
 private reportFireCrime(target:FireTarget){
  if(target.kind==='ped'){const t=this.pedestrians()?.targets(true).find(p=>p.handle===target.key);if(t)this.onCrime?.(t.officer?CRIME.setCopPedOnFire:CRIME.setPedOnFire,`ped:${(t as {id?:number}).id??t.handle}`);}
  else if(target.kind==='vehicle'){const e=this.burnableVehicles().find(e=>e.v===target.key);if(e)this.onCrime?.(CRIME.setCarOnFire,e.crime);}
 }
 /** Every vehicle of the pool, as CWorld's vehicle loops see it: cars, bikes and boats with their bodies. */
 private burnableVehicles(){
  const f=this.fleet();
  return [
   ...[...(f?.cars??[])].map(v=>({v,body:v.car.body,automobile:true,crime:`car:${v.car.body.handle}`})),
   ...[...(f?.bikes??[])].map(v=>({v,body:v.body,automobile:v.quad,crime:`bike:${v.body.handle}`})),
   ...[...(f?.boats??[])].map(v=>({v,body:v.body,automobile:false,crime:`boat:${v.body.handle}`})),
  ];
 }
 /** StartFire checks engine damage only on automobiles (including quads). */
 private vehicleFireOptions(v:{modelId:number;proofs?:{fire?:boolean}},automobile:boolean){
  return {modelId:v.modelId,fireproof:!!v.proofs?.fire,engineDamaged:automobile&&engineOnFire(v)};
 }
 /** CWorld::SetCarsOnFire (0x4d0c98): strict per-axis limits. */
 private setCarsOnFire(position:Vec3,radius:number,creator:FireCreator='player'){
  const p=this.toNative(position);
  for(const {v,body,automobile} of this.burnableVehicles()){
   if(v.wrecked)continue;
   const c=this.toNative(body.translation());
   if(Math.abs(c.x-p.x)>=radius||Math.abs(c.y-p.y)>=radius||Math.abs(c.z-p.z)>=5)continue;
   const target={kind:'vehicle' as const,key:v};
   if(this.fires.startFireOn(target,c,7000,100,this.fireClock(),creator,this.vehicleFireOptions(v,automobile))&&creator==='player')this.reportFireCrime(target);
  }
 }
 /** CWorld::SetPedsOnFire: peds inside the box of half-size `radius`, set alight by the explosion. */
 private setPedsOnFire(position:Vec3,radius:number,creator:FireCreator='player'){
  const p=this.toNative(position);
  for(const person of this.pedestrians()?.targets(true)??[]){const c=this.toNative(person.position);if(Math.abs(c.x-p.x)<radius&&Math.abs(c.y-p.y)<radius&&Math.abs(c.z-p.z)<5)this.ignitePed(person.handle,person.position,2,!!person.fireProof,person.inAir,creator);}
  // The player is one of the pool's peds; as the fire's creator his box is half the size.
  const onFoot=this.sim.playerBody.isEnabled()&&this.sim.playerCollider.isEnabled()&&this.sim.player.health>0;
  // A fire-proof ped (physicalFlags.bFireProof, SET_CHAR_PROOFS or MakePlayerSafe) never catches fire, and StartFire
  // refuses a ped not in control (IsPedInControl: in the air or landing).
  if(onFoot&&(this.sim.player.grounded||this.sim.player.swimming)&&!this.fires.fireOn('player')&&!this.sim.playerProofs?.fire){const c=this.playerFirePosition(),half=creator==='player'?radius/2:radius;
   if(Math.abs(c.x-p.x)<half&&Math.abs(c.y-p.y)<half&&Math.abs(c.z-p.z)<5)this.fires.startFireOn({kind:'player',key:'player'},c,7000,2,this.fireClock(),creator);}
 }
 /** CWorld::SetWorldOnFire: a fire where a sphere of `radius` touches world geometry, unless one burns within 2. */
 private setWorldOnFire(position:Vec3,radius:number){
  if(this.fires.numFiresInRange(this.toNative(position),2))return;
  // Physical buildings and objects count, even after a prop has been knocked loose.
  if(!this.sim.world.intersectionWithShape(position,{x:0,y:0,z:0,w:1},new RAPIER.Ball(radius),RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
   undefined,undefined,undefined,c=>c.parent()?.isFixed()!==false||!!this.sim.isObjectCollider?.(c.handle)))return;
  // SetWorldOnFire supplies no attacker (Android 0x4d0e0c).
  this.fires.startFire(this.toNative(position),7000,100,this.fireClock());
 }
 /** AddExplosion's ground fires. The first attempt is directly below the burst (0x6f662c). */
 private explosionFires(position:Vec3,molotov:boolean,creator:FireCreator){
  const count=explosionFireCount(molotov?'molotov':'other',Math.trunc(Math.random()*32768));
  for(let i=0;i<count;i++){
   const spot=i===0?position:{x:position.x+(Math.random()*8-4),y:position.y,z:position.z-(Math.random()*8-4)};
   const y=this.explosionGround(spot);
   if(y===undefined||Math.abs(y-position.y)>=10)continue;
   const fraction=Math.fround(Math.fround(.8)+Math.fround(Math.random())*(Math.fround(1.2)-Math.fround(.8)));
   const lifetime=Math.trunc(Math.fround(7000*fraction));
   this.fires.startFire(this.toNative({...spot,y}),lifetime,3,this.fireClock(),creator==='world'?undefined:creator);
  }
 }
 /** CFireManager::Update, ped burn damage (CTaskComplexOnFire) and the player's (CTaskSimplePlayerOnFire). */
 private fireFrameClock=0;
 private updateFires(dt:number){
  const timeStep=dt/NATIVE_STEP,people=this.pedestrians()?.targets(true)??[];
  const playerKey='player',playerOnFoot=this.sim.playerBody.isEnabled()&&this.sim.playerCollider.isEnabled()&&this.sim.player.health>0;
  // The vehicle the player sits in: CFire::ProcessFire keeps his fire on him there, at his position.
  const fleet=this.fleet(),playerCar=[...(fleet?.cars??[])].find(c=>c.playersVehicle&&!c.wrecked);
  const playerBike=[...(fleet?.bikes??[])].find(b=>b.playersVehicle&&!b.wrecked);
  const playerRide=playerCar?.car.body??playerBike?.body??[...(fleet?.boats??[]),...(fleet?.planes??[])].find(v=>v.occupied)?.body;
  let entries:ReturnType<WeaponSystem['burnableVehicles']>|undefined;
  const vehicles=()=>entries??=this.burnableVehicles();
  const vehicle=(target:FireTarget)=>vehicles().find(e=>e.v===target.key);
  const fireWorld:Parameters<NativeFireManager['update']>[0]={...this.fireSurface(),timeStep:50/30,cameraPosition:this.toNative(this.cameraPosition?.()??this.sim.player.position),
   targetPosition:(t:FireTarget)=>{
    // A ped's fire burns on after it dies, a unit lower (targetDead), until the body is removed.
    // A ped under water has it put out (CTaskComplexOnFire, bSubmergedInWater), as the player's goes out swimming.
    if(t.kind==='ped'){const p=this.pedestrians()?.pedPosition?.(t.key as number)??people.find(q=>q.handle===t.key);return p&&!(p as {submerged?:boolean}).submerged?this.toNative(p.position):undefined;}
    if(t.kind==='player')return playerOnFoot&&!this.sim.player.swimming?this.playerFirePosition():playerRide&&this.sim.player.health>0?this.toNative(playerRide.translation()):undefined;
    // A vehicle's fire ends only with its time to burn, ExtinguishCarFire or the vehicle's removal: a wreck burns on.
    if(t.kind==='vehicle'){const entry=vehicle(t);return entry?this.toNative(entry.body.translation()):undefined;}
    if(t.kind==='object'&&t.key instanceof Vector3)return this.toNative(t.key);
    return undefined;
   },
   targetDead:(t:FireTarget)=>t.kind==='ped'&&!!this.pedestrians()?.pedPosition?.(t.key as number)?.dead,
   damageObjects:this.onObjectFireDamage,
   damageVehicle:(t:FireTarget,amount:number,creator?:unknown)=>{
    const entry=vehicle(t);
    if(entry?.v.damage(amount,undefined,false,undefined,{kind:'fire',byPlayer:creator==='player'})&&creator==='player')this.onCrime?.(CRIME.destroyVehicle,entry.crime);
   },
   vehicleFireOptions:(t:FireTarget)=>{
    const entry=vehicle(t);
    return entry?this.vehicleFireOptions(entry.v,entry.automobile):{};
   },
   // CFire::ProcessFire 0x49394c: add 0.15 along local up at DUMMY_LIGHT_FRONT_MAIN before transforming.
   vehicleFirePosition:(t:FireTarget)=>{
    const entry=vehicle(t);if(!entry?.automobile)return;
    const {v,body}=entry;
    const frame='quad' in v?v.assets.model.frames.find(f=>f.name.toLowerCase()==='headlights')?.matrix:undefined;
    const dummy=frame?{x:frame[12],y:frame[13],z:frame[14]}:'nativeFramePosition' in v.car?v.car.nativeFramePosition('headlights'):undefined;
    const w=new Vector3(dummy?.x??0,(dummy?.z??0)+.15,-(dummy?.y??0)).applyQuaternion(new Quaternion().copy(body.rotation())).add(body.translation());
    return this.toNative(w);
   },
   // The effect leads a burning vehicle by 2 × timeStep of its move speed (units a frame).
   targetMoveSpeed:(t:FireTarget)=>{
    if(t.kind!=='vehicle')return;
    const v=vehicle(t)?.body.linvel?.();
    return v?this.toNative({x:v.x/50,y:v.y/50,z:v.z/50}):undefined;
   },
   // StartFire on the player needs CPed::IsPedInControl: not in the air or landing.
   ignitablePlayer:()=>playerOnFoot&&this.sim.player.grounded&&!this.sim.player.swimming&&!this.fires.fireOn(playerKey)&&!this.sim.playerProofs?.fire?{key:playerKey,position:this.playerFirePosition()}:undefined,
   bmx:(t:FireTarget)=>(t.key as {motorbike?:boolean}).motorbike===false,
   playerInControl:()=>{
    if(this.sim.player.health<=0||this.fires.fireOn(playerKey)||this.sim.playerProofs?.fire)return undefined;
    // CPed::IsPedInControl: not in the air (a seated player never is).
    if(playerOnFoot)return this.sim.player.grounded||this.sim.player.swimming?{key:playerKey,position:this.playerFirePosition()}:undefined;
    return {key:playerKey,position:playerRide?this.toNative(playerRide.translation()):this.playerFirePosition()};
   },
   vehiclesNear:(point,radius)=>vehicles().filter(({body})=>{const c=this.toNative(body.translation());return Math.hypot(c.x-point.x,c.y-point.y,c.z-point.z)<radius;}).map(({v})=>({kind:'vehicle' as const,key:v}))};
  // CFireManager::Update runs once per game frame (the frame limiter's 30 fps, CTimer's 50/30 step): its spread and
  // merge rolls are per call.
  for(this.fireFrameClock+=dt;this.fireFrameClock>=1/30;this.fireFrameClock-=1/30)for(const lit of this.fires.update(fireWorld))if(lit.creator==='player')this.reportFireCrime(lit.target);
  // CTaskSimplePlayerOnFire::ProcessPed: the player's fire goes out five seconds after the task starts, whatever the
  // fire's own burn time (a merge with nearby fires would otherwise keep it going).
  const playerFire=this.fires.fireOn(playerKey);
  if(!playerFire)this.playerFireSince=undefined;
  else{
   // ProcessPed checks GetTaskSwim before damage (Android 0x62d520).
   // Damage also ticks between the manager's 30 Hz updates.
   this.playerFireSince??=this.nowMs;
   if(this.sim.player.swimming||this.nowMs-this.playerFireSince>=5000){playerFire.extinguish();this.playerFireSince=undefined;}
  }
  // CFire::ProcessFire 0x4938e8 checks automobile class and specifically exempts FIRETRUK.
  const automobile=playerCar??(playerBike?.quad?playerBike:undefined);
  if(automobile&&this.fires.fireOn(playerKey)&&automobile.modelId!==407)automobile.health=75;
  for(const fire of this.fires.active){
   const t=fire.target;if(!t||t.kind!=='ped'&&t.kind!=='player')continue;
   // Molotov and direct flamethrower fires retain their creator. Resolve
   // the full handle at each tick in case the thrower has been removed.
   const source=typeof fire.creator==='number'?this.pedestrians()?.scanPeds?.find(p=>p.collider.handle===fire.creator):undefined;
   const byPlayer=fire.creator==='player';
   // 0.5 x timeStep x m_fireDmgMult per frame.
   if(t.kind==='ped'){if(!this.pedestrians()?.pedPosition?.(t.key as number)?.dead)this.damage(t.key as number,.5*timeStep,{x:0,y:0,z:1},false,'fire',{weapon:37,byPlayer,sourcePed:source});}
   // CFire::ProcessFire hurts the ped it burns with WEAPON_FLAMETHROWER.
   // CTaskSimplePlayerOnFire: the burn lowers health with no damage event (so no flinch) until it is fatal.
   else this.sim.damagePlayer(.5*timeStep,false,{weapon:37,burning:true},source?{ped:source}:byPlayer?{player:true}:undefined);
  }
 }
 /** CShotInfo::Update, with the native squared-distance range test preserved. */
 private updateAreaShots(dt:number){
  const people=this.pedestrians()?.targets(true)??[];
  for(const shot of this.shots){
   shot.remaining-=dt;shot.age+=dt;
   const info=this.native&&nativeWeaponInfo(this.native,shot.weapon);if(!info){shot.remaining=0;continue;}
   if(hasWeaponFlag(info,WEAPON_FLAG.slowdown))shot.velocity=add({x:0,y:0,z:0},shot.velocity,Math.pow(.96,dt/NATIVE_STEP));
   // CShotInfo::Update moves the shot with no world test, so it reaches peds and cars behind a wall. The drawn
   // stream (the original's own FX system) stops at the wall.
   const next=add(shot.origin,shot.velocity,dt);
   const shown=shot.shown??shot.origin;
   if(!shot.stopped){const step=add(next,shown,-1),length=Math.hypot(step.x,step.y,step.z),blocked=length>0?this.sim.world.castRay(new RAPIER.Ray(shown,normalize(step)),length,true,RAPIER.QueryFilterFlags.ONLY_FIXED):null;
    if(blocked){shot.shown=add(shown,normalize(step),Math.max(0,blocked.timeOfImpact-.05));shot.stopped=true;}else shot.shown=next;}
   shot.origin=next;
   const kind=shot.weapon===37?'flame':shot.weapon===41?'spray':'extinguisher';this.effect(kind,shot.shown!,shot.shown!,dt*1.5,.15+Math.min(.6,shot.age*.9));
   const reach=Math.max(shot.range,1);
   for(const person of people){
    if(shot.creator!==undefined&&person.handle===shot.creator)continue;
    const d2=(person.position.x-shot.origin.x)**2+(person.position.y-shot.origin.y)**2+(person.position.z-shot.origin.z)**2;if(d2>=reach)continue;
    if(shot.weapon===37){this.ignitePed(person.handle,person.position,100,!!person.fireProof,person.inAir,shot.creator);continue;}
    if(shot.executed)continue;
    // The damage response that lets an extinguisher douse a burning ped is a retail stub: a water shot reaching one puts its fire out.
    if(shot.weapon===42)this.fires.fireOn(person.handle)?.extinguish();
    // Spray can and extinguisher hits are sprays; only burning (the fire manager) is fire damage.
    this.damage(person.handle,info.damage,normalize(shot.velocity),false,'spray',{weapon:shot.weapon,byPlayer:shot.creator===undefined});shot.executed=true;
   }
   // CWorld::SprayPaintWorld: a spray-can shot that reaches a tag is spent; one that finishes a tag plays the
   // part-mission-complete chime for the player.
   if(shot.weapon===41&&!shot.executed){const sprayed=this.onSprayPaint?.([shot.origin.x,-shot.origin.z,shot.origin.y],shot.range),state=sprayed?.state;if(sprayed&&state!=='notFound'){shot.executed=true;
    // CShotInfo::Update: the shot loses its motion along the tag's forward axis, then doubles.
    {const [dx,dy,dz]=sprayed.direction,d={x:dx,y:dz,z:-dy},v=shot.velocity,along=v.x*d.x+v.y*d.y+v.z*d.z;shot.velocity={x:(v.x-d.x*along)*2,y:(v.y-d.y*along)*2,z:(v.z-d.z*along)*2};}if(state==='painted'&&shot.creator===undefined)this.onSprayPainted?.();}}
   // CFireManager::ExtinguishPointWithWater(origin, range, 2): water strength 2 per second.
   if(shot.weapon===42&&!shot.executed&&this.fires.extinguishPointWithWater(this.toNative(shot.origin),shot.range,2,dt))shot.executed=true;
   if(shot.weapon===37){
    // Once a 30 fps game frame: SetCarsOnFire(origin, 4) on every fourth frame, SetWorldOnFire(origin, 0.1) on each.
    const frame=Math.floor(shot.age*30);
    if(frame!==(shot as {frame?:number}).frame){(shot as {frame?:number}).frame=frame;if(frame%4===0)this.setCarsOnFire(shot.origin,4,shot.creator);this.setWorldOnFire(shot.origin,.1);}
   }
  }
  this.shots=this.shots.filter(s=>s.remaining>0);

 }
 /** Short animation clips may end a move early, once its contact frame has run. */
 private nextMoveAfter(move:{chain:number;hit:number},duration?:number){return Math.max(move.hit,Math.min(move.chain,duration??Infinity));}
 /** FightStrike uses the move's hit level and the ped's pose on the impact frame. */
 private resolveStrike(s:PendingStrike){
  if(this.sim.player.health<=0||!this.sim.playerBody.isEnabled())return;
  const {position:p,previous,heading,crouched}=this.sim.player,crowd=this.pedestrians();
  const source={...p,y:p.y+(crouched?.9:1.3)},direction={x:Math.sin(heading),y:0,z:Math.cos(heading)};
  // CTaskSimpleUseGun calls FightStrike with a temporary PISTOL_WHIP combo (iOS 0x1003ada20–0x1003ada5c).
  // EventDamage reads the running gun task for the reaction, rather than a persistent melee combo on CJ.
  const clips=s.whip?undefined:this.meleeClips?.(s.combo);
  const fight=s.whip?undefined:{combo:s.combo,move:s.move,group:clips?.group,hits:clips?.hits};
  const probes=meleeStrikeProbes(p,heading,s.stage,s.move===4?add(p,previous,-1):undefined);
  // 0x6120d4–120 includes knuckles and gun butts. Only bare fists skip the window pass.
  if(s.weapon!==0)this.onMeleeGlass?.(probes[0],s.stage.radius);
  const contacts=crowd?.meleePedContacts?.(source,probes,s.stage.radius,s.target)??[];
  // FightStrike (0x6124e4, 0x61261c) clears its miss flag on any ped
  // contact. FightHitPed (0x612ec4) posts once per unblocked victim,
  // even when GenerateDamageEvent refused the wound. Both use CJ's origin.
  const origin={x:p.x,y:-p.z,z:p.y+PED_ORIGIN_HEIGHT};
  // FightStrike (0x612248–330) scans again at impact. A CBike occupant
  // retains skeletal collision even with the walking capsule disabled.
  let hitRider=false;
  if(s.target===undefined)for(const target of this.meleeRiders?.()??[]){
   const point=meleeSphereContact(probes,s.stage.radius,target.hitSpheres?.()??[]);
   if(!point||!meleePathClear(this.sim.world,source,point,this.sim.playerBody,target.car.car.body))continue;
   hitRider=true;
   this.onMeleeNoise?.(55,origin);
   const build=this.playerBuild?.(),modifier=build?playerMeleeModifier(build.fat,build.muscle):1;
   const damage=playerMeleeDamage(s.damage,modifier,this.sim.player.adrenaline>0);
   const result=this.onSeatedShot?.(target,damage,s.weapon,PED_PIECE.torso,'ped');
   if(result){
    this.reportSeatedHit(target,s.weapon,'ped',result);
    this.onSound?.('impact',s.whip?0:s.weapon,point);this.effect('impact',point);
   }
  }
  if(!contacts.length&&!hitRider)this.onMeleeNoise?.(40,origin);
  // UseGun reads the duck flag again when the hit frame arrives (0x6150ac).
  const move=s.whip?(crouched?1:0):s.move;
  for(const {handle,point} of contacts){
   if(crowd?.tryPedMeleeBlock?.(handle,s.whip?'PISTOL_WHIP':s.combo,move,s.weapon))continue;
   this.onMeleeNoise?.(55,origin);
   if(this.damage(handle,s.damage,direction,false,'melee',{weapon:s.weapon,point,piece:PED_PIECE.torso,fight,pistolWhip:s.whip})){
    this.onSound?.('impact',s.whip?0:s.weapon,point);this.effect('impact',point);
   }
  }
  // A named ground victim narrows the ped search only. FightStrike
  // (0x61226c–32c) tests the vehicle scanner independently for each car.
  const vehicles=this.meleeVehicles?.()??this.fleet()?.cars??[];
  let hitCar=false;
  for(const {car,hit} of meleeCarContacts(vehicles,probes[0],s.stage.radius)){
   hitCar=true;
   const build=this.playerBuild?.(),modifier=build?playerMeleeModifier(build.fat,build.muscle):1;
   const attack=playerMeleePower(s.damage,modifier,this.sim.player.adrenaline>0);
   car.fightHit(hit.collider.handle,hit.point,hit.normal,attack,s.weapon,{player:true,attached:this.meleeAttachedTo?.(car)});
   this.hits++;
   this.onCrime?.(CRIME.hitCar,`car:${car.body.handle}`);
   this.onSound?.('impact',s.weapon,hit.point,'object');this.onMeleeCarImpact?.(hit.point,hit.normal);
  }
  let hitObject=false;
  if(this.isMeleeObject&&this.onMeleeObject){
   for(const hit of meleeObjectContacts(this.sim.world,probes[0],s.stage.radius,this.isMeleeObject)){
    if(!hit.collider.isValid()||!this.onMeleeObject(hit,s.damage,s.weapon))continue;
    hitObject=true;
    this.onSound?.('impact',s.weapon,hit.point,'object');this.effect('impact',hit.point);
   }
  }
  if(s.target!==undefined||hitRider||hitCar||hitObject)return;
  const hit=meleeColliderContact(this.sim.world,probes[0],s.stage.radius,this.sim.playerBody,collider=>{
   const body=collider.parent();
   return collider.solverGroups()!==PED_SOLVER_GROUPS&&(!body||!crowd?.bodyHandles?.has(body.handle))&&!this.isMeleeObject?.(collider.handle);
  });
  if(hit){
   // Remaining geometry can make contact noise, without a second damage path.
   this.onSound?.('impact',s.weapon,hit.point,'object');this.effect('impact',hit.point);
  }
 }
 /** Every vehicle a heat seeker may pick (bVehicleCanBeTargettedByHS), by body handle; wrecks have no health. */
 private heatSeekCandidates():HeatSeekCandidate<number>[]{
  const f=this.fleet(),out:HeatSeekCandidate<number>[]=[];if(!f)return out;
  // The vehicle pool is shared across classes. Each train carriage owns
  // a slot and its own VEHICLE_CAN_BE_TARGETTED_BY_HS_MISSILE flag.
  const candidate=(vehicle:FleetVehicle&{hsTargetable?:boolean},body:RAPIER.RigidBody,aircraft=false)=>{
   if(vehicle.disposed||vehicle.wrecked||!body.isValid()||this.sim.vehicleInArea?.(vehicle)===false)return;
   const slot=f.vehicleSlot?.(vehicle);
   // A browser-only overflow vehicle is outside the native 110-slot scan.
   if(f.vehicleSlot&&slot===undefined)return;
   out.push({key:body.handle,slot,position:body.translation(),health:vehicle.health,aircraft,targetable:vehicle.hsTargetable!==false});
  };
  for(const c of f.cars)candidate(c,c.car.body);
  for(const boat of f.boats??[])candidate(boat,boat.body);
  for(const bike of f.bikes??[])candidate(bike,bike.body);
  for(const plane of f.planes??[])candidate(plane,plane.body,true);
  for(const train of f.trains??[])candidate(train,train.body);
  return out;
 }
 /** CODEPRJ (Android 0x6f7c00–7c9c) is a size-one radar trace for WEAPON_ROCKET_HS.
  * A launcher fired without a lock produces a plain rocket and has no trace. */
 missileBlips(centreY:number){
  return this.projectiles.filter(p=>p.kind==='guided').map(({position,byPlayer})=>({
   x:position.x,z:position.z,dz:position.y-centreY,size:1,colour:byPlayer?'#fff':'#f00'
  }));
 }
 /** CProjectileInfo::Update (arm64 0x6f85ac–0x6f8978) compares active flares
  * each frame. Unlike initial target acquisition it keeps the highest positive
  * flare rating and uses it only when strictly above the current target's rating.
  * The missile keeps the original handle and can resume tracking it. */
 private missileAim(p:Projectile){
  if(p.target===undefined)return;
  const original=this.heatSeekTarget(p.target,p.pedTarget);
  if(!original){
   // An entity in another area still owns its reference. A destroyed
   // body can already have a replacement in the same Rapier slot.
   if(this.sim.world.getRigidBody(p.target)?.handle!==p.target)p.target=undefined;
   return;
  }
  // 0x6f85ac reports the original lock before testing this frame's decoys.
  const playerVehicle=this.playerVehicleBody()?.handle===p.target;
  if(playerVehicle)this.onMissileLock?.();
  const decoy=this.missileDecoy(p,original);
  if(decoy)return {position:decoy.position,velocity:decoy.velocity,plane:false};
  // 0x6f8990: only a missile still tracking the player vehicle requests countermeasures.
  if(playerVehicle&&distance(p.position,original.position)<42)this.flareTarget=p.target;
  return original;
 }
 private missileDecoy(p:Projectile,original:SeekTarget){
  const forward=p.forward??normalize(p.velocity),from=add(p.position,forward,1);
  let best=0,decoy:Projectile|undefined;
  for(const flare of this.projectiles){
   if(flare.weapon!==WEAPON_FLARE||flare.fuse<0)continue;
   const rating=evaluateHeatSeekTarget(flare.position,from,forward,1.2);
   if(rating>0&&rating>=best){best=rating;decoy=flare;}
  }
  if(!decoy)return;
  const aircraft=[...this.fleet()?.planes??[]].some(v=>v.body.handle===p.target);
  const rating=evaluateHeatSeekTarget(original.position,from,forward,1.2,{planesPriority:true,aircraft});
  return best>rating?decoy:undefined;
 }
 private updateFlare(p:Projectile,dt:number){
  // Update (0x6f8754) rewinds a blocked segment and zeroes the velocity. Gravity retries next step.
  p.velocity=stepFallingVelocity(p.velocity,projectileTuning('flare'),dt);
  const d=Math.hypot(p.velocity.x,p.velocity.y,p.velocity.z)*dt;
  if(d>0&&this.ray(p.position,normalize(p.velocity),d,this.projectileOwner(p)))p.velocity={x:0,y:0,z:0};
  else p.position=add(p.position,p.velocity,dt);
 }
 /** A heat-seeker's target as CProjectileInfo::Update reads it: where it is, its velocity, and whether it is a plane
  * (a helicopter is not). */
 private heatSeekTarget(handle:number,pedTarget=false):SeekTarget|undefined{
  if(pedTarget){
   // Update 0x6f8990–94 sends a ped straight to the ordinary steering calculation
   // at 0x6f8a4c. A disabled occupant collider does not invalidate the target.
   const ped=this.sim.world.getRigidBody(handle);
   if(ped?.handle!==handle)return;
   const position=this.pedestrians()?.projectilePedOrigin?.(handle)??(ped===this.sim.playerBody?this.playerOrigin():undefined);
   return position?{position,velocity:{...ped.linvel()},plane:false}:undefined;
  }
  const body=this.heatSeekBody(handle);if(!body)return undefined;
  const plane=[...(this.fleet()?.planes??[])].some(p=>p.body===body&&!p.helicopter);
  const position=body===this.sim.playerBody&&this.sim.jetPack?this.playerOrigin():{...body.translation()};
  return {position,velocity:{...body.linvel()},plane};
 }
 /** AddProjectile registers an entity reference (0x6f7b18–28). Health
  * and the targeting flag gate acquisition only. A missile already in
  * flight keeps following a wreck until the entity is removed. */
 private heatSeekBody(handle:number){
  if(handle===this.sim.playerBody.handle)return this.sim.playerBody;
  const f=this.fleet();if(!f)return;
  const resolve=(v:FleetVehicle,body:RAPIER.RigidBody)=>
   !v.disposed&&body.isValid()&&this.sim.vehicleInArea?.(v)!==false?body:undefined;
  for(const c of f.cars)if(c.car.body.handle===handle)return resolve(c,c.car.body);
  for(const set of [f.boats,f.bikes,f.planes,f.trains])for(const v of set??[])if(v.body.handle===handle)return resolve(v,v.body);
 }
 /** Both launchers ignore the shooter, the target and pedestrians.
  * CVehicle::ScanAndMarkTargetForHeatSeekingMissile 0x6e7f2c–a0. */
 private heatSeekVisible(from:Vec3,target:number,shooter?:RAPIER.RigidBody){
  const body=this.heatSeekBody(target);if(!body)return false;
  const to=body.translation(),d=distance(from,to);if(d<1e-3)return true;
  const obstacle=this.launcherFilter();
  return !bulletLine(this.sim.world,from,normalize(add(to,from,-1)),d,{
   excludeCollider:this.sim.playerCollider,excludeBody:body,
   filter:shooter?c=>c.parent()?.handle!==shooter.handle&&obstacle(c):obstacle,
   isShootThrough:hit=>!!this.fx?.isSeeThrough?.(hit),
  });
 }
 /** CCam::Process_Rocket picks from the camera, then checks visibility
  * from the ped's root. The sight passes see-through faces (0x45a5bc). */
 private updateHeatSeek(){
  const camera=this.lockCamera;
  if(this.firstPerson!=='rocketHs'||!camera||this.sim.player.health<=0){if(this.hsCamera){this.hsCamera=false;this.hsLock.leave();}return;}
  if(!this.hsCamera){this.hsCamera=true;this.hsLock.enter(this.nowMs);}
  const direction=normalize(camera.direction),candidates=this.heatSeekCandidates();
  this.hsLock.update(this.nowMs,preferred=>pickHeatSeekTarget(candidates,camera.origin,direction,1.2,{preferred}),
   target=>this.heatSeekVisible(this.playerOrigin(),target));
 }
 /** The ped or vehicle the crosshair ray meets first within the gun's range (see `lock`). */
 private updateLock(){
  const camera=this.lockCamera,w=this.inventory.weapon;
  const aimed=this.aiming&&['bullet','shotgun','rocket'].includes(w.kind)&&this.sim.player.health>0&&this.sim.playerBody.isEnabled();
  if(!aimed||!camera){this.lock=undefined;return;}
  const info=this.inventory.info(),range=info&&this.cameraRound(w.id)?3*this.cameraInfo(w.id,info).weaponRange:
   info&&info.fire!=='melee'?playerAimReach(w.kind,info):w.range;
  const hit=this.ray(camera.origin,normalize(camera.direction),range);
  if(!hit){this.lock=undefined;return;}
  const ped=this.pedestrians()?.targets(true).find(p=>p.handle===hit.collider.handle);
  if(ped){this.lock={handle:ped.handle,position:{...ped.position}};return;}
  const body=hit.collider.parent();
  const vehicle=[...this.fleet()?.cars??[]].map(c=>c.car.body).concat([...this.fleet()?.boats??[]].map(b=>b.body),[...this.fleet()?.planes??[]].map(p=>p.body)).find(b=>b.handle===body?.handle);
  this.lock=vehicle?{handle:vehicle.collider(0).handle,position:{...vehicle.translation()}}:undefined;
 }
  tick(dt:number,camera?:ShotCamera,driveByTimeMs?:number,gameFrameDue=true,canFireOnFoot=true,gameFrame=0){
   this.muzzleLights.advance(dt);
   const gunFrameDt=this.gunFrameElapsed+dt;
   this.gunFrameElapsed=gameFrameDue?0:gunFrameDt;
   if(gameFrameDue){
    this.gunFlash.right=stepGunFlash(this.gunFlash.right,gunFrameDt);
    this.gunFlash.left=stepGunFlash(this.gunFlash.left,gunFrameDt);
   }
   this.planeGunStepSeconds=dt;
   const nativeDriveBy=driveByTimeMs!==undefined&&DRIVEBY_WEAPONS.has(this.inventory.selected)&&!!(this.native&&nativeWeaponInfo(this.native,this.inventory.selected,1));
   this.inventory.crouched=this.sim.player.crouched;
   if(camera)this.lockCamera={origin:{...camera.origin},direction:{...camera.direction}};
  // CTaskSimpleUseGun::ProcessPed: m_fAttackButtonCounter decays by 0.96 a frame while the gun task runs (aiming, or a
  // shot just fired), and is zeroed when it ends. A thrown weapon's counter is the throw's own.
  if(GUN_KINDS.has(this.inventory.weapon.kind)){
   if(this.aiming||this.gunFiring||this.nowMs<this.gunTaskUntilMs)this.attackButtonCounter*=Math.pow(.96,dt*50);else this.attackButtonCounter=0;
  }
  this.updateLock();this.updateHeatSeek();
  if(this.goggles){
   this.goggles.remaining-=dt;
   if(this.goggles.remaining<=0){
    const {kind,putOn}=this.goggles;
    this.wornGoggles=putOn?kind:undefined;
    this.setVisionEffect(kind,putOn);this.goggles=undefined;
   }
  }
  const candidate=this.stealthTarget();if(candidate&&candidate.id===this.stealthCandidate)this.stealthReady+=dt;else{this.stealthReady=0;this.stealthCandidate=candidate?.id;}
  if(this.stealth){
   this.stealth.remaining-=dt;
   if(this.sim.player.health<=0||!this.sim.playerBody.isEnabled()||!this.stealth.target())this.interruptStealth();
   else if(this.stealth.remaining<=0)this.stealth=undefined;
  }
  if(!nativeDriveBy&&this.inventory.reloading){
   if(this.reloadSoundId!==this.inventory.selected){this.reloadSoundId=this.inventory.selected;this.reloadSoundA=false;this.reloadSoundB=false;}
   const info=this.inventory.info(),ao=info&&this.native?nativeAimOffset(this.native,info):undefined,elapsed=(this.inventory.reloadTotal-this.inventory.reloading)*1000;
   // CWeapon::Update reload audio: RLoadA/B (or the crouched pair) milliseconds into the reload.
   const a=ao?this.sim.player.crouched?ao.crouchReloadA:ao.reloadA:0,b=ao?this.sim.player.crouched?ao.crouchReloadB:ao.reloadB:this.inventory.reloadTotal*600;
   if(!this.reloadSoundA&&elapsed>=a){this.reloadSoundA=true;this.onSound?.('reloadA',this.inventory.selected,this.sim.player.position);}
   if(!this.reloadSoundB&&elapsed>=b){this.reloadSoundB=true;this.onSound?.('reloadB',this.inventory.selected,this.sim.player.position);}
  }else this.reloadSoundId=-1;
  const wasReloading=this.inventory.reloading>0;
  this.inventory.tick(dt,driveByTimeMs);this.effects=this.effects.filter(e=>(e.life-=dt)>0);this.stepThrow(dt);
  // The canopy closes on landing, in water as on the ground (a ped submerged in water is not using a parachute).
  if(this.sim.player.grounded||this.sim.player.swimming||this.sim.player.health<=0)this.parachute=false;
  const interrupted=this.sim.knockdown>0||this.sim.player.health<=0||this.sim.player.swimming||this.sim.climbing||!this.sim.playerBody.isEnabled();
  const selected=this.inventory.selected;
  if(interrupted)this.interruptMelee();
  if(this.lastWhipWeapon!==selected||!this.fireHeld&&this.inventory.cooldown<=0)this.lastWhipWeapon=undefined;
  if(this.meleeQueued!==undefined&&selected!==this.meleeQueued)this.meleeQueued=undefined;
  if(selected!==this.meleeWeapon){this.fightStanceUntilMs=-1;this.meleeAt=-Infinity;this.meleeTurn=undefined;}
  if(this.strike&&this.strike.weapon!==selected)this.strike=undefined;
  if(this.strike){this.strike.remaining-=dt;if(this.strike.remaining<=0){const strike=this.strike;this.strike=undefined;this.resolveStrike(strike);}}
  if(this.meleeQueued!==undefined&&!this.strike&&this.inventory.cooldown<=0){
   this.meleeQueued=undefined;
   const {position:p,heading}=this.sim.player;
   this.fire({origin:{...p,y:p.y+1.3},direction:{x:Math.sin(heading),y:0,z:Math.cos(heading)}});
  }
  this.updateAreaShots(dt);this.updateBullets(dt);const previousMs=this.nowMs;this.nowMs+=dt*1000;this.updateAIPlaneWeapons(previousMs);this.updateAIHelicopterWeapons(previousMs);
  this.explosionSlots.update(this.nowMs,dt,gameFrameDue,gameFrame);this.updateFires(dt);this.releaseExplosions();
  // CTimer deadlines are in whole milliseconds. Take the delta of the clock readings so
  // fractional steps (e.g. 60 Hz) neither shorten the fuse nor accumulate a rounding error.
  const elapsedMs=Math.floor(this.nowMs+1e-6)-Math.floor(previousMs+1e-6);
  this.flareTarget=undefined;
  this.projectiles=this.projectiles.filter(p=>this.updateProjectile(p,dt,elapsedMs,gameFrameDue));
  // CWorld moves the flares after every missile has evaluated this frame's decoys.
  for(const p of this.projectiles)if(p.weapon===WEAPON_FLARE)this.updateFlare(p,dt);
  const justReloaded=wasReloading&&!this.inventory.reloading;
  // Ped2 contact interrupts the entire association before either marker.
  // The player exception is the raw b1stPerson flag, not the active camera
  // mode. In particular the country rifle still uses the extended spheres.
  this.blockedGun=undefined;
  if(canFireOnFoot&&!nativeDriveBy&&!interrupted&&(this.gunFiring||this.aiming||this.fireHeld)&&
     usesGunMarkers(selected)&&this.gunBlocked){
   const info=this.inventory.info();
   if(info&&!hasWeaponFlag(info,WEAPON_FLAG.firstPerson)){
    const arm=hasWeaponFlag(info,WEAPON_FLAG.aimWithArm);
    if((this.sim.player.crouched||!arm)&&this.gunBlocked(arm))this.blockedGun=selected;
   }
  }
  if(this.gunTask||(this.aiming||justReloaded)&&usesGunMarkers(selected)){
   if(interrupted||this.sim.knockdown>0||this.sim.player.health<=0||nativeDriveBy||!canFireOnFoot||this.gunObstructed)this.interruptGunTask();
   else if(!gameFrameUseGun(selected))this.stepGunTask(dt,camera,justReloaded);
   else if(gameFrameDue)this.stepGunTask(gunFrameDt,camera,justReloaded);
  }
 }
 /** CObject::ProcessControl (0x539e7c) sets bSubmergedInWater when ProcessBuoyancy
  * finds water at the centre and any of nine points reaches it (0x6c5c44, 0x6c6818–44).
  * The browser's canister retains its launch yaw through a bounce. */
 private gasTouchesWater(p:Projectile){
  const f=Math.fround,x=f(p.position.x),y=f(-p.position.z),z=f(p.position.y);
  if(!this.waterLevel||this.waterLevel(x,y,z,false)===undefined)return false;
  const fx=f(p.forward?.x??0),fy=f(-(p.forward?.z??-1));
  for(const right of GAS_RIGHT)for(const forward of GAS_FORWARD){
   const sx=f(x+f(fy*right+fx*forward)),sy=f(y+f(fy*forward-fx*right));
   // SimpleCalcBuoyancy zeroes the sample before calling GetWaterLevel.
   const water=this.waterLevel(sx,sy,z,true)??0;
   if(f(f(water)-z)>=GAS_BOTTOM)return true;
  }
  return false;
 }
 /** CProjectileInfo::Update runs before CWorld advances the next segment. */
 private updateProjectile(p:Projectile,dt:number,elapsedMs:number,gameFrameDue:boolean){
  p.fuse=(Math.round(p.fuse*1000)-elapsedMs)/1000;
  const overdue=p.fuse<0; // Android 0x6f8508–8524 keeps the projectile alive at equality.
  if(p.weapon===WEAPON_FLARE)return !overdue;
  const kind=p.kind??weaponById(p.weapon)!.kind,rocket=kind==='rocket'||kind==='guided';
  const tune=projectileTuning(kind);
  // 0x6f81b8–cc kills only teargasAD. The canister can still choke nearby peds.
  if(kind==='gas'&&gameFrameDue&&!p.gasFxKilled&&this.gasTouchesWater(p))p.gasFxKilled=true;
  // 0x6f8298–82f4 samples the low 16 random bits once per game frame before timeout.
  // The extra 60 Hz physics step must not give every canister a second roll.
  if(kind==='gas'&&gameFrameDue&&p.fuse<tune.fuse-2.5&&Math.floor(Math.random()*65536)<6554){
   this.setPedsChoking(p.position,this.projectileCreator(p.byPlayer,p.owner));
  }
  if(overdue){
   if(kind!=='satchel'){
    this.burstProjectile(p,kind);
    return false;
   }
   // 0x6f8528–8588 skips attachment while overdue. Losing the detonator or its last
   // charge clears the deadline for subsequent updates. Only UseDetonator sets it off.
   const ammo=this.inventory.ammo.get(40);
   if(p.byPlayer&&(!this.inventory.owned.has(40)||!ammo||ammo.clip+ammo.reserve===0))p.fuse=Infinity;
  }
  const armed=kind==='molotov'&&molotovArmed(p.position,this.projectileThrower(p));
  if(p.stuck){
   if(p.attachment)this.syncSatchel(p);
   if(armed)this.burstProjectile(p,kind);
   return !armed;
  }
  if(rocket)stepRocketVelocity(p,kind,dt,this.missileAim(p),p.byPlayer);
  else{
   p.velocity=stepFallingVelocity(p.velocity,tune,dt);
   p.elasticity=settledElasticity(kind,p.velocity,p.elasticity??tune.bounce);
   if(p.turnSpeed&&p.rotation){
    // ApplyAirResistance also damps the world-space angular velocity.
    const spin=new Vector3().copy(p.turnSpeed).multiplyScalar(projectileAirResistance(dt,tune.airResistance));
    const angle=spin.length()*dt;
    p.turnSpeed=spin;
    p.rotation.premultiply(new Quaternion().setFromAxisAngle(spin.clone().normalize(),angle));
   }
  }
  const length=Math.hypot(p.velocity.x,p.velocity.y,p.velocity.z)*dt;
  if(!length)return true;
  if(kind==='satchel'){
   this.moveSatchel(p,normalize(p.velocity),length,overdue);
   return true;
  }
  // The LOS test for a rocket or armed bottle uses the actual segment. For a bouncing
  // object the small contact offset approximates the collision volume in Rapier.
  const burst=rocket||armed,dir=normalize(p.velocity);
  const hit=this.ray(p.position,dir,burst?length:length+.06,this.projectileOwner(p),undefined,p.byPlayer);
  if(!hit){p.position=add(p.position,p.velocity,dt);return true;}
  p.position=add(p.position,dir,burst?hit.timeOfImpact:Math.max(0,hit.timeOfImpact-.07));
  if(burst){this.burstProjectile(p,kind);return false;}
  p.velocity=bounceVelocity(p.velocity,hit.normal,p.elasticity??tune.bounce);
  if(Math.hypot(p.velocity.x,p.velocity.y,p.velocity.z)<1)p.stuck=true;
  return true;
 }
 /** RemoveProjectile (0x6f7ec0–7fe0) uses the object's position. A guided round gets
  * full force only when its creator is CJ himself, even when CJ pilots the firing plane. */
 private burstProjectile(p:Projectile,kind:string){
  if(kind==='gas')return;
  const type=kind==='guided'&&(p.owner!==undefined||!p.byPlayer)?EXPLOSION_TYPE.weakRocket:
   kind==='rocket'||kind==='guided'?EXPLOSION_TYPE.rocket:
   kind==='molotov'?EXPLOSION_TYPE.molotov:EXPLOSION_TYPE.grenade;
  this.explode(p.position,type,undefined,this.projectileCreator(p.byPlayer,p.owner));
 }
 dispose(){this.clearMuzzleLights();this.bullets=[];this.projectiles=[];this.effects=[];this.shots=[];this.fires.clear();this.explosionSlots.clear();}
}
