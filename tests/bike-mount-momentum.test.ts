import {expect,test} from 'vitest';
import {Quaternion,Vector3} from 'three';
import {bikeTooFastToBoard,bmxMountHandbrake} from '../src/simulation/BikeMount';
import {WorldBike,mountRollRate} from '../src/simulation/WorldBike';

const zero={x:0,y:0,z:0};

test('the abandoned BMX brake uses 3D speed, and the approach gates use horizontal speed',()=>{
 const v={x:0,y:0,z:4.99};
 const bike={body:{linvel:()=>v}};
 expect(bmxMountHandbrake(v)).toBe(true);
 v.y=1;
 expect(bmxMountHandbrake(v)).toBe(false);
 v.y=0;v.z=5;
 expect(bmxMountHandbrake(v)).toBe(false);
 expect(bikeTooFastToBoard(bike,false)).toBe(false);
 v.y=50;
 expect(bikeTooFastToBoard(bike,false)).toBe(false);
 v.x=1;
 expect(bikeTooFastToBoard(bike,false)).toBe(true);
 expect(bikeTooFastToBoard(bike)).toBe(false);
 v.z=10;v.x=0;
 expect(bikeTooFastToBoard(bike)).toBe(false);
 v.z=10.01;
 expect(bikeTooFastToBoard(bike)).toBe(true);
});

test('pickup adds a damped roll impulse with opposite signs for the two sides',()=>{
 for(const side of [-1,1]){
  const q=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),side*Math.PI/2);
  const forward=new Vector3(0,0,-1),dt=1/50;
  const rate=mountRollRate(q,forward,zero,dt);
  expect(rate).toBeCloseTo(5*side);
  const turn=forward.clone().multiplyScalar(rate);
  expect(mountRollRate(q,forward,turn,dt)).toBeCloseTo(5.4*side);
  expect(mountRollRate(q,forward,{x:40,y:30,z:turn.z},dt)).toBeCloseTo(5.4*side);
 }
 expect(mountRollRate(new Quaternion(),new Vector3(0,0,-1),zero,1/60)).toBe(0);
});

function fixture(modelId:number){
 const velocity={x:3,y:2,z:1};
 const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI/2);
 const bike=Object.assign(Object.create(WorldBike.prototype),{
  modelId,mountTimer:0,recordingSlot:-1,
  body:{isDynamic:()=>true,rotation:()=>q,linvel:()=>velocity,
   setLinvel:(v:Vector3)=>Object.assign(velocity,v)},
 }) as WorldBike;
 return {bike,velocity,q};
}

test('jump-on pushes bicycles after frame 10 along the live forward vector',()=>{
 for(const model of [481,509,510]){
  const {bike,velocity,q}=fixture(model);
  bike.stepMount(10/30,1/50);
  expect(velocity).toEqual({x:3,y:2,z:1});
  expect(bike.mountTimer).toBeGreaterThan(0);
  bike.stepMount(11/30,1/50);
  expect(velocity.x).toBeCloseTo(2.5);
  q.identity();
  bike.stepMount(.5,.04);
  expect(velocity.x).toBeCloseTo(2.5);
  expect(velocity.y).toBe(2);
  expect(velocity.z).toBeCloseTo(0);
 }
});

test('jump-on cannot drive a motorbike, quad, frozen, attached or recorded bicycle',()=>{
 for(const [id,kind] of [[522,'motorbike'],[471,'quad'],[481,'frozen'],[481,'recorded'],[481,'attached']] as const){
  const {bike,velocity}=fixture(id);
  if(kind==='frozen')bike.frozen=true;
  if(kind==='recorded')bike.recordingSlot=0;
  if(kind==='attached')bike.body.isDynamic=()=>false;
  bike.stepMount(.5,1/50);
  expect(velocity).toEqual({x:3,y:2,z:1});
 }
});
