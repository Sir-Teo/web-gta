import {publishedArchiveEntry} from './publishedArchiveEntry';
import {test,expect} from 'vitest';
import {readPlayerBaseBody,PLAYER_BASE_FILES,PLAYER_CLASSIC_FILES,type PlayerBodyVariant} from '../src/assets/readPlayerBaseBody';
import {decodeNamedTextures} from '../src/assets/modelTextures';
test('base body reports missing inputs and rejects unknown variants',()=>{
 expect(()=>readPlayerBaseBody(new Map())).toThrow('Missing player base file');
 expect(()=>readPlayerBaseBody(new Map(),'unknown' as PlayerBodyVariant)).toThrow('Unknown player body variant');
});
test.skipIf(!process.env.GTA_CONTENT_DIR)('classic outfit uses native jeans and sneaker geometry with dictionary-local garment pixels',async()=>{
 const {readFile}=await import('node:fs/promises');
 const files=new Map(await Promise.all(PLAYER_CLASSIC_FILES.map(async name=>[name,new Uint8Array(await readFile(`${process.env.GTA_CONTENT_DIR}/player/${name}`))] as const)));
 for(const variant of ['normal','fat','ripped'] as const){
  const base=readPlayerBaseBody(files,variant),outfit=readPlayerBaseBody(files,variant,'classic');
  expect(outfit.model.geometries.map(g=>g.positions.length/3)).toEqual([405,581,258,294,183]);
  expect(outfit.model.geometries.map(g=>g.skin?.boneCount)).toEqual([32,32,32,32,32]);
  for(const [slot,dictionary,raster] of [[2,'jeansdenim.txd','legs'],[3,'sneakerbincblk.txd','sneakerbincblk']] as const){
   const garment=decodeNamedTextures([raster],files.get(dictionary)!)[0].mips[0].data;
   const skin=base.textures[slot].mips[0].data,actual=outfit.textures[slot].mips[0].data;
   for(let i=0;i<actual.length;i+=4){const expected=garment[i+3]?garment:skin;for(let c=0;c<4;c++)if(actual[i+c]!==expected[i+c])throw new Error(`Incorrect ${dictionary} pixel ${i/4}`);}
   expect(outfit.textures[slot].filter).toBe(2);
  }
 }
 const missing=new Map(files);missing.delete('jeans.dff');
 expect(()=>readPlayerBaseBody(missing,'normal','classic')).toThrow('Missing player base file: jeans.dff');
 const wrong=new Map(files);wrong.set('jeansdenim.txd',files.get('sneakerbincblk.txd')!);
 expect(()=>readPlayerBaseBody(wrong,'normal','classic')).toThrow('jeansdenim.txd requires garment raster legs');
});
test.skipIf(!process.env.GTA_CONTENT_DIR)('native body variants resolve only their dedicated skin rasters',async()=>{
 const {readFile}=await import('node:fs/promises');
 const files=new Map(await Promise.all(PLAYER_BASE_FILES.map(async name=>[name,new Uint8Array(await readFile(`${process.env.GTA_CONTENT_DIR}/player/${name}`))] as const)));
 for(const variant of ['normal','fat','ripped'] as const){
  const result=readPlayerBaseBody(files,variant),suffix=variant==='normal'?'':`_${variant}`;
  expect(result.textures.map(t=>t.name)).toEqual([`torso${suffix}`,'face',`legs${suffix}`,'foot']);
  expect(result.model.geometries.flatMap(g=>g.materials.map(m=>m.texture))).toEqual([`torso${suffix}`,'face','face',`torso${suffix}`,`legs${suffix}`,'foot']);
  expect(result.model.geometries.map(g=>g.skin?.boneCount)).toEqual([32,32,32,32,32]);
 }
 const wrong=new Map(files);wrong.set('player_face.txd',files.get('player_feet.txd')!);
 expect(()=>readPlayerBaseBody(wrong)).toThrow('player_face.txd requires base raster face');
 const missing=new Map(files);missing.delete('player_torso.txd');
 expect(()=>readPlayerBaseBody(missing)).toThrow('Missing player base file: player_torso.txd');
});
/** An entry of the published gta3.img, read from its directory and the chunk that holds it. */
test('the cutscene player: CJ\'s clothes on csplay\'s skeleton, with cs_head and cs_hands on the face\'s and thumbs\' bones',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {PLAYER_CUTSCENE_FILES}=await import('../src/assets/readPlayerBaseBody');
 const files=new Map(await Promise.all(PLAYER_CLASSIC_FILES.map(async name=>[name,new Uint8Array(await readFile(`public/play/world/files/player/${name}`))] as const)));
 for(const name of ['cs_head.dff','cs_hands.dff'])files.set(name,new Uint8Array(await readFile(`public/play/world/files/player/${name}`)));
 expect(()=>readPlayerBaseBody(files,'normal','classic',true)).toThrow('Missing player base file: csplay.dff');
 files.set('csplay.dff',await publishedArchiveEntry('csplay.dff'));
 expect([...PLAYER_CUTSCENE_FILES]).toEqual(['csplay.dff','cs_head.dff','cs_hands.dff']);
 const body=readPlayerBaseBody(files,{normal:1,fat:0,ripped:0},'classic',true);
 expect(body.model.frames).toHaveLength(62);expect(body.model.geometries.map(g=>g.skin?.boneCount)).toEqual([61,61,61,61,61]);
 // The face's bones carry the head, as CClothesBuilder builds it for the cutscene; the deltoids (301, 302) hang from
 // the upper arms there, not from the spine as in player.dff.
 const ids=body.model.frames.map(f=>f.hanim?.id);
 const head=body.model.geometries[1],used=new Set<number>();for(let i=0;i<head.skin!.indices.length;i++)if(head.skin!.weights[i]>0)used.add(head.skin!.indices[i]);
 const palette=body.model.frames.find(f=>f.hanim?.nodes.length===61)!.hanim!.nodes,byIndex=new Map(palette.map(n=>[n.index,n.id]));
 expect([...used].map(i=>byIndex.get(i)).filter(id=>id!>=5000).length).toBeGreaterThan(10);
 expect(body.model.frames[body.model.frames[ids.indexOf(301)].parent].hanim?.id).toBe(22);
 expect(body.textures.map(t=>t.name)).toEqual(['torso','face','legs','foot']);
});

test('the valet and croupier uniforms replace torso, trousers and shoes on both player skeletons',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {uniformFiles}=await import('../src/assets/readPlayerBaseBody');
 const files=new Map<string,Uint8Array>();
 for(const name of [...PLAYER_CLASSIC_FILES,'cs_head.dff','cs_hands.dff'])files.set(name,new Uint8Array(await readFile('public/play/world/files/player/'+name)));
 files.set('csplay.dff',await publishedArchiveEntry('csplay.dff'));
 for(const name of new Set([...uniformFiles('croupier'),...uniformFiles('valet')]))files.set(name,new Uint8Array(await readFile('public/play/uniforms/'+name)));
 for(const scene of [false,true]){
  const ratios={normal:.4,fat:.3,ripped:.3};
  const read=(uniform:'croupier'|'valet')=>readPlayerBaseBody(files,ratios,'classic',scene,undefined,uniform);
  const dealer=read('croupier'),valet=read('valet');
  expect(dealer.model.geometries.map(g=>g.materials[0].texture)).toEqual(['special','face','torso','legs','foot']);
  for(const g of dealer.model.geometries){
   expect(g.skin?.boneCount).toBe(scene?61:32);
   expect(g.positions.every(Number.isFinite)).toBe(true);
   expect(g.indices.every(i=>3*i<g.positions.length)).toBe(true);
  }
  const pixels=(body:typeof dealer,index:number)=>Buffer.from(body.textures[index].mips[0].data);
  expect(pixels(dealer,4).equals(pixels(valet,4))).toBe(false);
  expect(pixels(dealer,0).equals(pixels(valet,0))).toBe(true);
  expect(dealer.textures.map(t=>t.mips[0].width)).toEqual([256,128,128,64,256]);
 }
});

test('the APK balaclava replaces only the head on both the gameplay and cutscene skeletons',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {uniformFiles}=await import('../src/assets/readPlayerBaseBody');
 const files=new Map<string,Uint8Array>();
 for(const name of [...PLAYER_CLASSIC_FILES,'cs_head.dff','cs_hands.dff'])files.set(name,new Uint8Array(await readFile('public/play/world/files/player/'+name)));
 files.set('csplay.dff',await publishedArchiveEntry('csplay.dff'));
 expect(uniformFiles('balaclava')).toEqual(['balaclava.dff','balaclava.dxt1']);
 for(const name of uniformFiles('balaclava'))files.set(name,new Uint8Array(await readFile('public/play/uniforms/'+name)));
 const {readWardrobePack,resolveGarments}=await import('../src/assets/playerWardrobe');
 const {gunzipSync}=await import('node:zlib');
 const {nativeUppercaseKey:key}=await import('../src/engine/nativeKeyGen');
 const garments=await resolveGarments([{part:'torso',model:key('vest'),texture:key('vestblack')}],async part=>
  readWardrobePack(part,gunzipSync(await readFile('public/play/uniforms/'+part+'.bin'))));
 for(const scene of [false,true]){
  const ratios={normal:.4,fat:.3,ripped:.3};
  const base=readPlayerBaseBody(files,ratios,'classic',scene,garments);
  const masked=readPlayerBaseBody(files,ratios,'classic',scene,garments,'balaclava');
  const head=masked.model.geometries[1];
  expect(head.positions.length/3).toBe(505);
  expect(head.skin?.boneCount).toBe(scene?61:32);
  expect(head.indices.every(i=>i<505)).toBe(true);
  expect(head.positions.every(Number.isFinite)).toBe(true);
  expect(head.materials.every(m=>m.texture==='face')).toBe(true);
  const pixels=masked.textures[1].mips[0];
  expect([pixels.width,pixels.height]).toEqual([128,128]);
  expect(pixels.data.every((v,i)=>i%4!==3||v===255)).toBe(true);
  expect(Buffer.from(pixels.data).equals(Buffer.from(base.textures[1].mips[0].data))).toBe(false);
  for(const i of [0,2,3,4])expect(masked.model.geometries[i].positions).toEqual(base.model.geometries[i].positions);
  for(const i of [0,2,3])expect(Buffer.from(masked.textures[i].mips[0].data).equals(Buffer.from(base.textures[i].mips[0].data))).toBe(true);
 }
});

test('the remaining special suits use their own cut, skin layers and cutscene substitutions',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {uniformFiles}=await import('../src/assets/playerUniform');
 const expected={
  gimpleg:[427,520,230,263,146],policetr:[453,581,258,354,182],medictr:[453,581,258,358,182],
  pimptr:[581,581,258,294,123],garageleg:[439,581,258,307,146],countrytr:[468,581,258,294,146],
 };
 const files=new Map<string,Uint8Array>();
 for(const name of [...PLAYER_CLASSIC_FILES,'cs_head.dff','cs_hands.dff'])files.set(name,new Uint8Array(await readFile('public/play/world/files/player/'+name)));
 files.set('csplay.dff',await publishedArchiveEntry('csplay.dff'));
 const ratios={normal:.4,fat:.35,ripped:.25};
 for(const scene of [false,true]){
  const base=readPlayerBaseBody(files,ratios,'bare',scene);
  const images=new Set<string>();
  for(const name of Object.keys(expected) as (keyof typeof expected)[]){
   const source=new Map(files);
   for(const file of uniformFiles(name,scene))source.set(file,new Uint8Array(await readFile('public/play/uniforms/'+file)));
   const result=readPlayerBaseBody(source,ratios,'classic',scene,{},name);
   const parts=result.model.geometries;
   const counts=expected[name].slice();
   if(scene&&name!=='gimpleg')for(const i of [1,2])counts[i]=base.model.geometries[i].positions.length/3;
   expect(parts.map(g=>g.positions.length/3),name).toEqual(counts);
   for(const g of parts){
    expect(g.skin?.boneCount).toBe(scene?61:32);
    expect(g.positions.every(Number.isFinite)).toBe(true);
    expect(g.indices.every(i=>3*i<g.positions.length)).toBe(true);
   }
   const shirt=result.textures[0].mips[0].data;
   images.add(Buffer.from(shirt).toString('base64'));
   expect(shirt.every((c,i)=>i%4!==3||c===255)).toBe(true);
   if(name==='medictr'||name==='policetr'||name==='countrytr'){
    const skin=base.textures[0].mips[0].data;
    let exposed=0;
    for(let i=0;i<skin.length;i+=4)if(shirt[i]===skin[i]&&shirt[i+1]===skin[i+1]&&shirt[i+2]===skin[i+2])exposed++;
    expect(exposed).toBeGreaterThan(1000);
    expect(exposed).toBeLessThan(skin.length/4-1000);
   }
  }
  expect(images.size).toBe(6);
 }
});
