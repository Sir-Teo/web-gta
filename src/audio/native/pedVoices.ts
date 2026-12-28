import type {PhraseMemory} from './phraseMemory';
import {conversationSpeech} from './conversationSpeech';
import gang from './gangVoices.json';
import drugged from './druggedVoices.json';
import passengers from './passengerVoices.json';
import swat from './swatVoices.json';
import {groupSpeechModels} from './groupSpeech';
import {armedSpeechModels} from './armedSpeech';
import shoppers from './shopVoices.json';

const models:Readonly<Record<string,readonly number[]>>={...conversationSpeech.models,...passengers.models,...armedSpeechModels,...shoppers.models,...gang.models,...groupSpeechModels,...swat.models};
/** CAEPedSpeechAudioEntity::Initialise (0x384438) reads the current voice
 * before CPedModelInfo::IncrementVoice (0x533078) advances that model.
 * The same person keeps their voice across remarks. */
export class PedVoices {
 private readonly next=new Map<string,number>();
 private readonly assigned=new WeakMap<object,number>();
 transfer(from:object,to:object){
  const bank=this.assigned.get(from);
  if(bank!==undefined)this.assigned.set(to,bank);
 }
 assign(ped:object,model:string,identity:object=ped){
  const name=model.toLowerCase(),choices=models[name];
  if(!Object.hasOwn(models,name)||!choices.length)return;
  if(choices.length===1)return choices[0];
  let bank=this.assigned.get(identity)??this.assigned.get(ped);
  if(bank===undefined||!choices.includes(bank)){
   const index=this.next.get(name)??0;
   bank=choices[index];
   this.next.set(name,(index+1)%choices.length);
  }
  this.assigned.set(ped,bank);
  if(identity!==ped)this.assigned.set(identity,bank);
  return bank;
 }
}

export const GANG_FIRST_BANK=638;
export const GANG_ABUSE=4;
export const PASSENGER_JUMP=37;
export const DRUGGED_COMMENT=81;
export const EMERGENCY_FIRST_BANK=365;
export const SWAT_FIRST_BANK=EMERGENCY_FIRST_BANK;
export const SWAT_RAPPEL=177;

/** These packages contain one contiguous phrase range per native voice.
 * Playback asks for a bank-local sample, the packed files start at offset 0. */
function speechRange(context:number,ranges:Readonly<Record<number,Readonly<Record<number,readonly number[]>>>>,repeatMs:number){
 const index=(bank:number,sound:number)=>{
  const span=ranges[bank]?.[context];
  if(span&&sound>=span[0]&&sound<=span[1])return sound-span[0];
 };
 const pick=(bank:number,random:()=>number,memory:PhraseMemory)=>{
  const span=ranges[bank]?.[context];
  if(!span)return;
  const sound=memory.choose(bank,span,random);
  return {bank,sound,phrase:sound-span[0],repeatMs};
 };
 return {index,pick};
}
export const {index:gangSoundIndex,pick:gangAbuseSound}=speechRange(GANG_ABUSE,gang.ranges,gang.repeats[GANG_ABUSE]);
export const {index:druggedSoundIndex,pick:druggedSound}=speechRange(DRUGGED_COMMENT,drugged.ranges,drugged.repeats[DRUGGED_COMMENT]);
export const {index:passengerSoundIndex,pick:passengerSound}=speechRange(PASSENGER_JUMP,passengers.ranges,passengers.repeats[PASSENGER_JUMP]);
export const {index:swatSoundIndex,pick:swatRappelSound}=speechRange(SWAT_RAPPEL,swat.ranges,swat.repeats[SWAT_RAPPEL]);
