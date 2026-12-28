/** Verified player.img and player texture database from a local Android 2.11.311 archive. */
import {runLengthDecode} from './mobileTextureDatabase.mjs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
export function playerArchive(apk){
 if(!apk)throw new Error('Expected a local APK path.');
 function read(path,sha256){
  const bytes=execFileSync('unzip',['-p',apk,'assets/'+path],{maxBuffer:20*1024*1024});
  if(createHash('sha256').update(bytes).digest('hex')!==sha256)throw new Error('Unexpected player archive member '+path);
  return bytes;
 }
 const shopping=read('data/shopping.dat','f0069a55844b49da5140eb159f768d59ffe354ad8e7e5bdb171e1d943e231ccd');
 const section=name=>shopping.toString('latin1').split('section '+name)[1].split(/\bend\b/)[0]
  .split(/\r?\n/).map(line=>line.toLowerCase().trim().split(/\s+/)).filter(row=>row[0]&&!row[0].startsWith('#'));
 const clothes=section('Clothes'),haircuts=section('Haircuts');
 // The model substitutions in playerUniform.ts and playerWardrobe.ts target these rules.
 read('data/clothes.dat','d3fc08abfc1e3462e5159fb400af3c8bfb925ee367573b896bca673c49e89a13');
 const img=read('texdb/player.img','8283bef75a863a98198ad6b1e78b082efcbc46d4b5015a69e35c78f4500149df');
 const dat=read('texdb/player/player.pvr.dat','345d9f23e2139d278782ac341ff7b7cf4c76813ddb23dd386ce2169cd4d8ed23');
 const toc=read('texdb/player/player.pvr.toc','479159cb1362ce9987fbab7e74e07935b087e7ce87c7f2a549d1979ec116a56b');
 const lines=read('texdb/player/player.txt','a2f4d3c7803614505c7c5d964afeda5f5e0dc180e4d62fb87a332e1238dee9af')
  .toString().split(/\r?\n/).filter(line=>line.startsWith('"'));
 const names=lines.map(line=>line.split('"')[1]);
 const models=new Map();
 for(let i=0;i<img.readUInt32LE(4);i++){
  const at=8+32*i,name=img.toString('ascii',at+8,at+32).split('\0')[0];
  models.set(name,img.readUInt32LE(at)*2048);
 }
 function model(name){
  const start=models.get(name);
  if(start===undefined)throw new Error('Missing model '+name);
  let end=start;
  for(let variant=0;variant<3;variant++){
   if(img.readUInt32LE(end)!==16)throw new Error('Missing clump in '+name);
   end+=12+img.readUInt32LE(end+4);
  }
  return img.subarray(start,end);
 }
 function textureInfo(name){
  const matches=names.filter(n=>n.startsWith(name+'_'));
  if(matches.length!==1)throw new Error('No unique player texture for '+name);
  let i=names.indexOf(matches[0]);
  const affiliate=lines[i].match(/"affiliate=([^"]+)"/)?.[1];
  if(affiliate)i=names.indexOf(affiliate);
  if(i<0)throw new Error('Unknown texture affiliate '+affiliate);
  const at=toc.readUInt32LE(4+i*4),type=dat.readUInt16LE(at+2),h=dat.readUInt16LE(at+6);
  return {at,type,width:dat.readUInt16LE(at+4),height:h&32767,mipmapped:!!(h&32768)};
 }
 function raster(name,width,height){
  const {at,type,width:w,height:h,mipmapped}=textureInfo(name);
  if(w!==width||h!==height||![0x83f0,0x83f3].includes(type))
   throw new Error('Unexpected texture format for '+name);
  const block=type===0x83f0?8:16,base=width*height/16*block;
  let size=base;
  if(mipmapped)while(width>1||height>1){
   width=Math.max(1,width>>1);height=Math.max(1,height>>1);
   size+=Math.max(1,width/4)*Math.max(1,height/4)*block;
  }
  const marker=dat.readUInt32LE(at+12),start=at+16;
  const {bytes,end}=marker?runLengthDecode(dat,start,size,block,marker):{bytes:dat.subarray(start,start+size),end:start+size};
  if(end!==at+12+dat.readUInt32LE(at+8))throw new Error('Unexpected mip chain for '+name+' ('+(end-at-12)+' vs '+dat.readUInt32LE(at+8)+')');
  return bytes.subarray(0,base);
 }
 return {names,dat,toc,model,raster,textureInfo,clothes,haircuts};
}
