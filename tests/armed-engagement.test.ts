import {expect,test} from 'vitest';
import {approachingShooter,armedSeekOffset,inLeaderFiringLine} from '../src/simulation/armedEngagement';

const origin={x:0,y:0,z:0},north={...origin,z:-3};

test('the leader checks an infinite horizontal line with strict 2 m and 10 m cutoffs',()=>{
 const inside=(x:number,z:number,y=0)=>inLeaderFiringLine({x,y,z},origin,north);
 expect(inside(0,-8)).toBe(true);
 expect(inside(2,-3)).toBe(false);
 expect(inside(2-1e-8,-3)).toBe(false);
 expect(inside(2-1e-6,-3)).toBe(true);
 expect(inside(0,0)).toBe(false);
 expect(inside(0,1)).toBe(false);
 expect(inside(0,-10)).toBe(false);
 expect(inside(0,-8,6)).toBe(false);
 expect(inside(0,-8,5.99)).toBe(true);
});

test('the firing direction test includes height, while lateral clearance ignores it',()=>{
 const leader={x:1000,y:4,z:2},lock={x:1004,y:8,z:5};
 expect(inLeaderFiringLine({x:1004,y:8,z:5},leader,lock)).toBe(true);
 expect(inLeaderFiringLine({x:1004,y:-3,z:5},leader,lock)).toBe(false);
 expect(inLeaderFiringLine({x:1000,y:5,z:2},leader,{...leader,y:9})).toBe(true);
});

test('the sidestep is perpendicular at the target and preserves its height',()=>{
 expect(armedSeekOffset(origin,north,-1)).toEqual({x:-1.5,y:0,z:-3});
 expect(armedSeekOffset(origin,north,1)).toEqual({x:1.5,y:0,z:-3});
 expect(armedSeekOffset(origin,{x:2,y:5,z:0},-1)).toEqual({x:2,y:5,z:-1.5});
});

test('a target only shortens the delay while moving against the attacker’s forward axis',()=>{
 expect(approachingShooter({x:-5,z:0},0)).toBe(false);
 expect(approachingShooter({x:-5,z:0},Math.PI/2)).toBe(true);
 expect(approachingShooter({x:0,z:1},0)).toBe(false);
 expect(approachingShooter({x:0,z:-1},0)).toBe(true);
});
