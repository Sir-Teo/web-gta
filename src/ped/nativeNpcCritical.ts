import {PED_PIECE} from '../combat/nativeDamageAnim';
import {iosRandomIntInRange,RANDOM_SAMPLE_MAX} from '../engine/nativeRandomRange';
import {pedTypeName,type Acquainted} from './nativeAcquaintance';

const sample=()=>Math.floor(Math.random()*(RANDOM_SAMPLE_MAX+1));

/** ComputeWillForceDeath's nonplayer-source firearm branch, pinned iOS 0x10028a4b0.
 * PC 0x4AD610 remains a retail delegate. Actual player types never force a head death here;
 * rifles skip the draw and other guns take rand() & 7 even for body pieces.
 * Vehicle seats and player-creator aim branches are separate. */
export function npcFootBulletCritical(victim:Acquainted&{noCriticalHits?:boolean},weapon:number,piece:number,
 randomSample:()=>number=sample){
 return footBulletCritical(victim,weapon,piece,false,randomSample);
}

/** Android 0x4e6154–62cc. Rifles skip the one-in-eight draw. The player
 * aim override comes after the draw, including on ordinary body contacts. */
export function footBulletCritical(victim:Acquainted&{noCriticalHits?:boolean},weapon:number,piece:number,aimed:boolean,
 randomSample:()=>number=sample){
 if(victim.noCriticalHits||!(weapon>=22&&weapon<=34||weapon===38||weapon===52))return false;
 const type=pedTypeName(victim);if(type==='PLAYER1'||type==='PLAYER2')return false;
 const critical=weapon===33||weapon===34||(randomSample()&7)===0;
 return piece===PED_PIECE.head&&(critical||aimed);
}

/** CEventDamage::ProcessDamage, 0x4e7080–c0. Only a subset of forced
 * firearm deaths sets the part state that IS_CHAR_HEAD_MISSING tests. */
export function firearmHeadLoss(weapon:number|undefined,piece:number|undefined,forced:boolean){
 return forced&&piece===PED_PIECE.head&&weapon!==undefined&&(
  weapon>=24&&weapon<=27||weapon===30||weapon===31||weapon===33||weapon===34||weapon===38);
}

/** Android 0x4e62d4–6344. Only the player's SWORD combo can force
 * a katana kill. Move two has an extra coin flip before the ordinary draw. */
export function katanaCritical(fight:{combo:string;move:number}|undefined,randomSample=sample){
 return fight?.combo==='SWORD'&&(fight.move===2&&!!(randomSample()&1)||(randomSample()&7)===0);
}

/** Android 0x4e6218–6250, 0x4e70c4–712c. The on-foot explosion path
 * chooses one of five parts after armour. All five affect medic eligibility. */
export function explosionMissingPart(victim:Acquainted&{noCriticalHits?:boolean},weapon:number|undefined,
 health:number,damage:number,random=Math.random){
 if(victim.noCriticalHits||!(weapon===16||weapon===35||weapon===36||weapon===51))return;
 if(!(Math.fround(Math.fround(damage)+1)>Math.fround(health)))return;
 const type=pedTypeName(victim);
 if(type==='PLAYER1'||type==='PLAYER2')return;
 return [3,8,2,4,7][iosRandomIntInRange(random,0,5)];
}
