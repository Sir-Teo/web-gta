import {expect,test} from 'vitest';
import {ScmObjects} from '../src/engine/ScmObjects';
import {createPoolSettling} from './poolSettling';

const zero={x:0,y:0,z:0};
function fixture(){
 const objects=new ScmObjects(),step=createPoolSettling(objects),handles:number[]=[];
 objects.objectInfo=()=>({mass:10,colDamageEffect:0,colDamageMultiplier:1,smashMultiplier:1,specialCollisionResponse:9});
 function ball(speed:number,spin=zero){
  const {handle}=objects.create('k_poolballcue',{x:handles.length,y:0,z:1},{external:false,missionCleanup:false});
  objects.setDynamic(handle,true);
  objects.setVelocity(handle,{...zero,x:speed});
  objects.setTurnSpeed(handle,spin);
  handles.push(handle);
  return handle;
 }
 return {objects,ball,tick:(ms:number)=>step(handles,ms),stage:step.stage};
}

test('POOL2 delays its 16-ball scan past 2 seconds and damps only [0.005, 0.05) m/s',()=>{
 const {objects,ball,tick}=fixture();
 const slow=ball(.0049,{x:2,y:-2,z:2}),edge=ball(.005),fast=ball(.05),diagonal=ball(0);
 const velocity={x:.01,y:-.02,z:.03};
 objects.setVelocity(diagonal,velocity);
 expect(tick(2000)).toEqual(Array(16).fill(0));
 expect(objects.speed(slow)).toBeCloseTo(.0049,8);
 expect(tick(2001)).toEqual([1,0,0,0,...Array(12).fill(1)]);
 expect(objects.getVelocity(slow)).toEqual(zero);
 expect(objects.getTurnSpeed(slow)).toEqual(zero);
 expect(objects.at(slow).isStatic).toBe(false);
 expect(objects.speed(edge)).toBeCloseTo(.0045,8);
 expect(objects.speed(fast)).toBeCloseTo(.05,8);
 expect(objects.getVelocity(diagonal)).toEqual({x:expect.closeTo(.009,8),y:expect.closeTo(-.018,8),z:expect.closeTo(.027,8)});
 objects.setVelocity(slow,{...zero,x:.06});
 expect(tick(2034).slice(0,4)).toEqual([0,1,0,0]);
 expect(objects.speed(edge)).toBe(0);
});

test('POOL2 keeps checking slow spin on every axis and requires all 16 stopped flags then over 700 ms',()=>{
 const {objects,ball,tick,stage}=fixture();
 const spinning=[ball(.004,{...zero,x:-2.01}),ball(.004,{...zero,y:2.01}),ball(.004,{...zero,z:-2.01})];
 expect(tick(2001).slice(0,3)).toEqual([0,0,0]);
 expect(tick(30000).slice(0,3)).toEqual([0,0,0]);
 for(const h of spinning){
  expect(objects.speed(h)).toBeCloseTo(.004,8);
  objects.setTurnSpeed(h,{...zero,z:2});
 }
 expect(tick(30033)).toEqual(Array(16).fill(1));
 expect(stage()).toEqual([8,1]);
 tick(30066);
 expect(stage()).toEqual([8,2]);
 tick(30766);
 expect(stage()).toEqual([8,2]);
 tick(30767);
 expect(stage()).toEqual([9,0]);
});

test('POOL2 damps once per scan and rechecks the sixteenth ball before advancing',()=>{
 const {objects,ball,tick,stage}=fixture();
 for(let i=0;i<15;i++)ball(0);
 const last=ball(.049);
 for(let frame=1;frame<=22;frame++){
  expect(tick(2000+frame*33)).toEqual([...Array(15).fill(1),0]);
  expect(objects.speed(last)).toBeCloseTo(.049*.9**frame,7);
 }
 expect(stage()).toEqual([8,1]);
 expect(tick(2000+23*33)).toEqual(Array(16).fill(1));
 expect(objects.speed(last)).toBe(0);
});

test('POOL2 tests spin components along the rotated ball axes',()=>{
 const {objects,ball,tick}=fixture();
 const still=ball(0,{x:2.5,y:0,z:0}),moving=ball(0,{x:1.6,y:1.6,z:0});
 for(const h of [still,moving])objects.setHeading(h,45);
 // Local components are ±1.77 for the first ball and 2.26, 0 for the second.
 expect(tick(2001).slice(0,2)).toEqual([1,0]);
 expect(objects.getTurnSpeed(still)).toEqual(zero);
 expect(objects.getTurnSpeed(moving)).toEqual({x:1.6,y:1.6,z:0});
});

test('05A6 keeps the first float above the POOL2 spin limit on a diagonal axis',()=>{
 const {objects,ball,tick}=fixture();
 const h=ball(.004);
 objects.setHeading(h,45);
 // Rounding the X product before adding Y would produce exactly 2 rad/s.
 objects.at(h).turnSpeed={x:.01720000058412552,y:.03936854377388954,z:0};
 expect(objects.getRotationVelocity(h).x).toBe(2.000000238418579);
 expect(tick(2001)[0]).toBe(0);
});

test('POOL2 reuses the damped X speed as the lower spin bound until the next scan',()=>{
 const {objects,ball,tick}=fixture();
 const first=ball(.01),second=ball(0);
 // The first pass leaves +.009 in g292, so even zero spin is below the lower bound.
 expect(tick(2001).slice(0,2)).toEqual([0,0]);
 expect(objects.getVelocity(first).x).toBeCloseTo(.009,7);
 expect(objects.getTurnSpeed(second)).toEqual(zero);
 // Without a damping write, the fresh scan keeps its original -2 rad/s lower bound.
 objects.setVelocity(first,zero);
 expect(tick(2034).slice(0,2)).toEqual([1,1]);
});
