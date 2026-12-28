import {expect,test} from 'vitest';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {PedVoices,SWAT_RAPPEL,swatSoundIndex} from '../src/audio/native/pedVoices';

test('SWAT1, 2, 4 and 6 rotate by officer and each bank starts at the first rope line',()=>{
 const voices=new PedVoices(),officer={};
 expect(voices.assign(officer,'SWAT')).toBe(407);
 expect([1,2,3,4].map(()=>voices.assign({},'swat'))).toEqual([408,409,410,407]);
 expect(voices.assign(officer,'swat')).toBe(407);
 for(const [bank,low,high] of [[407,29,35],[408,18,27],[409,13,21],[410,10,15]]){
  expect(swatSoundIndex(bank,low-1)).toBeUndefined();
  expect(swatSoundIndex(bank,low)).toBe(0);
  expect(swatSoundIndex(bank,high)).toBe(high-low);
  expect(swatSoundIndex(bank,high+1)).toBeUndefined();
 }
});

test('officers on separate ropes share the cooldown, preserve their voices and avoid the last phrase',async()=>{
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 const requests:number[][]=[];
 loader.otherSound=async(bank,sound)=>{
  requests.push([bank,sound]);
  return {samples:new Float32Array(1200),sampleRate:22050,headroom:0,loopStart:-1};
 };
 const engine=new NativeAudioEngine(loader,undefined,()=>0);
 let now=3000;
 const at={x:0,y:0,z:10},camera={x:0,y:0,z:0};
 engine.speechClock=()=>now;
 engine.speechScene=()=>({camera,pendingModels:0,widescreen:false,busted:false,underwaterness:0,gfd:false});
 const say=(ped:object,model='swat')=>engine.scriptSpeechContext(SWAT_RAPPEL,at,ped,1,false,false,model);
 const a={},b={};
 expect(say({},'lsv1')).toBe(-1);
 expect(say(a)).toBe(0);
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(engine.snapshot().swatComments).toBe(1);
 expect(engine.clerkComments+engine.gangComments).toBe(0);
 engine.stopPedSpeech(a);
 now=10000;
 expect(say(b)).toBe(-1);
 now=10001;
 expect(say(b)).toBe(0);
 engine.stopPedSpeech(b);
 now=17002;
 expect(say(a)).toBe(1);
 expect(requests).toEqual([[407,29],[408,18],[407,30]]);
});
