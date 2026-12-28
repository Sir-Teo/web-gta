import {expect,test} from 'vitest';
import {CANNON_VOICES,CANNON_ROLL_OFF,NativeWaterCannonAudio,NativeWaterCannonAudioPool} from '../src/audio/native/NativeWaterCannonAudio';
import {WaterCannon} from '../src/simulation/nativeWaterCannon';
import {NativeAudioEnvironment} from '../src/audio/native/NativeSound';
import {NativeSoundManager,type NativeBankSlots} from '../src/audio/native/NativeSoundManager';
import {BANK,SLOT} from '../src/audio/native/NativeBankLoader';

function harness(loaded=true){
 const played:any[]=[];
 const sound=()=>{const s:any={volume:0,speed:0,stopped:false,position:{x:0,y:0,z:0},setPosition(p:any){s.position={...p};},stopSound(){s.stopped=true;s.requestedStop=true;}};return s;};
 const manager:any={playSound(p:any){const s=sound();s.volume=p.volume;s.speed=p.speed;s.setPosition(p.position);played.push({...p,handle:s});return s;}};
 const bank:any={isSoundBankLoaded:()=>loaded};
 return {audio:new NativeWaterCannonAudio(manager,bank),played};
}
test('the four voices are the native slots, sounds, speeds and volumes',()=>{
 expect(CANNON_VOICES.map(v=>[v.slot,v.sound,v.speed,v.volume,v.splash])).toEqual([
  [SLOT.frontendGame,0,1.78,6,false],[SLOT.collisions,3,.5,-9,false],
  [SLOT.collisions,3,1,-3,true],[SLOT.collisions,3,.5,-9,true]]);
 expect(CANNON_ROLL_OFF).toBe(2);expect(BANK.frontendGame).toBe(59);
});
test('a firing jet starts its two voices and moves them, and stops them when it does',()=>{
 const {audio,played}=harness();
 audio.service({x:1,y:2,z:3});
 expect(played).toHaveLength(2);
 expect(played.map(p=>p.slot)).toEqual([SLOT.frontendGame,SLOT.collisions]);
 expect(played[0]).toMatchObject({sound:0,volume:6,speed:1.78,rollOff:2});
 expect(audio.snapshot()).toMatchObject({playing:2,started:2,splash:false});
 // A second service moves the same sounds rather than starting more.
 audio.service({x:4,y:5,z:6});
 expect(played).toHaveLength(2);
 expect(played[0].handle.position).toEqual({x:4,y:5,z:6});
 audio.service(undefined);
 expect(played.every(p=>p.handle.stopped)).toBe(true);
 expect(audio.snapshot().playing).toBe(0);
});
test('a splash adds its own pair at the splash point and drops them when it clears',()=>{
 const {audio,played}=harness();
 audio.setSplash({x:9,y:9,z:0});
 audio.service({x:1,y:2,z:3});
 expect(played).toHaveLength(4);
 expect(played[2]).toMatchObject({slot:SLOT.collisions,sound:3,volume:-3,speed:1});
 expect(played[3]).toMatchObject({volume:-9,speed:.5});
 expect(played[2].handle.position).toEqual({x:9,y:9,z:0});
 expect(audio.snapshot()).toMatchObject({playing:4,splash:true});
 audio.clearSplash();audio.service({x:1,y:2,z:3});
 expect(played[2].handle.stopped).toBe(true);expect(played[0].handle.stopped).toBe(false);
 expect(audio.snapshot().playing).toBe(2);
});
test('nothing plays until both banks are loaded, and a stopped sound releases its slot',()=>{
 const quiet=harness(false);
 quiet.audio.service({x:0,y:0,z:0});
 expect(quiet.played).toHaveLength(0);
 const {audio,played}=harness();
 audio.service({x:0,y:0,z:0});
 audio.updateParameters(played[0].handle,-1);
 expect(audio.snapshot().playing).toBe(1);
 // The released slot starts a fresh sound on the next service.
 audio.service({x:0,y:0,z:0});
 expect(played).toHaveLength(3);
 audio.terminate();
 expect(audio.snapshot()).toMatchObject({playing:0,splash:false});
});

function slots(){
 const sample={samples:new Float32Array(8000),sampleRate:8000,headroom:0,loopStart:0};
 const bank:NativeBankSlots={isSoundBankLoaded:()=>true,sound:()=>sample};
 const manager=new NativeSoundManager(new NativeAudioEnvironment(),bank);
 return {manager,pool:new NativeWaterCannonAudioPool(manager,bank)};
}

test('three cannons own independent jet and impact voices, with impacts posted by the preceding render',()=>{
 const {pool,manager}=slots();
 const cannons=[new WaterCannon(),new WaterCannon(),new WaterCannon()];
 const point=(i:number)=>({x:i,y:3,z:5});
 for(const [i,c] of cannons.entries()){
  c.newInput(i+1,0,point(i),{x:0,y:1,z:0});
  pool.service(i,c);
  pool.render(i,point(i+20));
 }
 expect(pool.snapshot().playing).toBe(6);
 for(const [i,c] of cannons.entries())pool.service(i,c);
 const state=pool.snapshot();
 expect(state).toMatchObject({playing:12,started:12,splash:true});
 expect(new Set(manager.sounds.filter(s=>s.inUse).map(s=>s.entity)).size).toBe(3);
 for(const [i,slot] of state.slots.entries())expect(slot).toMatchObject({playing:4,jetPosition:point(i),splashPosition:point(i+20)});
 pool.render(1,undefined);
 pool.service(1,cannons[1]);
 expect(pool.snapshot().slots.map(s=>s.playing)).toEqual([4,2,4]);
 cannons[2].newInput(4,200,point(4),{x:0,y:1,z:0});
 pool.service(2,cannons[2]);
 expect(pool.snapshot().slots[2]).toMatchObject({playing:2,jetPosition:point(4),splash:false,splashPosition:null});
 pool.terminate();
 expect(pool.snapshot()).toMatchObject({playing:0,splash:false});
});

test('the jet follows the pre-step ring cursor through wrap, then stops while older sections and a splash remain',()=>{
 const {pool}=slots(),c=new WaterCannon(),v={x:0,y:.5,z:0};
 for(let frame=0;frame<40;frame++){
  const p={x:frame,y:0,z:3};
  c.newInput(2,frame*34,p,v);
  pool.service(0,c);
  c.update(frame*34,50/30,frame,0);
  expect(pool.snapshot().slots[0].jetPosition).toEqual(p);
 }
 expect(c.sectionsCount).toBeLessThan(10);
 expect(c.used[31]).toBe(true);
 pool.render(0,{x:9,y:6,z:0});
 pool.service(0,c);
 expect(c.id).toBe(2);
 expect(pool.snapshot().slots[0]).toMatchObject({playing:2,started:4,jetPosition:null,splashPosition:{x:9,y:6,z:0}});
 c.init(1500);
 pool.service(0,c);
 expect(pool.snapshot().playing).toBe(0);
});

test('stopping a jet reserves its voice handles until the mixer reports completion',()=>{
 const {manager,pool}=slots(),c=new WaterCannon();
 const jet={x:0,y:2,z:3};
 c.newInput(1,0,jet,{x:0,y:1,z:0});
 pool.service(0,c);
 manager.service(33);
 c.update(200,1,1,0);
 pool.service(0,c);
 expect(pool.snapshot().playing).toBe(0);
 c.newInput(1,233,jet,{x:0,y:1,z:0});
 pool.service(0,c);
 expect(pool.snapshot().started).toBe(2);
 manager.service(66);manager.service(99);
 pool.service(0,c);
 expect(pool.snapshot()).toMatchObject({playing:2,started:4});
});

test('a short tap keeps the jet audible through the first 150 ms and stops after the first cursor advance',()=>{
 const {pool}=slots(),c=new WaterCannon();
 c.newInput(1,1000,{x:0,y:1,z:4},{x:0,y:.5,z:0});
 for(const now of [1000,1100,1150,1151]){
  pool.service(0,c);
  expect(pool.snapshot().playing).toBe(2);
  c.update(now,1,1,0);
 }
 pool.service(0,c);
 expect(c.used[0]).toBe(true);
 expect(pool.snapshot().playing).toBe(0);
});
