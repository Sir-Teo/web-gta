import {PhraseMemory} from './phraseMemory';
/* CAEPedSpeechAudioEntity's pain (gta-reversed Audio/Entities/AEPedSpeechAudioEntity.cpp and PedSpeechAudioEntityLUTs.inc.h):
 * a pain context says a sound of the PAIN_A pack's bank for the voice, picked from gPainSpeechLookup's range. */
/** ePainSpeechVoices, and gPainVoiceToBankLookup: CJ's, the male and the female pain voices' banks, whose 169, 131 and
 * 101 sounds are the table's three columns. */
export const PAIN_VOICE_CARL=0,PAIN_VOICE_MALE=1,PAIN_VOICE_FEMALE=2;
export const PAIN_BANKS=[144,145,146] as const;
/** gPainSpeechLookup (0x8C64B8): per specific pain context (CTX_PAIN_CJ_* 0 to 14, CTX_PAIN_PED_* 15 to 21) the first
 * and last sound for CJ, a male and a female, or none. */
export const PAIN_SPEECH_LOOKUP:readonly (readonly ([number,number]|null)[])[]=[
 [[0,13],null,null],[[14,24],null,null],[[25,33],null,null],[[34,39],null,null],[[40,63],null,null],[[64,78],null,null],
 [[79,86],null,null],[[87,100],null,null],[[101,121],null,null],[[122,127],null,null],[[128,133],null,null],
 [[134,143],null,null],[[144,155],null,null],[[156,162],null,null],[[163,168],null,null],
 [null,[0,24],[0,6]],[null,[25,35],[7,18]],[null,[36,45],[19,35]],[null,[46,87],[36,68]],[null,[88,102],[69,83]],
 [null,[103,119],[84,94]],[null,[120,130],[95,100]],
];
export type PainContext='cough'|'deathHigh'|'deathLow'|'high'|'low'|'onFire'|'panic'|'sprayed'|'boxing'|'grunt'
 |'pantIn'|'pantOut'|'puke'|'strain'|'strainExhale'|'swimGasp'|'drowning'|'highFall';
/** Android gSpeechContextLookup's rows into gPainLookup (0x8737be) and base repeat times. */
export const PAIN_CONTEXTS:Readonly<Record<PainContext,{ped:number|null;cj:number|null;repeatMs:number;volume?:number}>>={
 cough:{ped:15,cj:1,repeatMs:3000},
 deathHigh:{ped:16,cj:2,repeatMs:2000},deathLow:{ped:17,cj:2,repeatMs:2000},
 high:{ped:18,cj:7,repeatMs:2000},low:{ped:18,cj:8,repeatMs:2000},onFire:{ped:19,cj:6,repeatMs:100},
 panic:{ped:20,cj:null,repeatMs:8000},sprayed:{ped:21,cj:null,repeatMs:2000},
 boxing:{ped:null,cj:0,repeatMs:3000},grunt:{ped:null,cj:4,repeatMs:7000},
 pantIn:{ped:null,cj:9,repeatMs:1000},pantOut:{ped:null,cj:10,repeatMs:1000},
 puke:{ped:null,cj:11,repeatMs:3000},strain:{ped:null,cj:12,repeatMs:3000},strainExhale:{ped:null,cj:13,repeatMs:3000},
 swimGasp:{ped:null,cj:14,repeatMs:10000},drowning:{ped:null,cj:3,repeatMs:2000,volume:3},highFall:{ped:null,cj:5,repeatMs:3000},
};
/** Global context IDs used by SCM. Death by drowning (341) has no clip for any voice. */
export const SCRIPT_PAIN_CONTEXTS:Readonly<Partial<Record<number,PainContext>>>={
 340:'cough',342:'deathHigh',343:'deathLow',344:'high',345:'low',346:'onFire',
 347:'panic',348:'sprayed',349:'boxing',350:'grunt',351:'pantIn',352:'pantOut',
 353:'puke',354:'strain',355:'strainExhale',356:'swimGasp',357:'drowning',358:'highFall',
};
/** GetSpeechContextVolumeOffset (Android arm64 0x382720). Scale the difference
 * between stats 21 and 23 to a gain between -18 dB (exhale -21 dB) and 0 dB. */
export function painVolumeOffset(context:PainContext,fat=0,muscle=0){
 if(context!=='strain'&&context!=='strainExhale')return PAIN_CONTEXTS[context].volume??0;
 const difference=Math.fround(Math.fround(fat)-Math.fround(muscle));
 const balance=Math.fround(difference/1000);
 const amount=Math.fround((Math.min(1,Math.max(-1,balance))+1)*.5);
 return Math.fround((amount-1)*(context==='strain'?18:21));
}
/** CAEPedSpeechAudioEntity::GetPainVoice: CJ's, else a female one for CIVFEMALE and PROSTITUTE peds, else male. */
export function painVoice(player:boolean,pedType?:string){return player?PAIN_VOICE_CARL:pedType==='CIVFEMALE'||pedType==='PROSTITUTE'?PAIN_VOICE_FEMALE:PAIN_VOICE_MALE;}
/** The bank and sound a pain context says in a voice, or nothing where the table has none. */
export function painRange(context:PainContext,voice:number){
 const specific=voice===PAIN_VOICE_CARL?PAIN_CONTEXTS[context].cj:PAIN_CONTEXTS[context].ped;
 if(specific===null)return undefined;
 return PAIN_SPEECH_LOOKUP[specific]?.[voice]??undefined;
}
export function painSound(context:PainContext,voice:number,random:()=>number,memory=new PhraseMemory()){
 const range=painRange(context,voice);if(!range)return;
 return {bank:PAIN_BANKS[voice],sound:memory.choose(PAIN_BANKS[voice],range,random)};
}
