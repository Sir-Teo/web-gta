/** Build the torso, legs, feet, accessory and barber packs from a local Android 2.11.311 APK.
 * node scripts/content/player-wardrobe.mjs <local.apk> */
import {mkdirSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {withSources} from '../port/ts.mjs';
import {playerArchive} from './player-archive.mjs';

const {model,raster,textureInfo,clothes,haircuts}=playerArchive(process.argv[2]);

await withSources(async load=>{
 const {nativeUppercaseKey}=await load('/src/engine/nativeKeyGen.ts');
 const out='public/play/uniforms';
 mkdirSync(out,{recursive:true});
 for(const [slot,part,w,h,bare,expected] of [[0,'torso',256,256,'player_torso',68],[2,'legs',128,256,'player_legs',45],[3,'feet',64,64,'foot',38],[13,'accessories',0,0,'',98],[1,'hair',128,128,'player_face',33]]){
  const extras=part==='accessories';
  const rows=part==='hair'?haircuts:clothes.filter(row=>extras?Number(row[3])>=13&&Number(row[3])<=16:Number(row[3])===slot);
  if(rows.length!==expected)throw new Error('Incomplete wardrobe for '+part);
  const models=new Set(rows.filter(row=>row[0]!==bare).map(row=>row[2]));
  if(part==='legs')models.add('worktrboot');
  if(part==='hair'){
   // The default head and cs_head already ship with the player. Fetch only
   // the small face texture until the player selects a different hairstyle.
   writeFileSync(out+'/player_face.dxt1',raster(bare,w,h));
   models.delete('head');
   for(const name of [...models])models.add('cs_'+name);
  }
  if(extras){
   // Alternate fits and cutscene substitutions specified by clothes.dat.
   for(const name of ['neck_hoodya','neck_shirt','neck_tracky','neck_field','neck_bb','neck2_hoodya','neck2_shirt',
    'neck2_field','neck2_bb','watch_hoody','flatears','cs_flatears','cs_bandana','cs_bandknots','cs_zorro','cs_bandmask','cs_bikerhelmet'])models.add(name);
  }
  const records=[];
  // u32 CKeyGen key and u32 byte count. A set high bit identifies geometry.
  function add(name,bytes,geometry){
   const header=Buffer.alloc(8);
   header.writeUInt32LE(nativeUppercaseKey(name));
   header.writeUInt32LE(bytes.length+(geometry?0x80000000:0),4);
   records.push(header,bytes);
  }
  for(const name of models)add(name,model(name+'.dff'),true);
  for(const [name] of rows){
   if(name===bare)continue;
   if(!extras){add(name,raster(name,w,h),false);continue;}
   // These textures vary in size even within a slot. Resolve aliases before
   // reading dimensions, e.g. the same cap viewed in five orientations.
   const {width,height}=textureInfo(name);
   const size=Buffer.alloc(4);
   size.writeUInt16LE(width);size.writeUInt16LE(height,2);
   add(name,Buffer.concat([size,raster(name,width,height)]),false);
  }
  const packed=gzipSync(Buffer.concat(records),{level:9});
  writeFileSync(out+'/'+part+'.bin',packed);
  console.log(part,rows.length,'items,',packed.length,'bytes');
 }
});
