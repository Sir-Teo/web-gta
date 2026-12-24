import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readScmHeader} from '../src/assets/scm';
import {readImgEntry,readImgIndex} from '../src/assets/img';
// @ts-expect-error The offline census runs directly in Node.
import {streamVersion} from '../scripts/port/streamed-scripts.mjs';

test('the streamed version record agrees with MAIN, including when read from an archive slice',async()=>{
 const header=readScmHeader(readFileSync('public/play/world/files/scripts/main.scm'));
 const file=new Blob([readFileSync('public/play/world/files/scripts/script.img')]);
 const entry=header.streamed.find(s=>s.name.toLowerCase()==='aaa')!;
 const data=await readImgEntry(file,(await readImgIndex(file)).find(e=>e.name.toLowerCase()==='aaa.scm')!);
 const padded=new Uint8Array(16);padded.set(data.subarray(0,8),3);
 const bytes=padded.subarray(3,11);
 expect(streamVersion(header,entry,bytes)).toEqual({globalBytes:header.globalBytes,build:header.build});
 expect(streamVersion(header,{...entry,name:'AMMU'},bytes)).toBeUndefined();
 expect(()=>streamVersion(header,entry,bytes.subarray(0,7))).toThrow('Invalid aaa.scm');
 expect(()=>streamVersion(header,{...entry,size:9},bytes)).toThrow('Invalid aaa.scm');
 for(const field of ['globalBytes','build'] as const)
  expect(()=>streamVersion({...header,[field]:header[field]+1},entry,bytes)).toThrow('version mismatch');
});
