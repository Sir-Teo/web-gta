import {expect,test} from 'vitest';
import {casinoSoundIndex,cjGangGroup} from '../src/audio/native/casinoSpeech';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';

test('one companion needs a Families affiliation or a matching story voice',()=>{
 const other={families:false,model:'male01'};
 expect(cjGangGroup([])).toBe(false);
 expect(cjGangGroup([other])).toBe(false);
 expect(cjGangGroup([other,other])).toBe(true);
 expect(cjGangGroup([{families:true}])).toBe(true);
 for(const model of ['RYDER','sweet','smoke'])expect(cjGangGroup([{families:false,model}])).toBe(true);
});

test('the player reserves his own slot and times casino wins and losses independently',async()=>{
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 loader.otherSound=async()=>({samples:new Float32Array(1200),sampleRate:22050,headroom:0,loopStart:-1});
 const engine=new NativeAudioEngine(loader,undefined,()=>0),at={x:0,y:0,z:0};
 let now=2999,mood=4;
 engine.speechClock=()=>now;
 engine.playerMood=()=>mood;
 const say=(id:number)=>engine.scriptSpeechContext(id,at,undefined,0);
 expect(say(100)).toBe(-1);
 now=3000;
 expect(engine.scriptSpeechContext(100,at,{},1,false,false,'wmyammo')).toBe(-1);
 expect(engine.scriptPedLine(5809,at,{})).toBe(true);
 expect(say(100)).toBe(0);
 expect(say(101)).toBe(-1);
 const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
 await settle();
 expect(loader.isSoundLoaded(698,44,25)).toBe(true);
 expect(casinoSoundIndex(698,44)).toBe(4);
 expect(engine.casinoComments).toBe(1);
 expect(engine.dealerComments).toBe(1);
 engine.stopPedSpeech();
 mood=5;
 expect(say(101)).toBe(0);
 await settle();
 expect(loader.isSoundLoaded(700,43,25)).toBe(true);
 expect(casinoSoundIndex(700,43)).toBe(0);
 expect(casinoSoundIndex(700,42)).toBeUndefined();
 expect(casinoSoundIndex(700,49)).toBeUndefined();
 expect(engine.casinoComments).toBe(2);
 engine.stopPedSpeech();
 now=10000;
 expect(say(100)).toBe(-1);
 now=10001;
 expect(say(100)).toBe(0);
});
