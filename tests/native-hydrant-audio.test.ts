import {expect,test,vi} from 'vitest';
import {NativeAudioEngine,NATIVE_AUDIO_FRAME_MS,type NativeAudioFrame} from '../src/audio/native/NativeAudioEngine';
import {BANK,SLOT,NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {NativeFireAudio} from '../src/audio/native/NativeFireAudio';
import {NativeAudioEnvironment,SOUND} from '../src/audio/native/NativeSound';
import {NativeSoundManager} from '../src/audio/native/NativeSoundManager';

const pos={x:1,y:2,z:3};
function setup(){
 const slots=new Map<number,number>([[SLOT.collisions,BANK.collisions],[SLOT.frontendGame,BANK.frontendGame]]);
 const sample={samples:new Float32Array(800),sampleRate:8000,headroom:0,loopStart:0};
 const bank=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 bank.isSoundBankLoaded=(id,slot)=>slots.get(slot)===id;
 bank.sound=slot=>slots.has(slot)?sample:undefined;
 const manager=new NativeSoundManager(new NativeAudioEnvironment(),bank,()=>.5);
 const volume=vi.fn((_event:number)=>-9);
 const owner=new NativeFireAudio(manager,bank,volume);
 const voices=()=>manager.sounds.filter(s=>s.inUse&&s.entity===owner);
 return {owner,slots,manager,volume,voices};
}

test('event 137 starts one positional hiss and jet per playing hydrant',()=>{
 const {owner,volume,voices}=setup();
 owner.serviceHydrant(pos,'paused');
 owner.serviceHydrant(pos,'stopped');
 expect(owner.hydrantVoices).toBe(0);
 owner.serviceHydrant(pos,'playing');
 owner.serviceHydrant(pos,'playing');
 expect(volume).toHaveBeenCalledExactlyOnceWith(137);
 expect(owner.hydrantVoices).toBe(2);
 expect(voices()).toMatchObject([
  {slot:2,sound:3,event:3,volume:-9,speed:.75},
  {slot:0,sound:0,event:4,volume:11,speed:1.78},
 ]);
 for(const s of voices())expect(s).toMatchObject({currPos:pos,rollOff:2,doppler:.6,speedVariance:.06,flags:SOUND.requestUpdates,playTime:0});
});

test('pause keeps both layers positioned, stop mutes the jet and fades only the hiss',()=>{
 const {owner,voices}=setup();
 owner.serviceHydrant(pos,'playing');
 const [hiss,jet]=voices(),moved={x:2,y:3,z:4};
 owner.serviceHydrant(moved,'paused');
 for(const s of [hiss,jet]){
  s.updateParameters(0);expect(s.currPos).toEqual(pos);
  s.updateParameters(1);expect(s.currPos).toEqual(moved);
 }
 expect([hiss.volume,jet.volume]).toEqual([-9,11]);
 owner.serviceHydrant(moved,'stopped');
 for(const s of [hiss,jet])s.updateParameters(2);
 expect([hiss.volume,jet.volume]).toEqual([-10,-100]);
 for(let i=0;i<100;i++)hiss.updateParameters(3+i);
 expect(hiss.volume).toBe(-100);
 owner.terminate();
 expect(voices()).toHaveLength(0);
 expect(owner.hydrantVoices).toBe(0);
 expect(hiss.requestedStop&&jet.requestedStop).toBe(true);
});

for(const first of [0,1])test('both sounds must finish before restart, first ended layer '+first,()=>{
 const {owner,voices,manager}=setup();
 owner.serviceHydrant(pos,'playing');
 const pair=voices();
 pair[first].soundHasFinished();
 owner.serviceHydrant(pos,'playing');
 expect(voices()).toHaveLength(1);
 expect(voices()[0]).toBe(pair[1-first]);
 expect(owner.hydrantVoices).toBe(1);
 pair[1-first].soundHasFinished();
 owner.serviceHydrant(pos,'paused');
 expect(owner.hydrantVoices).toBe(0);
 owner.serviceHydrant(pos,'playing');
 expect(voices()).toHaveLength(2);
 expect(manager.sounds.filter(s=>s.inUse)).toHaveLength(2);
});

test('a missing preloaded bank delays the pair without taking silent slots',()=>{
 const {owner,slots,voices}=setup();
 slots.clear();
 owner.serviceHydrant(pos,'playing');
 expect(owner.hydrantVoices).toBe(0);
 slots.set(SLOT.collisions,BANK.collisions);
 owner.serviceHydrant(pos,'playing');
 expect(voices()).toHaveLength(0);
 slots.set(SLOT.frontendGame,BANK.frontendGame);
 owner.serviceHydrant(pos,'playing');
 expect(voices()).toHaveLength(2);
});

test('engine services each FX owner independently until removal or audio reset',async()=>{
 const bank=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 const loop={samples:new Float32Array(8000),sampleRate:8000,headroom:0,loopStart:0};
 bank.otherBanks=async()=>[loop,loop,loop,loop];
 const engine=new NativeAudioEngine(bank,undefined,()=>.5);
 engine.eventVolumes=new Int8Array(138);
 engine.eventVolumes[137]=-9;
 await Promise.all([bank.loadSoundBankAsync(BANK.collisions,SLOT.collisions),bank.loadSoundBankAsync(BANK.frontendGame,SLOT.frontendGame)]);
 const frame=(hydrants:NativeAudioFrame['hydrants'])=>{
  engine.frame(NATIVE_AUDIO_FRAME_MS,()=>({camera:engine.env.camera,vehicles:[],hydrants}));
  return engine.snapshot().hydrants;
 };
 const first={},second={},other={x:2,y:3,z:4};
 expect(frame([[first,pos,'paused'],[second,other,'stopped']])).toEqual({systems:0,voices:0});
 expect(frame([[first,pos,'playing'],[second,other,'playing']])).toEqual({systems:2,voices:4});
 const pairAt=(x:number)=>engine.manager.sounds.filter(s=>s.inUse&&s.currPos.x===x);
 const a=pairAt(pos.x),b=pairAt(other.x);
 expect(a).toHaveLength(2);expect(b).toHaveLength(2);
 expect(a[0].entity).not.toBe(b[0].entity);
 // Real manager callbacks must follow identity even when the effects swap positions and iteration order.
 expect(frame([[second,pos,'paused'],[first,other,'stopped']])).toEqual({systems:2,voices:4});
 expect(a.map(s=>[s.currPos,s.volume])).toEqual([[other,-10],[other,-100]]);
 expect(b.map(s=>[s.currPos,s.volume])).toEqual([[pos,-9],[pos,11]]);
 expect(frame([[second,pos,'playing']])).toEqual({systems:1,voices:2});
 expect(a.every(s=>s.requestedStop&&!s.entity)).toBe(true);
 expect(b.every(s=>s.inUse&&!s.requestedStop)).toBe(true);
 engine.reset();
 expect(engine.snapshot().hydrants).toEqual({systems:0,voices:0});
 expect(b.every(s=>s.requestedStop&&!s.entity)).toBe(true);
 frame([]);frame([]);
 expect(engine.manager.sounds.filter(s=>s.inUse)).toHaveLength(0);
 expect(frame([[first,pos,'playing']])).toEqual({systems:1,voices:2});
});
