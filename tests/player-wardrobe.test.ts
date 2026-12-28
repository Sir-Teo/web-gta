import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {expect,test} from 'vitest';
import {playerWardrobe,readWardrobePack,resolveGarments} from '../src/assets/playerWardrobe';
import {ScmClothes,CLOTHES_MODEL} from '../src/engine/ScmClothes';
import {nativeUppercaseKey as key} from '../src/engine/nativeKeyGen';

function classic(){
 const clothes=new ScmClothes();
 clothes.setTextureAndModel('vest','vest',0);
 clothes.setTextureAndModel('jeansdenim','jeans',2);
 clothes.setTextureAndModel('sneakerbincblk','sneaker',3);
 return clothes;
}

test('boots adjust only the visible long trouser shape and removing them restores it',()=>{
 const clothes=classic();
 expect(playerWardrobe(clothes)).toEqual([]);
 for(const shoe of ['biker','boxingshoe']){
  clothes.setTextureAndModel('cowboyboot',shoe,3);
  expect(playerWardrobe(clothes)[0]).toEqual({part:'legs',model:key('worktrboot'),texture:key('jeansdenim')});
  expect(clothes.modelKeys[CLOTHES_MODEL.legs]).toBe(key('jeans'));
  for(const short of ['legs','shorts','chonger','boxingshort','cutoff']){
   clothes.setTextureAndModel('shortskhaki',short,2);
   expect(playerWardrobe(clothes)[0].model).toBe(key(short));
  }
  clothes.setTextureAndModel('jeansdenim','jeans',2);
  clothes.setTextureAndModel('sneakerbincblk','sneaker',3);
  expect(playerWardrobe(clothes)).toEqual([]);
 }
});

test('bare slots skip downloads and unknown keys leave other garments intact',async()=>{
 const clothes=classic();
 clothes.setTextureAndModel('player_torso','torso',0);
 clothes.setTextureAndModelKeys(0,0,2);
 clothes.setTextureAndModel('foot','feet',3);
 const get=async(part:'torso'|'legs'|'feet')=>readWardrobePack(part,gunzipSync(readFileSync('public/play/uniforms/'+part+'.bin')));
 expect(await resolveGarments(playerWardrobe(clothes),async()=>{throw Error('Unexpected pack');}))
  .toEqual({torso:'bare',legs:'bare',feet:'bare'});
 clothes.setTextureAndModel('hoodyagreen','hoodya',0);
 clothes.setTextureAndModel('unavailable','jeans',2);
 const items=await resolveGarments(playerWardrobe(clothes),get);
 expect(items.torso).toMatchObject({model:expect.any(Uint8Array),texture:expect.any(Uint8Array)});
 expect(items.legs).toBeUndefined();
 expect(items.feet).toBe('bare');
});

test('wardrobe packs reject missing bytes and duplicate records',()=>{
 const bytes=gunzipSync(readFileSync('public/play/uniforms/feet.bin'));
 expect(()=>readWardrobePack('feet',bytes.subarray(0,7))).toThrow(/header/);
 expect(()=>readWardrobePack('feet',bytes.subarray(0,-1))).toThrow(/record/);
 expect(()=>readWardrobePack('feet',Buffer.concat([bytes,bytes]))).toThrow(/record/);
 expect(()=>readWardrobePack('legs',bytes)).toThrow(/dimensions/);
});
