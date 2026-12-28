import {playerAccessories} from './playerAccessories';
import {playerBodyRatios,type PlayerBodyRatios} from './blendPlayerBody';
// Hair previews can first appear long after startup, across a Pages
// deployment. Keep the stylist in the client that opened this session.
import {stylePlayerHair} from './playerHair';
import type {readPlayerFiles} from './readPlayerFiles';
import {playerUniform} from './playerUniform';
import {CLOTHES_MODEL,CLOTHES_TEXTURE,type ScmClothes} from '../engine/ScmClothes';
import {playerWardrobe} from './playerWardrobe';
const ratioKey=(r:PlayerBodyRatios)=>[r.normal,r.fat,r.ripped].join(',');
export function playerAppearance(fat:number,muscle:number,clothes?:ScmClothes){
 const uniform=clothes&&playerUniform(clothes);
 const masked=uniform==='balaclava'||uniform==='gimpleg';
 const wardrobe=clothes&&(!uniform||uniform==='balaclava')?playerWardrobe(clothes):[];
 const accessories=clothes&&playerAccessories(clothes,uniform);
 const tattoos=clothes?Array.from(clothes.textureKeys.subarray(CLOTHES_TEXTURE.upperLeftArm,CLOTHES_TEXTURE.lowerBack+1)).filter(Boolean):[];
 const ratios=playerBodyRatios(fat,muscle);
 let bodyKey=ratioKey(ratios)+(uniform?':'+uniform:'');
 for(const item of wardrobe)bodyKey+=':'+item.part+','+item.model+','+item.texture;
 if(tattoos.length)bodyKey+=':ink:'+tattoos.join(',');
 if(accessories){
  for(const item of accessories.items)bodyKey+=':'+item.slot+','+item.model+','+item.texture;
  if(accessories.head)bodyKey+=':'+accessories.head;
 }
 const face=clothes?.textureKeys[CLOTHES_TEXTURE.head]??0;
 const hair=masked?0:face;
 const hairModel=hair&&!accessories?.head?clothes?.modelKeys[CLOTHES_MODEL.head]??0:0;
 return {ratios,bodyKey,wardrobe,uniform,tattoos,accessories,hair,hairModel,key:bodyKey+':'+hair+','+hairModel};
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
  if(next.key===this.applied.key){this.requested=this.applied;return;}
  try{
   if(this.base?.key!==next.bodyKey){
    const load=import('./readPlayerFiles').then(m=>m.readPlayerFiles(this.files,next.ratios,'classic',false,next.wardrobe,next.uniform,next.tattoos,next.accessories));
    this.base={key:next.bodyKey,load};
    load.catch(()=>{if(this.base?.load===load)this.base=undefined;});
   }
   const base=await this.base.load;
   if(next!==this.requested)return;
   const built=next.hair?await stylePlayerHair(base,next):base;
   if(next===this.requested&&install(built,this.applied.bodyKey===next.bodyKey))this.applied=next;
  }finally{
   if(next===this.requested)this.requested=this.applied;
  }
 }
}
