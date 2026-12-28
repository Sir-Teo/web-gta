import {expect,test} from 'vitest';
import {arrestDoorTooFast,inArrestDoorRange,arrestOpensDriverDoor} from '../src/police/nativeArrest';
import {canPedOpenLocks} from '../src/vehicle/nativeDoorLock';
import {playerLockedOut} from '../src/simulation/ScmMission';

const cop={x:0,y:0,z:0};

test.each([5,50] as const)('arrest door range %i uses strict float32 distance between entity origins',radius=>{
 const target={x:.6*radius,y:.8*radius,z:0};
 expect(inArrestDoorRange(cop,target,radius)).toBe(false);
 expect(inArrestDoorRange(cop,{...target,y:target.y-1e-4},radius)).toBe(true);
 expect(inArrestDoorRange(cop,{...target,y:target.y+1e-4},radius)).toBe(false);
 expect(inArrestDoorRange(cop,{...target,y:target.y-1e-8},radius)).toBe(false);
 expect(inArrestDoorRange(cop,{x:0,y:0,z:-radius},radius)).toBe(false);
 expect(inArrestDoorRange({x:2500,y:0,z:0},{x:2500+radius-.00001,y:0,z:0},radius)).toBe(false);
});

test('only horizontal car speed over 5 m/s knocks the officer down',()=>{
 expect(arrestDoorTooFast({x:0,y:27,z:0})).toBe(false);
 expect(arrestDoorTooFast({x:3,y:27,z:-4})).toBe(false);
 expect(arrestDoorTooFast({x:3,y:0,z:-4.0001})).toBe(true);
 expect(arrestDoorTooFast({x:5.00000001,y:0,z:0})).toBe(false);
 expect(arrestDoorTooFast({x:0,y:0,z:-5.00001})).toBe(true);
});

test.each([0,1,2,3,4,5,6,7,8,9,10])('door lock %i distinguishes the opener from the suspect',mode=>{
 expect(canPedOpenLocks(mode,false)).toBe(![2,4,5,7].includes(mode));
 expect(canPedOpenLocks(mode,true)).toBe(![2,3,4,5,7].includes(mode));
 expect(playerLockedOut(mode)).toBe(!canPedOpenLocks(mode,true));
});

test('a car resting on either side or upside down uses the float32 orientation cutoffs',()=>{
 const pitch=(up:number)=>({x:Math.sqrt((1-up)/2),y:0,z:0,w:Math.sqrt((1+up)/2)});
 const roll=(right:number)=>({x:0,y:0,z:Math.sin(Math.asin(right)/2),w:Math.cos(Math.asin(right)/2)});
 expect(arrestOpensDriverDoor(pitch(-.89999999))).toBe(false);
 expect(arrestOpensDriverDoor(pitch(-.89999))).toBe(true);
 for(const side of [-1,1]){
  expect(arrestOpensDriverDoor(roll(side*.79999999))).toBe(false);
  expect(arrestOpensDriverDoor(roll(side*.79999))).toBe(true);
 }
});
