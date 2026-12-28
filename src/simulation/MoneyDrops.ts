import {Group} from 'three';
import {modelObject} from '../assets/ModelObjects';
import {openStaticWorld} from '../assets/staticWorldArchive';
import {ModelReadCache,readModel} from '../assets/readModel';
import {nativePickupCoordinate} from '../assets/nativePickupPosition';
import {PICKUP_TYPE} from '../assets/pickupTypes';
import type {DropSchedule,ScheduleDrop} from './WorldPickups';

/* Cash dropped by dead pedestrians.
 * - CPed's constructor (Ped.cpp, reversed) gives each ped m_nMoneyCount: 400 with a 3% chance, 20–69 for the
 *   POPCYCLE_GROUP_BUSINESS and CASUAL_RICH models, otherwise 0–24.
 * - Android CTaskSimpleDead::ProcessPed (0x62796c) calls CPed::CreateDeadPedMoney (0x40737c) after the weapon drops.
 *   Cops, medics, firemen and peds in vehicles leave no cash.
 * - Android CPickups::CreateSomeMoney (0x407420) splits the amount into min(amount / 20 + 1, 7) wads.
 *   Each grounded wad pays amount / wads + 0–3 and sits 0.5 above the ground.
 * - CPickup::Update collects a wad for a living player on foot within √1.8 across the ground and 2 vertically.
 *   Android CPickups::GenerateNewOne (0x404e90, 0x404eac) gives type 8 a 30,000 ms deadline.
 * Positions here are the browser frame (y up). */

type V3={x:number;y:number;z:number};
export const MONEY_TIMEOUT_SECONDS=30;
const randInt=(random:()=>number)=>Math.floor(random()*0x10000);

/** CPed's constructor: m_nMoneyCount. */
export function pedMoneyCount(random:()=>number,rich:boolean){
 if(random()*100<3)return 400;
 return rich?randInt(random)%50+20:randInt(random)%25;
}
/** CPed::CreateDeadPedMoney: the amount to drop, or 0. A script's ped drops only money SET_CHAR_MONEY gave it. */
export function deadPedMoney(ped:{money:number;pedType?:string;officer?:boolean;inVehicle?:boolean;mission?:boolean;moneyByScript?:boolean}){
 if(ped.officer||/^(COP|MEDIC|FIREMAN)$/i.test(ped.pedType??''))return 0;
 if(ped.mission&&!ped.moneyByScript)return 0;
 if(ped.inVehicle)return 0;
 // SET_CHAR_MONEY stores a halfword (0x424f68). LDRH and B.LO at 0x4073ec–0x4073f4 include exactly $10.
 const amount=ped.money&0xffff;
 return amount>=10?amount:0;
}
const f=Math.fround,ANGLE_STEP=f(Math.PI*2/256);
const wadAngle=(random:()=>number)=>f((randInt(random)&255)*ANGLE_STEP);
/** CPickups::CreateSomeMoney uses the previous wad's position for the next ground probe. */
export function moneyWads(at:V3,amount:number,random:()=>number,ground?:(point:V3)=>number|undefined){
 const wads=Math.min(Math.trunc(amount/20)+1,7),perWad=Math.trunc(amount/wads),out:{position:V3;value:number}[]=[];
 let x=f(at.x),y=f(at.y),z=f(at.z);
 for(let i=0;i<wads;i++){
  // Android 0x4074f0–0x40751c uses two independent low bytes, sinf/cosf and fused steps.
  x=f(x+f(Math.sin(wadAngle(random)))*1.5);
  z=f(z-f(Math.cos(wadAngle(random)))*1.5);
  if(ground){
   const height=ground({x,y,z});
   // On a miss FindGroundZFor3DCoord returns zero (0x4d05a0). The height update
   // precedes the success check, and only a hit draws a payout (0x407534–0x40754c).
   y=f(f(height??0)+.5);
   if(height===undefined)continue;
  }
  out.push({position:{x,y,z},value:perWad+(randInt(random)&3)});
 }
 return out;
}

interface Wad{value:number;position:V3;age:number;schedule?:DropSchedule;root?:Group;owner?:ReturnType<typeof modelObject>}
/** The dropped wads: the `Money` pickup model (dyn_cash), collected on foot. */
export class MoneyDrops{
 private wads:Wad[]=[];
 private asset?:Promise<{model:import('../assets/dff').DffModel;textures:import('../assets/modelTextures').ModelTexture[]}|undefined>;
 constructor(private scene:{add(o:Group):void},private base:string,private ground:(point:V3)=>number|undefined,private random:()=>number=Math.random,
  private schedule?:ScheduleDrop){}
 private load(){
  return this.asset??=(async()=>{
   const source=await openStaticWorld(this.base),cache=new ModelReadCache(source.file,source.entries);
   const entry=source.entry('money.dff'),textureEntry=source.entry('dyn_cash.txd');
   if(!entry)return undefined;const read=await readModel({file:source.file,entry,textureEntry},cache);return {model:read.model,textures:read.textures};
  })().catch(()=>undefined);
 }
 /** CreateSomeMoney at a dead ped's position. Wads over no ground are lost, as the original's FindGroundZFor3DCoord miss. */
 drop(at:V3,amount:number){
  for(const wad of moneyWads(at,amount,this.random,this.ground)){
   const item:Wad={...wad,age:0};
   if(this.schedule){
    // GenerateNewOne stores eighth-unit coordinates before testing visibility (Android 0x404f48).
    const {x,y,z}=item.position;
    item.position={x:nativePickupCoordinate(x),y:nativePickupCoordinate(y),z:nativePickupCoordinate(z)};
    item.schedule=this.schedule(item.position,PICKUP_TYPE.money,()=>this.remove(this.wads.indexOf(item)));
    if(!item.schedule)continue;
   }
   this.wads.push(item);
   void this.load().then(asset=>{
    if(!asset||!this.wads.includes(item))return;
    const owner=modelObject(asset.model,asset.textures);owner.root.position.set(item.position.x,item.position.y,item.position.z);
    // CPickup::GiveUsAPickUpObject turns the object to −π/2.
    owner.root.rotation.y=-Math.PI/2;owner.root.visible=item.schedule?.visible??true;
    this.scene.add(owner.root);item.root=owner.root;item.owner=owner;
   });
  }
 }
 /** Times wads out and hands those in reach to the player; returns the cash collected this step. */
 step(dt:number,player:{position:V3;alive:boolean;onFoot:boolean}){
  let collected=0;
  for(let i=this.wads.length-1;i>=0;i--){
   const wad=this.wads[i];wad.age+=dt;
   if(wad.schedule){
    if(wad.root)wad.root.visible=wad.schedule.visible;
    if(!wad.schedule.due)continue;
   }
   // The pickup's model sits 0.5 above the ground; the ped position is one unit above the feet.
   const reach=player.alive&&player.onFoot&&Math.hypot(wad.position.x-player.position.x,wad.position.z-player.position.z)<Math.sqrt(1.8)&&Math.abs(player.position.y+1-wad.position.y)<2;
   if(reach)collected+=wad.value;
   // CPickup::Update (Android 0x4048b0–0x4048ec) checks the integer clock after collection.
   if(reach||Math.floor(wad.age*1000)>MONEY_TIMEOUT_SECONDS*1000)this.remove(i);
  }
  return collected;
 }
 /** CPickups::PassTime moves the wads' timeouts on: a minute of passed game time is a second. */
 passTime(minutes:number){for(const wad of this.wads)wad.age+=Math.max(0,minutes);}
 /** CPickups::RemoveUnnecessaryPickups skips wads at the exact radius (Android 0x407328). */
 removeInSphere(at:V3,radius:number){
  for(let i=this.wads.length-1;i>=0;i--){const wad=this.wads[i];if(Math.hypot(wad.position.x-at.x,wad.position.y-at.y,wad.position.z-at.z)<radius)this.remove(i);}
 }
 /** Whether a wad (a PICKUP_MONEY pickup) lies within the radius of the point. */
 anyInSphere(at:V3,radius:number){return this.wads.some(wad=>Math.hypot(wad.position.x-at.x,wad.position.y-at.y,wad.position.z-at.z)<radius);}
 private remove(index:number){
  if(index<0)return;
  const [wad]=this.wads.splice(index,1);
  wad.schedule?.release();wad.root?.removeFromParent();wad.owner?.dispose();
 }
 snapshot(){return this.wads.map(w=>({value:w.value,position:{...w.position},age:w.age}));}
 dispose(){while(this.wads.length)this.remove(this.wads.length-1);}
}
