import {expect,test} from 'vitest';
import {Quaternion,Vector3} from 'three';
import {draggedFoot,dragLineUpFraction,dragStandingHeight,lineUpExit,settleDragHeight} from '../src/vehicle/nativeExitLineUp';
import {ANIM_GROUP} from '../src/assets/vehicleAnimGroups';
import {dragLeaveDoor} from '../src/simulation/CarEntry';

test.each([
 [ANIM_GROUP.coach,[1,1,1,1]],
 [ANIM_GROUP.tank,[0,0,0,0]],
 [ANIM_GROUP.bus,[undefined,1,undefined,undefined]],
 [ANIM_GROUP.std,[undefined,undefined,undefined,undefined]],
] as const)('the 824 LeaveCar exception depends on group %i and the actual opened door',(group,expected)=>{
 expect(([0,1,2,3] as const).map(d=>dragLeaveDoor(group,d))).toEqual(expected);
});

test.each([174/60,206/60])('the victim leaves the seat matrix after the first fifth of a %f second clip',duration=>{
 expect(dragLineUpFraction(.2*duration,duration)).toBe(0);
 expect(dragLineUpFraction(.201*duration,duration)).toBeCloseTo(.201,8);
 expect(dragLineUpFraction(1.7,duration)).toBeCloseTo(1.7/duration,8);
 expect(dragLineUpFraction(duration,duration)).toBe(dragLineUpFraction(1.7,duration));
});

test('the short bus clip reaches its last frame before the 1.7 second hold',()=>{
 const duration=64/60;
 expect(dragLineUpFraction(duration/2,duration)).toBe(.5);
 expect(dragLineUpFraction(duration,duration)).toBe(1);
 expect(dragLineUpFraction(2,duration)).toBe(1);
});

test('a probe over a drop keeps the door height and accounts for the lateral slope',()=>{
 const sample={x:2,y:12,z:0},origin={x:0,y:11,z:0},level={x:1,y:0,z:0};
 expect(dragStandingHeight(sample,origin,level,1,10.499)).toBe(12);
 expect(dragStandingHeight(sample,origin,level,1,10.5)).toBe(10.5);
 expect(dragStandingHeight(sample,origin,{x:.8,y:.6,z:0},1,11)).toBe(12);
});

test('mode 2 retains height until the velocity test crosses the floor',()=>{
 const first=settleDragHeight(1.01,1,0,1/50);
 expect(first).toEqual({y:1.01,speed:-.008});
 expect(settleDragHeight(first.y,1,first.speed,1/50)).toEqual({y:1,speed:0});
 expect(settleDragHeight(1.012,1,0,2/50)).toEqual({y:1,speed:0});
});

test.each([0,-.8,Math.PI/2,Math.PI])('set-out rotates each root once by held heading %f',heading=>{
 const origin={x:12,y:17,z:-32};
 const yaw=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),heading+Math.PI);
 for(const [x,y] of [[-2.25,-.8095703125],[2.275390625,-.3896484375]]){
  const foot=draggedFoot(origin,heading,{x,y,z:-.9});
  const world=new Vector3(x,0,-y).applyQuaternion(yaw);
  expect(foot.x).toBeCloseTo(origin.x+world.x,8);
  expect(foot.y).toBe(origin.y);
  expect(foot.z).toBeCloseTo(origin.z+world.z,8);
 }
});

test('a jacked occupant becomes upright independently of vertical progress',()=>{
 const heading=.4;
 const upright=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),heading+Math.PI);
 const car=upright.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),.4));
 const local={x:-1.2,y:-.35,z:.2};
 for(const [progress,drop] of [[.25,0],[.65,.35],[1,.7]]){
  const frame=lineUpExit(local,car,heading,progress,-.3,10.7,10,1);
  const shifted=new Vector3(frame.local.x-local.x,frame.local.z-local.z,local.y-frame.local.y).applyQuaternion(car);
  expect(shifted.y).toBeCloseTo(-drop,7);
  expect(car.clone().multiply(frame.localRotation).angleTo(upright)).toBeCloseTo(0,6);
 }
});
