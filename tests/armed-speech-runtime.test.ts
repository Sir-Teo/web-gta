import {readFileSync} from 'node:fs';
import {afterEach,expect,test,vi} from 'vitest';
import {AudioSystem} from '../src/audio/AudioSystem';
import {scriptSpeechMp3} from '../src/audio/ScriptSpeech';
import {NATIVE_AUDIO_FRAME_MS,NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader,SLOT} from '../src/audio/native/NativeBankLoader';

const at={x:0,y:0,z:0},clip={samples:new Float32Array(22050),sampleRate:22050,headroom:0,loopStart:-1};
const settle=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

function setup(){
 const bank=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 bank.otherSound=vi.fn(async()=>clip);
 const engine=new NativeAudioEngine(bank,undefined,()=>0),time={now:7000};
 engine.speechClock=()=>time.now;
 const say=(context:number,ped:object|undefined,model:string)=>engine.scriptSpeechContext(context,at,ped,0,false,false,model);
 return {engine,bank,say,time};
}

test.each([[43,0],[65,5],[85,16],[144,22],[199,36],[207,41]])(
 'SWAT context %d uses the assigned voice and native sample %d',async(context,sound)=>{
 const {engine,say,bank}=setup(),ped={};
 expect(say(context,ped,'SWAT')).toBe(0);
 await settle();
 expect(bank.isSoundLoaded(407,sound,SLOT.speechFirst)).toBe(true);
 expect(engine.snapshot()).toMatchObject({armedComments:1,groupComments:0,swatComments:0,painCries:0});
});

test.each([[14,'lapd1',378,9],[258,'ballas1',638,124],[259,'ballas1',638,213]] as const)(
 'after-kill context %d uses the speaker’s own recording',async(context,model,id,sound)=>{
 const {say,bank}=setup();
 expect(say(context,{},'fam1')).toBe(-1);
 expect(say(context,{},model)).toBe(0);
 await settle();
 expect(bank.otherSound).toHaveBeenCalledExactlyOnceWith(id,sound);
});

test('the first silent or unknown request cannot fall back, rotate to another voice or start a cooldown',async()=>{
 const {engine,bank,say}=setup(),a={},b={};
 expect(engine.voices.assign(a,'lsv1')).toBe(656);
 expect(engine.voices.assign(b,'lsv1')).toBe(657);
 expect(say(43,undefined,'player')).toBe(-1);
 expect(say(43,{},'unknown')).toBe(-1);
 expect(say(43,{},'army')).toBe(-1);
 expect(say(43,b,'lsv1')).toBe(-1);
 expect(bank.otherSound).not.toHaveBeenCalled();
 expect(say(4,b,'lsv1')).toBe(0);
 expect(say(43,a,'lsv1')).toBe(0);
 await settle();
 expect(bank.otherSound).toHaveBeenCalledWith(657,11);
 expect(bank.otherSound).toHaveBeenCalledWith(656,84);
 expect(engine.snapshot()).toMatchObject({gangComments:1,armedComments:1});
});

test('army speech shares cooldowns globally and remembers phrases across a change of body',async()=>{
 const {engine,say,time,bank}=setup(),guard={},replacement={};
 time.now=2999;
 expect(say(85,guard,'army')).toBe(-1);
 time.now=3000;
 expect(say(85,guard,'army')).toBe(0);
 await settle();
 expect(bank.otherSound).toHaveBeenCalledWith(365,18);
 engine.stopPedSpeech(guard);
 engine.transferPedSpeech(guard,replacement);
 time.now=10000;
 expect(say(85,{},'fam1')).toBe(-1);
 time.now=10001;
 expect(say(85,replacement,'army')).toBe(1);
 await settle();
 expect(bank.otherSound).toHaveBeenCalledWith(365,19);
 expect(engine.armedComments).toBe(2);
});

test('CJ reserves his own slot for the 3500 ms reply and falls back from unavailable mood 6 to mood 0',async()=>{
 const {engine,bank,time,say}=setup();
 engine.playerMood=()=>6;
 const start=vi.fn(()=>()=>{});
 engine.startSpeechFace=start;
 const tick=()=>engine.frame(NATIVE_AUDIO_FRAME_MS,()=>({camera:engine.env.camera,vehicles:[]}));
 expect(say(44,{},'lvpd1')).toBe(-1);
 expect(engine.scriptSpeechContext(44,at,undefined,0,false,false,undefined,3500)).toBe(0);
 await settle();
 expect(bank.isSoundLoaded(690,8,25)).toBe(true);
 time.now=10499;tick();
 expect(engine.pedTalking()).toBe(true);
 expect(engine.pedSpeechPlaying()).toBe(false);
 expect(engine.armedComments).toBe(0);
 expect(start).not.toHaveBeenCalled();
 time.now=10500;tick();
 expect(engine.armedComments).toBe(1);
 expect(engine.pedSpeechPlaying()).toBe(true);
 expect(start).toHaveBeenCalledWith(undefined);
});

test('all armed packs resolve native IDs to the exact compressed clip before decoding',async()=>{
 const bank=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 vi.spyOn(NativeBankLoader,'open').mockResolvedValue(bank);
 const bytes=(path:string)=>new Uint8Array(readFileSync('public/play/audio/'+path));
 vi.stubGlobal('fetch',async(url:URL)=>{
  const path=url.pathname.slice(1);
  return path.startsWith('armed-')?new Response(bytes(path)):new Response(null,{status:404});
 });
 const audio=new AudioSystem();
 expect(await audio.loadNativeAudio('https://game.test/')).toBe(true);
 const decodeAudioData=vi.fn(async(_bytes:ArrayBuffer)=>({sampleRate:clip.sampleRate,getChannelData:()=>clip.samples}));
 Object.assign(audio,{context:{decodeAudioData}});
 // 365 has two sounds in each of 65, 85 and 144. 650 has five in each.
 for(const [pack,id,sound,packed] of [['armed-emergency',365,27,5],['armed-gangs',650,286,10],['armed-player',690,8,0],
  ['armed-emergency',378,9,0],['armed-gangs',638,124,21],['armed-gangs',638,213,35]] as const){
  const expected=scriptSpeechMp3(bytes(pack+'/bank-'+id+'.bin'),packed)!;
  expect(await bank.otherSound!(id,sound)).toEqual(clip);
  expect(Buffer.from(decodeAudioData.mock.calls.at(-1)![0]).equals(expected)).toBe(true);
 }
});
