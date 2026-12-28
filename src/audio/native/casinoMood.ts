import {CLOTHES_TEXTURE} from '../../engine/ScmClothes';
import {nativeUppercaseKey} from '../../engine/nativeKeyGen';
import type {AudioRandom} from './nativeAudioUtility';

// Android GetNextMoodToUse (0x384cd4). Mood 5 (CR) is the last attempt.
const NEXT_MOOD=[1,5,5,5,5,5,0,1,4,5] as const;

/** GetSoundAndBankIDs (0x382490, 0x3825c0) tries a fresh voice pair
 * variant at each step, including the unsuccessful ones. */
export function playerVoiceBank(mood:number,random:AudioRandom,available:(bank:number)=>boolean){
 if(NEXT_MOOD[mood]===undefined)mood=5;
 for(;;){
  const bank=690+2*mood+(random()<.5?0:1);
  if(available(bank))return bank;
  if(mood===5)return;
  mood=NEXT_MOOD[mood];
 }
}

/** Casino rows 100 and 101 both cover voices 4–11, including both CR variants. */
export function casinoVoiceBank(mood:number,random:AudioRandom){
 return playerVoiceBank(mood,random,bank=>bank>=694&&bank<=701)!;
}

const gangTextures=[
 [CLOTHES_TEXTURE.torso,['hoodyagreen','shirtbgang']],
 [CLOTHES_TEXTURE.legs,['tracktrgang','denimsgang']],
 [CLOTHES_TEXTURE.hats,['bandgang','hockey','capgang','capgangback','capgangside','capgangover','capgangup']],
 [CLOTHES_TEXTURE.glasses,['bandred3','bandblue3','bandgang3','bandblack3']],
] as const;
const gangKeys=gangTextures.map(([slot,names])=>({slot,keys:names.map(nativeUppercaseKey)}));

/** IsCJDressedInForGangSpeech (0x384144) only checks clothing when
 * FindCityClosestToPoint (0x3edb14) returns Los Santos. Native world
 * coordinates are horizontal x/y. Los Santos wins equal distances. */
export function cjGangOutfit(textureKeys:Uint32Array,position:{x:number;y:number}){
 const f=Math.fround,x=f(position.x),y=f(position.y);
 const distance=(cx:number,cy:number)=>{
  const dx=f(x-cx),dy=f(y-cy);
  // ARM64 squares y before the fused multiply-add with x.
  return f(Math.sqrt(f(dx*dx+f(dy*dy))));
 };
 const ls=distance(1670,-1137);
 if(distance(2161,2140)<ls||distance(-1810,884)<ls)return false;
 return gangKeys.some(({slot,keys})=>keys.includes(textureKeys[slot]));
}
