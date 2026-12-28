import {CLOTHES_MODEL,CLOTHES_TEXTURE,type ScmClothes} from '../engine/ScmClothes';
import {nativeUppercaseKey as key} from '../engine/nativeKeyGen';
import {requireAsset} from './binary';
import {decodeDxt} from './dxt';
import type {ModelTexture} from './modelTextures';

const parts=['torso','legs','feet'] as const;
type Part=typeof parts[number];
type Selection={part:Part;model:number;texture:number};
export type Wardrobe=readonly Selection[];
export type Garments=Partial<Record<Part,{model:Uint8Array;texture:Uint8Array}|'bare'>>;
const classic={
 torso:{model:key('vest'),texture:key('vest')},
 legs:{model:key('jeans'),texture:key('jeansdenim')},
 feet:{model:key('sneaker'),texture:key('sneakerbincblk')},
};
const bare={torso:key('player_torso'),legs:key('player_legs'),feet:key('foot')};
const boots=new Set(['biker','boxingshoe'].map(key));
const shortLegs=new Set(['legs','chonger','boxingshort','shorts','cutoff'].map(key));
const bootLegs=key('worktrboot');
/** clothes.dat changes long trousers when worn over boots. Only the effective
 * model changes. The shirt, trouser and shoe keys in the save remain intact. */
export function playerWardrobe(clothes:ScmClothes):Wardrobe{
 const result:Selection[]=[];
 for(const part of parts){
  const slot=part==='feet'?'shoes':part;
  let model=clothes.modelKeys[CLOTHES_MODEL[slot]],texture=clothes.textureKeys[CLOTHES_TEXTURE[slot]];
  if(!texture||texture===bare[part]){model=0;texture=0;}
  if(part==='legs'&&model&&boots.has(clothes.modelKeys[CLOTHES_MODEL.shoes])&&!shortLegs.has(model))model=bootLegs;
  if(texture!==classic[part].texture||model!==classic[part].model)result.push({part,model,texture});
 }
 return result;
}

const dimensions={torso:[256,256],legs:[128,256],feet:[64,64],hair:[128,128]};
type PackName=Part|'accessories'|'hair';
export function readWardrobePack(part:PackName,bytes:Uint8Array){
 const models=new Map<number,Uint8Array>(),textures=new Map<number,Uint8Array>();
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const [width,height]=part==='accessories'?[0,0]:dimensions[part],pixels=width*height;
 for(let at=0;at<bytes.length;){
  requireAsset(at+8<=bytes.length,'Truncated player wardrobe header.');
  const id=view.getUint32(at,true),tag=view.getUint32(at+4,true),length=tag&0x7fffffff;
  at+=8;
  const geometry=tag>=0x80000000,table=geometry?models:textures;
  requireAsset(length>0&&at+length<=bytes.length&&!table.has(id),'Invalid player wardrobe record.');
  if(!geometry&&part==='accessories'){
   requireAsset(length>4,'Truncated player accessory.');
   const w=view.getUint16(at,true),h=view.getUint16(at+2,true);
   requireAsset(w>=4&&h>=4&&w<=128&&h<=128&&!(w&(w-1))&&!(h&(h-1))&&
    (length===4+w*h||length===4+w*h/2),'Invalid player accessory dimensions.');
  }else requireAsset(geometry||length===pixels/2||(part!=='hair'&&length===pixels),'Invalid player garment dimensions.');
  table.set(id,bytes.subarray(at,at+length));at+=length;
 }
 requireAsset(models.size&&textures.size,'Empty player wardrobe.');
 return {models,textures};
}
type Pack=ReturnType<typeof readWardrobePack>;
const pending=new Map<PackName,Promise<Pack>>();
export function loadWardrobePack(part:PackName){
 let request=pending.get(part);
 if(!request){
  request=fetch(import.meta.env.BASE_URL+'play/uniforms/'+part+'.bin').then(async response=>{
   requireAsset(response.ok&&response.body,'Missing wardrobe for '+part);
   const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
   return readWardrobePack(part,new Uint8Array(await new Response(stream).arrayBuffer()));
  });
  pending.set(part,request);
  request.catch(()=>pending.delete(part));
 }
 return request;
}

export async function resolveGarments(selection:Wardrobe,getPack:(part:Part)=>Promise<Pack>=loadWardrobePack){
 const result:Garments={};
 await Promise.all(selection.map(async({part,model,texture})=>{
  if(!texture){result[part]='bare';return;}
  const pack=await getPack(part);
  const shape=pack.models.get(model),layer=pack.textures.get(texture);
  // Unknown keys from mods or incomplete shops should not prevent the
  // other valid items from being equipped.
  if(shape&&layer)result[part]={model:shape,texture:layer};
 }));
 return result;
}

/** Android PlaceTextureOnTopOfTexture (0x544218) preserves skin beneath
 * translucent garment edges. RGB DXT1 has opaque black in three-colour blocks. */
export function wearGarment(skin:ModelTexture,part:Part,bytes:Uint8Array):ModelTexture{
 const [width,height]=dimensions[part],base=skin.mips[0];
 requireAsset(base.width===width&&base.height===height,'Unexpected garment base size.');
 const opaque=bytes.length===width*height/2;
 const data=decodeDxt(bytes,width,height,opaque?'DXT1':'DXT5');
 for(let i=0;i<data.length;i+=4){
  const alpha=opaque?255:data[i+3];
  if(alpha<250){
   const a=Math.fround(alpha/255),b=Math.fround(1-a);
   for(let c=i;c<i+3;c++)data[c]=Math.trunc(Math.fround(Math.fround(data[c]*a)+base.data[c]*b));
  }
  data[i+3]=255;
 }
 return {...skin,filter:2,hasAlpha:false,mips:[{width,height,data}]};
}
