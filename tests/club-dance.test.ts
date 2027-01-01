import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {readScmHeader} from '../src/assets/scm';
import {ScmRuntime} from '../src/engine/ScmRuntime';

const bytes=(file:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+file));
const main=bytes('main.scm'),bar=readScmHeader(main).streamed[28];
const img=new Blob([bytes('script.img')]),entry=(await readImgIndex(img)).find(e=>e.name.toLowerCase()===bar.name.toLowerCase()+'.scm')!;
const block=(await readImgEntry(img,entry)).subarray(0,bar.size);

function club(start:number,stop:number){
 const {runtime}=ScmRuntime.load(main);
 const {thread}=runtime.startStreamed(block.slice());
 thread.name='BAR';thread.ip=start;
 // Stop at the end of the branch, before the next world or model request.
 thread.scriptSpace.set([1,0,4,0],stop);
 const play=()=>expect(thread.run(0,64)).toBe('waiting');
 const local=(index:number)=>thread.locals.getInt32(index*4,true);
 return {runtime,thread,play,local};
}

test.each([3500,6000,7500])('BAR checks the %i-point threshold and advances only once',minimum=>{
 const level=[3500,6000,7500].indexOf(minimum);
 for(const score of [minimum-1,minimum,10000]){
  const {runtime,thread,play,local}=club(1578,1884);
  thread.locals.setInt32(15*4,level,true);
  new DataView(runtime.scriptSpace.buffer).setInt32(21184,score,true);
  play();
  const passed=score>=minimum;
  expect([local(15),local(16)]).toEqual([level+Number(passed),Number(passed)]);
  expect(runtime.game.messages.briefs[0]?.key).toBe(passed?level===2?'DNC_P3':'DNC_P2':undefined);
  thread.ip=1578;thread.wakeTime=0;
  play();
  expect(local(15)).toBe(level+Number(passed));
 }
});

test('a fresh BAR thread reads stat 156 and only carries the final unlock between visits',()=>{
 for(const score of [0,3500,6000,7499,7500,10000]){
  const {runtime,play,local}=club(106,161);
  runtime.game.stats.set(156,score);
  play();
  expect(local(15)).toBe(score>=7500?3:0);
 }
});
