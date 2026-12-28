import {expect,test} from 'vitest';
import {vehicleGunDirection} from '../src/weapons/nativeVehicleGun';

const forward={x:0,y:0,z:-1};
const high=1-2**-31;

// Single-precision reference from FireInstantHit + CVector::Normalise with
// three distinct draws. The second perturbs renderer -Z and the third Y.
test('vehicle status overrides the model-specific spread of controlled guns',()=>{
 const fire=(id:number,controlled:boolean)=>{
  const draws=[0,.25,high];
  return vehicleGunDirection(forward,id,controlled,()=>draws.shift()!);
 };
 for(const id of [447,469,564]){
  expect(fire(id,true)).toEqual({x:-.02019686996936798,y:.01009843498468399,z:-.9997450709342957});
 }
 for(const id of [425,464,476,520]){
  expect(fire(id,true)).toEqual({x:-.06170828267931938,y:.03085414133965969,z:-.997617244720459});
 }
 for(const id of [447,469,564,425,464,476,520]){
  expect(fire(id,false)).toEqual({x:-.1263788342475891,y:.06318941712379456,z:-.9899674654006958});
 }
});

test('barrels spend three fresh draws each in world axes without moving the aim vector',()=>{
 const direction=Object.freeze({x:.36,y:.48,z:-.8}),draws=[.123456789,.3456789,.987654321,.5,.5,.5];
 let used=0;
 const fire=()=>vehicleGunDirection(direction,425,true,()=>draws[used++]);
 expect(fire()).toEqual({x:.31978341937065125,y:.5172966718673706,z:-.7938153147697449});
 expect(used).toBe(3);
 expect(fire()).toEqual({x:Math.fround(.36),y:Math.fround(.48),z:Math.fround(-.8)});
 expect(used).toBe(6);
});

test('rand truncates to a 31-bit integer before rounding to float, including the midpoint tie',()=>{
 const first=(u:number)=>{
  const draws=[u,.5,.5];
  return vehicleGunDirection(forward,464,true,()=>draws.shift()!);
 };
 const halfway=.5+2**-25;
 expect(first(halfway+2**-32)).toEqual(forward);
 expect(first(halfway+2**-31)).toEqual({x:7.152557657263969e-9,y:0,z:-1});
 expect(first(high)).toEqual({x:.05989229306578636,y:0,z:-.9982048273086548});
});
