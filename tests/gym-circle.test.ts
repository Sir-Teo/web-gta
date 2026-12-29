import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {decodeScmInstruction,readScmHeader} from '../src/assets/scm';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {GymCircle} from '../src/input/GymCircle';

test('widget 164 counts one sector change per update in either direction and decays with level',()=>{
 const circle=new GymCircle('bike');
 circle.point(0,-1);
 expect(circle.step(1,0).power).toBe(0);
 circle.point(1,0);circle.point(0,1);
 expect(circle.step(1,0).power).toBe(.09375);
 expect(circle.step(1,.1).power).toBe(.03125);
 circle.point(1,0);
 expect(circle.step(1,0).power).toBe(.125);
 circle.release();
 expect(circle.step(4,.0625)).toEqual({power:.0625,released:true});
 expect(circle.step(10,.1)).toEqual({power:0,released:false});
 for(let i=0;i<20;i++){
  circle.point(0,i%2?1:-1);
  circle.step(1,0);
 }
 expect(circle.step(1,0).power).toBe(1);
 circle.release();circle.reset();
 expect(circle.step(1,0)).toEqual({power:0,released:false});
});

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const archive=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
test.each([
 {name:'GYMBIKE',at:2816,meter:14,level:34872,gain:.09375},
 {name:'GYMTREAD',at:2259,meter:17,level:35000,gain:.1875},
])('$name uses the touch circle only on the matching mobile exercise loop',async({name,at,meter,level,gain})=>{
 const size=readScmHeader(file).streamed.find(e=>e.name.toUpperCase()===name)!.size;
 const entry=(await readImgIndex(archive)).find(e=>e.name.toUpperCase()===name+'.SCM')!;
 const bytes=(await readImgEntry(archive,entry)).slice(0,size);
 const {runtime}=ScmRuntime.load(file);
 expect(runtime.startStreamed(bytes).thread.missionOrders).toBeUndefined();
 runtime.touchControls=true;
 const changed=bytes.slice();changed[0]^=1;
 expect(runtime.startStreamed(changed).thread.missionOrders).toBeUndefined();
 const {thread:t}=runtime.startStreamed(bytes);
 const poll=(offset=at)=>{
  const op=decodeScmInstruction(bytes,offset);
  t.missionOrders!.get(offset)!(t,op);
  return op;
 };
 t.writeInt({type:2,value:level},1);
 const read=()=>t.locals.getFloat32(meter*4,true);
 poll();
 const circle=runtime.game.pads.gymCircle!;
 circle.point(1,0);poll();
 expect(read()).toBe(gain);
 if(name==='GYMBIKE'){
  t.locals.setFloat32(16*4,3,true);
  circle.release();t.timeStep=50;poll();
  expect(read()).toBe(3+gain);
  poll();
  expect(read()).toBe(3+gain);
  circle.point(1,0);circle.release();t.locals.setInt32(22*4,1,true);poll();
  expect(read()).toBe(3+gain);
 }else{
  expect(poll(2147).parameters[1].value).toBe(0);
  expect(poll(3303).parameters[0].value).toBe(-1);
  t.writeInt({type:2,value:7344},1);
  expect(poll(3303).parameters[0].value).toBe(0);
 }
 poll(name==='GYMBIKE'?2569:2157);
 expect(circle.step(1,0).power).toBe(0);
});
