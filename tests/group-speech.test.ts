import {expect,test,vi} from 'vitest';
import {casinoSoundIndex} from '../src/audio/native/casinoSpeech';
import {groupSoundIndex,groupSpeechContext,groupSpeechModels,groupSpeechSound,groupVoiceBank} from '../src/audio/native/groupSpeech';
import voices from '../src/audio/native/groupVoices.json';
import {PhraseMemory} from '../src/audio/native/phraseMemory';
import {ScmGameState} from '../src/engine/ScmGameState';

test('recruitment selects gang variants of the live mood for exactly ten seconds',()=>{
 const game=new ScmGameState();
 game.stats.set(21,700);
 game.setCJMood(1,20000,0);
 game.setCJMood(-1,10000,500,true);
 expect(game.currentCJMood(500)).toBe(4);
 expect(game.currentCJMood(500,false,false)).toBe(5);
 game.wanted.level=2;
 expect(game.currentCJMood(1000)).toBe(0);
 game.wanted.level=4;
 expect(game.currentCJMood(2000)).toBe(6);
 game.wanted.level=0;
 expect(game.currentCJMood(10499)).toBe(4);
 expect(game.currentCJMood(10500)).toBe(3);
 expect(game.currentCJMood(10500,true)).toBe(4);
});

test('a new mood replaces the gang flag, including an explicit false or an omitted override',()=>{
 const game=new ScmGameState();
 game.registerMissionPassed(0);
 game.setCJMood(-1,10000,100,true);
 expect(game.currentCJMood(100)).toBe(8);
 game.setCJMood(-1,10000,200,false);
 expect(game.currentCJMood(200,true)).toBe(9);
 game.setCJMood(1,100,300);
 expect(game.currentCJMood(400,true)).toBe(0);
 expect(game.currentCJMood(401,true)).toBe(8);
});

test('only group cues use the group packs and CJ has no fixed follower voice',()=>{
 const contexts=Array.from({length:360},(_,id)=>id).filter(groupSpeechContext);
 expect(contexts).toEqual([16,92,125,126,127,147,148,149,150,151,152,153,154,155,156,157,158,159,160]);
 expect(groupSpeechModels).toEqual({fam1:[650,651],fam2:[652,653],fam3:[654]});
 const random=vi.fn(()=>0),memory=new PhraseMemory();
 expect(groupVoiceBank(126,4,random)).toBeUndefined();
 expect(groupSpeechSound(698,126,random,memory)).toBeUndefined();
 expect(groupSpeechSound(651,127,random,memory)).toBeUndefined();
 expect(groupSpeechSound(642,92,random,memory)).toBeUndefined();
 expect(random).not.toHaveBeenCalled();
});

test('join, attack and movement orders use different CJ mood pairs',()=>{
 for(const variant of [0,1]){
  const roll=()=>variant*.5;
  expect(groupVoiceBank(127,0,roll)).toBe(690+variant);
  expect(groupVoiceBank(127,4,roll)).toBe(698+variant);
  expect(groupVoiceBank(127,8,roll)).toBe(706+variant);
  for(const cue of [147,148])expect(groupVoiceBank(cue,6,roll)).toBe(702+variant);
  for(let cue=149;cue<=160;cue++){
   expect(groupVoiceBank(cue,4,roll)).toBe(698+variant);
   expect(groupVoiceBank(cue,8,roll)).toBe(698+variant);
   expect(groupVoiceBank(cue,0,roll)).toBeUndefined();
  }
 }
});

test('mood fallback rerolls the variant and a missing final CR line stays silent',()=>{
 // PG -> AG for recruitment, WG -> CG for follow, PG -> AG -> AR -> CR for wait.
 const roll=vi.fn().mockReturnValueOnce(0).mockReturnValueOnce(.9).mockReturnValueOnce(.9).mockReturnValueOnce(0);
 expect(groupVoiceBank(127,6,roll)).toBe(691);
 expect(groupVoiceBank(156,8,roll)).toBe(698);
 expect(roll).toHaveBeenCalledTimes(4);
 const unavailable=vi.fn(()=>0);
 expect(groupVoiceBank(160,6,unavailable)).toBeUndefined();
 expect(unavailable).toHaveBeenCalledTimes(4);
 expect(groupVoiceBank(127,5,unavailable)).toBeUndefined();
 expect(unavailable).toHaveBeenCalledTimes(5);
});

test('accepted lines use the shared native bank and sample history, returning context offsets',()=>{
 const memory=new PhraseMemory();
 const pick=(bank:number,context:number)=>groupSpeechSound(bank,context,()=>0,memory);
 const first=pick(650,126)!;
 expect(first).toEqual({bank:650,sound:275,phrase:0,repeatMs:1500});
 expect(pick(650,126)).toEqual(first);
 memory.remember(first);
 expect(pick(650,126)).toEqual({...first,sound:276,phrase:1});
 expect(pick(650,125)).toEqual({bank:650,sound:270,phrase:0,repeatMs:1500});
 expect(pick(650,16)).toEqual({bank:650,sound:26,phrase:0,repeatMs:5000});
 expect(pick(654,16)).toBeUndefined();
 expect(pick(650,92)).toEqual({bank:650,sound:236,phrase:0,repeatMs:7000});
 expect(pick(698,127)).toEqual({bank:698,sound:193,phrase:0,repeatMs:1000});
 expect(pick(699,156)).toEqual({bank:699,sound:261,phrase:0,repeatMs:7000});
});

test('every selectable native ID resolves to its packed entry, skipping holes and casino samples',()=>{
 const memory=new PhraseMemory();
 let total=0;
 for(const [id,contexts] of Object.entries(voices.ranges)){
  const bank=Number(id);
  let next=0,packed=0;
  for(const [cue,[first,last]] of Object.entries(contexts).sort((a,b)=>a[1][0]-b[1][0])){
   for(;next<first;next++)expect(groupSoundIndex(bank,next)).toBeUndefined();
   for(;next<=last;next++){
    const phrase=next-first;
    const pick=groupSpeechSound(bank,Number(cue),()=>(phrase+.5)/(last-first+1),memory);
    expect(pick).toMatchObject({bank,sound:next,phrase});
    expect(groupSoundIndex(bank,next)).toBe(packed++);
    expect(casinoSoundIndex(bank,next)).toBeUndefined();
   }
  }
  expect(groupSoundIndex(bank,next)).toBeUndefined();
  total+=packed;
 }
 expect(total).toBe(269);
});
