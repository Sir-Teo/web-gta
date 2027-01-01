import {collisionEngineDamage,fightHitHealth,fightHitIntensity} from './nativeCarDamage';
import {physicalCanBeDamaged,type PhysicalProofs} from '../combat/nativePhysicalProofs';
export type VehicleDamager={player?:true;ped?:unknown;car?:unknown};
export interface VehicleDamageState {health:number;occupied:boolean;canBeDamaged?:boolean;onlyDamagedByPlayer?:boolean;proofs?:PhysicalProofs;lastWeaponDamage?:number;lastDamagedBy?:VehicleDamager}
/** CVehicle::CanVehicleBeDamaged (iOS 0x1004780a8). An undefined attribution is an unknown host source;
 * false identifies a source other than the player or their vehicle. The optional attached-player gate is used
 * when the caller knows the player fired while attached to this vehicle. */
export function vehicleRefusesWeaponDamage(vehicle:VehicleDamageState,weapon:number,byPlayer?:boolean,attachedPlayer=false){
 return vehicle.canBeDamaged===false||!!vehicle.onlyDamagedByPlayer&&!vehicle.occupied&&byPlayer===false||
  attachedPlayer||!physicalCanBeDamaged(vehicle.proofs,weapon)||vehicle.occupied&&Math.fround(vehicle.health)<250&&firesExplodesOrShoots(weapon);
}
/** InflictDamage stores a weapon while health remains. A null native attacker preserves the old reference
 * (iOS 0x100478548–0x100478564). Explicit `by: null` retains that native distinction while byPlayer false still
 * runs the non-player damage gates; an unknown non-player source without an entity clears the old reference. */
export function recordVehicleDamage(vehicle:VehicleDamageState,weapon:number,byPlayer?:boolean,by?:VehicleDamager|null){
 if(vehicle.health<=0)return;
 vehicle.lastWeaponDamage=weapon;
 if(by===null)return;
 if(by!==undefined)vehicle.lastDamagedBy=by;
 else if(byPlayer!==undefined)vehicle.lastDamagedBy=byPlayer?{player:true}:undefined;
}
export type MeleeVehicleSource={player:true;attached?:boolean}|{ped:unknown};
/** Direct FightHitCar input to CAutomobile::VehicleDamage. Quads and helicopters
 * share this health path even though they use different physics hosts. */
export function applyMeleeVehicleDamage(
 vehicle:VehicleDamageState & {wrecked:boolean;modelId:number;playersVehicle:boolean;takeLessDamage:boolean;engineStatus:number;burnTimer:number},
 handling:{mass:number;collisionDamageMultiplier:number},attack:number,weapon:number,source:MeleeVehicleSource,
 components?:(intensity:number)=>void,
){
 const f=Math.fround,byPlayer='player' in source;
 let intensity=fightHitIntensity(attack,handling.mass,weapon);
 if(vehicle.occupied)intensity=f(intensity*f(playerVehicleDamage(1)));
 if(vehicle.wrecked||intensity<=25||vehicleRefusesWeaponDamage(vehicle,weapon,byPlayer,byPlayer&&source.attached))return;
 components?.(intensity);
 const after=fightHitHealth(vehicle.health,intensity,handling.collisionDamageMultiplier,vehicle.modelId,vehicle.playersVehicle,vehicle.takeLessDamage);
 if(after<f(vehicle.health))recordVehicleDamage(vehicle,weapon,byPlayer,byPlayer?undefined:source);
 vehicle.health=after;
 collisionEngineDamage(vehicle);
}
/** The current vehicle, completion reward and property damage stat come from the live game. */
export const carDamageHost={
 playerVehicleBody:():number|undefined=>undefined,fullCompletion:():boolean=>false,
 addPropertyDamage:(_dollars:number)=>{},onPlayerDamagedLaw:()=>{},
};
/** PC Vehicle.cpp:1944 checks the inflictor after BlowUpCar. A mounted gun can
 * credit CJ for the kill while the firing vehicle remains the inflictor. */
export function reportLawVehicleHit(vehicle:{lawEnforcer:boolean;wrecked:boolean},byPlayer?:boolean,by?:VehicleDamager|null){
 if(vehicle.lawEnforcer&&!vehicle.wrecked&&byPlayer&&(by===undefined||by?.player))carDamageHost.onPlayerDamagedLaw();
}
/** The common bike and boat tail of InflictDamage, after proofs and tyre hits. */
export function finishBikeOrBoatHit(
 vehicle:VehicleDamageState & {lawEnforcer:boolean;wrecked:boolean;bombTimerMs:number;bombDetonatedByPlayer:boolean;blowUp:(byPlayer:boolean)=>void},
 amount:number,explosive:boolean,byPlayer?:boolean,by?:VehicleDamager|null,
){
 if(vehicle.occupied)amount=playerVehicleDamage(amount);
 notePlayerVehicleHarm(amount,byPlayer);
 const destroyed=vehicle.health>0&&vehicle.health<=amount;
 if(vehicle.health>0)vehicle.health=destroyed?0:vehicle.health-amount;
 if(destroyed){
  if(explosive){vehicle.bombTimerMs=blastBombTimerMs();vehicle.bombDetonatedByPlayer=byPlayer===true;}
  else vehicle.blowUp(byPlayer===true);
 }
 reportLawVehicleHit(vehicle,byPlayer,by);
 return destroyed;
}
/**
 * CAutomobile::VehicleDamage (PC 0x6A792B, Android 0x6A483C and 0x6A4964–0x6A49A4).
 * Collision proof applies to the driver too. For everyone else's vehicle,
 * SET_CAR_ONLY_DAMAGED_BY_PLAYER still allows a hit by the player's ride.
 * Fixed scenery cannot be the player. Script health writes and fire use separate paths.
 */
export function refusesCollisionDamage(vehicle:VehicleDamageState,otherBody?:number,rammedByPlayer=false){
 if(vehicle.canBeDamaged===false||vehicle.proofs?.collision)return true;
 return !!vehicle.onlyDamagedByPlayer&&!vehicle.occupied&&!rammedByPlayer&&
  (otherBody===undefined||otherBody!==carDamageHost.playerVehicleBody());
}
/** PC Vehicle.cpp:1771, Automobile.cpp:1858, Bike.cpp:538 and Boat.cpp:499.
 * STATUS_PLAYER receives the half-damage reward at 100% progress. Each
 * caller applies it at that vehicle's own point in the damage calculation. */
export function playerVehicleDamage(amount:number){
 return carDamageHost.fullCompletion()?amount*.5:amount;
}
/** CVehicle::InflictDamage: more than 10 of the player's harm, after that share, adds rand() % 20 + 5 dollars to
 * STAT_COST_OF_PROPERTY_DAMAGED (and 2 to the unused m_nHavocCaused). */
export function notePlayerVehicleHarm(amount:number,byPlayer:boolean|undefined){
 if(amount>10&&byPlayer===true)carDamageHost.addPropertyDamage(5+Math.floor(Math.random()*20));
}
/** CVehicle::InflictDamage's m_wBombTimer for a vehicle a blast (WEAPON_EXPLOSION) destroys: (rand() & 0x7FF) + 1000 ms,
 * which ProcessDelayedExplosion counts down to BlowUpCar. */
export function blastBombTimerMs(){return (Math.floor(Math.random()*0x8000)&0x7ff)+1000;}
/** CPhysical::CanPhysicalBeDamaged's flag (iOS jump table 0x100252b84): the weapons that count as fire, explosion or
 * bullet, which the player's own vehicle under 250 refuses (CVehicle::CanVehicleBeDamaged). The explosives, the
 * molotov, the guns from the pistol to the sniper rifle, the minigun and the drive-by Uzi; not the flamethrower. */
export function firesExplodesOrShoots(weapon:number){
 return weapon===16||weapon>=18&&weapon<=36||weapon>=38&&weapon<=40||weapon===51||weapon===52;
}

/** CVehicle::InflictDamage's chance, out of 128, that an AI ped's round on a car's body bursts a tyre (iOS jump table
 * 0x10047887c): 5 for the pistols, the shotgun, the Uzis, the MP5, the TEC-9 and a drive-by, 10 for the AK-47 and M4,
 * 64 for the Desert Eagle, none for anything else; at most 1 from a shooter on a motorbike. The player's never do. */
export function aiTyreBurstChance(weapon:number,shooterOnBike=false){
 const chance=weapon===22||weapon===23||weapon===25||weapon===28||weapon===29||weapon===32||weapon===52?5:weapon===30||weapon===31?10:weapon===24?64:0;
 return shooterOnBike?Math.min(chance,1):chance;
}
/** PC Vehicles/Vehicle.cpp:1785–1834. Only an accepted body hit by
 * a ped gets a second chance at a tyre. The bike shooter branch takes
 * precedence over the protection for the patrol bike's officer. */
export function npcBodyShotBurstsTyre(hit:{weapon?:number;byPlayer?:boolean;by?:VehicleDamager|null;shooterOnBike?:boolean},copBike=false){
 if(hit.weapon===undefined||hit.byPlayer!==false||hit.by?.ped==null||copBike&&!hit.shooterOnBike)return false;
 const chance=aiTyreBurstChance(hit.weapon,hit.shooterOnBike);
 return chance>0&&Math.floor(Math.random()*128)<chance;
}
