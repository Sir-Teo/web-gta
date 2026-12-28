import {expect,test} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../src/audio/ScriptSpeech';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {PhraseMemory} from '../src/audio/native/phraseMemory';
import {clerkSound,clerkSoundIndex,clerkVoice,CLERK_FIRST_BANK} from '../src/audio/native/shopSpeech';
import voices from '../src/audio/native/clerkVoices.json';

test('the Android store assistant banks retain sparse sample IDs and share aliased contexts',()=>{
 const path='public/play/audio/clerks/';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(path+'clerks.json','utf8'));
 expect(manifest.firstBank).toBe(CLERK_FIRST_BANK);
 expect(manifest.banks.map(b=>b.id)).toEqual([412,413,414,422,423,424,425,426,427,428]);
 expect(clerkVoice('WMYBELL')).toBe(426);
 expect(clerkVoice('wmybu')).toBeUndefined();
 expect(clerkSound(426,331)).toBeUndefined();
 expect(clerkSoundIndex(426,12)).toBeUndefined();
 expect(clerkSound(426,190,()=>0)).toEqual({bank:426,sound:4,phrase:0,repeatMs:7000});
 expect(clerkSound(426,323,()=>0)).toEqual({bank:426,sound:4,phrase:0,repeatMs:2000});
 let total=0;
 for(const bank of manifest.banks){
  const bytes=readFileSync(path+bank.path);
  expect(bytes.length).toBe(bank.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(bank.sha256);
  const sounds=new Set<number>();
  for(const id of Object.keys(voices.repeats)){
   const start=clerkSound(bank.id,+id,()=>0),end=clerkSound(bank.id,+id,()=>.99999);
   if(!start||!end)continue;
   expect(end.phrase).toBe(end.sound-start.sound);
   for(let n=start.sound;n<=end.sound;n++)sounds.add(n);
  }
  expect(sounds.size).toBe(bank.sounds);
  [...sounds].sort((a,b)=>a-b).forEach((sample,i)=>{
   expect(clerkSoundIndex(bank.id,sample)).toBe(i);
   expect(scriptSpeechMp3(bytes,i)?.[0]).toBe(255);
  });
  total+=bank.sounds;
 }
 expect(total).toBe(368);
});

test('shared phrase history wraps within a range and chooses the least recent of 20 candidates',()=>{
 const memory=new PhraseMemory(),pick=()=>memory.choose(412,[0,2],()=>.99);
 memory.remember({bank:413,sound:2});expect(pick()).toBe(2);
 for(const [sound,next] of [[2,0],[0,1],[1,2],[2,0]]){memory.remember({bank:412,sound});expect(pick()).toBe(next);}
 memory.clear();
 for(let sound=19;sound>=0;sound--)memory.remember({bank:145,sound});
 expect(memory.choose(145,[0,41],()=>0)).toBe(19);
 for(let sound=0;sound<150;sound++)memory.remember({bank:144,sound});
 expect(memory.choose(145,[0,41],()=>0)).toBe(0);
});

const at={x:3,y:4,z:5};
const settle=()=>new Promise(r=>setTimeout(r,0));
function setup(){
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 loader.otherSound=async()=>({samples:new Float32Array(1200),sampleRate:22050,headroom:0,loopStart:-1});
 const engine=new NativeAudioEngine(loader,undefined,()=>0);
 engine.speechClock=()=>7000;
 return {engine,loader};
}
test('scripted and context speech rotate through five shared slots and reserve slot 25 for CJ',async()=>{
 const {engine,loader}=setup(),people=Array.from({length:6},()=>({}));
 expect(engine.scriptSpeechContext(333,at,people[0],1,false,true,'wmyammo')).toBe(0);
 expect(engine.pedTalking(people[0])).toBe(true);
 expect(engine.pedSpeechPlaying(people[0])).toBe(false);
 expect(engine.scriptSpeechContext(333,at,people[1],1,false,true,'wmyammo')).toBe(-1);
 for(let i=1;i<5;i++)expect(engine.scriptPedLine(5809+i,at,people[i])).toBe(true);
 expect(engine.scriptPedLine(5815,at,people[5])).toBe(false);
 expect(engine.scriptSpeechContext(353,at,undefined,0)).toBe(0);
 await settle();
 expect(engine.clerkComments).toBe(1);
 expect(engine.dealerComments).toBe(4);
 expect(loader.isSoundLoaded(424,60,20)).toBe(true);
 expect(loader.isSoundLoaded(166,10,22)).toBe(true);
 expect(loader.isSoundLoaded(166,13,21)).toBe(true);
 expect(loader.isSoundLoaded(144,134,25)).toBe(true);
 const front=engine.manager.sounds.find(s=>s.inUse&&s.slot===20);
 expect(front).toMatchObject({currPos:{x:0,y:1,z:0},flags:0x307,volume:3,rollOff:1});
 engine.stopPedSpeech(people[3]);
 expect(engine.scriptPedLine(5815,at,people[5])).toBe(true);
 await settle();
 expect(loader.isSoundLoaded(166,15,24)).toBe(true);
});
test('pain can replace a pending clerk line and other lines cannot interrupt pain',async()=>{
 const {engine}=setup(),clerk={};
 expect(engine.scriptSpeechContext(330,at,clerk,1,false,false,'bmobar')).toBe(0);
 expect(engine.scriptPedLine(5809,at,clerk)).toBe(false);
 expect(engine.scriptSpeechContext(344,at,clerk,1)).toBe(0);
 expect(engine.scriptSpeechContext(333,at,clerk,1,false,false,'bmobar')).toBe(-1);
 await settle();
 expect(engine.clerkComments).toBe(0);
 expect(engine.painCries).toBe(1);
 expect(engine.pedTalking(clerk)).toBe(true);
 engine.stopPedSpeech(clerk);
 expect(engine.pedTalking(clerk)).toBe(false);
});

test('gym exertion reads current body stats at each breath and forced playback keeps its fixed gain',async()=>{
 const {engine}=setup();
 let muscle=1000;
 engine.playerBuild=()=>({fat:0,muscle});
 const breath=async(id:number,force=false)=>{
  expect(engine.scriptSpeechContext(id,at,undefined,0,force)).toBeGreaterThanOrEqual(0);
  await settle();
  const volume=engine.manager.sounds.find(s=>s.inUse&&!s.requestedStop&&s.slot===25)?.volume;
  engine.stopPedSpeech();
  return volume;
 };
 expect(await breath(354)).toBe(-15);
 muscle=0;
 expect(await breath(355)).toBe(-7.5);
 expect(await breath(351,true)).toBe(3);
});

test('positional voices track moving speakers during load and playback, front-end lines stay fixed',async()=>{
 const {engine}=setup(),dealer={},clerk={};
 let position={...at};
 engine.pedSpeechPosition=()=>position;
 engine.setPlayer(()=>position);
 expect(engine.scriptPedLine(5809,at,dealer)).toBe(true);
 expect(engine.scriptSpeechContext(333,at,clerk,1,false,true,'wmyammo')).toBe(0);
 expect(engine.scriptSpeechContext(356,at,undefined,0)).toBe(0);
 position={x:10,y:12,z:9};
 await settle();
 const playing=(slot:number)=>engine.manager.sounds.find(s=>s.inUse&&s.slot===slot)!;
 expect(playing(20).currPos).toEqual(position);
 expect(playing(25).currPos).toEqual(position);
 position={x:50,y:22,z:9};
 for(const slot of [20,21,25])playing(slot).updateParameters(16);
 expect(playing(20).currPos).toEqual(position);
 expect(playing(21).currPos).toEqual({x:0,y:1,z:0});
 expect(playing(25).currPos).toEqual(position);
 engine.clearPedSpeech();
 expect(engine.scriptSpeechContext(356,at,undefined,0)).toBe(0);
});

test('stopping one speaker preserves cooldowns until the world resets, including actors kept alive',async()=>{
 const {engine}=setup(),npc={};
 const ask=()=>engine.scriptSpeechContext(340,at,npc,1);
 expect(ask()).toBe(0);
 await settle();
 engine.stopPedSpeech(npc);
 expect(ask()).toBe(-1);
 engine.reset();
 expect(ask()).toBe(0);
 await settle();
 expect(engine.pedTalking(npc)).toBe(true);
 engine.clearPedSpeech();
 expect(engine.pedTalking(npc)).toBe(false);
});
