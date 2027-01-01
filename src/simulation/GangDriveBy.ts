import RAPIER from '@dimforge/rapier3d-compat';
import {healthAfter,spendPedArmour} from '../ped/damage';
import {EVENT,TASK,type SeatedVehicleEvent} from '../ped/nativeDecisionMaker';
import type {PopulationScriptSeat} from './CarEntry';
import type {ShotCreator} from '../weapons/WeaponSystem';
import type {PedShotPose} from '../weapons/nativeGunshell';
import {sitClip} from './nativeDoor';
import {DIE_IN_CAR_OFFSET_MS} from '../vehicle/nativeDieInCar';
import {Quaternion,Vector3} from 'three';
import {openStaticWorld} from '../assets/staticWorldArchive';
import {readIfp,type NativeAnimation} from '../assets/ifp';
import {pathAreaMaps,worldPaths} from '../assets/worldPaths';
import {trafficLinks} from './trafficRoute';
import {populationGangWeapon} from './nativeGangWeapons';
import {trafficPassengerCount} from './nativeTrafficPassengers';
import {GAME_SPEED_TO_CARAI_SPEED,steerHeadingForTarget} from '../vehicle/nativeCarCtrl';
import {readPedGroups} from '../assets/pedGroups';
import {openWeaponAssets} from '../weapons/assets';
import {nativeWeaponInfo,nativeWeaponReloadMs,type NativeWeaponInfo} from '../weapons/weaponData';
import {THREAT_DRIVE_BY_FREQUENCY} from './nativeRiderThreat';
import {CHEATS} from './nativeCheats';
import {driveByRayOrigin,openDriveByWindow,passengerGunMotion,passengerReturn,passengerAimClip,stepPassengerTorso,type PassengerTorso,type DriveByFirePose,type PassengerAim} from './passengerDriveBy';
import {npcShotEnd} from './npcGun';
import {advanceDriveByGun,changeDriveByWindow,passengerAiming,stepDriveByBlend,driveByOutOfRange,stepDriveByBurst,stepPassengerPose,type DriveByGun} from './scriptDriveBy';
import {applyNpcVehicleHits,traceNpcBullet} from '../weapons/npcBullet';
import type {DffModel} from '../assets/dff';
import type {ModelTexture} from '../assets/modelTextures';
import type {Simulation} from './Simulation';
import type {WorldCar} from './WorldCar';
import type {WorldBike} from './WorldBike';
import type {WorldBoat} from './WorldBoat';
import type {WorldPlane} from './WorldPlane';
import type {WorldFleet} from './WorldFleet';
import type {Pedestrian} from './WorldPedestrians';
import type {OccupantPose} from '../render/VehicleOccupants';

type PlayerRide=WorldCar|WorldBike|WorldBoat|WorldPlane;
/** Gang drive-by weapon (Micro SMG) and pacing. */
export const DRIVEBY_WEAPON = 28;
export const DRIVEBY_COOLDOWN = 50;
export const DRIVEBY_LIFETIME = 35;
export const DRIVEBY_ATTACK_RANGE = 26;
type CrewGun={asset:{model:DffModel;textures:ModelTexture[]};info:NativeWeaponInfo;reloadSeconds:number};
interface Shooter {
  model:string;weapon?:CrewGun;
  ammo?:number;aim?:PassengerAim;returnDuration?:number;poseBlend?:number;torso?:PassengerTorso;
  gunState:DriveByGun;side:'left'|'right';seconds:number;shots:number;lastShot?:number;
}
interface AttackCar {car:WorldCar;gang:number;driver:string;shooter:Shooter;mission:'approach'|'attack'|'leave';seconds:number;leaveAt:number;
 /** CPed health under the player's bullets, the driver's 2000 ms coast after the fatal shot (CTaskComplexDieInCar) and the dead seats. */
 driverHealth:number;shooterHealth:number;deathAccounted?:boolean[];driverDying?:{at:number};driverDead?:boolean;shooterDead?:boolean;
 driverScorched?:boolean;shooterScorched?:boolean;
 wreckDeath?:{driver:boolean;passenger:boolean;retryAt?:number};
 driverArmour?:number;scriptDriver?:PopulationScriptSeat;scanDriver?:PopulationScriptSeat;
 shooterSeat?:PopulationScriptSeat;scriptShooter?:boolean;shooterArmour?:number;
 /** The shooter has been dragged out, or is getting out of the car the player took. */
 shooterGone?:boolean;fireDriverOut?:boolean;
 /** A gang war attack wave's drive-by car (CGangWars::CreateAttackWave): driven by the script-car missions
  * (MISSION_DO_DRIVEBY_FARAWAY at the player), with no time limit; its shooter's CTaskSimpleGangDriveBy fires a burst
  * only as the frequency (50) lets it. */
 wave?:{reachedAbortRange:boolean;finished?:boolean;fireRate:number;firing:boolean;stopped:boolean;released?:boolean}}
/** Ambient passengers draw from the gang's current weapons.
 * CGangWars explicitly supplies a Micro SMG for its attack wave. */
export class GangDriveBy {
  readonly units:AttackCar[]=[];
  private paths?:ReturnType<typeof worldPaths>;
  private gangs:string[][]=[];
  private clips=new Map<string,NativeAnimation>();
  private gunCache?:CrewGun;
  private loadGun?:(type:number)=>Promise<CrewGun|undefined>;
  private busy=false;private nextCheck=0;private disposed=false;private seconds=0;
  private lastAttack=-Infinity;
  onShot?:(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},weapon:number,hit:boolean,pose:PedShotPose)=>void;
  playerSpine?:()=>{x:number;y:number;z:number}|undefined;
  carFirePose?:(car:WorldCar,clip:string)=>DriveByFirePose|undefined;
  seatedShot?:import('../vehicle/nativeDieInCar').SeatedShot;
  bulletLine?:import('../weapons/skinnedPedBulletLine').NpcBulletLine;
  hitPed?:import('./scriptDriveBy').ScriptDriveByWorld['hitPed'];
  canDamagePlayer?:import('./scriptDriveBy').ScriptDriveByWorld['canDamagePlayer'];
  friendlyWithPlayer?:import('./scriptDriveBy').ScriptDriveByWorld['friendlyWithPlayer'];
  prepareBulletImpact?:import('../weapons/skinnedPedBulletLine').NpcBulletImpact;
  canSpawn:(point:{x:number;y:number;z:number},radius:number)=>boolean=()=>true;
  /** Rival turf with INITIAL strength, shared with the street population. */
  gangTurf?:(x:number,z:number)=>{gang:number;strength:number}|undefined;
  /** The gang's resident models (CStreaming keeps two per active gang); the whole group when unset. */
  gangResident?:(gang:number)=>string[];
  /** Whether the gang holding the turf hates the player (its ped type's acquaintance with PLAYER1): only then does
   * one of its cars come by shooting at him. */
  gangHatesPlayer?:(gang:number)=>boolean;
  error?:string;
  /** The script cars' CCarAI missions, which drive an attack wave's car. */
  carMissions?:{carMission(car:WorldCar,o:{mission:number;cruise:number;style:number;targetPlayer?:boolean}):boolean;clear(car:WorldCar):void;forget(car:WorldCar):void};
  constructor(private sim:Simulation,private fleet:WorldFleet,base:string,private random:()=>number=Math.random){
   void openStaticWorld(base).then(async source=>{
    if(this.disposed)return;
    this.paths=worldPaths(source);
    const find=(path:string)=>source.manifest.resources.find(r=>r.path===path);
    const [ifp,groups,weapons]=await Promise.all([
     find('animations/drivebys.ifp')?readIfp(new Uint8Array(await (await source.resource(find('animations/drivebys.ifp')!)).arrayBuffer())):undefined,
     find('data/pedgrp.dat')?readPedGroups(await (await source.resource(find('data/pedgrp.dat')!)).text()):undefined,
     openWeaponAssets(base),
    ]);
    if(this.disposed)return;
    if(ifp)for(const clip of ifp.animations)this.clips.set(clip.name.toLowerCase(),clip);
    if(groups)this.gangs=groups.gangs;
    const data=await weapons.weaponData();
    const guns=new Map<number,CrewGun>();
    this.loadGun=async type=>{
     const ready=guns.get(type);if(ready)return ready;
     const info=nativeWeaponInfo(data,type,1)??nativeWeaponInfo(data,type,3);
     if(info?.fire!=='instant')return;
     const loaded=await weapons.load(type,info.animGroup);
     if(this.disposed||!loaded.asset)return;
     const gun={asset:{model:loaded.asset.model,textures:loaded.asset.textures},info,reloadSeconds:nativeWeaponReloadMs(data,info)/1000};
     guns.set(type,gun);
     return gun;
    };
    this.gunCache=await this.loadGun(DRIVEBY_WEAPON);
   }).catch(e=>{this.error=String(e);});
  }
  /** A drive-by clip (drivebys.ifp) by its lower-case name, and the Micro SMG with its weapon info, once loaded: what
   * a script's drive-by rider shares with the gang cars. */
  clip(name:string){return this.clips.get(name);}
  get gun(){return this.gunCache;}
  /** Cars this manager drives (excluded from the civilian driver poses). */
  covers(car:WorldCar){return this.units.some(u=>u.car===car);}
  *seatedPopulation(){
   for(const {car,gang,driver,shooter,shooterGone,shooterDead} of this.units){
    if(car.disposed||car.wrecked)continue;
    if(!car.occupied&&!car.driverOut)yield {gang,modelRef:driver};
    if(!shooterGone&&(!car.occupied||shooterDead))yield {gang,modelRef:shooter.model};
   }
  }
  private addUnit(u:AttackCar){u.car.onBlowUp=()=>this.vehicleDied(u);this.units.push(u);}
  private drop(index:number){const [unit]=this.units.splice(index,1);unit.scriptDriver=unit.scanDriver=unit.shooterSeat=undefined;unit.car.onBlowUp=undefined;}
  /** Independent VehicleDied response for the crew that still belongs to this car. */
  private vehicleDied(u:AttackCar){
   const car=u.car;
   const pending={driver:false,passenger:false};
   if(u.wave&&!u.wave.stopped){u.wave.stopped=true;u.wave.firing=false;this.carMissions?.forget(car);}
   u.shooter.gunState.active=false;
   const pedType=`GANG${u.gang+1}`;
   if(!car.occupied&&!car.driverOut&&!u.fireDriverOut){
    this.onWreckOccupant?.(u.driver,pedType,u.scriptDriver);
    if(u.driverHealth>0){
     u.driverScorched=pending.driver=true;
     if(u.scriptDriver)this.onSeatVehicleEvent?.(u.scriptDriver,EVENT.vehicleDied);
    }
    u.driverHealth=0;u.driverDying=undefined;u.driverDead=car.driverDead=true;
   }
   if(!u.shooterGone){
    const ref=u.scriptShooter?u.shooterSeat:undefined;
    this.onWreckOccupant?.(u.shooter.model,pedType,ref);
    if(u.shooterHealth>0){
     if(ref)this.onSeatVehicleEvent?.(ref,EVENT.vehicleDied);
     u.shooterScorched=pending.passenger=true;
    }
    u.shooterHealth=0;u.shooterDead=true;
   }
   if(pending.driver||pending.passenger)u.wreckDeath=pending;
  }
  private stepWreckDeath(u:AttackCar){
   const death=u.wreckDeath,car=u.car;
   if(!death)return;
   const stopped=car.canStepOut();
   if(death.passenger){
    death.passenger=false;
    const passenger=this.frontPassengerOf(car);
    const forced=u.scriptShooter&&u.shooterSeat&&this.isSeatForcedToDieInCar?.(u.shooterSeat);
    if(!forced&&stopped&&passenger?.dead&&this.onCrewExit?.(car,1,{...passenger,scorched:true,soundSource:u.shooter}))this.dragPassenger(car);
   }
   const driver=u.scriptDriver;
   if(death.driver){
    if(car.driverOut||car.occupied||u.driverHealth>0||driver&&this.isSeatForcedToDieInCar?.(driver))death.driver=false;
    else if(death.retryAt===undefined&&!stopped)death.retryAt=u.seconds+DIE_IN_CAR_OFFSET_MS/1000;
    else if(death.retryAt===undefined||u.seconds>=death.retryAt){
     death.driver=false;
     const rider=this.driverOf(car);
     if(stopped&&rider&&this.onCrewExit?.(car,0,{...rider,scorched:true,soundSource:driver??u}))u.fireDriverOut=true;
    }
   }
   if(!death.driver)u.wreckDeath=undefined;
  }
  /** The gang member at the wheel of an attack car, for the ped the player drags out or who leaves it. */
  driverOf(car:WorldCar){const u=this.units.find(u=>u.car===car);return u&&{model:u.driver,gang:u.gang,vitals:{health:u.driverHealth,armour:u.driverArmour??0},dead:!!u.driverDead||u.driverHealth<=0,deathAccounted:!!u.deathAccounted?.[0],populationSeat:u.scriptDriver??u.scanDriver};}
  scriptDriverInSeat(car:WorldCar){
   if(car.occupied||car.driverOut||car.disposed||car.wrecked)return;
   const u=this.units.find(u=>u.car===car);if(!u)return;
   return u.scriptDriver??=u.scanDriver??this.makeDriver(u);
  }
  scriptPassengerInSeat(car:WorldCar,index:number,scanOnly=false){
   if(index!==0||car.disposed)return;
   const u=this.units.find(u=>u.car===car);
   if(!u||u.shooterGone||(car.wrecked||car.occupied)&&!u.shooterDead)return;
   if(!scanOnly)u.scriptShooter=true;
   return u.shooterSeat??=this.makeShooter(u);
  }
  /** Preserve the shooter object used to attribute bullets. The seat only identifies the seated ped. */
  *scanSeats():IterableIterator<PopulationScriptSeat>{
   for(const u of this.units){
    const {car}=u;
    if(car.disposed)continue;
    if(!car.driverOut&&!car.occupied&&!u.fireDriverOut&&(!car.wrecked||u.driverDead))
     yield u.scriptDriver??(u.scanDriver??=this.makeDriver(u));
    if(!u.shooterGone&&(!car.occupied||u.shooterDead)&&(!car.wrecked||u.shooterDead))
     yield u.shooterSeat??=this.makeShooter(u);
   }
  }
  private makeShooter(u:AttackCar){
   const {car}=u;
   const ref:PopulationScriptSeat={car,seat:1,damageSource:u.shooter,model:u.shooter.model,pedType:`GANG${u.gang+1}`,weapon:u.shooter.weapon?.info.type??DRIVEBY_WEAPON,
    get dead(){return !!u.shooterDead;},
    get health(){return u.shooterHealth;},set health(health){
     if(u.shooterSeat!==ref)return;
     u.shooterHealth=health;u.shooterDead=health<=0;
     if(u.shooterDead)u.shooter.gunState.active=false;
     else if(u.deathAccounted)u.deathAccounted[1]=false;
    },
    get armour(){return u.shooterArmour??0;},set armour(armour){if(u.shooterSeat===ref)u.shooterArmour=armour;},
    exists:()=>u.shooterSeat===ref&&!u.shooterGone&&!car.disposed&&(!car.wrecked||u.shooterDead===true),
    remove:()=>{if(u.shooterSeat===ref)this.dragPassenger(car);},
   };
   return ref;
  }
  private makeDriver(u:AttackCar){
   const {car}=u;
   const ref:PopulationScriptSeat={car,seat:0,model:u.driver,pedType:`GANG${u.gang+1}`,
    get dead(){return !!u.driverDead;},
    get health(){return u.driverHealth;},set health(health){
     if((u.scriptDriver??u.scanDriver)!==ref)return;
     const changed=(u.driverHealth<=0)!==(health<=0);
     u.driverHealth=health;
     if(!changed)return;
     u.driverDying=undefined;u.driverDead=car.driverDead=health<=0;
     if(health>0&&u.deathAccounted)u.deathAccounted[0]=false;
    },
    get armour(){return u.driverArmour??0;},set armour(armour){if((u.scriptDriver??u.scanDriver)===ref)u.driverArmour=armour;},
    exists:()=>(u.scriptDriver??u.scanDriver)===ref&&!car.driverOut&&!car.disposed&&(!car.wrecked||u.driverDead===true),
    remove:()=>{
     if((u.scriptDriver??u.scanDriver)!==ref)return;
     u.scriptDriver=u.scanDriver=undefined;u.driverDying=undefined;u.driverDead=false;
     car.driverOut=true;car.driverDead=false;car.autopilot=undefined;
     if(u.wave&&!u.wave.stopped){u.wave.stopped=true;this.carMissions?.forget(car);}
    },
   };
   return ref;
  }
  /** The shooter in the front passenger seat (ComputeSlowJackedPed for the right front door), alive or dead. */
  frontPassengerOf(car:WorldCar){const u=this.units.find(u=>u.car===car);return u&&!u.shooterGone?{model:u.shooter.model,gang:u.gang,vitals:{health:u.shooterHealth,armour:u.shooterArmour??0},dead:!!u.shooterDead,deathAccounted:!!u.deathAccounted?.[1],damageSource:u.shooter,populationSeat:u.shooterSeat}:undefined;}
  /** The player is dragging the shooter out: he fires no more, and the car entry draws him. */
  dragPassenger(car:WorldCar){const u=this.units.find(u=>u.car===car);if(u){u.shooterGone=true;u.shooterSeat=undefined;u.shooter.gunState.active=false;}}
  /** MakeUndraggedPassengerPedsLeaveCar (unreversed; AUTHORED as for the police crews): the living shooter leaves the
   * car the player has climbed into, by his own door; who he is, for the car entry to play his exit. A dead one is
   * left as before. */
  crewLeave(car:WorldCar){
   const u=this.units.find(u=>u.car===car);if(!u||u.shooterGone||u.shooterDead)return undefined;
   const rider=this.frontPassengerOf(car);
   this.dragPassenger(car);return rider;
  }
  exitedShooterPosition?:(source:object)=>{x:number;y:number;z:number}|undefined;
  /** CTaskComplexLeaveCarAndDie for a shot driver once the car rests: the host plays his exit and lays him dead. */
  onCrewDiesOut?:(car:WorldCar,model:string,corpse?:{armour:number;accounted:boolean})=>void;
  /** Undefined excludes the occupant. TASK.none records the warning without taking action. */
  fireTask?:(seat:PopulationScriptSeat|undefined)=>number|undefined;
  onSeatVehicleEvent?:(seat:PopulationScriptSeat,event:SeatedVehicleEvent)=>void;
  onWreckOccupant?:(model:string,pedType:string,seat?:PopulationScriptSeat)=>void;
  isSeatForcedToDieInCar?:(seat:PopulationScriptSeat)=>boolean;
  onCrewExit?:(car:WorldCar,seat:0|1,rider:import('./CarEntry').LeavingDriver,onFoot?:(ped:Pedestrian)=>void)=>boolean;
  fleePassenger(car:WorldCar,onFoot:(ped:Pedestrian)=>void){
   const passenger=this.frontPassengerOf(car);
   if(!passenger||passenger.dead||passenger.vitals.health<=0||car.disposed||car.wrecked||car.occupied||car.onFire)return;
   if(this.onCrewExit?.(car,1,passenger,onFoot))this.dragPassenger(car);
  }
  /** GangMbr.ped selects LeaveCarAndFlee for either seat in the affected car. */
  vehicleOnFire(car:WorldCar){
   const u=this.units.find(u=>u.car===car);
   if(!u)return;
   const terminal=car.wrecked||car.health<=0;
   for(const seat of [0,1] as const){
    if(seat===0?car.occupied||car.driverOut||u.fireDriverOut||u.driverDead||u.driverHealth<=0:u.shooterGone||u.shooterDead||u.shooterHealth<=0)continue;
    const rider=seat===0?this.driverOf(car):this.frontPassengerOf(car);
    if(!rider)continue;
    const ref=seat===0?u.scriptDriver:u.scriptShooter?u.shooterSeat:undefined,task=this.fireTask?.(ref);
    if(task===undefined)continue;
    if(ref)this.onSeatVehicleEvent?.(ref,EVENT.vehicleOnFire);
    if(task===TASK.none)continue;
    const forced=ref&&this.isSeatForcedToDieInCar?.(ref);
    const canExit=terminal&&!forced&&car.canStepOut();
    if(terminal){
     (u.deathAccounted??=Array(2).fill(false))[seat]=true;
     if(seat===0){u.driverHealth=0;car.driverDead=true;}
     else{u.shooterHealth=0;u.shooter.gunState.active=false;}
    }
    if(terminal?canExit:task===TASK.leaveCarAndFlee){
     const exiting=terminal?{...rider,dead:true,deathAccounted:true,vitals:{...rider.vitals,health:0}}:rider;
     if(this.onCrewExit?.(car,seat,{...exiting,soundSource:seat===0?ref??u:u.shooter})){
      if(seat===1)this.dragPassenger(car);
      else{
       u.fireDriverOut=true;
       if(u.wave&&!u.wave.stopped){u.wave.stopped=true;this.carMissions?.forget(car);}
      }
      continue;
     }
    }
    if(terminal){
     if(seat===1)u.shooterDead=true;
     else if(!forced&&!canExit)u.driverDying={at:u.seconds};
     else u.driverDead=true;
    }
   }
  }
  onCrewKilled?:(car:WorldCar,seat:number,gang:number,creator:ShotCreator)=>void;
  /** The seated crew a bullet line can reach: the driver (seat 0) and the shooter (seat 1), seat locals in car space. */
  crewSeats(bodyHandle?:number){
   const out:{car:WorldCar;seat:number;local:{x:number;y:number;z:number}}[]=[];
   for(const u of this.units){
    if(u.car.wrecked||u.car.occupied||bodyHandle!==undefined&&u.car.car.body.handle!==bodyHandle)continue;
    const left=u.car.seat('left'),right=u.car.seat('right');
    // A dying driver retains the seat for the two-second coast, but has zero health already.
    if(left&&u.driverHealth>0&&!u.driverDying&&!u.driverDead&&!u.car.driverOut)out.push({car:u.car,seat:0,local:left});
    if(right&&u.shooterHealth>0&&!u.shooterDead&&!u.shooterGone)out.push({car:u.car,seat:1,local:right});
   }
   return out;
  }
  /** A bullet reaching the driver or the shooter: CPed damage; the fatal one coasts the driver 2000 ms (CTaskComplexDieInCar)
   * or kills the shooter in his seat. */
  crewShot(car:WorldCar,seat:number,damage:number,forceDeath=false,creator:ShotCreator='ped',weapon?:number,onLiveHit?:(factor:number,seat:PopulationScriptSeat)=>void):'hit'|'killed'|undefined{
   const u=this.units.find(u=>u.car===car);
   if(!u||car.wrecked||car.occupied||seat!==0&&seat!==1)return undefined;
   if(seat===0){
    if(u.driverDead||car.driverOut)return undefined;if(u.driverDying||u.driverHealth<=0)return 'killed';
    onLiveHit?.(damage,u.scriptDriver??(u.scanDriver??=this.makeDriver(u)));
    if(u.scriptDriver)this.onSeatVehicleEvent?.(u.scriptDriver,EVENT.damage);
    if(u.driverArmour){const response=spendPedArmour(damage,u.driverArmour,weapon);u.driverArmour=response.armour;damage=response.damageHealth;}
    u.driverHealth=forceDeath?0:healthAfter(u.driverHealth,damage);if(u.driverHealth>0)return 'hit';
    u.driverDying={at:u.seconds};
   }else{
    if(u.shooterDead||u.shooterGone)return undefined;if(u.shooterHealth<=0)return 'killed';
    onLiveHit?.(damage,u.shooterSeat??=this.makeShooter(u));
    if(u.scriptShooter&&u.shooterSeat)this.onSeatVehicleEvent?.(u.shooterSeat,EVENT.damage);
    if(u.shooterArmour){const response=spendPedArmour(damage,u.shooterArmour,weapon);u.shooterArmour=response.armour;damage=response.damageHealth;}
    u.shooterHealth=forceDeath?0:healthAfter(u.shooterHealth,damage);if(u.shooterHealth>0)return 'hit';
    u.shooterDead=true;u.shooter.gunState.active=false;
   }
   (u.deathAccounted??=Array(2).fill(false))[seat]=true;this.onCrewKilled?.(car,seat,u.gang,creator);return 'killed';
  }
  /** Driver plus posed shooter per attack car for the occupant renderer. */
  poses():OccupantPose[]{
   const out:OccupantPose[]=[];
   for(const u of this.units){
    const {car}=u;if(car.disposed||car.occupied&&!car.wrecked)continue;
    const seat=car.occupied||u.fireDriverOut?undefined:car.seat('left');
    // Dead in the seat: CAR_dead_LHS/RHS held on its last frame; a driver dead out of the door is gone from the car.
    if(seat&&!car.driverOut&&(!car.wrecked||u.driverDead))out.push({driver:true,key:`driveby-driver:${car.car.body.handle}`,car,model:u.driver,local:seat,clip:u.driverDead?'car_dead_lhs':sitClip(car.modelFlags,true),seconds:u.driverDead?1e6:0,scorched:u.driverScorched});
    const right=u.shooterGone?undefined:u.car.seat('right'),clipName=u.shooter.aim?.clip??'gang_drivebyrhs',clip=this.clips.get(clipName);
    if(right&&u.shooterDead)out.push({key:`driveby-shooter:${car.car.body.handle}`,car,model:u.shooter.model,local:right,clip:'car_dead_rhs',seconds:1e6,scorched:u.shooterScorched});
    else if(!car.wrecked&&right&&(u.wave?.finished||!u.shooter.aim))out.push({key:`driveby-shooter:${car.car.body.handle}`,car,model:u.shooter.model,local:right,clip:sitClip(car.modelFlags,false),seconds:0});
    else if(!car.wrecked&&right&&clip&&clip.duration>0)out.push({key:`driveby-shooter:${car.car.body.handle}`,car,model:u.shooter.model,local:right,clip:clipName,seconds:Math.min(u.shooter.seconds,clip.duration),animation:clip,...passengerGunMotion(u.shooter,sitClip(car.modelFlags,false)),gun:(u.shooter.weapon??this.gunCache)?.asset,shotAge:u.shooter.lastShot===undefined?undefined:this.seconds-u.shooter.lastShot});
   }
   return out;
  }
  ignorePlayer?:()=>boolean;
  ambientCreationBlocked?:()=>boolean;
  private ambientCrew(gang:number){
   return this.gangResident?this.gangResident(gang):this.gangs[gang]??[];
  }
  trafficRoom?:(candidate?:WorldCar)=>boolean;
  ambientDriverCount(){
   return this.units.filter(u=>!u.wave&&!u.car.disposed&&!u.car.occupied&&!u.car.wrecked&&!u.car.driverOut).length;
  }
  private attackStillAllowed(gang:number,modelId:number,candidate?:WorldCar){
   if(!this.maySpawnAttack(candidate)||!this.gangHatesPlayer?.(gang)||this.fleet.trafficGangModel(gang)!==modelId)return false;
   const p=this.sim.player.position,turf=this.gangTurf?.(p.x,p.z);
   return turf?.gang===gang&&turf.strength>0&&this.ambientCrew(gang).length>=2;
  }
  // Only the ambient spawner consumes the traffic budget. Scripted waves
  // have their own lifetime. Both shooters obey SET_EVERYONE_IGNORE_PLAYER.
  private maySpawnAttack(candidate?:WorldCar){
   return !this.disposed&&!this.ambientCreationBlocked?.()&&!this.ignorePlayer?.()&&(this.fleet.carDensity?.()??1)>0&&
    !this.fleet.occupiedPlane&&this.sim.player.health>0&&(!this.trafficRoom||this.trafficRoom(candidate));
  }
  update(now:number){
   if(this.disposed||this.busy||!this.paths||!this.gangs.length||!this.gunCache||now<this.nextCheck)return;this.nextCheck=now+1000;
   if(this.units.some(u=>!u.car.wrecked)||now-this.lastAttack<DRIVEBY_COOLDOWN*1000)return;
   if(!this.maySpawnAttack())return;
   const player=this.sim.player.position;
   const turf=this.gangTurf?.(player.x,player.z);
   if(!turf||!this.gangHatesPlayer?.(turf.gang)||turf.strength<=0)return;
   // Roll once for the entire search. Retrying lanes must not turn a
   // civilian or a missing resident into a gang car.
   const pick=this.fleet.trafficGangPick(this.random);
   if(pick?.gang!==turf.gang||pick.modelId===undefined)return;
   const modelId=pick.modelId;
   if(this.ambientCrew(turf.gang).length<2)return;
   const paths=this.paths;this.busy=true;
   void paths.loadAround(player.x,player.z).then(async()=>{
    if(!this.attackStillAllowed(turf.gang,modelId))return;
    // Resolve the potential passenger's weapon once, before publishing
    // a car. A failed asset or an unarmed draw cannot start a pursuit.
    const type=populationGangWeapon(turf.gang,this.random,CHEATS.isActive('ninja'));
    if(!type)return;
    const weapon=await this.loadGun?.(type);
    if(!weapon||!this.attackStillAllowed(turf.gang,modelId))return;
    const p=this.sim.player.position;
    const links=[...paths.areas.values()].flatMap(a=>a.nodes).filter(n=>{const d=Math.hypot(n.position[0]-p.x,-n.position[1]-p.z);return d>60&&d<90;}).flatMap(n=>trafficLinks(paths.areas,n));
    const scored=links.filter(link=>this.canSpawn({x:link.start.x,y:link.from.position[2]+1,z:link.start.z},6)).slice(0,12);
    for(const link of scored){
     const {x,z}=link.start;
     if([...this.fleet.cars].some(c=>Math.hypot(c.car.body.translation().x-x,c.car.body.translation().z-z)<12))continue;
     // Loading the road and the car can span a zone change or a mission taking control.
     // Recheck the actual lane against the current player, without rolling a second attack.
     const canPublish=(candidate?:WorldCar)=>{
      const p=this.sim.player.position,d=Math.hypot(x-p.x,z-p.z);
      return d>60&&d<90&&this.attackStillAllowed(turf.gang,modelId,candidate)&&this.canSpawn({x,y:link.from.position[2]+1,z},6);
     };
     if(!canPublish())continue;
     const car=await this.fleet.spawnTrafficCar(modelId,{x,y:link.from.position[2],z},Math.atan2(-link.dx,-link.dz),canPublish).catch(()=>undefined);
     if(!car){if(!this.attackStillAllowed(turf.gang,modelId))return;continue;}
     // Ordinary cars roll from zero passengers. An empty draw
     // cancels the attempt without spending the attack cooldown.
     if(!canPublish(car)||!trafficPassengerCount(car.maximumPassengers,this.random)){
      this.fleet.removeTrafficCar(car);return;
     }
     const members=this.ambientCrew(turf.gang);
     car.gang=turf.gang;
     const driver=members[Math.floor(this.random()*members.length)];
     let shooter=members[Math.floor(this.random()*members.length)];
     if(shooter===driver)shooter=members[(members.indexOf(driver)+1)%members.length];
     car.autopilot={throttle:0,brake:0,steering:0,handbrake:false};car.activeRadius=250;
     this.addUnit({car,gang:turf.gang,driver,shooter:{model:shooter,weapon,ammo:25001,gunState:{time:0,burstLeft:0,rounds:weapon.info.clip,reload:0,active:false},side:'right',seconds:0,shots:0},mission:'approach',seconds:0,leaveAt:Infinity,driverHealth:100,shooterHealth:100});
     this.lastAttack=now;
     break;
    }
   }).catch(e=>{this.error=String(e);}).finally(()=>{this.busy=false;});
  }
  /** The tail of CGangWars::CreateAttackWave (iOS 0x1001b1580): the car (Gang1's, placed by the caller where
   * GenerateOneEmergencyServicesCar puts one) crewed by SetUpDriverAndPassengersForVehicle with a driver and one
   * passenger of the gang, on MISSION_DO_DRIVEBY_FARAWAY at the player with cruise speed 10 and DRIVINGSTYLE_AVOID_CARS.
   * The passenger takes a Micro SMG (1500 rounds) and CTaskSimpleGangDriveBy at the player: abort range 100, frequency
   * 50, from the right-hand seat. False when the gun or the gang's models are not to hand. */
  adoptAttackCar(car:WorldCar,gang:number){
   if(!this.gunCache)return false;
   const resident=this.gangResident?.(gang),members=resident&&resident.length>=1?resident:this.gangs[gang]??[];
   if(!members.length)return false;
   const driver=members[Math.floor(this.random()*members.length)],shooter=members[Math.floor(this.random()*members.length)];
   // Wave cars come from CreateCarForScript in STATUS_ABANDONED. Installing
   // the driver selects STATUS_PHYSICS before mission 61 supplies its pedals.
   car.restoreDriverStatus();
   car.driverless=false;car.driverOut=false;car.driverDead=false;
   car.gang=gang;car.autopilot={throttle:0,brake:0,steering:0,handbrake:false};car.activeRadius=250;
   this.addUnit({car,gang,driver,shooter:{model:shooter,ammo:1500,weapon:this.gunCache,gunState:{time:0,burstLeft:0,rounds:this.gunCache.info.clip,reload:0,active:false},side:'right',seconds:0,shots:0},
    mission:'attack',seconds:0,leaveAt:Infinity,driverHealth:100,shooterHealth:100,wave:{reachedAbortRange:false,fireRate:50,firing:false,stopped:false}});
   this.carMissions?.carMission(car,{mission:61,cruise:10,style:2,targetPlayer:true});
   return true;
  }
  /** The attack wave cars' drivers alive in their seats, for their radar blips (the gang's colour, scale 3). */
  waveDrivers(){return this.units.filter(u=>u.wave&&!u.wave.released&&!u.driverDead&&!u.driverDying&&!u.car.driverOut&&!u.car.wrecked).map(u=>({gang:u.gang,position:u.car.car.body.translation()}));}
  /** CGangWars::ReleaseCarsInAttackWave (PC 0x445E20) clears membership and sets RANDOM_VEHICLE;
   * it leaves the car's current mission and crew tasks in place. */
  releaseCarsInAttackWave(){for(const u of this.units)if(u.wave&&!u.wave.released){u.wave.released=true;u.car.missionCar=false;}}
  /** Muzzle-ray firing sequence from the passenger window (officer routine,
   * here with street-cop dispersion: gang marksmanship has no native table). */
  private stepShooter(u:AttackCar,dt:number,target:{x:number;y:number;z:number},playerCar?:PlayerRide){
   const car=u.car,s=u.shooter,weapon=s.weapon??this.gunCache!,info=weapon.info;
   if(!s.aim&&!u.wave?.finished)openDriveByWindow(car,0);
   const p=car.car.body.translation(),q=car.car.body.rotation();
   // A wave's passenger has a separate task from the driver's pursuit.
   // CreateAttackWave (0x1001b16bc–1710) issues 1500 rounds and a
   // 100-unit abort radius. The car itself can start 160 units out.
   if(u.wave){
    if(u.wave.finished)return;
    const origin=car.seatPosition?car.worldPoint(car.seatPosition(0)):p;
    const f=Math.fround,dist=f(Math.hypot(f(target.x-origin.x),f(target.y+1-origin.y),f(target.z-origin.z)));
    if(s.returnDuration||s.ammo===0||driveByOutOfRange(u.wave,dist,100)){
     u.wave.firing=s.gunState.active=false;
     s.gunState.burstLeft=0;
     // Once END_NOW starts, returning to range does not issue a new order.
     if(s.aim&&s.seconds>0)s.returnDuration??=this.clip(s.aim.clip)?.duration;
     if(!s.returnDuration){u.wave.finished=true;return;}
     const tail=passengerReturn(s.seconds,s.poseBlend??1,dt,s.returnDuration);
     s.seconds=tail.seconds;s.poseBlend=tail.blend;
     u.wave.finished=!tail.blend;
     return;
    }
   }
   const heading=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
   // The front passenger keeps the right-hand clip bank, even for a
   // cross-roof shot. Only the aim sector and the sight probe change sides.
   const dx=target.x-p.x,dz=target.z-p.z,right={x:Math.cos(heading),z:-Math.sin(heading)};
   const side=dx*right.x+dz*right.z>=0?1:-1;
   s.side=side>0?'right':'left';
   const direction=passengerAimClip('drivebys',true,q,{x:dx,y:0,z:dz});
   const window=new Vector3(p.x+right.x*side,p.y+.75,p.z+right.z*side);
   // The target is CJ even when someone else drives. His physical
   // collider is disabled in a seat. Use the same spine as TASK_DRIVE_BY.
   const spine=this.playerSpine?.();
   const aim=spine??{x:target.x,y:target.y+1,z:target.z};
   const toAim=new Vector3(aim.x-window.x,aim.y-window.y,aim.z-window.z),dist=toAim.length();
   const targetBody=playerCar?playerCar.car.body:undefined;
   let engaged=!this.ignorePlayer?.()&&dist<(u.wave?Math.min(info.weaponRange,100):info.weaponRange)&&this.sim.player.health>0;
   if(engaged){
    const dir=toAim.clone().normalize();
    const probe=this.sim.world.castRay(new RAPIER.Ray(window,dir),dist+.5,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,car.car.body);
    engaged=probe?probe.collider.handle===this.sim.playerCollider.handle||!!targetBody&&probe.collider.parent()?.handle===targetBody.handle
     :!!spine&&!!targetBody; // Open seats can have no vehicle shape behind the rider.
   }
   // The wave orders frequency 50. For the browser's ambient crew
   // use the hostile acquaintance drive-by frequency (PC 0x4c229b).
   // Frequency controls the delay between bursts, not a per-frame roll.
   const gun=s.gunState,rate=u.wave?.fireRate??THREAT_DRIVE_BY_FREQUENCY;
   const ammo=s.ammo??Infinity,reloading=advanceDriveByGun(gun,info.clip,ammo,dt);
   const infinite=CHEATS.isActive('infiniteAmmo');
   if(engaged&&direction){
    if(s.aim&&s.aim.face!==direction.face){s.seconds=changeDriveByWindow(gun);s.poseBlend=0;}
    s.aim=direction;
   }
   const fire=!reloading&&stepDriveByBurst(gun,info.clip,rate,weapon.reloadSeconds,dt,engaged,this.random,ammo,infinite,s.seconds);
   if(fire&&!infinite&&s.ammo!==undefined&&s.ammo<25000)s.ammo--;
   gun.active=fire||gun.burstLeft>0;
   if(s.aim){
    s.seconds=stepPassengerPose(s.seconds,dt,fire);
    s.poseBlend=stepDriveByBlend(s.poseBlend,dt);
    if(passengerAiming(s.poseBlend,s.seconds)){
     const seat=car.seatPosition?car.worldPoint(car.seatPosition(0)):p;
     s.torso=stepPassengerTorso(s.torso,s.aim,seat,seat.y,aim,q,0);
    }
   }
   if(u.wave)u.wave.firing=gun.active;
   if(fire){
    // FireGun uses the hand for the muzzle flash and a separate start
    // point for the trace. Fall back to the window while the rig streams.
    const pose=s.aim&&this.carFirePose?.(car,s.aim.clip),face=s.aim?.face;
    const muzzle=pose?new Vector3(...info.fireOffset).applyMatrix4(pose.matrix):window;
    const source=pose?driveByRayOrigin(muzzle,aim,p,q,pose,face==='left'||face==='right',face==='left'||face==='back'):muzzle;
    const velocity=targetBody?.linvel?.();
    const bike=playerCar&&'isBike' in playerCar&&playerCar.isBike;
    const endPoint=npcShotEnd(source,aim,info,60,{rangeMultiplier:playerCar&&!bike?3:1,targetIsPlayer:true,
     targetSpeed:(velocity?Math.hypot(velocity.x,velocity.y,velocity.z):this.sim.player.speed)/50},this.random);
    const direction=new Vector3(endPoint.x,endPoint.y,endPoint.z).sub(source),lineLength=direction.length();direction.divideScalar(lineLength||1);
    const shooter={pedType:`GANG${u.gang+1}`,damageSource:s,mountedPosition:()=>{
     if(u.shooterDead||u.shooterHealth<=0)return;
     if(u.shooterGone)return this.exitedShooterPosition?.(s);
     if(car.disposed||car.wrecked||u.shooter!==s||!this.units.includes(u))return;
     const seat=car.seat('right');if(seat)return car.worldPoint(seat);
    }};
    const {shot,tyre,seated,end,shotDamage,contacts}=traceNpcBullet(source,direction,lineLength,heading,info,{
     sim:this.sim,body:car.car.body,vehicle:car,cars:this.fleet.cars,bikes:this.fleet.bikes,shooter,
     bulletLine:this.bulletLine,seatedShot:this.seatedShot,random:this.random,
    });
    s.shots++;s.lastShot=this.seconds;
    this.onShot?.(muzzle,end,info.type,!!shot||!!tyre||!!seated,{
     parent:car.car.body,origin:car.worldPoint(car.seatPosition(0)),right:new Vector3(1,0,0).applyQuaternion(new Quaternion().copy(q)),start:source,aim,
    });
    const finish=shot&&!tyre&&!seated?this.prepareBulletImpact?.(shot,end,info.type,direction,shooter,contacts):undefined;let accepted=false;
    if(seated)seated.hit(shotDamage,info.type);
    else if(tyre)tyre.car.burstTyre(tyre.wheel,true,'ped');
    else if(shot?.collider.handle===this.sim.playerCollider.handle)accepted=this.canDamagePlayer?.(shooter,info.type)!==false&&this.sim.damagePlayer(shotDamage,false,{weapon:info.type,from:{x:muzzle.x,z:muzzle.z},piece:shot.pedPiece,friendly:this.friendlyWithPlayer?.(shooter)},{ped:s});
    else if(shot){
     // A round aimed at CJ can hit another road vehicle first.
     const body=shot.collider.parent()?.handle;
     const vehicle=playerCar&&body===playerCar.car.body.handle?playerCar
      :[...this.fleet.cars,...this.fleet.bikes??[]].find(v=>v!==car&&v.car.body.handle===body);
     if(vehicle)applyNpcVehicleHits(vehicle,shot,end,info,contacts,shooter);
     else accepted=this.hitPed?.(shot.collider.handle,shotDamage,info.type,{x:direction.x,z:direction.z},end,shot.pedPiece,shooter)??false;
    }
    finish?.(accepted);
   }
  }
  private finishDriverDeath(u:AttackCar){
   if(!u.driverDying||u.seconds<u.driverDying.at+DIE_IN_CAR_OFFSET_MS/1000)return;
   const car=u.car;
   u.driverDying=undefined;u.driverDead=true;car.driverDead=true;
   if(car.driverOut||car.occupied||!car.canStepOut())return;
   this.onCrewDiesOut?.(car,u.driver,{armour:u.driverArmour??0,accounted:!!u.deathAccounted?.[0]});
   u.scriptDriver=u.scanDriver=undefined;car.driverOut=true;
  }
  beforeStep(dt:number,playerCar?:PlayerRide){
   this.seconds+=dt;
   const player=this.sim.player.position,target=playerCar?playerCar.car.body.translation():player,targetVelocity=playerCar?playerCar.car.body.linvel():{x:0,y:0,z:0};
   for(let i=this.units.length-1;i>=0;i--){
    const u=this.units[i],car=u.car;u.seconds+=dt;
    car.activeRadius=250;
    if(car.disposed||!this.fleet.cars.has(car)){this.drop(i);if(u.wave)this.carMissions?.forget(car);continue;}
    if(car.wrecked){
     this.finishDriverDeath(u);
     this.stepWreckDeath(u);
     const p=car.body.translation();
     if(!car.occupied&&!car.missionCar&&!car.pendingExplosion&&!u.wreckDeath&&!u.driverDying&&!car.driverLeaving&&Math.hypot(target.x-p.x,target.z-p.z)>car.activeRadius&&this.canSpawn(p,6)){
      this.drop(i);this.fleet.removeVehicle(car);
     }
     continue;
    }
    if(u.wave&&car.occupied){this.drop(i);this.carMissions?.forget(car);continue;}
    if(car.occupied||!u.wave&&u.seconds>DRIVEBY_LIFETIME+10){this.drop(i);if(!car.occupied)this.fleet.removeTrafficCar(car);continue;}
    const p=car.car.body.translation(),q=car.car.body.rotation(),v=car.car.body.linvel(),speed=Math.hypot(v.x,v.z),distance=Math.hypot(target.x-p.x,target.z-p.z);
    // Browser population budget: retire an unseen wave car beyond its existing active radius. Wave membership
    // and task lifetime do not impose the ordinary ambient drive-by's 45-second timeout.
    if(u.wave&&!car.missionCar&&distance>car.activeRadius&&this.canSpawn(p,6)){this.drop(i);this.carMissions?.forget(car);this.fleet.removeVehicle(car);continue;}
    if(car.driverOut){
     u.scriptDriver=u.scanDriver=undefined;
     // The drag-out animation now owns this driver and will place his corpse.
     if(u.driverDying){u.driverDying=undefined;u.driverDead=true;}
    }
    // A wave car's driver shot: the CCarAI mission is dropped and the car is the dying driver's, as below.
    if(u.wave&&(u.driverDying||u.driverDead)&&!u.wave.stopped){u.wave.stopped=true;this.carMissions?.forget(car);}
    // CTaskComplexDieInCar: the shot driver coasts 2000 ms, then leaves dead if the car is still, else dies in his seat;
    // a car with a dead driver brakes to a halt and stays.
    if(u.driverDying){
     this.finishDriverDeath(u);
     car.autopilot={steering:0,throttle:0,brake:0,handbrake:false};continue;
    }
    if(u.driverDead){car.autopilot={steering:0,throttle:0,brake:1,handbrake:speed<.3};continue;}
    if(u.fireDriverOut){
     if(!u.shooterDead&&!u.shooterGone)this.stepShooter(u,dt,target,playerCar);
     continue;
    }
    // The wave's car drives on its CCarAI mission; only its shooter is stepped here.
    if(u.wave){
     if(!u.shooterDead&&!u.shooterGone)this.stepShooter(u,dt,{x:target.x,y:target.y,z:target.z},playerCar);
     continue;
    }
    if(u.mission==='approach'&&distance<=DRIVEBY_ATTACK_RANGE)u.mission='attack';
    else if(u.mission==='attack'&&(distance>55||u.seconds>DRIVEBY_LIFETIME)){u.mission='leave';u.leaveAt=u.seconds;}
    if(u.mission==='leave'){
     if(this.canSpawn(p,6)||u.seconds-u.leaveAt>8){this.drop(i);this.fleet.removeTrafficCar(car);continue;}
     car.autopilot={steering:0,throttle:.8,brake:0,handbrake:false};
     continue;
    }
    let aim={x:target.x-p.x,z:target.z-p.z};
    if(u.mission==='attack')aim={x:target.x+targetVelocity.x*.4-p.x,z:target.z+targetVelocity.z*.4-p.z};
    // SteerAICarWithPhysicsHeadingForTarget at the mission's speed (12 m/s approaching, 8 m/s alongside), in CarAI units.
    const want=u.mission==='attack'?8:12,f=new Vector3(0,0,-1).applyQuaternion(new Quaternion(q.x,q.y,q.z,q.w));
    const pedals=steerHeadingForTarget({position:{x:p.x,y:-p.z},forward:{x:f.x,y:-f.z},moveSpeed:{x:v.x/50,y:-v.z/50,z:v.y/50}},{x:p.x+aim.x,y:-(p.z+aim.z)},want*GAME_SPEED_TO_CARAI_SPEED/50);
    car.autopilot={steering:0,throttle:0,brake:0,handbrake:false,native:{steerAngle:pedals.swerve,gas:pedals.accel,brake:pedals.brake,handbrake:pedals.handbrake}};
    if(!u.shooterDead&&!u.shooterGone)this.stepShooter(u,dt,{x:target.x,y:target.y,z:target.z},playerCar);
   }
  }
  snapshot(){return {ready:!!this.paths&&!!this.gangs.length&&!!this.gunCache,pending:this.busy,error:this.error??null,lastAttack:this.lastAttack,units:this.units.map(u=>({handle:u.car.car.body.handle,gang:u.gang,mission:u.mission,wave:!!u.wave,driverHealth:u.driverHealth,shooterHealth:u.shooterHealth,driverDying:!!u.driverDying,driverDead:!!u.driverDead,shooterDead:!!u.shooterDead,shooter:u.shooter.model,weapon:u.shooter.weapon?.info.type??DRIVEBY_WEAPON,rounds:u.shooter.gunState.rounds,shots:u.shooter.shots,side:u.shooter.side,position:{...u.car.car.body.translation()},speed:Math.hypot(u.car.car.body.linvel().x,u.car.car.body.linvel().z)}))};}
  dispose(){
   this.disposed=true;if(this.paths)pathAreaMaps.delete(this.paths.areas);
   for(const u of this.units){
    u.scriptDriver=u.scanDriver=u.shooterSeat=undefined;u.car.onBlowUp=undefined;
    if(u.car.occupied)continue;
    if(u.wave){this.carMissions?.forget(u.car);this.fleet.removeVehicle(u.car);}else this.fleet.removeTrafficCar(u.car);
   }
   this.units.length=0;
  }
}
