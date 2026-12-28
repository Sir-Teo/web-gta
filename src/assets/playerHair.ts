import {nativeUppercaseKey as key} from '../engine/nativeKeyGen';
import {playerPartBinder,PLAYER_BODY_PARTS} from './assemblePlayerBody';
import {requireAsset} from './binary';
import {decodeDxt} from './dxt';
import {loadWardrobePack} from './playerWardrobe';
import {playerPartReader} from './readPlayerPart';
import type {readPlayerBaseBody} from './readPlayerBaseBody';

const plain=key('player_face'),head=key('head');
const cuts=new Map(['highafro','wedge','slope','jheri','cornrows','tramline','groovecut','mohawk','afro','flattop','elvishair']
 .map(name=>[key(name),key('cs_'+name)]));
let face:Promise<Uint8Array>|undefined;
function defaultFace(){
 if(!face){
  face=fetch(import.meta.env.BASE_URL+'play/uniforms/player_face.dxt1').then(async response=>{
   requireAsset(response.ok,'Missing player face.');
   const bytes=new Uint8Array(await response.arrayBuffer());
   requireAsset(bytes.length===8192,'Invalid player face.');
   return bytes;
  });
  face.catch(()=>{face=undefined;});
 }
 return face;
}

/** The barber changes the head model and face dictionary independently.
 * A hat may override just the model. Keep the cached base intact for cancel. */
export async function stylePlayerHair<T extends ReturnType<typeof readPlayerBaseBody>>(
 base:T,{hair,hairModel}:{hair:number;hairModel:number},cutscene=false):Promise<T>{
 if(!hair)return base;
 const replace=hairModel&&hairModel!==head;
 const pack=replace||hair!==plain?await loadWardrobePack('hair'):undefined;
 // Local imports can still use the standard face in player_face.txd.
 const bytes=hair===plain?await defaultFace().catch(()=>undefined):pack?.textures.get(hair);
 if(!bytes)return base;
 const data=decodeDxt(bytes,128,128,'DXT1');
 for(let i=3;i<data.length;i+=4)data[i]=255;
 const textures=base.textures.slice();
 const slot=textures.findIndex(t=>t.name==='face');
 requireAsset(slot>=0,'Missing face binding.');
 textures[slot]={...textures[slot],filter:2,hasAlpha:false,mips:[{width:128,height:128,data}]};
 let model=base.model;
 if(replace){
  const shape=pack?.models.get(cutscene?cuts.get(hairModel)??hairModel:hairModel);
  if(!shape)return base;
  const part=playerPartReader(base.variant)('head',shape);
  const geometries=model.geometries.slice();
  geometries[model.atomics[PLAYER_BODY_PARTS.indexOf('head')].geometry]=playerPartBinder(model)('head',part,'face');
  model={...model,geometries};
 }
 return {...base,model,textures};
}
