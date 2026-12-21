import {ExternalTexture,type Texture,type WebGLRenderer} from 'three';

/* Most of a street's textures are small and of a few shapes: some fifteen sizes and formats for the 240 in view around
 * Grove Street. Those of a shape share array textures, a layer each, so that spans with different textures can still be
 * one draw (staticBatches). A layer samples as its own texture did: it wraps, filters and has mip levels by itself,
 * which an atlas would not give it. */

/** Layers are made this many bytes at a time, within the counts below. */
const PAGE_BYTES=512*1024,FEWEST=4,MOST=128;
/** three.js's constants as WebGL's. */
const WRAP:Record<number,number>={1000:0x2901,1001:0x812f,1002:0x8370};
const FILTER:Record<number,number>={1003:0x2600,1004:0x2700,1005:0x2702,1006:0x2601,1007:0x2701,1008:0x2703};
/** RGBA_S3TC_DXT1, DXT3, DXT5 and RGBA_ASTC_4x4: three.js numbers them as WebGL does. */
const COMPRESSED=new Set([33777,33778,33779,37808]);
const RGBA=1023,BYTE=1009,PACKED_5551=1018;

interface Level {data:ArrayBufferView;width:number;height:number;release?():void}
/** The internal format, transfer type and row alignment of a texture with these, or none: one this does not keep. */
function storage(texture:Texture){
 if(COMPRESSED.has(texture.format))return {internal:texture.format as number,type:0,alignment:4};
 if(texture.format!==RGBA)return undefined;
 if(texture.type===BYTE)return {internal:0x8058,type:0x1401,alignment:4};
 if(texture.type===PACKED_5551)return {internal:0x8057,type:0x8034,alignment:2};
 return undefined;
}

export interface Layer {page:LayerPage;index:number;/** The last frame that drew it. */seen:number;gone:boolean}
export class LayerPage {
 readonly texture=new ExternalTexture();
 readonly layers=new Map<number,Layer>();
 readonly free:number[]=[];
 constructor(readonly id:number,readonly gl:WebGLTexture,readonly depth:number,readonly bytes:number){
  this.texture.sourceTexture=gl;for(let i=depth;i--;)this.free.push(i);
 }
}

export class TextureLayers {
 private readonly pages=new Map<string,LayerPage[]>();
 private count=0;
 constructor(private readonly renderer:WebGLRenderer){}
 get stats(){let pages=0,bytes=0,layers=0;for(const list of this.pages.values())for(const p of list){pages++;bytes+=p.bytes;layers+=p.layers.size;}return {pages,layers,bytes};}
 /** The texture's layer, uploaded if it has none; undefined for a texture that cannot be one. */
 layer(texture:Texture,frame:number):Layer|undefined{
  const kind=storage(texture),levels=texture.mipmaps as unknown as Level[]|undefined;
  if(!kind||!levels?.length||texture.flipY||texture.premultiplyAlpha)return;
  const {width,height}=levels[0];
  const shape=[width,height,levels.length,kind.internal,texture.wrapS,texture.wrapT,texture.magFilter,texture.minFilter,texture.anisotropy].join();
  let pages=this.pages.get(shape);if(!pages)this.pages.set(shape,pages=[]);
  for(const page of pages){const held=page.layers.get(texture.id);if(held){held.seen=frame;return held;}}
  const gl=this.renderer.getContext() as WebGL2RenderingContext,{state}=this.renderer;
  let page=pages.find(p=>p.free.length);
  if(!page){
   const bytes=levels.reduce((sum,l)=>sum+l.data.byteLength,0),depth=Math.min(MOST,Math.max(FEWEST,Math.floor(PAGE_BYTES/bytes)));
   const handle=gl.createTexture()!;
   state.bindTexture(gl.TEXTURE_2D_ARRAY,handle);
   gl.texStorage3D(gl.TEXTURE_2D_ARRAY,levels.length,kind.internal,width,height,depth);
   gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,WRAP[texture.wrapS]);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,WRAP[texture.wrapT]);
   gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,FILTER[texture.magFilter]);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,FILTER[texture.minFilter]);
   const anisotropic=texture.anisotropy>1&&this.renderer.extensions.get('EXT_texture_filter_anisotropic') as {TEXTURE_MAX_ANISOTROPY_EXT:number}|null;
   if(anisotropic)gl.texParameterf(gl.TEXTURE_2D_ARRAY,anisotropic.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(texture.anisotropy,this.renderer.capabilities.getMaxAnisotropy()));
   pages.push(page=new LayerPage(this.count++,handle,depth,bytes*depth));
  }else state.bindTexture(gl.TEXTURE_2D_ARRAY,page.gl);
  const index=page.free.pop()!;
  // Through three.js's own record of the unpack state, which its next upload trusts.
  const unpack=state as unknown as {pixelStorei(name:number,value:number|boolean):void};
  unpack.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);unpack.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);unpack.pixelStorei(gl.UNPACK_ALIGNMENT,kind.alignment);
  levels.forEach((level,l)=>{
   if(kind.type)gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,l,0,0,index,level.width,level.height,1,gl.RGBA,kind.type,level.data);
   else gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY,l,0,0,index,level.width,level.height,1,kind.internal,level.data);
   level.release?.();
  });
  const layer:Layer={page,index,seen:frame,gone:false};
  page.layers.set(texture.id,layer);
  return layer;
 }
 /** Lets go of the layers last drawn before `frame`, and of the pages left empty: their ids. */
 sweep(frame:number){
  const gone=new Set<number>();
  for(const [shape,pages] of this.pages){
   const kept=pages.filter(page=>{
    for(const [id,layer] of page.layers)if(layer.seen<frame){layer.gone=true;page.layers.delete(id);page.free.push(layer.index);}
    if(page.layers.size)return true;
    gone.add(page.id);this.drop(page);return false;
   });
   if(kept.length)this.pages.set(shape,kept);else this.pages.delete(shape);
  }
  return gone;
 }
 private drop(page:LayerPage){this.renderer.getContext().deleteTexture(page.gl);page.texture.sourceTexture=null;}
 dispose(){for(const pages of this.pages.values())for(const page of pages){for(const layer of page.layers.values())layer.gone=true;this.drop(page);}this.pages.clear();}
}
