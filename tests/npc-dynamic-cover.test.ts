import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import type {CarRecordingMatrix} from '../src/engine/carRecordingPlayback';
import type {CoverSource} from '../src/simulation/npcCover';
import {dynamicObjectCover,dynamicVehicleCover,DynamicCoverPool,type CoverReader} from '../src/simulation/npcDynamicCover';
import {PLAYER_VEHICLE_HANDLE,ScmMission} from '../src/simulation/ScmMission';

const origin={x:0,y:0,z:0},north={x:0,y:10,z:0};
const matrix:CarRecordingMatrix={position:[0,0,0],right:[1,0,0],forward:[0,1,0],up:[0,0,1]};
const car={key:'car',matrix,bounds:{min:[-1,-2,-.4],max:[1,2,1.4]},speed:0,automobile:true};
const prop={key:'prop',position:origin,bounds:{min:[-4,-2,0],max:[.5,.6,1]},upZ:1,model:1234,objectType:1};

test('automobiles require native cover flag, horizontal proximity and low speed only on admission',()=>{
 expect(dynamicVehicleCover({...car,automobile:false},origin)).toBeUndefined();
 expect(dynamicVehicleCover({...car,providesCover:false},origin)).toBeUndefined();
 expect(dynamicVehicleCover(car,{x:15,y:20,z:0})).toBeUndefined();
 expect(dynamicVehicleCover({...car,speed:.249},{x:24.99,y:0,z:300})).toMatchObject({kind:'vehicle',type:0});
 expect(dynamicVehicleCover({...car,speed:.25},origin)).toBeUndefined();
 expect(dynamicVehicleCover({...car,speed:.5,providesCover:false},{x:100,y:0,z:0},true)).toBeDefined();
 expect(dynamicVehicleCover({...car,speed:.501},origin,true)).toBeUndefined();
});

test('CFormation uses first nearest corner on a tie, moves one metre along each edge then 75 cm away from the target',()=>{
 const {point}=dynamicVehicleCover(car,origin)!;
 expect(point({x:0,y:-3,z:0},north)).toEqual({x:0,y:-2.75,z:0});
 const side=point({x:2,y:0,z:90},north)!;
 expect(side.x).toBeCloseTo(1+.75/Math.sqrt(82),6);
 expect(side.y).toBeCloseTo(1-6.75/Math.sqrt(82),6);
 expect(point(origin,{...north,z:7})).toBeUndefined();
 expect(point(origin,{...north,z:-7})).toBeUndefined();
 expect(point(origin,{...north,z:-6.99})).toBeDefined();
 expect(point(origin,{...north,y:1e6})).toBeUndefined();
});

test('tilted vehicle uses transformed box corners at local z zero and keeps corner height',()=>{
 const rotated:CarRecordingMatrix={right:[0,.8,.6],forward:[-1,0,0],up:[0,-.6,.8],position:[5,4,3]};
 const {point}=dynamicVehicleCover({...car,matrix:rotated},origin)!;
 const p=point({x:7,y:4,z:3},{x:-5,y:4,z:3})!;
 expect(p.x).toBeGreaterThan(7.74);
 expect(p.y).toBeGreaterThan(4);
 expect(p.z).toBeCloseTo(2.4,6);
});

test('props require upright, nonmission and matching model flags or hydrant exception',()=>{
 expect(dynamicObjectCover({...prop,objectType:6},origin)).toBeDefined();
 expect(dynamicObjectCover({...prop,objectType:2,model:1211},origin)).toBeUndefined();
 expect(dynamicObjectCover({...prop,upZ:.95},origin)).toBeUndefined();
 expect(dynamicObjectCover({...prop,upZ:.9},origin,true)).toBeDefined();
 expect(dynamicObjectCover({...prop,upZ:.899},origin,true)).toBeUndefined();
 expect(dynamicObjectCover(prop,{x:0,y:25,z:0})).toBeUndefined();
 expect(dynamicObjectCover({...prop,ideFlags:0x400000},origin)).toBeUndefined();
 expect(dynamicObjectCover({...prop,ideFlags:0x480000},origin)).toBeDefined();
 for(const height of [.75,1.25]){
  const bounds={min:[0,0,0],max:[1,2,height]};
  expect(dynamicObjectCover({...prop,bounds},origin)).toBeUndefined();
  expect(dynamicObjectCover({...prop,bounds,model:1211},origin)).toBeDefined();
 }
});

test('prop cover uses max positive XY extents and normalizes only horizontally',()=>{
 const {point}=dynamicObjectCover(prop,origin)!;
 expect(point(origin,{...north,z:50})).toEqual({x:0,y:-1,z:0});
 expect(point(north,origin)).toEqual({x:-1,y:0,z:0});
});

test('reverse pool admission on phases 26/28 only, live updates and removal on other ticks',()=>{
 const pool=new DynamicCoverPool();
 let speed=0,x=0,live=true;
 const reader:CoverReader=(player,held)=>dynamicVehicleCover({...car,matrix:{...matrix,position:[x,0,0]},speed},player,held);
 const object:CoverReader=(player,held)=>live?dynamicObjectCover(prop,player,held):undefined;
 const vehicles=vi.fn(()=>[reader,()=>dynamicVehicleCover({...car,key:'second'},origin)]);
 const objects=vi.fn(()=>[object]);
 let previous:CoverSource[]=[];
 const tick=(frame:number)=>previous=pool.update(origin,frame,vehicles,objects,previous);
 expect(tick(25)).toEqual([]);
 expect(tick(26).map(p=>p.key)).toEqual(['second','car']);
 x=8;speed=.45;
 expect(tick(27)[1].x).toBe(8);
 expect(tick(28).map(p=>p.key)).toEqual(['second','car','prop']);
 live=false;speed=.51;
 expect(tick(29).map(p=>p.key)).toEqual(['second']);
 expect(vehicles).toHaveBeenCalledTimes(1);
 expect(objects).toHaveBeenCalledTimes(1);
});

test('a rejected duplicate must pass the stricter admission check on a later scan',()=>{
 const pool=new DynamicCoverPool();
 let speed=0;
 const read:CoverReader=(player,registered)=>dynamicVehicleCover({...car,speed},player,registered);
 const tick=(frame:number)=>pool.update(origin,frame,()=>[read],()=>[],[]);
 expect(tick(26)).toHaveLength(1);
 speed=.4;
 expect(tick(27)).toHaveLength(0);
 expect(tick(58)).toHaveLength(0);
});

test('VEHICLE_DOES_PROVIDE_COVER follows the car across changes to the player vehicle handle',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const a={},b={};
 let current=a;
 const mission=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{playerVehicleEntity:()=>current} as any);
 const set=mission.runtime.world!.vehicleDoesProvideCover!;
 expect(mission.providesCover(a)).toBe(true);
 set(PLAYER_VEHICLE_HANDLE,false);
 current=b;
 expect(mission.providesCover(a)).toBe(false);
 expect(mission.providesCover(current)).toBe(true);
 current=a;
 set(PLAYER_VEHICLE_HANDLE,true);
 expect(mission.providesCover(a)).toBe(true);
});
