import {expect,test} from 'vitest';
import {NATIVE_AUDIO_FRAME_MS,NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {CarEntry} from '../src/simulation/CarEntry';

const settle=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const clip={samples:new Float32Array(22050),sampleRate:22050,headroom:0,loopStart:-1};
function setup(random=()=>0){
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 loader.otherSound=async()=>clip;
 const engine=new NativeAudioEngine(loader,undefined,random);
 const at={x:1,y:2,z:3},clock={now:7000};
 const scene={camera:at,pendingModels:0,widescreen:false,busted:false,underwaterness:0,gfd:false};
 const starts:(object|undefined)[]=[],stops:(object|undefined)[]=[];
 engine.startSpeechFace=who=>{starts.push(who);return ()=>{stops.push(who);};};
 engine.speechScene=()=>scene;
 engine.speechClock=()=>clock.now;
 engine.playerMood=()=>4;
 const tick=()=>engine.frame(NATIVE_AUDIO_FRAME_MS,()=>({camera:engine.env.camera,vehicles:[]}));
 const say=(id:number,ped?:object,delay=id===125||id===126?2500:0,model='fam1')=>
  engine.scriptSpeechContext(id,at,ped,ped?1:0,false,false,ped?model:undefined,delay);
 const holdFirstBank=()=>{
  let release!:()=>void;
  const held=new Promise<void>(resolve=>{release=resolve;});
  loader.otherSound=async bank=>{if(bank===650)await held;return clip;};
  return release;
 };
 return {engine,loader,clock,scene,starts,stops,at,tick,say,holdFirstBank};
}

test('a loaded reply reserves its slot during a pause and starts talking visibly at 2500 game ms',async()=>{
 const {engine,loader,clock,starts,tick,say}=setup(),ped={};
 expect(say(126,ped)).toBe(0);
 expect(engine.pedTalking(ped)).toBe(true);
 await settle();
 expect(loader.isSoundLoaded(650,275,20)).toBe(true);
 engine.manager.paused=true;
 for(let i=0;i<90;i++)tick();
 engine.manager.paused=false;
 clock.now=9499;tick();
 expect(engine.pedSpeechPlaying(ped)).toBe(false);
 expect(engine.groupComments).toBe(0);
 expect(starts).toEqual([]);
 clock.now=9500;tick();tick();
 expect(engine.pedSpeechPlaying(ped)).toBe(true);
 expect(engine.groupComments).toBe(1);
 expect(starts).toEqual([ped]);
});

test('a late bank plays on arrival without adding another reply delay',async()=>{
 const {engine,clock,starts,tick,say,holdFirstBank}=setup(),ped={};
 const release=holdFirstBank();
 expect(say(125,ped)).toBe(0);
 clock.now=12000;tick();
 expect(engine.pedTalking(ped)).toBe(true);
 expect(engine.pedSpeechPlaying(ped)).toBe(false);
 expect(starts).toEqual([]);
 release();await settle();tick();
 expect(engine.pedSpeechPlaying(ped)).toBe(true);
 expect(starts).toEqual([ped]);
 expect(engine.groupComments).toBe(1);
});

test.each(['vehicle removal','wreck','fatal shot','crowd shutdown','failed exit','rejected exit'])('a passenger cannot start a delayed answer after %s',async reason=>{
 const {engine,clock,say,tick,starts}=setup(),ped={},speaker={};
 const sim={world:{castRay:()=>null,intersectionWithShape:()=>null},playerCollider:{setEnabled:()=>{}}};
 const entry=new CarEntry(sim as any,{slot:()=>undefined} as any);
 const origin=()=>({x:0,y:0,z:0});
 const car={disposed:false,wrecked:false,occupied:true,seat:origin,heading:()=>0,canStepOut:()=>false,speed2D:()=>0,
  assets:{handling:{values:{seatOffset:.3}}},worldPoint:()=>({x:1,y:1,z:0}),
  car:{nativeFramePosition:origin,body:{translation:origin,linvel:origin,rotation:()=>({x:0,y:0,z:0,w:1})}}};
 entry.car=car as any;entry.phase='seated';
 entry.onPassengerVoiceEnd=who=>engine.stopPedSpeech(who);
 entry.crowd={followers:()=>[],boardPassenger:()=>undefined,spawnPassenger:async()=>{
  if(reason==='rejected exit')throw new Error('Passenger streaming failed');
  return false;
 }};
 expect(say(126,ped)).toBe(0);
 engine.transferPedSpeech(ped,speaker);
 entry.passengers.push({modelRef:'FAM1',seat:1,follow:true,keep:{speaker,health:100,slot:0}});
 entry.stepPassengers(0);
 await settle();
 expect(engine.pedTalking(speaker)).toBe(true);
 if(reason==='fatal shot'){
  expect(entry.passengerShot(entry.car!,1,1000,false)).toBe('killed');
 }else if(reason==='wreck'){
  car.wrecked=true;
  entry.wreckPassengers(car,()=>{});
 }else{
  // DELETE_CAR cancels the driver task and disposes the vehicle before
  // the next passenger step. Audio may run immediately after that step.
  entry.cancel();
  if(reason==='vehicle removal')car.disposed=true;
  entry.stepPassengers(1/60);
  if(!car.disposed){
   expect(engine.pedTalking(speaker)).toBe(true);
   if(reason==='crowd shutdown')entry.crowd=undefined;
   entry.stepPassengers(1);
   await settle();
  }
 }
 clock.now=9500;tick();
 expect(engine.groupComments).toBe(0);
 expect(engine.pedTalking(speaker)).toBe(false);
 expect(starts).toEqual([]);
 expect(entry.ridingFollowers()).toBe(0);
});

test.each(['loading','waiting'])('cancel a %s reply, reuse its slot and reject stale audio',async phase=>{
 const {engine,loader,clock,at,tick,say,holdFirstBank,starts}=setup(),first={},replacement={};
 const release=phase==='loading'?holdFirstBank():undefined;
 expect(say(126,first)).toBe(0);
 for(let i=0;i<4;i++)expect(engine.scriptPedLine(5809+i,at,{})).toBe(true);
 await settle();
 expect(loader.isSoundLoaded(650,275,20)).toBe(phase==='waiting');
 expect(engine.scriptPedLine(5815,at,replacement)).toBe(false);
 starts.length=0;
 engine.stopPedSpeech(first);
 expect(engine.pedTalking(first)).toBe(false);
 clock.now=7500;
 expect(say(125,replacement,2500,'fam3')).toBe(0);
 await settle();
 release?.();await settle();
 expect(loader.isSoundLoaded(654,291,20)).toBe(true);
 clock.now=9500;tick();
 expect(engine.pedTalking(replacement)).toBe(true);
 expect(engine.groupComments).toBe(0);
 expect(starts).toEqual([]);
 clock.now=10000;tick();
 expect(engine.groupComments).toBe(1);
 expect(starts[0]).toBe(replacement);
 expect(engine.pedSpeechPlaying(first)).toBe(false);
});

test.each([125,126,127])('context %i interrupts ordinary speech and survives pain and further requests',async id=>{
 const {engine,say,clock,tick,starts,stops}=setup(),ped=id===127?undefined:{};
 expect(say(ped?92:150,ped)).toBe(0);
 await settle();
 expect(engine.pedSpeechPlaying(ped)).toBe(true);
 expect(say(id,ped)).toBe(0);
 expect(stops).toEqual([ped]);
 expect(say(344,ped)).toBe(-1);
 await settle();
 clock.now=9500;tick();
 expect(engine.pedSpeechPlaying(ped)).toBe(true);
 expect(say(344,ped)).toBe(-1);
 expect(say(id===127?127:id===125?126:125,ped)).toBe(-1);
 expect(engine.pedSpeechPlaying(ped)).toBe(true);
 expect(starts).toEqual([ped,ped]);
 expect(engine.painCries).toBe(0);
});

test('the join request can interrupt a high fall, while other pain is protected',async()=>{
 const {engine,say}=setup();
 expect(say(358)).toBe(0);
 expect(say(127)).toBe(0);
 const ped={};
 expect(say(344,ped)).toBe(0);
 expect(say(126,ped)).toBe(-1);
 await settle();
 expect(engine.painCries).toBe(1);
 expect(engine.groupComments).toBe(1);
});

test('recruitment has streaming priority while widescreen still suppresses the follower',()=>{
 const {engine,scene,say}=setup(),ped={};
 engine.startRadio(481,0,12,1);
 scene.pendingModels=16;
 expect(say(127)).toBe(-1);
 expect(say(126,ped)).toBe(-1);
 scene.pendingModels=15;
 scene.widescreen=true;
 expect(say(127)).toBe(0);
 expect(say(125,ped)).toBe(-1);
 scene.widescreen=false;
 expect(say(92,ped)).toBe(-1);
 expect(say(126,ped)).toBe(0);
 engine.stopRadio(1,12,1);
 scene.pendingModels=16;
 expect(say(125,{})).toBe(0);
});

test.each([[0,1],[.99999,1000]])('global cooldown starts when requested, with random %f adding %i ms',(random,jitter)=>{
 const {clock,engine,say}=setup(()=>random),first={},second={};
 expect(say(126,first)).toBeGreaterThanOrEqual(0);
 expect(say(125,{},2500,'fam3')).toBeGreaterThanOrEqual(0);
 expect(say(127)).toBeGreaterThanOrEqual(0);
 engine.stopPedSpeech();
 clock.now=7000+1000+jitter-1;
 expect(say(127)).toBe(-1);
 clock.now++;
 expect(say(127)).toBeGreaterThanOrEqual(0);
 clock.now=7000+1500+jitter-1;
 expect(say(126,second)).toBe(-1);
 clock.now++;
 expect(say(126,second)).toBeGreaterThanOrEqual(0);
 expect(engine.pedTalking(first)).toBe(true);
 expect(engine.pedSpeechPlaying(first)).toBe(false);
 expect(say(126,first)).toBe(-1);
});
