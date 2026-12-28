import {CLOTHES_MODEL,CLOTHES_TEXTURE,type ScmClothes} from '../engine/ScmClothes';
import {nativeUppercaseKey as key} from '../engine/nativeKeyGen';
import {decodeDxt} from './dxt';
import type {ModelTexture} from './modelTextures';
import {uniformParts,type PlayerUniform} from './playerUniform';
import {loadWardrobePack} from './playerWardrobe';

const slots=['necklace','bracelet','glasses','hats'] as const;
export type AccessorySlot=typeof slots[number];
export interface AccessorySelection {
 items:{slot:AccessorySlot;model:number;texture:number}[];
 head?:'head'|'flatears';
}
export interface Accessories {
 items:{slot:AccessorySlot;model:Uint8Array;texture:ModelTexture}[];
 flatHead?:Uint8Array;
}
const keys=(names:string)=>new Set(names.split(' ').map(key));
// clothes.dat EXCLUSIVE blocks use the original necklace style to pick a fit.
const necks=new Map<number,Map<number,number>>();
for(const style of ['neck','neck2']){
 const fit=new Map<number,number>();
 for(const [shape,tops] of Object.entries({
  hoodya:'hoodya hoodjack',field:'field',bb:'bbjack',
  shirt:'shirtb denim wcoat coach painter shirta hawaii suit1 suit2 leather policeshirt',
  tracky:style==='neck'?'trackytop1 tshirt tshirt2 baseball sweat':'',
 }))if(tops)for(const top of keys(tops))fit.set(top,key(style+'_'+shape));
 necks.set(key(style),fit);
}
const sleeves=keys('hoodya shirtb field trackytop1 bbjack sweat coach hoodjack leather');
const watch=key('watch'),wideWatch=key('watch_hoody');
const hideGlasses=keys('helmet moto boxingcap hockeymask');
const flatEars=keys('bandknots skullycap moto');
const covered=keys('bandana helmet cowboy trilby hattiger hatmanc cap capknit caprimup capback boxingcap bowler boater beret captruck capover capovereye capside bikerhelmet');
const braids=keys('cornrows tramline');
const cuts=new Map(['bandana','bandknots','zorromask','bandmask','bikerhelmet'].map(name=>[key(name),key(name==='zorromask'?'cs_zorro':'cs_'+name)]));

/** These are effective draw keys only. All hidden items stay in the save. */
export function playerAccessories(clothes:ScmClothes,uniform?:PlayerUniform):AccessorySelection{
 const m=clothes.modelKeys,t=clothes.textureKeys;
 const result:AccessorySelection={items:[]};
 const hat=t[CLOTHES_TEXTURE.hats]?m[CLOTHES_MODEL.hats]:0;
 const shirt=uniform&&uniformParts(uniform,false).body?.torso[0];
 const top=shirt?key(shirt):m[CLOTHES_MODEL.torso];
 for(const slot of slots){
  const texture=t[CLOTHES_TEXTURE[slot]];
  let model=m[CLOTHES_MODEL[slot]];
  if(!texture||!model||slot==='glasses'&&hideGlasses.has(hat))continue;
  if(slot==='necklace')model=necks.get(model)?.get(top)??model;
  if(slot==='bracelet'&&model===watch&&sleeves.has(top))model=wideWatch;
  result.items.push({slot,model,texture});
 }
 if(hat&&uniform!=='balaclava'&&uniform!=='gimpleg'){
  const braided=braids.has(m[CLOTHES_MODEL.head]);
  if(flatEars.has(hat)&&(!braided||hat!==key('bandknots')))result.head='flatears';
  else if(!braided&&covered.has(hat))result.head='head';
 }
 return result;
}

function decodeAccessory(name:string,bytes:Uint8Array):ModelTexture{
 const view=new DataView(bytes.buffer,bytes.byteOffset,4);
 const width=view.getUint16(0,true),height=view.getUint16(2,true);
 const rgb=bytes.length-4===width*height/2;
 const data=decodeDxt(bytes.subarray(4),width,height,rgb?'DXT1':'DXT5');
 let hasAlpha=false;
 for(let i=3;i<data.length;i+=4){
  if(rgb)data[i]=255;
  else if(data[i]!==255)hasAlpha=true;
 }
 return {name,filter:2,addressU:1,addressV:1,hasAlpha,mips:[{width,height,data}]};
}

export async function resolveAccessories(selection:AccessorySelection|undefined,cutscene:boolean,getPack=loadWardrobePack){
 if(!selection?.items.length)return;
 const {models,textures}=await getPack('accessories');
 const result:Accessories={items:[]};
 for(const item of selection.items){
  const model=models.get(cutscene?cuts.get(item.model)??item.model:item.model);
  const raster=textures.get(item.texture);
  if(!model||!raster)continue;
  result.items.push({slot:item.slot,model,texture:decodeAccessory(item.slot,raster)});
  if(item.slot==='hats'&&selection.head==='flatears')result.flatHead=models.get(key(cutscene?'cs_flatears':'flatears'));
 }
 return result;
}
