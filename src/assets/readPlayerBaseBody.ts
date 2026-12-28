import type {Accessories} from './playerAccessories';
import {wearGarment,type Garments} from './playerWardrobe';
import {applyPlayerTattoos,type TattooPack} from './playerTattoos';
import {decodeDxt} from './dxt';
import {uniformParts,type PlayerUniform} from './playerUniform';
export {uniformFiles,type PlayerUniform} from './playerUniform';
import {readDff} from './dff';
import {assemblePlayerBody,PLAYER_BODY_PARTS,type PlayerBodyPart} from './assemblePlayerBody';
import {decodeNamedTextures} from './modelTextures';
import {requireAsset} from './binary';
import {composePlayerTexture} from './composePlayerTexture';
import {playerPartReader} from './readPlayerPart';
import {blendPlayerTextures,type PlayerBodyRatios} from './blendPlayerBody';

export const PLAYER_BASE_FILES=['player.dff',...PLAYER_BODY_PARTS.map(name=>`${name}.dff`),
 'player_torso.txd','player_face.txd','player_legs.txd','player_feet.txd'] as const;
export const PLAYER_CLASSIC_FILES=[...PLAYER_BASE_FILES,'vest.dff','vest.txd','jeans.dff','jeansdenim.txd','sneaker.dff','sneakerbincblk.txd'] as const;
/** The cutscene player's own parts (CClothes::RebuildCutscenePlayer, ConstructPedModel with bCutscenePlayer): PLAYER.IMG's
 * cs_head and cs_hands, skinned to the face's and thumbs' bones, on csplay's 61-bone skeleton (gta3.img). */
export const PLAYER_CUTSCENE_FILES=['csplay.dff','cs_head.dff','cs_hands.dff'] as const;
export type PlayerBodyVariant='normal'|'fat'|'ripped';
/** Read native body variants with optional wardrobe parts: one of the three bodies whole, or the
 * three blended by CClothesBuilder's ratios (`blendPlayerBody.ts`), skin textures and all. */
export function readPlayerBaseBody(files:ReadonlyMap<string,Uint8Array>,variant:PlayerBodyVariant|PlayerBodyRatios='normal',outfit:'bare'|'vest'|'classic'='bare',cutscene=false,garments:Garments={},uniform?:PlayerUniform,tattoos?:{keys:readonly number[];pack:TattooPack},accessories?:Accessories){
 const select=playerPartReader(variant);
 const ratios=typeof variant==='object'?variant:undefined;
 requireAsset(['bare','vest','classic'].includes(outfit),'Unknown player outfit.');
 const bytes=(name:string)=>{const data=files.get(name);requireAsset(data,`Missing player base file: ${name}.`);return data;};
 const read=(name:string,data=bytes(name))=>select(name,data);
 const special=uniform&&uniformParts(uniform,cutscene);
 const jacket=special?.body?.torso[0]==='valet';
 const parts=Object.fromEntries(PLAYER_BODY_PARTS.map(name=>{
  if(name==='head'&&accessories?.flatHead&&!special?.head)return [name,read('flatears',accessories.flatHead)];
  if(name==='head'||name==='hands'){
   const replacement=special?.[name];
   return [name,read((replacement??(cutscene?'cs_'+name:name))+'.dff')];
  }
  if(special?.body)return [name,read(special.body[name][0]+'.dff')];
  const item=garments[name];
  if(item&&item!=='bare')return [name,read(name,item.model)];
  const dressed=!item&&(name==='torso'?outfit!=='bare':outfit==='classic');
  return [name,read(dressed?{torso:'vest.dff',legs:'jeans.dff',feet:'sneaker.dff'}[name]:name+'.dff')];
 })) as Record<PlayerBodyPart,ReturnType<typeof readDff>>;
 const suffix=ratios||variant==='normal'?'':`_${variant}`;
 const bindings={torso:`torso${suffix}`,head:'face',hands:`torso${suffix}`,legs:`legs${suffix}`,feet:'foot'};
 const extras=accessories?.items.map(({slot,model})=>({name:slot,part:read(slot,model)}));
 const model=assemblePlayerBody(readDff(bytes(cutscene?'csplay.dff':'player.dff')),parts,jacket?{...bindings,torso:'special'}:bindings,extras);
 if(!ratios)model.warnings.push('One body whole: stat blending is not applied.');
 const slots=[['player_torso.txd',bindings.torso],['player_face.txd',bindings.head],
  ['player_legs.txd',bindings.legs],['player_feet.txd',bindings.feet]];
 const textures=slots.flatMap(([dictionary,raster])=>{
  // ConstructTextures: the torso's and the legs' skins blended from their _fat and _ripped rasters by the same ratios.
  const blend=ratios&&(raster==='torso'||raster==='legs');
  const names=blend?[raster,`${raster}_fat`,`${raster}_ripped`]:[raster];
  const decoded=decodeNamedTextures(names,bytes(dictionary));
  requireAsset(decoded.length===names.length,`${dictionary} requires base raster ${names.join(', ')}.`);
  if(!blend)return decoded;
  const by=(name:string)=>decoded.find(t=>t.name.toLowerCase()===name)!;
  return [blendPlayerTextures(by(raster),by(`${raster}_fat`),by(`${raster}_ripped`),ratios)];
 });
 if(tattoos)textures[0]=applyPlayerTattoos(textures[0],tattoos.keys,tattoos.pack);
 if(special?.face){
  const data=decodeDxt(bytes(special.face),128,128,'DXT1');
  for(let i=3;i<data.length;i+=4)data[i]=255;
  textures[1]={...textures[1],filter:2,hasAlpha:false,mips:[{width:128,height:128,data}]};
 }
 for(const [part,slot,dictionary,raster] of [
  ['torso',0,'vest.txd','vest'],['legs',2,'jeansdenim.txd','legs'],['feet',3,'sneakerbincblk.txd','sneakerbincblk'],
 ] as const){
  if(special?.body){
   const layer=wearGarment(textures[slot],part,bytes(special.body[part][1]));
   // The valet jacket is itself the special component. Its hands keep
   // the base skin. Other sets use the torso atlas for their hands too.
   if(jacket&&part==='torso')textures.push({...layer,name:'special'});
   else textures[slot]=layer;
   continue;
  }
  const item=garments[part];
  if(item){
   if(item!=='bare')textures[slot]=wearGarment(textures[slot],part,item.texture);
   continue;
  }
  if(part==='torso'?outfit==='bare':outfit!=='classic')continue;
  const layers=decodeNamedTextures([raster],bytes(dictionary));
  requireAsset(layers.length===1,`${dictionary} requires garment raster ${raster}.`);
  textures[slot]=composePlayerTexture(textures[slot],layers);
 }
 if(accessories)for(const item of accessories.items)textures.push(item.texture);
 return {model,textures,variant,playerBody:true as const};
}
