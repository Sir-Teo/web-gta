import {playerVoiceBank} from './casinoMood';
import type {AudioRandom} from './nativeAudioUtility';
import type {PhraseMemory} from './phraseMemory';

interface SpeechTable {
 models:{player:readonly number[]}&Readonly<Record<string,readonly number[]>>;
 ranges:Readonly<Record<number,Readonly<Record<number,readonly number[]>>>>;
 repeats:Readonly<Record<number,number>>;
}

/** Multiple contexts may share a bank, or even the same recording. Keep native
 * IDs for phrase history and game audio slots. Each packed file contains the
 * selected samples once, sorted by their native IDs. */
export function contextSpeech<const Source extends string>(source:Source,table:SpeechTable){
 const {models:{player,...models},ranges,repeats}=table;
 const indices=new Map<number,Map<number,number>>();
 for(const [bank,contexts] of Object.entries(ranges)){
  const ids=new Set<number>();
  for(const [first,last] of Object.values(contexts))for(let id=first;id<=last;id++)ids.add(id);
  indices.set(Number(bank),new Map([...ids].sort((a,b)=>a-b).map((id,i)=>[id,i])));
 }
 function voiceBank(context:number,mood:number,random:AudioRandom){
  if(!player.some(bank=>ranges[bank][context]))return;
  return playerVoiceBank(mood,random,bank=>!!ranges[bank]?.[context]);
 }
 function pick(bank:number,id:number,random:AudioRandom,memory:PhraseMemory){
  const span=ranges[bank]?.[id];
  if(!span)return;
  const sound=memory.choose(bank,span,random);
  return {bank,sound,phrase:sound-span[0],repeatMs:repeats[id]};
 }
 return {source,models,voiceBank,pick,has:(id:number)=>Object.hasOwn(repeats,id),
  index:(bank:number,sound:number)=>indices.get(bank)?.get(sound)};
}
