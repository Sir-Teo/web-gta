import {expect,test} from 'vitest';
import {attachedPedBase,attachedPedHeading,attachedPedMatrix} from '../src/simulation/nativePedAttachment';

const flat={right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1},position:{x:10,y:20,z:30}};
const rad=(degrees:number)=>degrees*Math.PI/180;

test('the turret side is a stored halfword with a forward default',()=>{
 for(const [side,angle] of [[0,0],[1,90],[2,-180],[3,-90],[5,0],[65537,90]]){
  expect(attachedPedBase(flat,side)).toBeCloseTo(rad(angle),6);
  expect(attachedPedHeading(flat,.5,side,0)).toBeCloseTo(rad(angle),6);
 }
});

test('an NPC preserves world heading across a parent turn and clamps only on crossing the limit',()=>{
 const turned={...flat,forward:{x:-1,y:0,z:0},right:flat.forward};
 const heading=attachedPedHeading(flat,rad(60),1,rad(45));
 expect(heading).toBeCloseTo(rad(60),6);
 expect(attachedPedHeading(turned,heading,0,rad(45))).toBeCloseTo(heading,6);
 expect(attachedPedHeading(turned,heading,1,rad(45))).toBeCloseTo(rad(135),6);
 expect(attachedPedHeading(turned,heading,3,rad(45))).toBeCloseTo(rad(45),6);
});

test('wraps across the rear seam and preserves the sign of an exact half-turn difference',()=>{
 expect(attachedPedHeading(flat,rad(175),2,rad(20))).toBeCloseTo(rad(175),6);
 expect(attachedPedHeading(flat,rad(-140),2,rad(20))).toBeCloseTo(rad(-160),6);
 expect(attachedPedHeading(flat,0,2,rad(20))).toBeCloseTo(rad(-160),6);
 expect(attachedPedHeading(flat,Math.PI,0,rad(20))).toBeCloseTo(rad(-20),6);
});

test('player or clamped NPC turns in the tilted parent frame without rotating the local mount point',()=>{
 // Chassis facing west and pitched uphill. Turning left also tips the right axis upward.
 const parent={...flat,right:{x:0,y:1,z:0},forward:{x:-.8,y:0,z:.6},up:{x:.6,y:0,z:.8}};
 const offset={x:2,y:3,z:4};
 const aligned=attachedPedMatrix(parent,offset,Math.PI/2);
 const turned=attachedPedMatrix(parent,offset,Math.PI);
 expect(turned.position).toEqual({x:10,y:22,z:35});
 expect(turned.position).toEqual(aligned.position);
 expect(aligned.forward).toEqual(parent.forward);
 expect(turned.up).toEqual(parent.up);
 for(const axis of ['x','y','z'] as const){
  expect(turned.right[axis]).toBeCloseTo(parent.forward[axis],6);
  expect(turned.forward[axis]).toBeCloseTo(-parent.right[axis],6);
 }
});
