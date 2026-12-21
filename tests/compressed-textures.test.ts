import {test,expect,afterEach} from 'vitest';
import * as THREE from 'three';
import {readTxd,decodeTexture} from '../src/assets/txd';
import {decodeNamedTextures,TextureDecodeCache} from '../src/assets/modelTextures';
import {nativeTexture,setCompressedTextureSupport} from '../src/assets/nativeTexture';
import {textureFixture,txdFixture} from './fixtures/native-assets';

// Red over green in a four-colour DXT1 block, then a zero-byte 2×2 and 1×1 tail.
const block=new Uint8Array([0,248,224,7,80,80,80,80]);
const dictionary=()=>txdFixture(textureFixture({width:4,height:4,format:0x31545844,mips:[block,new Uint8Array(),new Uint8Array()]}));
afterEach(()=>setCompressedTextureSupport(false));

test('a compressed decode cache keeps the stored DXT blocks and ends the chain before an absent level',()=>{
 const bytes=dictionary(),[texture]=decodeNamedTextures(['calibration_grid'],bytes,new TextureDecodeCache(true));
 expect(texture.compressed).toBe('DXT1');expect(texture.droppedMips).toEqual([1,2]);expect(texture.reconstructedMips).toBeUndefined();
 expect(texture.mips).toHaveLength(1);expect([...texture.mips[0].data]).toEqual([...block]);
 // The blocks are copied out, so transferring them never detaches the dictionary.
 expect(texture.mips[0].data.buffer).not.toBe(bytes.buffer);
 // Without the flag the chain is decoded and the tail rebuilt as before.
 const [decoded]=decodeNamedTextures(['calibration_grid'],bytes);
 expect(decoded.compressed).toBeUndefined();expect(decoded.mips).toHaveLength(3);expect(decoded.reconstructedMips).toEqual([1,2]);
});

test('compressed rasters upload as S3TC when the context has it, and DXT1 decodes to 16-bit 5551 otherwise, held only for the upload',()=>{
 const [texture]=decodeNamedTextures(['calibration_grid'],dictionary(),new TextureDecodeCache(true));
 // A phone's GPU without S3TC: the RGBA decode narrowed to five bits a channel and its one-bit alpha, two bytes a texel.
 const fallback=nativeTexture(texture) as THREE.DataTexture;
 expect(fallback.isDataTexture).toBe(true);expect(fallback.format).toBe(THREE.RGBAFormat);expect(fallback.type).toBe(THREE.UnsignedShort5551Type);expect(fallback.unpackAlignment).toBe(2);
 const pixels=decodeTexture(readTxd(dictionary())[0],0),five=(v:number)=>Math.round(v*31/255);
 expect([...fallback.image.data!]).toEqual(Array.from({length:16},(_,i)=>pixels[i*4+3]?five(pixels[i*4])<<11|five(pixels[i*4+1])<<6|five(pixels[i*4+2])<<1|1:0));
 const levels=fallback.mipmaps as unknown as {data:Uint16Array;released:boolean}[];expect(levels.map(m=>m.data.length)).toEqual([16]);
 // Once the GPU has it (three.js calls onUpdate after an upload) script memory lets the decode go, and a later upload
 // (a lost context restored) decodes the same texels again from the blocks the source keeps.
 const first=[...fallback.image.data!];expect(levels[0].released).toBe(false);
 fallback.onUpdate!(fallback);expect(levels[0].released).toBe(true);
 expect([...fallback.image.data!]).toEqual(first);expect(levels[0].released).toBe(false);
 setCompressedTextureSupport(true);
 const compressed=nativeTexture(texture) as THREE.CompressedTexture;
 expect(compressed.isCompressedTexture).toBe(true);expect(compressed.format).toBe(THREE.RGBA_S3TC_DXT1_Format);
 expect(compressed.mipmaps).toBe(texture.mips);expect(compressed.flipY).toBe(false);expect(compressed.generateMipmaps).toBe(false);
 // Uncompressed rasters keep the RGBA path.
 const [rgba]=decodeNamedTextures(['calibration_grid'],txdFixture(textureFixture({width:2,height:2,format:21,mips:[new Uint8Array(16)]})),new TextureDecodeCache(true));
 expect(rgba.compressed).toBeUndefined();expect((nativeTexture(rgba) as THREE.DataTexture).isDataTexture).toBe(true);
});

test('without S3TC an opaque DXT1 raster uploads as ASTC where the context has it, and one with transparent texels as 5551',()=>{
 setCompressedTextureSupport(false,true);
 const [opaque]=decodeNamedTextures(['calibration_grid'],dictionary(),new TextureDecodeCache(true));
 const texture=nativeTexture(opaque) as THREE.CompressedTexture;
 expect(texture.isCompressedTexture).toBe(true);expect(texture.format).toBe(THREE.RGBA_ASTC_4x4_Format);
 expect(texture.flipY).toBe(false);expect(texture.generateMipmaps).toBe(false);expect(texture.image).toMatchObject({width:4,height:4});
 // Sixteen bytes a block, converted for the upload alone.
 const [level]=texture.mipmaps as unknown as {data:Uint8Array;released:boolean}[];
 expect(level.released).toBe(true);expect(level.data).toHaveLength(16);expect(level.released).toBe(false);
 texture.onUpdate!(texture);expect(level.released).toBe(true);
 const punched=txdFixture(textureFixture({width:4,height:4,format:0x31545844,mips:[new Uint8Array([224,7,0,248,255,80,80,80])]}));
 const [holed]=decodeNamedTextures(['calibration_grid'],punched,new TextureDecodeCache(true));
 expect(nativeTexture(holed)).toMatchObject({isDataTexture:true,type:THREE.UnsignedShort5551Type});
 // S3TC, where there is any, is the raster as it is stored.
 setCompressedTextureSupport(true,true);
 expect((nativeTexture(opaque) as THREE.CompressedTexture).format).toBe(THREE.RGBA_S3TC_DXT1_Format);
});
