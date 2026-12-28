import {physicalCanBeDamaged,type PhysicalProofs} from '../combat/nativePhysicalProofs';
import {bikeFallResponse,healthAfterFloat32,pedDamageFactor,spendPedArmourFloat32} from '../ped/damage';
import {bulletProofVestStops} from '../ped/bulletProofs';
import {firearmHeadLoss} from '../ped/nativeNpcCritical';
import type {Pedestrian} from '../simulation/WorldPedestrians';
import type {WorldBike} from '../simulation/WorldBike';

/** The damage-bearing part of a mission ped retained while its physical body is disabled in a vehicle. */
export interface ScriptRiderDamageState extends Pick<Pedestrian,'lastDamagedBy'|'lastWeaponDamage'|'missingBodyPart'> {
 health:number;armour?:number;defendMult?:number;invulnerable:boolean;proofs?:PhysicalProofs;bulletProofVest?:boolean;diedInSeat?:boolean;
}
/** CEventKnockOffBike deals FALL to the torso before trying to set the
 * rider down. The source for the player-only gate is the driver, but
 * the retained damage entity is the bike. Armour points are untouched. */
export function scriptRiderBikeFall(rider:ScriptRiderDamageState,bike:WorldBike,
 fall:{damage:number;playerDriver:boolean}){
 // 0x4e6a88 checks the vest flag separately. Weapon info slot 54
 // aliases the poor-skill MP5 row, so this torso check sees instant hit.
 if(rider.health<=0||rider.invulnerable&&!fall.playerDriver||rider.bulletProofVest||!physicalCanBeDamaged(rider.proofs,54))return;
 const result=bikeFallResponse(rider.health,pedDamageFactor(fall.damage,rider.defendMult??1));
 rider.health=result.health;
 if(result.damage>0){rider.lastWeaponDamage=54;rider.lastDamagedBy={car:bike};}
}
/** Android ComputeWillKillPed (0x4e5f28–30, 0x4e5f88–d4) reports the remaining
 * health on death, including a forced kill. Survivors report the unabsorbed
 * factor even when float rounding hides the change in stored health. */
export function riderShotDamage(before:number,armour:number|undefined,scaled:number,weapon:number,forceDeath=false){
 const response=spendPedArmourFloat32(scaled,armour,weapon);
 const health=forceDeath?0:healthAfterFloat32(before,response.damageHealth);
 const damageHealth=health===0?Math.fround(before):response.damageHealth;
 // ComputeDamageResponse (0x4e5ad4–e0, 0x4e5b58–78) updates the weapon
 // after positive combined damage and the attacker only for a known source.
 const tookDamage=Math.fround(damageHealth+response.damageArmour)>0;
 return {health,armour:response.armour,tookDamage};
}
/** GenerateDamageEvent accepts a corpse before AffectsPed; live occupants retain CPhysical's weapon proofs and
 * only-damaged-by-player gate. The host's existing seat task consumes diedInSeat after a fatal accepted hit. */
export function scriptRiderShot(rider:ScriptRiderDamageState,damage:number,weapon:number,byPlayer:boolean,onKill?:()=>void,
 response?:{forceDeath?:boolean;friendlyFire?:boolean;source?:Pedestrian['lastDamagedBy'];piece?:number}):'hit'|'killed'|undefined{
 if(rider.health<=0)return 'killed';
 if(rider.invulnerable&&!byPlayer||!physicalCanBeDamaged(rider.proofs,weapon)||bulletProofVestStops(rider,weapon,response?.piece))return undefined;
 let scaled=pedDamageFactor(damage,rider.defendMult??1);
 if(response?.friendlyFire&&weapon!==37&&weapon!==51)scaled=Math.min(Math.fround(scaled*Math.fround(.1)),12.5);
 const result=riderShotDamage(rider.health,rider.armour,scaled,weapon,response?.forceDeath);
 rider.armour=result.armour;rider.health=result.health;
 if(result.tookDamage){
  rider.lastWeaponDamage=weapon;
  if(response?.source)rider.lastDamagedBy=response.source;
  else if(byPlayer)rider.lastDamagedBy={player:true};
 }
 if(rider.health>0)return 'hit';
 if(firearmHeadLoss(weapon,response?.piece,!!response?.forceDeath))rider.missingBodyPart=2;
 rider.diedInSeat=true;onKill?.();return 'killed';
}
