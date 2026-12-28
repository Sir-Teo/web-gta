import {readFileSync} from 'node:fs';
import {describe,expect,it,vi} from 'vitest';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {mobileDrawFov} from '../src/render/cameraProjection';
import type {ScmWorldCommands} from '../src/engine/ScmThread';
import {AmbientAircraft,ambientAircraftBeyondRange,flyoverTarget,nextAmbientAircraft,
 type AircraftPopulation,type FlyoverCandidate} from '../src/simulation/ambientAircraft';

const base:AircraftPopulation={
 area:0,cutsceneRunning:false,cutsceneProcessing:false,dontCreateCivilians:false,
 camera:[0,0,0],region:0,oldWeather:0,newWeather:0,wanted:0,
 gangArea:false,onMission:false,riots:false,count:0,interceptors:0,
};
const select=(overrides:Partial<AircraftPopulation>,ms:number,draw=0,last=0)=>
 nextAmbientAircraft({...base,...overrides},ms,last,()=>draw);

describe('CPlane::DoPlaneGenerationAndRemoval',()=>{
 it('samples frame 30 of 32 and keeps an outstanding request across pauses and fresh exclusions',()=>{
  const rand=vi.fn(()=>3),manager=new AmbientAircraft(rand);
  for(let i=0;i<30;i++)expect(manager.step(i,130000,true,base)).toBeUndefined();
  expect(rand).not.toHaveBeenCalled();
  expect(manager.step(30,130000,true,base)).toBeUndefined();
  expect(manager.pendingModel).toBe(512);
  expect(manager.step(31,130001,true,base)).toBeUndefined();
  expect(manager.step(62,131000,false,base)).toBeUndefined();
  expect(manager.step(94,132000,true,{...base,area:1})).toBeUndefined();
  expect(manager.step(126,133000,true,{...base,cutsceneRunning:true})).toBeUndefined();
  expect(manager.step(158,134000,true,{...base,dontCreateCivilians:true})).toBeUndefined();
  expect(manager.lastGeneration).toBe(0);
  const restricted:AircraftPopulation={...base,count:5,cutsceneProcessing:true,camera:[-1073,-675,50]};
  expect(manager.step(190,135000,true,restricted)).toBe(512);
  expect(manager.step(222,136000,true,restricted)).toBe(512);
  expect(rand).toHaveBeenCalledTimes(1);
  manager.published(136000);
  expect(manager.lastGeneration).toBe(136000);
  expect(manager.pendingModel).toBeUndefined();
  manager.step(254,256000,true,base);
  expect(manager.pendingModel).toBeUndefined();
  manager.step(286,256001,true,base);
  expect(manager.pendingModel).toBe(512);
 });
 it('updates the idle clock on inner exclusions only, including a fifth aircraft',()=>{
  const manager=new AmbientAircraft();
  manager.step(30,140000,true,{...base,count:4});
  expect(manager.lastGeneration).toBe(0);
  manager.step(62,141000,true,{...base,count:5});
  expect(manager.lastGeneration).toBe(141000);
  manager.step(94,142000,true,{...base,cutsceneProcessing:true});
  expect(manager.lastGeneration).toBe(142000);
  manager.step(126,143000,true,{...base,camera:[-1073,-675,50]});
  expect(manager.lastGeneration).toBe(143000);
  manager.step(158,144000,true,{...base,area:1});
  expect(manager.lastGeneration).toBe(143000);
  expect(manager.pendingModel).toBeUndefined();
 });
 it('selects interceptors first and limits mission 59 to one at four stars and two at five',()=>{
  const air={count:4,aircraftModel:593,wanted:4,riots:true,newWeather:19,onMission:true};
  expect(select(air,60000)).toBeUndefined();
  expect(select(air,60001)).toBe(520);
  expect(select({...air,wanted:3},60001)).toBeUndefined();
  expect(select({...air,interceptors:1},60001)).toBeUndefined();
  expect(select({...air,wanted:5,interceptors:1},60001)).toBe(520);
  expect(select({...air,wanted:6,interceptors:2},60001)).toBeUndefined();
  for(const aircraftModel of [577,592,undefined])expect(select({...air,aircraftModel},60001)).toBeUndefined();
 });
 it('uses unsigned addition before comparing the millisecond clock',()=>{
  const last=0xffffffff-119999;
  expect(select({},0,0,last)).toBeUndefined();
  expect(select({},1,0,last)).toBe(476);
  expect(select({},last,0,last)).toBe(476);
 });
 it('uses the rural eight-way draw in regions 0 and 4 ahead of police flyovers',()=>{
  expect(select({},120000)).toBeUndefined();
  for(const region of [0,4]){
   const opts={region,riots:true,gangArea:true};
   expect(Array.from({length:8},(_,i)=>select(opts,120001,i+8))).toEqual([476,476,476,512,512,511,511,476]);
  }
 });
 it('requires a clear region and player vehicle appearance for small and large civilian aircraft',()=>{
  for(const region of [0,1]){
   for(const exclusion of [{count:1},{oldWeather:19},{newWeather:19},{vehicleAppearance:3},{vehicleAppearance:5}])
    expect(select({region,...exclusion},400000)).toBeUndefined();
  }
  for(const region of [1,2,3]){
   expect(select({region},200000)).toBeUndefined();
   expect(select({region},200001,2)).toBe(577);
   expect(select({region},200001,3)).toBe(592);
   expect(select({region,camera:[1522,-1237,50]},200001)).toBeUndefined();
  }
 });
 it('requires the gang cooldown off mission, while riots bypass that branch but still require an empty pool',()=>{
  const gang={region:1,gangArea:true};
  expect(select(gang,350000)).toBeUndefined();
  expect(select({...gang,oldWeather:19},350001)).toBe(497);
  expect(select({...gang,onMission:true},350001)).toBeUndefined();
  const riot={...gang,onMission:true,riots:true,oldWeather:19};
  expect(select(riot,0)).toBe(497);
  expect(select({...riot,count:1},500000)).toBeUndefined();
 });
});

it('DESERT6 0923 removes aircraft only on shutdown and mission retirement restores generation',()=>{
 const scm=readFileSync('public/play/world/files/scripts/main.scm');
 const off=scm.subarray(1980837,1980841),on=scm.subarray(1981426,1981430);
 expect([...off]).toEqual([0x23,9,4,0]);
 expect([...on]).toEqual([0x23,9,4,1]);
 const removeAmbientAircraft=vi.fn();
 const {runtime}=ScmRuntime.load(scm,{removeAmbientAircraft,fade(){}} as ScmWorldCommands);
 runtime.start(0,[],{mission:true,space:Uint8Array.from([
  ...off,...off,1,0,4,0, // WAIT 0
  ...on,1,0,4,0,
  ...off,1,0,4,0,
  0x4e,0,
 ])});
 expect(runtime.game.ambientPlanes).toBe(true);
 for(const [time,enabled,count] of [[33,false,1],[66,true,1],[99,false,2],[132,true,2]] as const){
  runtime.process(time,33);
  expect(runtime.game.ambientPlanes).toBe(enabled);
  expect(removeAmbientAircraft).toHaveBeenCalledTimes(count);
 }
 expect(runtime.missionRunning).toBe(false);
});

describe('aircraft removal and flyover targeting',()=>{
 it('compares strict XY distance against FOV-scaled range with minimum 170, exempting mission 59',()=>{
  for(const [range,limit] of [[150,148.75],[255,223.125],[360,315]]){
   expect(ambientAircraftBeyondRange(0,limit,range,36,0,70)).toBe(false);
   expect(ambientAircraftBeyondRange(limit,.5,range,36,0,70)).toBe(true);
   expect(ambientAircraftBeyondRange(0,limit*2,range,39,0,35)).toBe(false);
   expect(ambientAircraftBeyondRange(0,limit*2+1,range,39,0,35)).toBe(true);
  }
  expect(ambientAircraftBeyondRange(9999,9999,360,59,-1,70)).toBe(false);
 });
 it('uses the mobile aspect correction for first-frame removal at wide and fixed lenses',()=>{
  const normal=mobileDrawFov(70,4/3),wide=mobileDrawFov(70,16/9),zoom=mobileDrawFov(50,16/9);
  expect([normal,wide,zoom]).toEqual([70,81.00010681152344,61.00010681152344]);
  expect(ambientAircraftBeyondRange(140,0,150,36,0,normal)).toBe(false);
  expect(ambientAircraftBeyondRange(140,0,150,36,0,wide)).toBe(true);
  expect(ambientAircraftBeyondRange(340,0,360,36,0,zoom)).toBe(false);
 });
 it('replaces the base range with 70 m only below the camera front threshold',()=>{
  expect(ambientAircraftBeyondRange(106,0,255,38,Math.fround(-.9),70)).toBe(false);
  expect(ambientAircraftBeyondRange(105,0,255,38,-.901,35)).toBe(false);
  expect(ambientAircraftBeyondRange(106,0,255,38,-.901,35)).toBe(true);
 });
 it('chooses the nearest planar candidate facing the player in 3D, retaining the highest pool slot on ties',()=>{
  const candidates:FlyoverCandidate<string>[]=[
   {entity:'low',slot:1,position:[0,5,0],forward:[0,-1,0]},
   {entity:'high',slot:4,position:[3,4,200],forward:[0,0,-1]},
   {entity:'away',slot:6,position:[0,2,0],forward:[0,1,0]},
   {entity:'perpendicular',slot:8,position:[0,1,0],forward:[1,0,0]},
   {entity:'far',slot:10,position:[0,6,0],forward:[0,-1,0]},
  ];
  for(const order of [candidates,[...candidates].reverse()])expect(flyoverTarget(order,[0,0,1],[0,0,0])).toBe('high');
  expect(flyoverTarget(candidates.slice(2,4),[0,0,1],[0,0,0])).toBeUndefined();
  expect(flyoverTarget([candidates[0]],[0,-9994.9,0],[0,0,0])).toBeUndefined();
 });
 it('rounds the Y product before adding X in both distance and facing comparisons',()=>{
  // Rounding only after hypot makes the lower slot look exactly 100 m away.
  const a:FlyoverCandidate<number>={entity:1,slot:1,position:[99.96572875976562,2.617694854736328,0],forward:[-1,0,0]};
  const b:FlyoverCandidate<number>={entity:2,slot:2,position:[100,0,0],forward:[-1,0,0]};
  expect(flyoverTarget([a,b],[0,0,0],[0,0,0])).toBe(1);
  // f32(3*u - f32(3*u)) = 2^-24, just above the strict zero cutoff.
  const u=Math.fround(Math.SQRT1_2);
  expect(flyoverTarget([{...a,position:[0,0,0],forward:[u,-u,0]}],[1,0,0],[3,3,0])).toBe(1);
  expect(flyoverTarget([{...a,position:[0,0,0],forward:[-u,u,0]}],[1,0,0],[3,3,0])).toBeUndefined();
 });
});
