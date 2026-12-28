import {movingComponentSpeed} from '../src/simulation/nativeMovingComponent';
import {describe,expect,test} from 'vitest';
import {vehicleLoadContact,vehicleLoadDetaches,vehicleLoadReleaseVelocity} from '../src/simulation/nativeVehicleLoad';

const zero={x:0,y:0,z:0},up={...zero,y:1},right={...zero,x:1},forward={...zero,z:-1};
const hit={surface:65,impulse:1,normal:up,carrierVelocity:zero,loadVelocity:zero,loadTurn:zero};
const held={model:530 as const,angle:500,previous:500,up,forward,right,velocity:zero,turn:zero};

describe('forklift load contact',()=>{
 test('requires positive moving-component contact and world-up normal strictly above .3',()=>{
  expect(vehicleLoadContact({...hit,surface:64})).toBe('none');
  expect(vehicleLoadContact({...hit,impulse:0})).toBe('none');
  expect(vehicleLoadContact({...hit,normal:{...zero,y:-1}})).toBe('none');
  expect(vehicleLoadContact({...hit,normal:{...right,y:.3}})).toBe('none');
  expect(vehicleLoadContact({...hit,normal:{...right,y:.301}})).toBe('attach');
 });
 test('relative speed and angular speed must each be below .5 in renderer units to attach',()=>{
  const moving={...hit,carrierVelocity:{...zero,z:8},loadVelocity:{...zero,z:8}};
  expect(vehicleLoadContact(moving)).toBe('attach');
  expect(vehicleLoadContact({...moving,loadVelocity:{...moving.loadVelocity,y:.5}})).toBe('support');
  expect(vehicleLoadContact({...hit,loadVelocity:{x:.3,y:.3,z:.3}})).toBe('support');
  expect(vehicleLoadContact({...hit,loadTurn:{...zero,y:.5}})).toBe('support');
  expect(vehicleLoadContact({...hit,loadTurn:{x:.3,y:.3,z:.3}})).toBe('support');
  expect(vehicleLoadContact({...hit,loadVelocity:{...zero,x:.4999},loadTurn:{...zero,z:.4999}})).toBe('attach');
 });
});

describe('moving load carriers',()=>{
 test('only continuous motion contributes extra collision speed, including both 100-unit boundaries',()=>{
  expect(movingComponentSpeed(406,100,0,1/50)).toBeCloseTo(1);
  expect(movingComponentSpeed(406,700,800,1/50)).toBeCloseTo(-1);
  expect(movingComponentSpeed(530,12,4,1/60)).toBeCloseTo(.576);
  expect(movingComponentSpeed(530,4,12,1/60)).toBeCloseTo(-.576);
  for(const model of [406,530] as const){
   expect(movingComponentSpeed(model,0,101,1/60)).toBe(0);
   expect(movingComponentSpeed(model,101,0,1/60)).toBe(0);
   expect(movingComponentSpeed(model,1,0,0)).toBe(0);
  }
 });
 test('the dumper releases when either direction of travel reaches a new nonzero angle',()=>{
  const dump=(previous:number,angle:number)=>vehicleLoadDetaches({...held,model:406,angle,previous});
  for(const [previous,angle] of [[0,0],[1,0],[800,800],[2500,2500]])expect(dump(previous,angle)).toBe(false);
  for(const [previous,angle] of [[0,1],[1,2],[2500,2499],[2500,1]])expect(dump(previous,angle)).toBe(true);
 });
 test('any positive building impact can dislodge a rock from the dumper',()=>{
  for(const intensity of [0,.0001,200]){
   const buildingHit={mass:2000,intensity};
   expect(vehicleLoadDetaches({...held,model:406,buildingHit})).toBe(intensity>0);
   expect(vehicleLoadDetaches({...held,buildingHit})).toBe(false);
  }
 });
});

describe('forklift release',()=>{
 test('only lowering the forks all the way releases a load without an impact',()=>{
  for(const [previous,angle] of [[0,0],[500,500],[500,1],[500,600]])
   expect(vehicleLoadDetaches({...held,angle,previous})).toBe(false);
  expect(vehicleLoadDetaches({...held,angle:0})).toBe(true);
 });
 test('a building must hit the load harder than one tenth of its mass',()=>{
  expect(vehicleLoadDetaches({...held,buildingHit:{mass:200,intensity:20}})).toBe(false);
  expect(vehicleLoadDetaches({...held,buildingHit:{mass:200,intensity:20.01}})).toBe(true);
 });
 test('a tipping or nose-up carrier releases on different impact thresholds',()=>{
  const tip=(y:number,intensity:number)=>vehicleLoadDetaches({...held,up:{...right,y},impact:{normal:right,intensity}});
  const pitch=(y:number,intensity:number)=>vehicleLoadDetaches({...held,forward:{...forward,y},impact:{normal:up,intensity}});
  expect(tip(0,0)).toBe(false);
  expect(tip(.1,1)).toBe(false);
  expect(tip(.099,1)).toBe(true);
  expect(pitch(.88,1)).toBe(false);
  expect(pitch(.87,1.1)).toBe(false);
  expect(pitch(.88,1.1)).toBe(true);
 });
 test('a severe carrier impact tests the local up dot and full speed strictly',()=>{
  const crash=(intensity:number,y:number,speed:number)=>vehicleLoadDetaches({...held,velocity:{...zero,y:speed},impact:{normal:{...right,y},intensity}});
  expect(crash(500,.5,2)).toBe(false);
  expect(crash(501,.7,2)).toBe(false);
  expect(crash(501,.5,15)).toBe(false);
  expect(crash(501,.5,14.99)).toBe(true);
  expect(vehicleLoadDetaches({...held,up:{x:.8,y:.6,z:0},impact:{normal:right,intensity:501}})).toBe(false);
 });
 test('inherits motion, correlates both horizontal components and kicks up only while rising',()=>{
  const moving={...held,velocity:{x:3,y:4,z:-2},turn:{x:.1,y:-.5,z:.2}};
  expect(vehicleLoadReleaseVelocity({...moving,angle:0},.75)).toEqual({velocity:{x:3.25,y:4,z:-2.25},turn:moving.turn});
  expect(vehicleLoadReleaseVelocity(moving,.5).velocity).toEqual(moving.velocity);
  expect(vehicleLoadReleaseVelocity({...moving,angle:501},0).velocity).toEqual({x:2.5,y:5,z:-1.5});
  expect(vehicleLoadReleaseVelocity({...held,up:right,right:forward,forward:up,angle:501},.25).velocity).toEqual({x:1,y:-.25,z:.25});
 });
});
