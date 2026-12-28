import {expect,test} from 'vitest';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {GANG_ABUSE,gangSoundIndex,PedVoices} from '../src/audio/native/pedVoices';

test('each model advances its own voice at spawn and wraps after its last bank',()=>{
 const voices=new PedVoices(),first={},second={};
 expect(voices.assign(first,'LSV1')).toBe(656);
 expect(voices.assign({},'LSV2')).toBe(658);
 expect(voices.assign(second,'lsv1')).toBe(657);
 expect(voices.assign(first,'lsv1')).toBe(656);
 expect(voices.assign({},'LSV1')).toBe(656);
 expect(voices.assign(second,'LSV1')).toBe(657);
 // BALLAS1 uses both armed voices but has no stare response (context 4).
 expect(voices.assign({},'ballas1')).toBe(638);
 expect(voices.assign({},'BALLAS1')).toBe(639);
 expect(voices.assign({},'ballas1')).toBe(638);
 expect(gangSoundIndex(638,10)).toBeUndefined();
 expect(voices.assign({},'unknown')).toBeUndefined();
 expect(gangSoundIndex(656,9)).toBeUndefined();
 expect(gangSoundIndex(656,10)).toBe(0);
 expect(gangSoundIndex(656,22)).toBe(12);
 expect(gangSoundIndex(656,23)).toBeUndefined();
});

test('a script handle carries a voice through seat changes without advancing the model twice',()=>{
 const voices=new PedVoices(),ped={},handle={},seat={},exit={};
 expect(voices.assign(ped,'LSV1')).toBe(656);
 expect(voices.assign(ped,'LSV1',handle)).toBe(656);
 expect(voices.assign(seat,'LSV1',handle)).toBe(656);
 expect(voices.assign(seat,'LSV1')).toBe(656);
 expect(voices.assign(exit,'LSV1',handle)).toBe(656);
 expect(voices.assign({},'LSV1')).toBe(657);
});

test('gang stares share a timer only after an eligible line queues, and keep the assigned voice',async()=>{
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 const requested:number[][]=[];
 loader.otherSound=async(bank,sound)=>{
  requested.push([bank,sound]);
  return {samples:new Float32Array(1200),sampleRate:22050,headroom:0,loopStart:-1};
 };
 const engine=new NativeAudioEngine(loader,undefined,()=>0);
 let now=2999;
 const at={x:0,y:0,z:0},scene={camera:at,pendingModels:0,widescreen:false,busted:false,underwaterness:0,gfd:false};
 engine.speechClock=()=>now;
 engine.speechScene=()=>scene;
 const first={},second={};
 engine.voices.assign(first,'lsv1');
 engine.voices.assign(second,'lsv1');
 const say=(ped:object,model='lsv1')=>engine.scriptSpeechContext(GANG_ABUSE,at,ped,1,false,false,model);
 expect(say(first)).toBe(-1);
 now=3000;
 expect(say({},'ballas1')).toBe(-1);
 expect(say({},'ballas2')).toBe(-1);
 scene.widescreen=true;
 expect(say(first)).toBe(-1);
 scene.widescreen=false;scene.pendingModels=6;
 expect(say(first)).toBe(-1);
 scene.pendingModels=0;
 expect(requested).toEqual([]);
 expect(say(second)).toBe(0);
 expect(requested).toEqual([[657,11]]);
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(engine.gangComments).toBe(1);
 expect(engine.clerkComments).toBe(0);
 engine.stopPedSpeech(second);
 now=10000;
 expect(say(first)).toBe(-1);
 now=10001;
 expect(say(first)).toBe(0);
 expect(requested).toEqual([[657,11],[656,10]]);
 engine.stopPedSpeech(first);
 now=17002;
 expect(say(second)).toBe(1);
 expect(requested[2]).toEqual([657,12]);
});
