import {PhraseMemory} from './phraseMemory';
import data from './shopVoices.json';
import clerks from './clerkVoices.json';

/** INT_SHOP calls CPed::Say with 188 (shelf) and 189 (checkout).
 * The model assignments and inclusive sample ranges come from
 * scripts/content/package-shop-speech.py. Only PED_TYPE_GEN has lines. */
export type ShopComment='shelf'|'checkout';
export const SHOP_FIRST_BANK=429;
const ranges:Readonly<Record<number,Partial<Record<ShopComment,readonly number[]>>>>=data.ranges;

export function shopSound(bank:number,context:ShopComment,random=Math.random,memory=new PhraseMemory()){
 const range=ranges[bank]?.[context];
 if(!range)return;
 const sound=memory.choose(bank,range,random);
 return {bank,sound,phrase:sound-range[0],repeatMs:7000};
}

/** Bank slots own native sample numbers. Files contain only the contiguous
 * shopping ranges, which can start past the SCRIPT pack's 200-sound limit. */
export function shopSoundIndex(bank:number,sound:number){
 const row=ranges[bank],start=row?.shelf?.[0]??row?.checkout?.[0],end=row?.checkout?.[1]??row?.shelf?.[1];
 if(start===undefined||end===undefined||sound<start||sound>end)return;
 return sound-start;
}

/** PED_TYPE_GFD clerks have fixed peds.ide voices. Their sample numbers
 * are sparse, and some global contexts point to the same recorded phrase. */
export const CLERK_FIRST_BANK=411;
const clerkModels:Readonly<Record<string,number>>=clerks.models;
const clerkRanges:Readonly<Record<number,Readonly<Record<number,readonly number[]>>>>=clerks.ranges;
const clerkRepeats:Readonly<Record<number,number>>=clerks.repeats;
const clerkIndices=new Map<number,Map<number,number>>();
for(const [bank,actions] of Object.entries(clerkRanges)){
 const sounds=new Set<number>();
 for(const [first,last] of Object.values(actions))for(let i=first;i<=last;i++)sounds.add(i);
 clerkIndices.set(Number(bank),new Map([...sounds].sort((a,b)=>a-b).map((sound,i)=>[sound,i])));
}
export function clerkSoundIndex(bank:number,sound:number){return clerkIndices.get(bank)?.get(sound);}
export function clerkVoice(model:string){return clerkModels[model.toLowerCase()];}
export function clerkSound(bank:number,context:number,random=Math.random,memory=new PhraseMemory()){
 const range=clerkRanges[bank]?.[context];
 if(!range)return;
 const sound=memory.choose(bank,range,random);
 return {bank,sound,phrase:sound-range[0],repeatMs:clerkRepeats[context]};
}
