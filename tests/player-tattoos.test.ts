import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {expect,test} from 'vitest';
import {applyPlayerTattoos,readTattooPack} from '../src/assets/playerTattoos';
import {PLAYER_CLASSIC_FILES,readPlayerBaseBody} from '../src/assets/readPlayerBaseBody';
import {decodeDxt} from '../src/assets/dxt';
import {nativeUppercaseKey as key} from '../src/engine/nativeKeyGen';
import {CLOTHES_TEXTURE,ScmClothes} from '../src/engine/ScmClothes';
import {playerAppearance} from '../src/assets/playerAppearance';
import {ScmIntroRectangles} from '../src/engine/ScmMessages';
import {placeTattooPreview} from '../src/ui/touchTattooPreview';

const raw=gunzipSync(readFileSync('public/play/uniforms/tattoos.bin')),pack=readTattooPack(raw);
const root='public/play/world/files';
const parts=new Map(PLAYER_CLASSIC_FILES.map(name=>[name,new Uint8Array(readFileSync(root+'/player/'+name))]));
const skin=readPlayerBaseBody(parts,{normal:.35,fat:.5,ripped:.15},'classic',false,{torso:'bare'}).textures[0];
const digest=(pixels:Uint8ClampedArray)=>createHash('sha256').update(pixels).digest('hex');

test('every priced tattoo has distinct ink on blended skin and belongs to a shop slot',()=>{
 const section=readFileSync(root+'/data/shopping.dat','utf8').split('section Tattoos')[1].split(/\bend\b/)[0];
 const items=[...section.matchAll(/^\s*(\d\w+)\s+\w+\s+(\d+)\s+-/gm)];
 expect(items).toHaveLength(48);
 expect(pack.size).toBe(49);
 expect(pack.has(key('4nation'))).toBe(true);
 const base=digest(skin.mips[0].data),seen=new Set([base]),slots=new Set<number>();
 for(const [,name,slot] of items){
  const clothes=new ScmClothes();
  clothes.setTextureAndModelKeys(key(name),0,+slot);
  const {tattoos}=playerAppearance(0,0,clothes);
  expect(tattoos).toEqual([key(name)]);
  const ink=applyPlayerTattoos(skin,tattoos,pack);
  const hash=digest(ink.mips[0].data);
  expect(seen.has(hash),name).toBe(false);
  seen.add(hash);slots.add(+slot);
 }
 expect([...slots]).toEqual([4,5,6,7,8,9,10,11,12]);
 expect(digest(skin.mips[0].data)).toBe(base);
 expect(applyPlayerTattoos(skin,[key('missing')],pack)).toBe(skin);
 expect(()=>readTattooPack(raw.subarray(1))).toThrow('size');
});

test('later nonzero ink replaces earlier ink before RGB interpolation and skin alpha survives',()=>{
 const keys=['4rip','4spider','9gun'].map(key);
 const layers=keys.map(k=>decodeDxt(pack.get(k)!,256,256,'DXT5')).reverse();
 const actual=applyPlayerTattoos(skin,keys,pack).mips[0].data,original=skin.mips[0].data;
 let partial=0,overlaps=0;
 for(let i=0;i<actual.length;i+=4){
  const ink=layers.find(layer=>layer[i+3]);
  if(ink&&ink[i+3]<255)partial++;
  if(layers[1][i+3]&&layers[2][i+3])overlaps++;
  for(let k=0;k<4;k++){
   const a=ink&&k<3?ink[i+3]:0;
   const expected=Math.floor((original[i+k]*(255-a)+(ink?.[i+k]??0)*a)/255);
   if(actual[i+k]!==expected)throw Error('Wrong tattoo pixel at byte '+(i+k));
  }
 }
 expect(overlaps).toBeGreaterThan(0);
 expect(partial).toBeGreaterThan(0);
});

test('the APK tattoo preview fits its four layouts without editing the script records',()=>{
 const source=new ScmIntroRectangles();
 source.drawRect(280,58,70,70,[0,0,0,255]);
 source.drawSprite(1,280,58,64,64,[255,255,255,200]);
 for(const [file,width,height,y] of [
  ['TouchDefaultPhone3x2',520,360,190],['TouchDefaultPhoneWidescreen',844,390,190],
  ['TouchDefaultTablet4x3',1024,768,170],['TouchDefaultTabletWidescreen',1280,768,190],
 ] as const){
  const copy=source.rectangles.slice(0,2);
  placeTattooPreview(copy,file,width,height);
  const [frame,icon]=copy;
  expect(icon.colour[3]).toBe(255);
  expect((icon.cornerA.y+icon.cornerB.y)/2).toBe(y);
  expect(frame.cornerA.x).toBeGreaterThan(440);
  expect(frame.cornerB.x).toBeLessThan(640);
  expect(frame.cornerB.y-icon.cornerB.y).toBe(2);
  expect(frame.cornerA.x).toBeLessThan(icon.cornerA.x);
 }
 expect(source.rectangles[1].colour[3]).toBe(200);
 expect(source.rectangles[1].cornerA).toEqual({x:248,y:26});
 expect(CLOTHES_TEXTURE).toMatchObject({upperLeftArm:4,lowerLeftArm:5,lowerBack:12});
});
