import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';

const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const local=(n:number)=>[3,n,0];
const real=(v:number)=>[6,...new Uint8Array(new Float32Array([v]).buffer)];
const vector=(opcode:number,x:number,y:number,z:number)=>[opcode,5,...local(0),...real(x),...real(y),...real(z)];
const get=[0xa6,5,...local(0),...local(1),...local(2),...local(3)];

function fixture(){
 const {runtime}=new ScmMission(main,{infoLabels:['TEST'],population:[]} as any,{} as any);
 const objects=runtime.game.objects;
 const object=objects.create(1337,{x:0,y:0,z:0},{external:false,missionCleanup:false});
 const h=object.handle;
 const run=(command:number[],ticks:number)=>{
  const {thread}=runtime.start(0,[],{space:Uint8Array.from([...command,...get,1,0,4,0])});
  thread.locals.setInt32(0,h,true);
  thread.run(0,100,ticks);
  return [1,2,3].map(i=>thread.locals.getFloat32(i*4,true));
 };
 return {objects,object,h,run};
}

test('05A2 scales a local turn by the timestep, 05A1 adds without scaling and both wake a static prop',()=>{
 const {objects,object,h,run}=fixture();
 objects.setHeading(h,90);
 objects.setDynamic(h,false);
 objects.setVelocity(h,{x:2,y:4,z:6});
 expect(object.isStatic).toBe(true);
 expect(run(vector(0xa2,2,4,6),1.5)).toEqual([3,6,9]);
 expect(object.turnSpeed).toEqual({x:expect.closeTo(-.12,6),y:expect.closeTo(.06,6),z:expect.closeTo(.18,6)});
 expect(object.isStatic).toBe(false);
 objects.setDynamic(h,false);
 expect(run(vector(0xa1,1,2,3),1.5)).toEqual([4,8,12]);
 expect(object.isStatic).toBe(false);
 expect(objects.getVelocity(h)).toEqual({x:2,y:4,z:6});
 expect(run(vector(0xa2,3,4,5),0)).toEqual([0,0,0]);
});

test('05A6 projects world spin onto the current tilted matrix without waking the object',()=>{
 const {objects,object,h,run}=fixture();
 objects.setDynamic(h,false);
 objects.setTurnSpeed(h,{x:3,y:4,z:5});
 object.matrix={right:{x:0,y:1,z:0},forward:{x:0,y:0,z:1},up:{x:1,y:0,z:0}};
 expect(run([],2)).toEqual([4,5,3]);
 expect(object.isStatic).toBe(true);
 expect(run(vector(0xa2,2,4,6),.5)).toEqual([1,2,3]);
 expect(object.turnSpeed).toEqual({x:expect.closeTo(.06,6),y:expect.closeTo(.02,6),z:expect.closeTo(.04,6)});
});

test('05A7 ignores staged cue velocity and uses the script timestep once the ball is live',()=>{
 const {objects,object,h,run}=fixture();
 objects.setDynamic(h,false);
 objects.setVelocity(h,{x:2,y:0,z:0});
 const push=vector(0xa7,1,2,3);
 run(push,1.5);
 expect(objects.getVelocity(h)).toEqual({x:2,y:0,z:0});
 expect(object.isStatic).toBe(true);
 objects.setDynamic(h,true);
 run(push,1.5);
 expect(objects.getVelocity(h)).toEqual({x:expect.closeTo(5,5),y:expect.closeTo(-1.5,5),z:expect.closeTo(4.5,5)});
});
