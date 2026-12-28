import {casinoVoiceBank} from './casinoMood';
import data from './casinoVoices.json';
import type {AudioRandom} from './nativeAudioUtility';
import type {PhraseMemory} from './phraseMemory';

export const CASINO_FIRST_BANK=690;
type Reaction=100|101;
const ranges:Readonly<Record<number,Record<Reaction,readonly number[]>>>=data.ranges;

/** Each bank holds row 38 (context 101), immediately followed by row
 * 39 (100). Only these two responses are present in the local pack. */
export function casinoSoundIndex(bank:number,sound:number){
 const row=ranges[bank];
 if(row&&sound>=row[101][0]&&sound<=row[100][1])return sound-row[101][0];
}
export function casinoReaction(id:number,mood:number,random:AudioRandom,memory:PhraseMemory){
 if(id!==100&&id!==101)return;
 const bank=casinoVoiceBank(mood,random),span=ranges[bank][id];
 const sound=memory.choose(bank,span,random);
 return {bank,sound,phrase:sound-span[0],repeatMs:data.repeats[id]};
}

/** GetCurrentCJMood (0x383ec0) counts followers, excluding CJ. A
 * lone companion must be Families or have gang voice 26, 32 or 37. */
export function cjGangGroup(followers:readonly {families:boolean;model?:string}[]){
 if(followers.length!==1)return followers.length>1;
 const {families,model}=followers[0];
 return families||/^(ryder|smoke|sweet)$/i.test(model??'');
}
