// Rewrites the start package with each distinct buffer stored once (encodeScenePack), without the original game files.
// The scene is compared with the one it replaces before anything is written.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {isDeepStrictEqual} from 'node:util';
import {withSources} from '../port/ts.mjs';
const path=process.argv[2]??'public/play/world-start.scene.bin';
const packed=readFileSync(path),bytes=gunzipSync(packed);
if(bytes.toString('latin1',0,4)!=='WGSP')throw new Error('Not a version 2 scene package.');
const body=8+bytes.readUInt32LE(4),pack=JSON.parse(bytes.toString('utf8',8,body));
const buffers=pack.buffers.map(([offset,length])=>new Uint8Array(bytes.subarray(body+offset,body+offset+length)));
await withSources(async load=>{
 const {encodeScenePack,readScenePack}=await load('/src/assets/scenePack.ts');
 const next=gzipSync(encodeScenePack(pack.scene,buffers),{level:9});
 const read=data=>readScenePack('local',{response:Promise.resolve(new Response(data)),controller:new AbortController()});
 const files=[];
 const plain=value=>{
  if(value instanceof Blob){files.push(value);return {file:value.name,type:value.type,size:value.size};}
  if(!value||typeof value!=='object'||ArrayBuffer.isView(value))return value;
  return Array.isArray(value)?value.map(plain):Object.fromEntries(Object.entries(value).map(([key,entry])=>[key,plain(entry)]));
 };
 const before=plain(await read(packed)),beforeFiles=files.splice(0),after=plain(await read(next)),afterFiles=files.splice(0);
 if(!isDeepStrictEqual(before,after))throw new Error('The repacked scene differs.');
 for(const [i,file] of beforeFiles.entries())if(!Buffer.from(await file.arrayBuffer()).equals(Buffer.from(await afterFiles[i].arrayBuffer())))throw new Error(`The repacked file ${file.name} differs.`);
 console.log(`${path}: ${packed.length} to ${next.length} bytes, ${beforeFiles.length} files and the scene unchanged.`);
 if(next.length<packed.length)writeFileSync(path,next);
});
