import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {readScmHeader} from '../src/assets/scm';
import {ScmRuntime} from '../src/engine/ScmRuntime';

const read=(name:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+name));
const main=read('main.scm'),header=readScmHeader(main),archive=new Blob([read('script.img')]);

for(const shop of [
 {name:'JFUD',index:65,start:1682,end:1751,flag:352,yes:1,no:2,aid:10,pc:2},
 {name:'BARB',index:62,start:2834,end:2903,flag:2704,yes:0,no:1,aid:150,pc:52},
]){
 test(shop.name+' grants the original Android tutorial allowance only below its threshold',async()=>{
  const item=header.streamed[shop.index];
  const file=(await readImgIndex(archive)).find(e=>e.name.toLowerCase()===item.name.toLowerCase()+'.scm')!;
  const block=(await readImgEntry(archive,file)).subarray(0,item.size);
  const {runtime}=ScmRuntime.load(main);
  function visit(cash:number,flag=shop.yes,ryder=1,bytes=block){
   runtime.game.money=cash;
   const {thread}=runtime.startStreamed(bytes.slice());
   thread.name=shop.name;
   thread.writeInt({type:2,value:shop.flag},flag);
   thread.writeInt({type:2,value:676},ryder);
   // Run the published STORE_SCORE, conditions, branches and ADD_SCORE.
   // Stop the private copy at the first unrelated command after the join.
   thread.scriptSpace.set([1,0,4,0],shop.end);
   thread.ip=shop.start;
   expect(thread.run(0,16)).toBe('waiting');
   expect(thread.ip).toBe(shop.end+4);
   expect(thread.readInt({type:2,value:11016})).toBe(cash);
   return runtime.game.money;
  }
  expect(visit(0)).toBe(shop.aid);
  expect(visit(shop.aid-1)).toBe(2*shop.aid-1);
  expect(visit(shop.aid)).toBe(shop.aid);
  expect(visit(5000)).toBe(5000);
  expect(visit(0,shop.no)).toBe(0);
  expect(visit(0,shop.yes,0)).toBe(0);
  // Matching name, instruction addresses and even length are insufficient.
  const changed=block.slice();changed[changed.length-1]^=1;
  for(const other of [changed,block.subarray(0,-1)]){
   expect(visit(0,shop.yes,1,other)).toBe(shop.pc);
   expect(visit(shop.aid-1,shop.yes,1,other)).toBe(shop.aid-1);
  }
 });
}
