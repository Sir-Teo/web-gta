/** Build the slot-17 valet and croupier sets from the supplied Android 2.11.311 player archive.
 * node scripts/content/player-uniforms.mjs <local.apk>
 * Keep only the three RenderWare clumps per model and the first DXT1 level per garment. */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {runLengthDecode} from './mobileTextureDatabase.mjs';

const apk=process.argv[2],out='public/play/uniforms';
if(!apk)throw new Error('Expected a local APK path.');
function read(path,sha256){
 const bytes=execFileSync('unzip',['-p',apk,'assets/texdb/'+path],{maxBuffer:20*1024*1024});
 if(createHash('sha256').update(bytes).digest('hex')!==sha256)throw new Error('Unexpected player archive member '+path);
 return bytes;
}
const img=read('player.img','8283bef75a863a98198ad6b1e78b082efcbc46d4b5015a69e35c78f4500149df');
const dat=read('player/player.pvr.dat','345d9f23e2139d278782ac341ff7b7cf4c76813ddb23dd386ce2169cd4d8ed23');
const toc=read('player/player.pvr.toc','479159cb1362ce9987fbab7e74e07935b087e7ce87c7f2a549d1979ec116a56b');
const names=read('player/player.txt','a2f4d3c7803614505c7c5d964afeda5f5e0dc180e4d62fb87a332e1238dee9af')
 .toString().split(/\r?\n/).filter(line=>line.startsWith('"')).map(line=>line.split('"')[1]);
const files=new Map();
for(let i=0;i<img.readUInt32LE(4);i++){
 const at=8+32*i,name=img.toString('ascii',at+8,at+32).split('\0')[0];
 if(!['valet.dff','suit1tr.dff','shoe.dff'].includes(name))continue;
 const start=img.readUInt32LE(at)*2048;
 let end=start;
 for(let variant=0;variant<3;variant++){
  if(img.readUInt32LE(end)!==16)throw new Error('Missing clump in '+name);
  end+=12+img.readUInt32LE(end+4);
 }
 files.set(name,img.subarray(start,end));
}
// clothes.dat SETC valet legs suit1tr suit1trblk and feet shoe shoedressblk.
// The trousers' first entry redirects to suit1trblk2_suit1trblk in player.txt.
for(const [file,key] of Object.entries({valet:'valet_valet',croupier:'croupier_croupier',suit1trblk:'suit1trblk2_suit1trblk',shoedressblk:'shoedressblk_shoedressblk'})){
 const at=toc.readUInt32LE(4+4*names.indexOf(key)),size=dat.readUInt16LE(at+4)*(dat.readUInt16LE(at+6)&32767)/2;
 if(dat.readUInt16LE(at+2)!==0x83f0)throw new Error('Expected RGB DXT1 for '+key);
 files.set(file+'.dxt1',runLengthDecode(dat,at+16,size,8,dat.readUInt32LE(at+12)).bytes);
}
if(files.size!==7)throw new Error('Incomplete uniform.');
mkdirSync(out,{recursive:true});
for(const [name,bytes] of files)writeFileSync(join(out,name),bytes);
