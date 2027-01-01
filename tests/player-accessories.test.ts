import {publishedArchiveEntry} from './publishedArchiveEntry';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {beforeAll,describe,expect,test} from 'vitest';
import {CLOTHES_MODEL,ScmClothes} from '../src/engine/ScmClothes';
import {nativeUppercaseKey as key} from '../src/engine/nativeKeyGen';
import {playerAccessories,resolveAccessories} from '../src/assets/playerAccessories';
import {playerAppearance} from '../src/assets/playerAppearance';
import {readWardrobePack} from '../src/assets/playerWardrobe';
import {readPlayerBaseBody,PLAYER_CLASSIC_FILES} from '../src/assets/readPlayerBaseBody';

const catalog=readFileSync('public/play/world/files/data/shopping.dat','latin1').split('section Clothes')[1].split(/\bend\b/)[0]
 .split(/\r?\n/).map(row=>row.trim().toLowerCase().split(/\s+/)).filter(row=>!row[0].startsWith('#')&&+row[3]>=13&&+row[3]<=16);
const bytes=gunzipSync(readFileSync('public/play/uniforms/accessories.bin'));
const pack=readWardrobePack('accessories',bytes);
const resolve=(c:ScmClothes,scene=false)=>resolveAccessories(playerAccessories(c),scene,async()=>pack);
const files=new Map(PLAYER_CLASSIC_FILES.map(name=>[name,new Uint8Array(readFileSync('public/play/world/files/player/'+name))]));

test('the accessory pack covers all 98 catalogue entries',()=>{
 expect(catalog).toHaveLength(98);
 expect(pack.textures.size).toBe(98);
});

describe.each([false,true])('blended accessory rig (cutscene %s)',scene=>{
 const source=new Map<string,Uint8Array>(files);
 beforeAll(async()=>{
  if(!scene)return;
  source.set('csplay.dff',await publishedArchiveEntry('csplay.dff'));
  for(const name of ['cs_head.dff','cs_hands.dff'])source.set(name,readFileSync('public/play/world/files/player/'+name));
 });
 const ratios={normal:.4,fat:.25,ripped:.35};
 for(const [name,,model,slot] of catalog)test(name,async()=>{
  const c=new ScmClothes();
  c.setTextureAndModel(name,model,+slot);
  const extra=await resolve(c,scene);
  expect(extra?.items,name).toHaveLength(1);
  const result=readPlayerBaseBody(source,ratios,'classic',scene,{},undefined,undefined,extra);
  const part=result.model.geometries[5],texture=result.textures[4];
  expect(part.skin?.boneCount,name).toBe(scene?61:32);
  expect(part.indices.every(i=>i<part.positions.length/3),name).toBe(true);
  expect(part.positions.every(Number.isFinite),name).toBe(true);
  expect(part.materials.every(m=>m.texture===texture.name),name).toBe(true);
  const {width,height,data}=texture.mips[0];
  expect(data.length,name).toBe(width*height*4);
  expect(data.some((v,i)=>i%4===3&&v>0),name).toBe(true);
 });
});

test('a hoodie fits chains and watches without changing the saved models',()=>{
 const c=new ScmClothes();
 c.setTextureAndModel('dogtag','neck',13);
 c.setTextureAndModel('watchpink','watch',14);
 c.setTextureAndModel('hoodyagreen','hoodya',0);
 const models=()=>playerAccessories(c).items.map(i=>i.model);
 expect(models()).toEqual([key('neck_hoodya'),key('watch_hoody')]);
 expect(c.modelKeys[CLOTHES_MODEL.necklace]).toBe(key('neck'));
 c.setTextureAndModel('neckgold','neck2',13);
 expect(models()[0]).toBe(key('neck2_hoodya'));
 c.setTextureAndModel('medictr','medictr',17);
 expect(playerAppearance(0,0,c).accessories?.items.map(i=>i.model)).toEqual([key('neck2_shirt'),key('watch')]);
 c.setTextureAndModel('vest','vest',0);
 expect(models()).toEqual([key('neck2'),key('watch')]);
});

test('hat substitutions respect masks, braids, cutscene heads and hidden glasses',async()=>{
 const c=new ScmClothes();
 c.setTextureAndModel('glasses01','glasses01',15);
 c.setTextureAndModel('cornrows','cornrows',1);
 c.setTextureAndModel('bandred2','bandknots',16);
 expect(playerAccessories(c).head).toBeUndefined();
 c.setTextureAndModel('moto','moto',16);
 expect(playerAccessories(c).items.map(i=>i.slot)).toEqual(['hats']);
 expect((await resolve(c))?.flatHead).toBe(pack.models.get(key('flatears')));
 expect((await resolve(c,true))?.flatHead).toBe(pack.models.get(key('cs_flatears')));
 expect(playerAccessories(c,'balaclava').head).toBeUndefined();
 c.setTextureAndModelKeys(0,0,16);
 expect(playerAccessories(c).items.map(i=>i.slot)).toEqual(['glasses']);
 c.setTextureAndModel('bandred3','bandmask',15);
 c.setTextureAndModel('bandblue','bandana',16);
 const scene=await resolve(c,true);
 expect(scene?.items[0].model).toBe(pack.models.get(key('cs_bandmask')));
 expect(scene?.items[1].model).toBe(pack.models.get(key('cs_bandana')));
});

test('a reversed clump order still selects the named normal and ripped shapes',async()=>{
 const c=new ScmClothes();
 c.setTextureAndModel('dogtag','neck',13);
 c.setTextureAndModel('cowboy','cowboy',16);
 const extra=await resolve(c);
 const {readDff}=await import('../src/assets/dff');
 for(const name of ['normal','ripped'] as const){
  const body=readPlayerBaseBody(files,name,'classic',false,{},undefined,undefined,extra);
  for(const [i,tag] of ['neck','cowboy'].entries()){
   const expected=readDff(pack.models.get(key(tag))!,name==='normal'?0:2);
   expect(body.model.geometries[5+i].positions).toEqual(expected.geometries[0].positions);
  }
 }
});

test('rejects broken accessory dimensions and truncated records',()=>{
 const invalid=Buffer.alloc(16);
 invalid.writeUInt32LE(8,4);
 invalid.writeUInt16LE(1,8);
 expect(()=>readWardrobePack('accessories',invalid)).toThrow(/dimensions/);
 expect(()=>readWardrobePack('accessories',bytes.subarray(0,-1))).toThrow(/record/);
});
