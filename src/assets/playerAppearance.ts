import {playerBodyRatios,type PlayerBodyRatios} from './blendPlayerBody';
// Hair previews can first appear long after startup, across a Pages
// deployment. Keep the stylist in the client that opened this session.
import {stylePlayerHair} from './playerHair';
import type {readPlayerFiles} from './readPlayerFiles';
import {nativeUppercaseKey} from '../engine/nativeKeyGen';
import {CLOTHES_MODEL,CLOTHES_TEXTURE,type ScmClothes} from '../engine/ScmClothes';

const plain=nativeUppercaseKey('player_face'),blackTank=nativeUppercaseKey('vestblack');
const valet=nativeUppercaseKey('valet'),croupier=nativeUppercaseKey('croupier');
const ratioKey=(r:PlayerBodyRatios)=>[r.normal,r.fat,r.ripped].join(',');
export function playerAppearance(fat:number,muscle:number,clothes?:ScmClothes){
 const special=clothes?.modelKeys[CLOTHES_MODEL.special]===valet?clothes.textureKeys[CLOTHES_TEXTURE.special]:0;
 const uniform=special===valet?'valet' as const:special===croupier?'croupier' as const:undefined;
 const tank=!uniform&&clothes?.textureKeys[CLOTHES_TEXTURE.torso]===blackTank?'black' as const:undefined;
 const ratios=playerBodyRatios(fat,muscle),bodyKey=ratioKey(ratios)+(uniform?':'+uniform:tank?':'+tank:'');
 const face=clothes?.textureKeys[CLOTHES_TEXTURE.head]??0;
 const hair=face===plain?0:face;
 return {ratios,bodyKey,tank,uniform,hair,key:bodyKey+':'+hair};
}
type Appearance=ReturnType<typeof playerAppearance>;
type Body=Awaited<ReturnType<typeof readPlayerFiles>>;

/** One assembled base per live character. A preview never mutates this
 * base. Changing the body blend drops the previous cache entry. */
export class PlayerAppearance {
 requested=playerAppearance(0,0);
 private applied=this.requested;
 /** Whether the body asked for is the one on screen. */
 get installed(){return this.requested===this.applied;}
 private base?:{key:string;load:Promise<Body>};
 constructor(readonly files:File[],readonly character:object){}

 async update(next:Appearance,install:(body:Body,headOnly:boolean)=>boolean){
  // Cancel a pending preview even if the requested body is already on screen.
  this.requested=next;
  if(next.key===this.applied.key)return;
  try{
   if(this.base?.key!==next.bodyKey){
    const load=import('./readPlayerFiles').then(m=>m.readPlayerFiles(this.files,next.ratios,'classic',false,next.tank,next.uniform));
    this.base={key:next.bodyKey,load};
    load.catch(()=>{if(this.base?.load===load)this.base=undefined;});
   }
   const base=await this.base.load;
   if(next!==this.requested)return;
   if(install(next.hair?stylePlayerHair(base,next.hair):base,this.applied.bodyKey===next.bodyKey))this.applied=next;
  }finally{
   if(next===this.requested)this.requested=this.applied;
  }
 }
}
