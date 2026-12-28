import {requireAsset} from './binary';
import {decodeDxt} from './dxt';
import type {ModelTexture} from './modelTextures';

const side=256,recordSize=4+side*side;
export type TattooPack=ReadonlyMap<number,Uint8Array>;

/** First DXT5 level for each _tattcolor in the supplied 2.11.311 player dictionary.
 * Index by the same texture keys used by shopping, previews and saved clothes. */
export function readTattooPack(bytes:Uint8Array):TattooPack{
 requireAsset(bytes.length===49*recordSize,'Invalid player tattoo pack size.');
 const index=new Map<number,Uint8Array>(),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 for(let i=0;i<bytes.length;i+=recordSize){
  const key=view.getUint32(i,true);
  requireAsset(key!==0&&!index.has(key),'Invalid player tattoo key.');
  index.set(key,bytes.subarray(i+4,i+recordSize));
 }
 return index;
}

let pending:Promise<TattooPack>|undefined;
export function loadTattooPack(){
 return pending??=(async()=>{
  const response=await fetch(import.meta.env.BASE_URL+'play/uniforms/tattoos.bin');
  requireAsset(response.ok&&response.body,'Missing player tattoo pack.');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  return readTattooPack(new Uint8Array(await new Response(stream).arrayBuffer()));
 })().catch(error=>{pending=undefined;throw error;});
}

/** Android CClothesBuilder::ConstructTextures (0x540850) composites slots 4–12
 * in order, copying nonzero pixels onto one transparent layer. BlendTextures
 * (0x541580) interpolates RGB over the stat-blended torso, keeping skin alpha.
 * The vest goes on after this, so covered ink stays under the cloth. */
export function applyPlayerTattoos(skin:ModelTexture,keys:readonly number[],pack:TattooPack){
 const base=skin.mips[0];
 requireAsset(base.width===side&&base.height===side&&base.data.length===side*side*4,'Unexpected player torso size.');
 let ink:Uint8ClampedArray|undefined;
 for(const key of keys){
  const blocks=pack.get(key);
  if(!blocks)continue;
  const layer=decodeDxt(blocks,side,side,'DXT5');
  if(!ink){ink=layer;continue;}
  for(let i=0;i<layer.length;i+=4)if(layer[i+3])ink.set(layer.subarray(i,i+4),i);
 }
 if(!ink)return skin;
 const data=base.data.slice();
 for(let i=0;i<data.length;i+=4){
  const alpha=ink[i+3];
  if(!alpha)continue;
  for(let c=i;c<i+3;c++)data[c]=Math.trunc(Math.fround(data[c]+Math.fround((ink[c]-data[c])*alpha/255)));
 }
 return {...skin,mips:[{width:side,height:side,data}]};
}
