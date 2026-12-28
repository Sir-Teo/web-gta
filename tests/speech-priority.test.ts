import {expect,test} from 'vitest';
import {NativeAudioEngine} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {readPedsIde} from '../src/assets/pedGroups';
import {readFileSync} from 'node:fs';

const at={x:0,y:0,z:0};
function fixture(){
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 loader.otherSound=async()=>({samples:new Float32Array(1000),sampleRate:22050,headroom:0,loopStart:-1});
 const engine=new NativeAudioEngine(loader,undefined,()=>0),ped={};
 engine.speechClock=()=>7000;
 const scene={camera:at,pendingModels:0,underwaterness:0,busted:false,widescreen:false,gfd:false};
 engine.speechScene=()=>scene;
 return {engine,ped,scene};
}

test('peds.ide distinguishes voice families from civilian type',()=>{
 const records=readPedsIde(readFileSync('public/play/world/files/data/peds.ide','latin1'));
 expect(records.get('wmybell')).toMatchObject({pedType:'CIVMALE',audioType:'PED_TYPE_GFD'});
 expect(records.get('wmybu')).toMatchObject({pedType:'CIVMALE',audioType:'PED_TYPE_GEN'});
});

test('global startup deadlines use game time, leave pain and scripted lines alone and restart on world load',()=>{
 const {engine,ped}=fixture();
 let now=0;
 engine.speechClock=()=>now;
 const clerk=()=>engine.scriptSpeechContext(333,at,ped,1,true,true,'wmyammo');
 expect(clerk()).toBe(-1);
 expect(engine.scriptSpeechContext(344,at,undefined,0)).toBe(0);
 expect(engine.scriptPedLine(5809,at,{})).toBe(true);
 now=2999;
 for(let i=0;i<10;i++)engine.frame(34,()=>({camera:engine.env.camera,vehicles:[]}));
 expect(clerk()).toBe(-1);
 now=3000;
 expect(clerk()).toBe(0);
 engine.stopPedSpeech(ped);
 expect(engine.scriptSpeechContext(333,at,{},1,false,false,'wmyammo')).toBe(-1);
 now=5000;
 expect(clerk()).toBe(-1);
 now=5001;
 expect(clerk()).toBe(1);
 engine.clearPedSpeech();
 now=8000;
 expect(clerk()).toBe(-1);
 now=8001;
 expect(clerk()).toBe(0);
});

test('shelf and checkout draw independent global deadlines up to seven seconds',()=>{
 const loader=new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array());
 let highAt=-1,draws=0,now=0;
 const engine=new NativeAudioEngine(loader,undefined,()=>draws++===highAt ? .99999 : 0);
 engine.speechClock=()=>now;
 highAt=draws+189;
 engine.clearPedSpeech();
 now=2999;
 expect(engine.shopComment({},'bmybu','shelf',at)).toBe(false);
 now=3000;
 expect(engine.shopComment({},'bmybu','shelf',at)).toBe(true);
 now=6999;
 expect(engine.shopComment({},'bmybu','checkout',at)).toBe(false);
 now=7000;
 expect(engine.shopComment({},'bmybu','checkout',at)).toBe(true);
});

test('all context lines respect the camera, including forced ones, without consuming slots or cooldown',()=>{
 const {engine,scene,ped}=fixture();
 scene.camera={...at,z:40.01};
 expect(engine.scriptSpeechContext(344,at,ped,1,true,true)).toBe(-1);
 expect(engine.shopComment({},'bmybu','shelf',at)).toBe(false);
 scene.camera.z=40;
 expect(engine.scriptSpeechContext(344,at,ped,1,true,true)).toBe(0);
 expect(engine.shopComment({},'bmybu','shelf',at)).toBe(true);
});

test('widescreen admits CJ and GFD contexts until busted, and the drowning cry requires an underwater camera',()=>{
 const {engine,scene,ped}=fixture();
 scene.widescreen=true;
 expect(engine.scriptSpeechContext(344,at,ped,1,true,true)).toBe(-1);
 scene.gfd=true;scene.busted=true;
 expect(engine.scriptSpeechContext(333,at,ped,1,true,true,'wmyammo')).toBe(-1);
 scene.widescreen=false;
 expect(engine.scriptSpeechContext(344,at,undefined,0)).toBe(-1);
 scene.busted=false;scene.widescreen=true;
 expect(engine.scriptSpeechContext(333,at,ped,1,true,true,'wmyammo')).toBe(0);
 scene.gfd=false;
 scene.underwaterness=.499;
 expect(engine.scriptSpeechContext(357,at,undefined,0)).toBe(-1);
 scene.underwaterness=.5;
 expect(engine.scriptSpeechContext(357,at,undefined,0)).toBe(0);
});

test('ordinary speech defers after five pending models, priority lines defer at sixteen with a driver attached',()=>{
 const {engine,scene,ped}=fixture();
 scene.pendingModels=6;
 expect(engine.scriptSpeechContext(344,at,ped,1)).toBe(-1);
 expect(engine.shopComment({},'bmybu','shelf',at)).toBe(false);
 expect(engine.scriptSpeechContext(344,at,ped,1,true)).toBe(0);
 scene.pendingModels=5;
 expect(engine.shopComment({},'bmybu','shelf',at)).toBe(true);
 engine.startRadio(400,0,12,1);
 engine.tuneRadio(1);
 engine.stopRadio(500,12,1);
 expect(engine.startRadio(481,1000,12,1)).toBe(false);
 scene.pendingModels=16;
 expect(engine.scriptSpeechContext(353,at,undefined,0)).toBe(-1);
 scene.pendingModels=15;
 expect(engine.scriptSpeechContext(353,at,undefined,0)).toBe(0);
 engine.stopPedSpeech();
 engine.stopRadio(1500,12,1);
 scene.pendingModels=16;
 expect(engine.scriptSpeechContext(354,at,undefined,0)).toBe(0);
 // Leaving a vehicle without a station must preserve the last one that played.
 engine.startRadio(404,2000,12,1);
 expect(engine.radio).toBe('K-Jah West');
});

test('the widescreen check precedes pain interruption while streaming and distance follow it',()=>{
 const {engine,scene,ped}=fixture();
 expect(engine.scriptPedLine(5809,at,ped)).toBe(true);
 scene.widescreen=true;
 expect(engine.scriptSpeechContext(344,at,ped,1)).toBe(-1);
 expect(engine.pedTalking(ped)).toBe(true);
 scene.widescreen=false;scene.pendingModels=6;
 expect(engine.scriptSpeechContext(344,at,ped,1)).toBe(-1);
 expect(engine.pedTalking(ped)).toBe(false);
 scene.pendingModels=0;
 expect(engine.scriptSpeechContext(344,at,ped,1)).toBe(0);
 expect(engine.scriptSpeechContext(358,at,undefined,0)).toBe(0);
 scene.camera={...at,x:50};
 expect(engine.scriptSpeechContext(353,at,undefined,0)).toBe(-1);
 expect(engine.pedTalking()).toBe(false);
 expect(engine.pedTalking(ped)).toBe(true);
});
