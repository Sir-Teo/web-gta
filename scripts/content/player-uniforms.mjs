/** Build the nine slot-17 outfits from the supplied Android 2.11.311 player archive.
 * node scripts/content/player-uniforms.mjs <local.apk>
 * Keep only the three RenderWare clumps per model and first texture level per garment or tattoo. */
import {playerArchive} from './player-archive.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {withSources} from '../port/ts.mjs';
import {runLengthDecode} from './mobileTextureDatabase.mjs';

const apk=process.argv[2],out='public/play/uniforms';
const {names,dat,toc,model,raster,clothes}=playerArchive(apk);
const files=new Map();
const tattoos=await withSources(async load=>{
 const {nativeUppercaseKey}=await load('/src/engine/nativeKeyGen.ts');
 const {uniformFiles,uniformParts}=await load('/src/assets/playerUniform.ts');
 const outfits=clothes.filter(row=>row[3]==='17').map(row=>row[0]);
 if(outfits.length!==9)throw new Error('Incomplete special outfit list.');
 for(const outfit of outfits)for(const cutscene of [false,true]){
  const {body,face}=uniformParts(outfit,cutscene);
  for(const file of uniformFiles(outfit,cutscene)){
   if(files.has(file))continue;
   if(file.endsWith('.dff')){files.set(file,model(file));continue;}
   const [w,h]=file===face?[128,128]:file===body?.torso[1]?[256,256]:file===body?.legs[1]?[128,256]:[64,64];
   const bytes=raster(file.split('.')[0],w,h);
   if(bytes.length!==w*h/(file.endsWith('.dxt1')?2:1))throw new Error('Unexpected raster format for '+file);
   files.set(file,bytes);
  }
 }

 // Each tattoo is a transparent 256-square overlay. Pack the original DXT5
 // blocks together so the repeated blank areas cost very little on mobile.
 const records=[],seen=new Set();
 for(const [i,name] of names.entries()){
  if(!name.endsWith('_tattcolor'))continue;
  const key=nativeUppercaseKey(name.split('_')[0]),at=toc.readUInt32LE(4+4*i);
  if(seen.has(key)||dat.readUInt16LE(at+2)!==0x83f3||dat.readUInt16LE(at+4)!==256||(dat.readUInt16LE(at+6)&32767)!==256)
   throw new Error('Unexpected tattoo entry '+name);
  seen.add(key);
  const header=Buffer.alloc(4);header.writeUInt32LE(key);
  // One run can cross the mip boundary. Each level takes at least one block.
  const {bytes,end}=runLengthDecode(dat,at+16,87408,16,dat.readUInt32LE(at+12));
  if(end!==at+12+dat.readUInt32LE(at+8))throw new Error('Bad tattoo mip chain '+name);
  records.push(header,bytes.subarray(0,65536));
 }
 if(seen.size!==49)throw new Error('Incomplete tattoo archive.');
 return gzipSync(Buffer.concat(records),{level:9});
});
files.set('tattoos.bin',tattoos);
mkdirSync(out,{recursive:true});
for(const [name,bytes] of files)writeFileSync(join(out,name),bytes);
