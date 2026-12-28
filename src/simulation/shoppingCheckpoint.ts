import {CLOTHES_MODEL_TOTAL,CLOTHES_TEXTURE_TOTAL} from '../engine/ScmClothes';
import type {ScmGameState} from '../engine/ScmGameState';
import {SHOPPING_STAT_IDS} from '../engine/ScmShopping';

/** The equipped description, CShopping ownership and price modifiers, and cumulative stats
 * are independent. A purchased item need not be worn and one purchase flag can cover many meals. */
export interface ShoppingCheckpoint {
 wardrobe?:number;
 textures:number[];
 models:number[];
 purchased:number[];
 modifiers:{key:number;price:number}[];
 stats:Record<number,number>;
}

// INITIAL 11890..11981 clears six shop flags, then eight outfit rewards.
// WARROBE uses them to build its menu independently of the purchase table.
// Only the bundled PC script's byte offsets belong in the local save.
const firstFlag=10196,flagCount=14;
function wardrobeFlags(space?:Uint8Array){
 if(!space||space.byteLength<firstFlag+4*flagCount)return;
 return new DataView(space.buffer,space.byteOffset+firstFlag,4*flagCount);
}

export function captureShoppingCheckpoint({clothes,shopping,stats}:ScmGameState,space?:Uint8Array):ShoppingCheckpoint{
 const flags=wardrobeFlags(space);
 let wardrobe=0;
 if(flags)for(let i=0;i<flagCount;i++)if(flags.getInt32(i*4,true)===1)wardrobe|=1<<i;
 return {
  ...(flags?{wardrobe}:{}),
  textures:[...clothes.textureKeys],models:[...clothes.modelKeys],
  purchased:shopping.purchasedKeys(),modifiers:shopping.priceModifiers.map(({key,price})=>({key,price})),
  stats:Object.fromEntries(SHOPPING_STAT_IDS.map(id=>[id,stats.get(id)])),
 };
}

const keyValid=(key:number)=>Number.isInteger(key)&&key>=0&&key<=0xffffffff;
function validKeys(keys:unknown,count:number):keys is number[]{
 return Array.isArray(keys)&&keys.length===count&&keys.every(keyValid);
}

/** A malformed optional shopping record leaves an otherwise valid older save usable. */
export function readShoppingCheckpoint(value:unknown):ShoppingCheckpoint|undefined{
 if(!value||typeof value!=='object')return;
 const {textures,models,purchased,modifiers,stats,wardrobe}=value as Partial<ShoppingCheckpoint>;
 if(!validKeys(textures,CLOTHES_TEXTURE_TOTAL)||!validKeys(models,CLOTHES_MODEL_TOTAL)||
    !Array.isArray(purchased)||purchased.length>560||!purchased.every(keyValid)||
    !Array.isArray(modifiers)||modifiers.length>20||!stats||typeof stats!=='object'||Array.isArray(stats))return;
 const prices=new Map<number,number>();
 for(const entry of modifiers){
  if(!entry||!keyValid(entry.key)||!Number.isInteger(entry.price)||entry.price!==(entry.price|0)||prices.has(entry.key))return;
  prices.set(entry.key,entry.price);
 }
 const counters:Record<number,number>={};
 for(const id of SHOPPING_STAT_IDS){
  const n=stats[id];
  if(!Number.isFinite(n)||n<0||!Number.isFinite(Math.fround(n)))return;
  if(id===200&&(!Number.isInteger(n)||n>0x7fffffff))return;
  if((id===66||id===80)&&n>1000)return;
  counters[id]=n;
 }
 const flags=typeof wardrobe==='number'&&Number.isInteger(wardrobe)&&wardrobe>=0&&wardrobe<(1<<flagCount)?{wardrobe}:{};
 return {...flags,textures,models,purchased:[...new Set(purchased)],modifiers:Array.from(prices,([key,price])=>({key,price})),stats:counters};
}

/** Run after MAIN has dressed the player. Replaying Buy would debit cash and apply effects twice. */
export function restoreShoppingCheckpoint({clothes,shopping,stats}:ScmGameState,saved:ShoppingCheckpoint,space?:Uint8Array){
 const flags=wardrobeFlags(space);
 if(flags&&saved.wardrobe!==undefined){
  for(let i=0;i<flagCount;i++)flags.setInt32(i*4,(saved.wardrobe>>>i)&1,true);
 }
 clothes.init();
 clothes.textureKeys.set(saved.textures);
 clothes.modelKeys.set(saved.models);
 shopping.restorePurchases(saved.purchased);
 shopping.priceModifiers.length=0;
 for(const {key,price} of saved.modifiers)shopping.addPriceModifier(key,price);
 for(const id of SHOPPING_STAT_IDS)stats.set(id,saved.stats[id]);
}
