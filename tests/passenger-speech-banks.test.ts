import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../src/audio/ScriptSpeech';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {druggedSoundIndex,gangSoundIndex,passengerSoundIndex,PedVoices} from '../src/audio/native/pedVoices';
import {armedSoundIndex} from '../src/audio/native/armedSpeech';
import {groupSoundIndex} from '../src/audio/native/groupSpeech';
import {clerkSoundIndex} from '../src/audio/native/shopSpeech';
import passengers from '../src/audio/native/passengerVoices.json';
import drugged from '../src/audio/native/druggedVoices.json';

// SHA-256 of the original APK recordings in ascending native bank and sample order.
for(const [folder,base,cue,length,hash] of [
 ['passenger-gangs',638,37,67,'6e5b7ffcf7215291b8ffc9b25fe0034589c07a2484e04741e9c64aa11d191f53'],
 ['passenger-gfd',411,37,33,'3bb849c7973a55e4c14a5aecc5d8ddacd1bb9103196cfb25dfeeb75bc8669de7'],
 ['drugged-gangs',638,81,25,'73ff1eff390c4df348f02279777e4f4ae09afb4996d1e1376f0ecc3127da1a13'],
] as const)test(folder+' uses the original voice and sample numbers without shadowing other speech',()=>{
 const path='public/play/audio/'+folder+'/',name=folder+'.json';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(path+name,'utf8'));
 const ranges:Record<number,Record<number,number[]>>=cue===37?passengers.ranges:drugged.ranges;
 const index=cue===37?passengerSoundIndex:druggedSoundIndex;
 const banks=Object.keys(ranges).map(Number).filter(id=>base===638?id>=638:id<638);
 expect(manifest.firstBank).toBe(base);
 expect(manifest.banks.map(b=>b.id)).toEqual(banks);
 expect(readdirSync(path).sort()).toEqual([name,...banks.map(bank=>'bank-'+bank+'.bin')].sort());
 const clips=createHash('sha256');
 let count=0;
 for(const bank of manifest.banks){
  const bytes=readFileSync(path+bank.path),[first,last]=ranges[bank.id][cue];
  expect(bytes.length).toBe(bank.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(bank.sha256);
  expect(bank.sounds).toBe(last-first+1);
  expect(bytes.readUInt16LE()).toBe(bank.sounds);
  expect(index(bank.id,first-1)).toBeUndefined();
  expect(index(bank.id,last+1)).toBeUndefined();
  let cursor=2+8*bank.sounds;
  for(let sound=first;sound<=last;sound++){
   expect(index(bank.id,sound)).toBe(sound-first);
   for(const other of [groupSoundIndex,armedSoundIndex,gangSoundIndex,clerkSoundIndex,cue===37?druggedSoundIndex:passengerSoundIndex]){
    expect(other(bank.id,sound)).toBeUndefined();
   }
   const clip=scriptSpeechMp3(bytes,sound-first)!;
   expect(clip.byteOffset-bytes.byteOffset).toBe(cursor);
   clips.update(clip);cursor+=clip.length;count++;
  }
  expect(cursor).toBe(bytes.length);
 }
 expect(count).toBe(length);
 expect(clips.digest('hex')).toBe(hash);
});

test('special costumes keep their named voices and every assigned passenger bank is reachable',()=>{
 const voices=new PedVoices();
 expect(Object.keys(passengers.models)).toHaveLength(38);
 expect(drugged.models).toEqual({fam1:[650,651],fam2:[652,653],fam3:[654]});
 for(const [name,ids] of Object.entries(passengers.models)){
  expect(ids.map(()=>voices.assign({},name.toUpperCase()))).toEqual(ids);
 }
 for(const [name,bank] of [['BBTHIN',643],['SMOKEV',670],['RYDER2',664],['cat',415],['GANGRL1',416],['CROGRL2',420]] as const)
  expect(voices.assign({},name)).toBe(bank);
 expect(voices.assign({},'special01')).toBeUndefined();
});

test('boarding carries the second Families voice across contexts, independent timers and phrase history',async()=>{
 const bank=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 bank.otherSound=vi.fn(async()=>({samples:new Float32Array(22050),sampleRate:22050,headroom:0,loopStart:-1}));
 const engine=new NativeAudioEngine(bank,undefined,()=>0);
 let now=7000;
 engine.speechClock=()=>now;
 const say=(id:number,ped:object|undefined,model:string)=>engine.scriptSpeechContext(id,{x:0,y:0,z:0},ped,0,false,false,model);
 const first={},second={},rider={};
 expect(engine.voices.assign(first,'fam1')).toBe(650);
 expect(engine.voices.assign(second,'fam1')).toBe(651);
 expect(say(37,undefined,'player')).toBe(-1);
 expect(say(37,{},'ballas1')).toBe(-1);
 expect(say(81,{},'sweet')).toBe(-1);
 expect(say(82,undefined,'player')).toBe(-1);
 expect(bank.otherSound).not.toHaveBeenCalled();
 expect(say(81,second,'fam1')).toBe(0);
 await vi.waitFor(()=>expect(engine.druggedComments).toBe(1),{interval:1});
 engine.stopPedSpeech(second);
 engine.transferPedSpeech(second,rider);
 expect(say(37,rider,'fam1')).toBe(0);
 await vi.waitFor(()=>expect(engine.passengerComments).toBe(1),{interval:1});
 engine.stopPedSpeech(rider);
 now=14000;
 expect(say(37,{},'sweet')).toBe(-1);
 now++;
 expect(say(37,rider,'fam1')).toBe(1);
 await vi.waitFor(()=>expect(engine.passengerComments).toBe(2),{interval:1});
 engine.stopPedSpeech(rider);
 now=27000;
 expect(say(81,first,'fam1')).toBe(-1);
 now++;
 expect(say(81,rider,'fam1')).toBe(1);
 await vi.waitFor(()=>expect(engine.druggedComments).toBe(2),{interval:1});
 expect(vi.mocked(bank.otherSound).mock.calls).toEqual([[651,211],[651,109],[651,110],[651,212]]);
 expect(engine.snapshot()).toMatchObject({groupComments:0,armedComments:0,painCries:0});
});
