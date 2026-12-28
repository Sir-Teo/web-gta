import {expect,test} from 'vitest';
import {Quaternion,Vector3} from 'three';
import {movingComponentSpeed} from '../src/simulation/nativeMovingComponent';
import {componentVelocityAt} from '../src/simulation/movingContact';

// At 50 Hz, radians/s about local right, or metres/s up for the fork.
test.each([[406,1],[443,-.5],[486,1],[530,6],[592,.75]])(
 'model %i adds signed speed through 100 units and none at 101',(model,speed)=>{
  expect(movingComponentSpeed(model,300,200,1/50)).toBeCloseTo(speed,6);
  expect(movingComponentSpeed(model,200,300,1/25)).toBeCloseTo(-speed/2,6);
  expect(movingComponentSpeed(model,301,200,1/50)).toBe(0);
  expect(movingComponentSpeed(model,200,301,1/50)).toBe(0);
 });

test('stationary parts, angle-only models and zero elapsed time add no speed',()=>{
 expect(movingComponentSpeed(486,100,100,1/60)).toBe(0);
 expect(movingComponentSpeed(524,50,0,1/60)).toBe(0);
 expect(movingComponentSpeed(530,50,0,0)).toBe(0);
});

test('Packer uses the collision pivot two metres above the chassis, ignoring the draw pivot',()=>{
 const at=componentVelocityAt(443,-.5,[1,2,3],new Vector3(),new Quaternion());
 expect(at(new Vector3(0,2,0)).length()).toBe(0);
 expect(at(new Vector3(0,4,6)).distanceTo(new Vector3(0,3,-1))).toBeLessThan(1e-6);
});

test('closing the Andromada ramp lifts its rear edge on a rotated, translated plane',()=>{
 const position=new Vector3(10,3,-7);
 const rotation=new Quaternion().setFromAxisAngle(new Vector3(1,2,3).normalize(),.72);
 const speed=movingComponentSpeed(592,0,100,1/50);
 const at=componentVelocityAt(592,speed,[1,2,3],position,rotation);
 // Native hinge (1,2,3) is renderer (1,3,-2). The arm is (0,2,6).
 const edge=new Vector3(1,5,4).applyQuaternion(rotation).add(position);
 expect(at(edge).distanceTo(new Vector3(0,4.5,-1.5).applyQuaternion(rotation))).toBeLessThan(1e-6);
});

test('the entire forklift translates along local up independent of arm length',()=>{
 const rotation=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2);
 const at=componentVelocityAt(530,6,[1,2,3],new Vector3(),rotation);
 for(const point of [new Vector3(),new Vector3(10,-4,7)]){
  expect(at(point).distanceTo(new Vector3(-6,0,0))).toBeLessThan(1e-6);
 }
});
