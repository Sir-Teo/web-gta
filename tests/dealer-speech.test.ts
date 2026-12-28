import {readFileSync} from 'node:fs';
import {describe,expect,test} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {decodeScmInstructions,readScmHeader} from '../src/assets/scm';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {scriptSpeechSound,SCRIPT_SLOT_USE_CUSTOM} from '../src/audio/scriptAudioEvents';
import {scriptSpeechMp3} from '../src/audio/ScriptSpeech';

describe('scripted casino dialogue',()=>{
 test('the three table games resolve all their dealer lines in the published SCRIPT banks',async()=>{
  const read=(name:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+name));
  const main=read('main.scm'),header=readScmHeader(main),init=header.missions[1];
  const archive=new Blob([read('script.img')]),entries=await readImgIndex(archive);
  // ROULETTE chooses from global arrays initialized by the opening mission.
  const globals=new Map<number,number>();
  for(const op of decodeScmInstructions(main,init.start,init.end)){
   if(op.name==='SET_VAR_INT_TO_CONSTANT')globals.set(Number(op.parameters[0].value),Number(op.parameters[1].value));
  }
  const banks=new Map([164,166,355].map(id=>[id,readFileSync(`public/play/audio/script/bank-${id}.bin`)]));
  for(const [name,sites,lines] of [['blackj',123,54],['roulette',28,116],['wheelo',28,21]] as const){
   const entry=entries.find(e=>e.name.toLowerCase()===name+'.scm')!;
   const size=header.streamed.find(s=>s.name.toLowerCase()===name)!.size;
   const ops=decodeScmInstructions(await readImgEntry(archive,entry),0,size).filter(op=>op.name==='SET_CHAR_SAY_SCRIPT');
   expect(ops,name).toHaveLength(sites);
   const samples=new Set<number>();
   for(const {parameters} of ops){
    expect(parameters.slice(2).map(p=>p.value)).toEqual([1,1,0]);
    const {value}=parameters[1];
    if(Array.isArray(value)){
     const base=value[0]+256*value[1];
     for(let i=0;i<value[4];i++){
      const sample=globals.get(base+4*i);
      if(sample!==undefined)samples.add(sample);
     }
    }else if(value!==SCRIPT_SLOT_USE_CUSTOM)samples.add(Number(value));
   }
   expect(samples.size,name).toBe(lines);
   for(const sample of samples){
    const {bank,sound}=scriptSpeechSound(sample)!;
    expect(scriptSpeechMp3(banks.get(bank)!,sound)?.length,`${name} ${sample}`).toBeGreaterThan(0);
   }
  }
 });

 test('stopping a decoded line before the next audio frame never starts its channel',async()=>{
  const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
  loader.otherSound=async()=>({samples:new Float32Array(22050),sampleRate:22050,headroom:0,loopStart:-1});
  await loader.loadSoundAsync(166,9,20);
  const engine=new NativeAudioEngine(loader),ped={},manager=engine.manager;
  const starts:number[]=[],stops:number[]=[];
  manager.hardware.renderer={play:channel=>starts.push(channel),stop:channel=>stops.push(channel),update(){}};
  const say=()=>engine.scriptPedLine(5809,{x:1,y:2,z:3},ped);
  expect(say()).toBe(true);
  expect(engine.pedSpeechPlaying(ped)).toBe(true);
  engine.stopPedSpeech(ped);
  manager.service(33);
  expect(starts).toEqual([]);
  expect(say()).toBe(true);
  await new Promise(resolve=>setTimeout(resolve,0));
  manager.service(66);
  expect(starts).toHaveLength(1);
  engine.stopPedSpeech(ped);
  manager.service(99);
  manager.service(132);
  expect(stops).toEqual(starts);
  expect(manager.snapshot()).toEqual({virtual:0,physical:0,channels:0});
 });

 test('only single lines reserve a dealer voice, which can be stopped and reused',async()=>{
  const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
  const requests:number[][]=[];
  loader.otherSound=async(bank,sound)=>{
   requests.push([bank,sound]);
   return {samples:new Float32Array(1200),sampleRate:22050,headroom:0,loopStart:-1};
  };
  const engine=new NativeAudioEngine(loader,undefined,()=>0),ped={};
  const say=(sample:number)=>engine.scriptPedLine(sample,{x:1,y:2,z:3},ped,true,false);
  for(const sample of [1800,SCRIPT_SLOT_USE_CUSTOM,45600])expect(say(sample)).toBe(false);
  expect(say(5451)).toBe(true);
  expect(say(43664)).toBe(false);
  expect(engine.dealerComments).toBe(0);
  await new Promise(resolve=>setTimeout(resolve,0));
  expect(engine.dealerComments).toBe(1);
  expect(engine.pedSpeechPlaying(ped)).toBe(true);
  expect([20,21,22,23,24].some(slot=>loader.isSoundLoaded(164,51,slot))).toBe(true);
  engine.stopPedSpeech(ped);
  expect(engine.pedSpeechPlaying(ped)).toBe(false);
  expect(say(43664)).toBe(true);
  await new Promise(resolve=>setTimeout(resolve,0));
  expect(requests).toEqual([[164,51],[355,64]]);
  expect(engine.dealerComments).toBe(2);
  expect(engine.painCries).toBe(0);
 });
});
