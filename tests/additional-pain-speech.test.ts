import {readFileSync} from 'node:fs';
import {describe,expect,test} from 'vitest';
import {scriptSpeechMp3} from '../src/audio/ScriptSpeech';
import {NativeAudioEngine,NATIVE_AUDIO_FRAME_MS} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {PAIN_CONTEXTS,SCRIPT_PAIN_CONTEXTS,painRange,painSound,painVolumeOffset} from '../src/audio/native/painSpeech';

// Android gSpeechContextLookup joined to gPainLookup, in CJ, male, female order.
const rows=[
 [340,'cough',3000,[[14,24],[0,24],[0,6]]],
 [347,'panic',8000,[null,[103,119],[84,94]]],
 [348,'sprayed',2000,[null,[120,130],[95,100]]],
 [349,'boxing',3000,[[0,13],null,null]],
 [350,'grunt',7000,[[40,63],null,null]],
 [351,'pantIn',1000,[[122,127],null,null]],
 [352,'pantOut',1000,[[128,133],null,null]],
 [356,'swimGasp',10000,[[163,168],null,null]],
] as const;

describe('PAIN_A script contexts',()=>{
 const banks=[144,145,146].map(id=>readFileSync(`public/play/audio/pain/bank-${id}.bin`));
 for(const [id,context,repeatMs,ranges] of rows){
  test(`${id} ${context} selects only its own clips and voices`,()=>{
   expect(SCRIPT_PAIN_CONTEXTS[id]).toBe(context);
   expect(PAIN_CONTEXTS[context].repeatMs).toBe(repeatMs);
   for(const [voice,range] of ranges.entries()){
    expect(painRange(context,voice)).toEqual(range??undefined);
    if(!range){
     expect(painSound(context,voice,()=>0)).toBeUndefined();
     continue;
    }
    const [first,last]=range;
    for(let sound=first;sound<=last;sound++){
     const fraction=(sound-first+.5)/(last-first+1);
     expect(painSound(context,voice,()=>fraction)).toEqual({bank:144+voice,sound});
     const mp3=scriptSpeechMp3(banks[voice],sound);
     expect(mp3?.[0]).toBe(0xff);
     expect(mp3?.[1]).toBe(0xfb);
    }
    expect(painSound(context,voice,()=>0)?.sound).toBe(first);
    expect(painSound(context,voice,()=>1-Number.EPSILON)?.sound).toBe(last);
   }
  });
 }
 test('death by drowning has no entry',()=>{
  expect(SCRIPT_PAIN_CONTEXTS[341]).toBeUndefined();
 });
 test('frame-by-frame cough requests observe the same per-ped cooldown as context 340',()=>{
  const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
  const engine=new NativeAudioEngine(loader,undefined,()=>0),ped={},position={x:0,y:0,z:0};
  const cough=()=>engine.pedSpeech(ped,position,'pain',0,{voice:1,context:'cough'});
  const tick=()=>engine.frame(NATIVE_AUDIO_FRAME_MS,()=>({camera:engine.env.camera,vehicles:[]}));
  cough();
  expect(engine.pedTalking(ped)).toBe(true);
  engine.stopPedSpeech(ped);
  for(let i=0;i<90;i++){
   tick();cough();
   expect(engine.pedTalking(ped)).toBe(false);
  }
  expect(engine.scriptSpeechContext(340,position,ped,1)).toBe(-1);
  tick();
  expect(engine.scriptSpeechContext(340,position,ped,1)).toBe(1);
  engine.stopPedSpeech(ped);
 });
 test('panting in and out have independent one-second timers plus the random delay',()=>{
  const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
  const engine=new NativeAudioEngine(loader,undefined,()=>0);
  const say=(id:number)=>engine.scriptSpeechContext(id,{x:0,y:0,z:0},undefined,0);
  expect(say(351)).toBe(0);
  engine.stopPedSpeech();
  expect(say(352)).toBe(0);
  engine.stopPedSpeech();
  const tick=()=>engine.frame(NATIVE_AUDIO_FRAME_MS,()=>({camera:engine.env.camera,vehicles:[]}));
  for(let i=0;i<30;i++)tick();
  expect(say(351)).toBe(-1);
  tick();
  expect(say(351)).toBe(1);
  engine.stopPedSpeech();
 });
});

test('strain uses the clamped fat and muscle difference for its volume in dB',()=>{
 for(const [fat,muscle,strain,exhale] of [
  [0,1200,-18,-21],[100,600,-13.5,-15.75],[500,500,-9,-10.5],[750,250,-4.5,-5.25],[1100,0,0,0],
 ]){
  expect(painVolumeOffset('strain',fat,muscle)).toBe(strain);
  expect(painVolumeOffset('strainExhale',fat,muscle)).toBe(exhale);
 }
 expect(painVolumeOffset('drowning')).toBe(3);
 expect(painVolumeOffset('cough',0,1000)).toBe(0);
});
