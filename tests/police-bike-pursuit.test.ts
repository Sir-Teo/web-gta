import {describe,expect,it} from 'vitest';
import {approachPlayerTarget} from '../src/vehicle/nativeCarCtrl';
import {stepPoliceBikePursuit,type PoliceBikePursuit} from '../src/simulation/nativePoliceBike';

describe('native police bike approach',()=>{
 const player={x:0,y:0,z:0};
 const north={forward:{x:0,y:1},right:{x:1,y:0,z:0}};
 it('brakes inside 10 in three dimensions and keeps approaching at exactly 10',()=>{
  expect(approachPlayerTarget({x:6,y:0,z:7.99},player,north)).toBeUndefined();
  expect(approachPlayerTarget({x:6,y:0,z:8},player,north)).toEqual({x:4,y:0,z:0});
  expect(approachPlayerTarget({x:6,y:0,z:8},player)).toEqual(player);
 });
 it('uses both forward components with the X delta and chooses the nearer side in 3D',()=>{
  expect(approachPlayerTarget({x:1,y:-12,z:0},player,north)).toEqual({x:4,y:0,z:0});
  expect(approachPlayerTarget({x:-1,y:12,z:0},player,north)).toEqual(player);
  const east={forward:{x:1,y:0},right:{x:0,y:-1,z:0}};
  // An exact tie chooses the second candidate, four units to the left.
  expect(approachPlayerTarget({x:12,y:0,z:0},player,east)).toEqual({x:0,y:4,z:0});
  const banked={...east,right:{x:0,y:-.8,z:.6}};
  expect(approachPlayerTarget({x:12,y:1,z:4},player,banked)).toEqual({x:0,y:Math.fround(-3.2),z:Math.fround(2.4)});
 });
 const cruise:PoliceBikePursuit={mission:'cruise',stoppedMs:0};
 const far:PoliceBikePursuit={mission:'far',stoppedMs:0};
 const close:PoliceBikePursuit={mission:'close',stoppedMs:0};
 it('uses the cruise box, then approaches inside 20 units and goes back to the road route beyond 50',()=>{
  expect(stepPoliceBikePursuit(cruise,9,9,1,true).mission).toBe('dismount');
  expect(stepPoliceBikePursuit(cruise,10,0,1,true)).toEqual(far);
  expect(stepPoliceBikePursuit(far,12,16,1,true)).toEqual(far);
  expect(stepPoliceBikePursuit(far,12,15.99,1,true)).toEqual(close);
  expect(stepPoliceBikePursuit(close,30,40,1,true)).toEqual(close);
  expect(stepPoliceBikePursuit(close,30,41,1,true)).toEqual(far);
  expect(stepPoliceBikePursuit(close,0,0,1,false)).toEqual(cruise);
 });
 it('dismounts strictly inside 10 for a pedestrian or a rolled vehicle',()=>{
  const rolled={speed:.2,upsideDown:true};
  for(const target of [undefined,rolled]){
   expect(stepPoliceBikePursuit(close,6,8,0,true,target)).toEqual(close);
   expect(stepPoliceBikePursuit(close,6,7.99,0,true,target).mission).toBe('dismount');
  }
 });
 it('waits for more than 20000 whole frame milliseconds at less than .05 speed',()=>{
  const stopped={speed:.049,upsideDown:false},moving={speed:.05,upsideDown:false};
  let state=close;
  for(let i=0;i<1250;i++)state=stepPoliceBikePursuit(state,5,8,1/60,true,stopped);
  expect(state).toEqual({mission:'close',stoppedMs:20000});
  expect(stepPoliceBikePursuit(state,5,8,1/60,true,moving)).toEqual(close);
  expect(stepPoliceBikePursuit(state,5,8,1/60,true,stopped)).toEqual({mission:'dismount',stoppedMs:20016});
  expect(stepPoliceBikePursuit(state,6,8,1/60,true,stopped).mission).toBe('close');
  expect(stepPoliceBikePursuit({...state,stoppedMs:65530},5,8,1/60,true,stopped).stoppedMs).toBe(10);
 });
 it('orders a distant rider out in a close-camera zone and retains the order while stopping',()=>{
  const exit=stepPoliceBikePursuit(far,80,0,1,true,{speed:.3,upsideDown:false},true);
  expect(exit).toEqual({mission:'dismount',stoppedMs:0,zoneExit:true});
  expect(stepPoliceBikePursuit(exit,80,0,1,false)).toEqual(exit);
  expect(stepPoliceBikePursuit(close,0,0,1,true,undefined,true).zoneExit).toBeUndefined();
 });
});
