import {beforeAll,expect,onTestFinished,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {NativeAudioEngine,NATIVE_AUDIO_FRAME_MS} from '../src/audio/native/NativeAudioEngine';
import {NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {findMostFavoriteRadioStation} from '../src/audio/native/NativeRadioTrackManager';
import {Progression} from '../src/simulation/Progression';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponInventory} from '../src/weapons/Inventory';

beforeAll(async()=>RAPIER.init());
function fixture(data?:unknown){
 const sim=new Simulation();onTestFinished(()=>sim.dispose());
 let raw=data===undefined?'':JSON.stringify({version:1,radioListenTimes:data});
 const storage={getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value;}};
 const load=()=>new Progression(new WeaponInventory(),sim,storage);
 const radio=(progress:Progression)=>{
  const engine=new NativeAudioEngine(new NativeBankLoader({version:1,packageSha256:'',banks:[]},async()=>new Uint8Array()));
  const times=engine.radioTracks.listenTimes;
  progress.bindRadioStats(times);
  const listen=(id:number,frames:number)=>{
   engine.startRadio(400,0,12,1);
   engine.retuneRadio(id);
   for(let i=0;i<frames;i++)engine.frame(NATIVE_AUDIO_FRAME_MS,()=>({camera:engine.env.camera,vehicles:[]}));
   engine.stopRadio(0,12,1);
  };
  return {listen,times,favourite:()=>findMostFavoriteRadioStation(times)};
 };
 return {load,radio};
}

test('the preferred station survives a save before audio starts, then changes as listening accumulates',()=>{
 const {load,radio}=fixture();
 const a=load(),first=radio(a);
 first.listen(8,30);first.listen(3,15);
 expect(first.favourite()).toBe(8);
 expect(a.save()).toBe(true);
 expect(load().save()).toBe(true);
 const b=load(),second=radio(b);
 expect(second.times[8]).toBe(1000);expect(second.times[3]).toBe(500);
 second.listen(3,15);
 expect(second.favourite()).toBe(3);
 expect(b.save()).toBe(true);
 const last=radio(load());
 expect(last.favourite()).toBe(3);expect(last.times[3]).toBe(1000);
});

test.each([[13,200],[15,300],[14,-1],[14,.5],[14,2**31]])('invalid station history (%i slots, %f ms) cannot bias tuning',(n,value)=>{
 const times=new Array(n).fill(0);times[3]=5000;times[4]=value;
 const {load,radio}=fixture(times);
 expect(radio(load()).times).toEqual(new Array(14).fill(0));
});
