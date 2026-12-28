import {PhraseMemory} from '../src/audio/native/phraseMemory';
import {expect,test} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../src/audio/ScriptSpeech';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {shopSound,shopSoundIndex,SHOP_FIRST_BANK} from '../src/audio/native/shopSpeech';
import {PedVoices} from '../src/audio/native/pedVoices';
import voices from '../src/audio/native/shopVoices.json';

test('shop comments use the assigned generic voice and only its recorded contexts',()=>{
 const voices=new PedVoices(),ped={};
 expect(voices.assign({},'BMYBU')).toBe(451);
 expect(voices.assign({},'wmybu')).toBeUndefined();
 expect(voices.assign(ped,'dwfylc1')).toBe(481);
 expect(voices.assign({},'dwfylc1')).toBe(482);
 expect(voices.assign(ped,'dwfylc1')).toBe(481);
 expect(voices.assign({},'DWFYLC1')).toBe(481);
 expect(shopSound(451,'shelf',()=>0)).toEqual({bank:451,sound:189,phrase:0,repeatMs:7000});
 const history=new PhraseMemory();history.remember({bank:451,sound:189});
 expect(shopSound(451,'shelf',()=>0,history)).toEqual({bank:451,sound:190,phrase:1,repeatMs:7000});
 expect(shopSound(451,'checkout',()=>.999)).toEqual({bank:451,sound:200,phrase:5,repeatMs:7000});
 expect(shopSoundIndex(451,200)).toBe(11);
 expect(shopSoundIndex(451,201)).toBeUndefined();
 expect(shopSound(436,'shelf')).toBeUndefined();
 expect(shopSoundIndex(436,180)).toBe(0);
});

test('the packed lines cover the native ranges exactly and preserve each MP3',()=>{
 const path='public/play/audio/shoppers/';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(path+'shoppers.json','utf8'));
 expect(manifest.firstBank).toBe(SHOP_FIRST_BANK);
 expect(Object.keys(voices.models)).toHaveLength(96);
 expect(new Set(Object.values(voices.models).flat())).toEqual(new Set(manifest.banks.map(b=>b.id)));
 let total=0;
 for(const bank of manifest.banks){
  const bytes=readFileSync(path+bank.path);
  expect(bytes.length).toBe(bank.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(bank.sha256);
  const covered=new Set<number>();
  for(const action of ['shelf','checkout'] as const){
   const first=shopSound(bank.id,action,()=>0),last=shopSound(bank.id,action,()=>.999);
   if(!first||!last)continue;
   for(let i=first.sound;i<=last.sound;i++){
    const index=shopSoundIndex(bank.id,i)!;
    expect(index).toBe(covered.size);
    expect(scriptSpeechMp3(bytes,index)?.[0]).toBe(255);
    covered.add(index);
   }
  }
  expect(covered.size).toBe(bank.sounds);total+=bank.sounds;
 }
 expect(total).toBe(852);
});

test('SCM 188 and 189 share shopper voices, phrase history and global timers with INT_SHOP',()=>{
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 const requests:number[][]=[];
 loader.otherSound=async(bank,sound)=>{requests.push([bank,sound]);return undefined;};
 const engine=new NativeAudioEngine(loader,undefined,()=>0),at={x:0,y:1,z:2},one={},two={};
 let now=7000;
 engine.speechClock=()=>now;
 const say=(ped:object,id:number)=>engine.scriptSpeechContext(id,at,ped,2,false,false,'DWFYLC1');
 // A checkout-only voice cannot consume the shelf deadline.
 expect(engine.scriptSpeechContext(188,at,{},2,false,false,'bfypro')).toBe(-1);
 expect(say(one,188)).toBe(0);
 expect(engine.shopComment(two,'dwfylc1','checkout',at)).toBe(true);
 expect(requests).toEqual([[481,166],[482,139]]);
 engine.stopPedSpeech(one);engine.stopPedSpeech(two);
 now=14000;
 expect(engine.shopComment(two,'dwfylc1','shelf',at)).toBe(false);
 expect(say(one,189)).toBe(-1);
 // At 7000 ms plus the minimum random 1 ms, each actor keeps their bank.
 now++;
 expect(engine.shopComment(one,'dwfylc1','shelf',at)).toBe(true);
 expect(say(two,189)).toBe(1);
 expect(requests.slice(2)).toEqual([[481,167],[482,140]]);
});

test('an explicit shopper line honors front-end priority but never uses CJ or a clerk voice',async()=>{
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 loader.otherSound=async()=>({samples:new Float32Array(1200),sampleRate:22050,headroom:0,loopStart:-1});
 const engine=new NativeAudioEngine(loader,undefined,()=>0),at={x:1,y:2,z:3},ped={};
 engine.speechClock=()=>7000;
 engine.speechScene=()=>({camera:at,pendingModels:6,widescreen:false,busted:false,underwaterness:0,gfd:false});
 expect(engine.scriptSpeechContext(189,at,undefined,0,false,true,'bmybu')).toBe(-1);
 expect(engine.scriptSpeechContext(189,at,{},1,false,true,'wmyammo')).toBe(-1);
 expect(engine.scriptSpeechContext(189,at,ped,1,false,false,'bmybu')).toBe(-1);
 expect(engine.scriptSpeechContext(189,at,ped,1,false,true,'bmybu')).toBe(0);
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(engine.shopComments).toBe(1);
 expect(engine.clerkComments).toBe(0);
 expect(engine.manager.sounds.find(s=>s.inUse&&s.slot===21)).toMatchObject({sound:195,flags:0x307,volume:3,rollOff:1});
});

test('a departing shopper cancels pending speech, preserving the player slot and independent context cooldowns',async()=>{
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 const pending:(()=>void)[]=[];
 loader.otherSound=()=>new Promise(resolve=>pending.push(()=>resolve({samples:new Float32Array(1200),sampleRate:22050,headroom:0,loopStart:-1})));
 const engine=new NativeAudioEngine(loader,undefined,()=>0),position={x:1,y:2,z:3},one={},two={};
 engine.speechClock=()=>7000;
 expect(engine.shopComment(one,'wmybu','shelf',position)).toBe(false);
 expect(engine.shopComment(one,'bmybu','shelf',position)).toBe(true);
 expect(engine.shopComment(two,'bmybu','shelf',position)).toBe(false);
 expect(engine.shopComment(one,'bmybu','checkout',position)).toBe(false);
 engine.stopPedSpeech(one);
 expect(engine.shopComment(two,'bmybu','checkout',position)).toBe(true);
 expect(pending).toHaveLength(2);
 pending.reverse().forEach(resolve=>resolve());
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(engine.shopComments).toBe(1);
 expect(engine.painCries).toBe(0);
 expect(engine.pedSpeechPlaying(one)).toBe(false);
 expect(engine.pedSpeechPlaying(two)).toBe(true);
 expect(loader.loadedBank(25)).toBe(-1);
 expect(loader.isSoundLoaded(451,195,23)).toBe(true);
 engine.stopPedSpeech(two);
 expect(engine.pedSpeechPlaying(two)).toBe(false);
});
