import {requireAsset} from './binary';
import type {DffModel,ModelGeometry} from './dff';
import {remapPlayerSkin} from './remapPlayerSkin';
import {skinFrames} from '../animation/skeleton';
export const PLAYER_BODY_PARTS=['torso','head','hands','legs','feet'] as const;
export type PlayerBodyPart=typeof PLAYER_BODY_PARTS[number];
/** Bind one or more selected parts to the same skeleton. For barber previews
 * the assembled body's first atomic already has the template palette. */
export function playerPartBinder(template:DffModel){
 const targetAtomic=template.atomics[0],target=template.geometries[targetAtomic.geometry]?.skin;
 requireAsset(target,'Player template requires skin data.');
 skinFrames(template,target.boneCount);
 const targetHierarchy=template.frames.find(f=>f.hanim?.nodes.length===target.boneCount)!.hanim!;
 let variant:string|undefined;
 return (name:string,part:DffModel,texture:string)=>{
  requireAsset(part&&part.atomics.length===1,`Player ${name} requires one selected atomic.`);
  const atomic=part.atomics[0],partVariant=part.frames[atomic.frame]?.name.toLowerCase();
  requireAsset(partVariant&&['normal','fat','ripped'].includes(partVariant)&&(!variant||variant===partVariant),'Player parts require one consistent named body variant.');variant=partVariant;
  const geometry=part.geometries[atomic.geometry];
  requireAsset(geometry?.skin&&geometry.uvs.length>0,`Player ${name} requires skinned textured geometry.`);
  requireAsset(typeof texture==='string'&&texture.length>0,`Player ${name} requires an explicit texture binding.`);
  skinFrames(part,geometry.skin.boneCount);
  const hierarchy=part.frames.find(f=>f.hanim?.nodes.length===geometry.skin!.boneCount)!.hanim!;
  const copy=structuredClone(geometry);
  copy.skin=remapPlayerSkin(geometry.skin,hierarchy,target,targetHierarchy);
  copy.materials=copy.materials.map(m=>({...m,color:[255,255,255,255],texture,mask:''}));
  return copy;
 };
}

/** Assemble already selected body variants on the player's skeleton.
 * Texture names are explicit constructed slot bindings, not global TXD fallbacks. */
export function assemblePlayerBody(template:DffModel,parts:Record<PlayerBodyPart,DffModel>,textures:Record<PlayerBodyPart,string>,extras:readonly {name:string;part:DffModel}[]=[]):DffModel{
 requireAsset(template.atomics.length===1,'Player template requires one atomic.');
 const bind=playerPartBinder(template),targetAtomic=template.atomics[0];
 const geometries:ModelGeometry[]=[],warnings=new Set(template.warnings);
 const components=PLAYER_BODY_PARTS.map(name=>({name,part:parts[name],texture:textures[name]}));
 for(const {name,part,texture} of [...components,...extras.map(({name,part})=>({name,part,texture:name}))]){
  geometries.push(bind(name,part,texture));
  part.warnings.forEach(w=>warnings.add(`${name}: ${w}`));
 }
 warnings.add('Body parts assembled on the player skeleton; seam processing is not applied.');
 return {frames:structuredClone(template.frames),geometries,atomics:geometries.map((_,geometry)=>({frame:targetAtomic.frame,geometry,flags:5})),warnings:[...warnings]};
}
