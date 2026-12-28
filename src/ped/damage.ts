import {WEAPON} from '../combat/nativeDamageAnim';

/** ComputeWillKillPed's ordinary branch (PC 0x4B3210): below one HP is a death, while exactly one survives. */
export function healthAfter(health:number,damage:number){const remaining=health-damage;return remaining<1?0:remaining;}
/** The same branch with native float field/arithmetic rounding, for damage entries that supply a float32 factor. */
export function healthAfterFloat32(health:number,damage:number){const remaining=Math.fround(Math.fround(health)-Math.fround(damage));return remaining<1?0:remaining;}

/** ComputeWillKillPed 0x4e5f34–70. Only the knock-off's initial FALL
 * has the five-point floor. A later impact with the ground can still kill.
 * The response reports the actual difference, including at the floor. */
export function bikeFallResponse(before:number,scaled:number){
 const health=Math.max(5,Math.fround(Math.fround(before)-Math.fround(scaled)));
 return {health,damage:Math.fround(Math.fround(before)-health)};
}

/** AccountForPedArmour, inlined in iOS ComputeDamageResponse (0x100289d30–0x100289dc4):
 * spend the stat-scaled factor before ComputeWillKillPed. Drowning (53) and falls (54) bypass it.
 * Forced deaths still run afterwards, independently of the factor left by armour. */
export function spendPedArmour(damage:number,armour=0,weapon?:number){
 const absorbed=weapon===53||weapon===54?0:Math.min(Math.max(0,damage),Math.max(0,armour));
 return {armour:armour-absorbed,damageHealth:damage-absorbed,damageArmour:absorbed};
}

/** AccountForPedDamageStats's native float input fields and multiply. */
export function pedDamageFactor(damage:number,defend:number){return Math.fround(Math.fround(damage)*Math.fround(defend));}
/** AccountForPedArmour's float fields and subtractions for native calculator entries. */
export function spendPedArmourFloat32(damage:number,armour=0,weapon?:number){
 const response=spendPedArmour(Math.fround(damage),Math.fround(armour),weapon);
 return {armour:Math.fround(response.armour),damageHealth:Math.fround(response.damageHealth),damageArmour:Math.fround(response.damageArmour)};
}

/** DAMAGE_CHAR (0851), iOS 0x1001fea44 / 0x1001fee30: direct float fields, optional armour,
 * no damage stats/proofs or one-HP calculator boundary. Negative amounts also follow the native subtraction. */
export function scriptPedDamage(health:number,armour:number,amount:number,damageArmour:boolean){
 let factor=Math.fround(amount),remainingArmour=Math.fround(armour);
 if(damageArmour){
  if(factor>remainingArmour){factor=Math.fround(factor-remainingArmour);remainingArmour=0;}
  else{remainingArmour=Math.fround(remainingArmour-factor);factor=0;}
 }
 const remainingHealth=Math.fround(Math.fround(health)-factor);
 return {health:remainingHealth>0?remainingHealth:0,armour:remainingArmour};
}

/** CStats::GetFatAndMuscleModifier(4), Android 0x4bfbdc. Add the
 * two contributions in order before capping the result at 2. */
export function playerMeleeModifier(fat:number,muscle:number){
 const f=Math.fround;
 const size=f(f(f(f(fat)-200)*.5)/800),power=f(f(f(muscle)-50)/950);
 return Math.min(2,f(f(size+1)+power));
}

/** FightHitPed and FightHitObj start from the same melee.dat byte.
 * CJ's branch precedes the weapon check, including for a pistol whip. */
export function playerMeleePower(base:number,modifier:number,adrenaline:boolean){
 return adrenaline?50:Math.fround(base*modifier);
}

/** Android 0x612c1c–ac truncates before the victim's defence or armour. */
export function playerMeleeDamage(base:number,modifier:number,adrenaline:boolean){
 return Math.trunc(playerMeleePower(base,modifier,adrenaline));
}

/** FightHitObj (0x61354c–6c4) keeps the fractional attack through the last multiply. */
export function playerMeleeObjectDamage(base:number,modifier:number,adrenaline:boolean){
 return Math.fround(playerMeleePower(base,modifier,adrenaline)*10);
}

export function npcMeleePower(base:number,weapon:number,attack:number){
 const strength=weapon===WEAPON.unarmed?attack:weapon===WEAPON.brassKnuckle?1.5:1;
 return Math.fround(base*Math.fround(strength));
}

export function npcMeleeDamage(base:number,weapon:number,attack:number){
 return Math.trunc(npcMeleePower(base,weapon,attack));
}
