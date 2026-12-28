import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {afterEach,expect,test,vi} from 'vitest';
import {AudioSystem} from '../src/audio/AudioSystem';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {conversationSpeech} from '../src/audio/native/conversationSpeech';
import voices from '../src/audio/native/conversationVoices.json';

const loader=()=>new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
const clip={samples:new Float32Array(128),sampleRate:22050,headroom:0,loopStart:-1};
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

// SHA-256 over the original APK MP3s in native bank and sound order.
for(const [folder,base,limit,count,hash] of [
 ['conversation-gen',429,638,167,'734d2970bca43f0e03b8bc3a7d4c84928192c04fb09c52205bcbd783a90b3514'],
 ['conversation-gfd',411,429,19,'3644bda744aeb0f9031b436f92a06bd0f875e94bf50c4844722a2279169065ef'],
 ['conversation-player',690,710,163,'e63abfed648988624422f7286cf1b3becbd47b8a4de6ee7a86df7d100fa19cc7'],
] as const)test(folder+' resolves every native sound to the original recording at the decoder',async()=>{
 const bank=loader(),audio=new AudioSystem(),digest=createHash('sha256');
 vi.spyOn(NativeBankLoader,'open').mockResolvedValue(bank);
 vi.stubGlobal('fetch',async(url:URL)=>{
  const path=url.pathname.slice(1);
  if(!path.startsWith(folder+'/'))return new Response(null,{status:404});
  return new Response(new Uint8Array(readFileSync('public/play/audio/'+path)));
 });
 expect(await audio.loadNativeAudio('https://game.test/')).toBe(true);
 const decodeAudioData=vi.fn(async(bytes:ArrayBuffer)=>{
  digest.update(new Uint8Array(bytes));
  return {sampleRate:clip.sampleRate,getChannelData:()=>clip.samples};
 });
 Object.assign(audio,{context:{decodeAudioData}});
 for(const [key,contexts] of Object.entries(voices.ranges)){
  const id=Number(key);
  if(id<base||id>=limit)continue;
  const selected=new Set<number>();
  for(const [first,last] of Object.values(contexts))for(let n=first;n<=last;n++)selected.add(n);
  const ids=[...selected].sort((a,b)=>a-b);
  for(let i=0;i<ids.length;i++){
   expect(conversationSpeech.index(id,ids[i])).toBe(i);
   expect(await bank.otherSound!(id,ids[i])).toEqual(clip);
  }
 }
 expect(decodeAudioData).toHaveBeenCalledTimes(count);
 expect(digest.digest('hex')).toBe(hash);
});

test('CJ selects the requested answer in his current mood, then uses the normal fallback order',()=>{
 const pick=(id:number,mood:number,variant=0)=>conversationSpeech.voiceBank(id,mood,()=>variant);
 expect(pick(77,0)).toBe(690);
 expect(pick(78,0)).toBe(700);
 expect(pick(78,4,.75)).toBe(699);
 expect(pick(249,9)).toBe(708);
 expect(pick(250,6,.75)).toBe(701);
 expect(pick(192,5)).toBeUndefined();
});

test('a silent node never borrows a speaker, starts a cooldown or plays a substitute',async()=>{
 const bank=loader();
 bank.otherSound=vi.fn(async()=>clip);
 const engine=new NativeAudioEngine(bank,undefined,()=>0);
 let now=7000;
 engine.speechClock=()=>now;
 const say=(id:number,model?:string)=>engine.scriptSpeechContext(id,{x:0,y:0,z:0},model?{}:undefined,0,false,false,model);
 expect(say(318,'CROGRL3')).toBe(-1);
 expect(say(320,'GANGRL1')).toBe(-1);
 expect(say(319,'GANGRL3')).toBe(-1);
 expect(say(192)).toBe(-1);
 expect(say(77,'BMYDRUG')).toBe(-1);
 expect(bank.otherSound).not.toHaveBeenCalled();
 expect(say(319,'COPGRL2')).toBe(0);
 expect(say(192,'HMYDRUG')).toBe(0);
 expect(say(78)).toBe(0);
 await vi.waitFor(()=>expect(engine.conversationComments).toBe(3),{interval:1});
 now=14000;
 expect(say(192,'BIKDRUG')).toBe(-1);
 now++;
 expect(say(192,'BIKDRUG')).toBe(0);
 await vi.waitFor(()=>expect(engine.conversationComments).toBe(4),{interval:1});
 expect(vi.mocked(bank.otherSound).mock.calls).toEqual([[411,197],[498,130],[700,94],[439,137]]);
 expect(engine.snapshot()).toMatchObject({dealerComments:0,clerkComments:0,shopComments:0,painCries:0});
});
