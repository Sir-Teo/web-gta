import {requireAsset} from '../assets/binary';
import {PICKUP_TYPE,clearedByArea} from '../assets/pickupTypes';
import {nativePickupCoordinate} from '../assets/nativePickupPosition';
import {PickupSlots,type PickupSlot} from './PickupSlots';
/** The script record is separate from the pickup's lifetime. References
 * remain readable after removal until another pickup uses the slot. */
export interface ScmPickup {
 handle:number;model:number|string;type:number;ammo:number;
 position:{x:number;y:number;z:number};
 /** The money a protection pickup pays a day, and the price or label a property pickup carries. */
 moneyPerDay?:number;price?:number;text?:string;
 /** Signed time to expiry, or to regeneration for a disabled street pickup.
  * A street pickup with zero or negative time still needs the player to leave. */
 secondsLeft?:number;
 /** Ammo extraction and the exchange prompt belong to the pickup slot. */
 empty?:boolean;helpShown?:boolean;
 /** Taken for good: a one-time pickup the player has had. */
 collected:boolean;
}
/** PICKUP_ON_STREET and PICKUP_ON_STREET_SLOW come back after their regeneration time instead of going for good. */
const regenerates=(type:number)=>type===PICKUP_TYPE.onStreet||type===PICKUP_TYPE.onStreetSlow;
interface ScriptSlot extends PickupSlot {
 collected?:boolean;
 release(restoring?:boolean):void;
 capture?():Pick<ScmPickup,'secondsLeft'|'empty'|'helpShown'>;
}
export type PlacePickup=(pickup:ScmPickup,evict:()=>void)=>ScriptSlot|undefined;
interface SavedPickups {
 next:number;rows:readonly ScmPickup[];reports:number[];nextReport:number;
 counters?:number[];
 vacant?:{slot:number;handle:number;position:ScmPickup['position']}[];
}
export class ScmPickups {
 private readonly pickups=new Map<number,ScmPickup>();
 private slots=new PickupSlots();
 private place:PlacePickup=(row,evict)=>this.slots.reserve(row.type,evict,row.handle||undefined);
 private readonly active=new Map<number,ScriptSlot>();
 private readonly references=new Map<number,{position:ScmPickup['position'];slot:Pick<PickupSlot,'slot'|'current'>}>();
 private readonly bySlot=new Map<number,number>();
 private next=1;
 private uncollected=0;
 private liveVersion=0;
 /** The live game shares its slots with other pickups. A standalone SCM
  * runtime uses the same allocator without a renderer. */
 bindWorld(place:PlacePickup,slots=this.slots){
  const saved=this.checkpoint();
  this.place=place;this.slots=slots;
  if(saved.rows.length||saved.vacant?.length)this.restoreCheckpoint(saved);
 }
 checkpoint(passedMinutes=0):SavedPickups{
  const vacant=[];
  for(const [handle,{slot,position}] of this.references){
   if(!this.active.has(handle)&&slot.current())vacant.push({handle,slot:slot.slot,position});
  }
  const rows=this.all.map(row=>{
   // An unbound script snapshot can be saved again before the world loads.
   // Once bound, an absent live deadline means the pickup has rearmed.
   const {secondsLeft,empty,helpShown}=this.active.get(row.handle)?.capture?.()??row;
   return {...row,ammo:empty?0:row.ammo,empty,helpShown,
    secondsLeft:secondsLeft===undefined?undefined:secondsLeft-Math.max(0,passedMinutes)};
  });
  return {next:this.next,rows,reports:Array.from(this.reports),nextReport:this.nextReport,vacant,counters:this.slots.counters()};
 }
 restoreCheckpoint(saved:SavedPickups){
  for(const slot of this.active.values())slot.release(true);
  this.active.clear();this.references.clear();this.bySlot.clear();
  this.pickups.clear();this.uncollected=0;
  if(saved.counters)this.slots.restoreCounters(saved.counters);
  for(const row of saved.rows){
   if(row.collected)this.pickups.set(row.handle,row);
   else this.install({...row});
  }
  for(const ref of saved.vacant??[]){
   const slot=this.slots.restoreVacant(ref.slot,ref.handle);
   if(slot)this.remember(ref.handle,ref.position,slot);
  }
  this.next=saved.next;this.reports.set(saved.reports);this.nextReport=saved.nextReport;
  this.liveVersion++;
 }
 get count(){return this.pickups.size;}
 /** Records that can still appear in the world. */
 get uncollectedCount(){return this.uncollected;}
 /** Changes when handles enter or leave the live set, even if its size stays the same. */
 get liveRevision(){return this.liveVersion;}
 get all():readonly ScmPickup[]{return [...this.pickups.values()];}
 *protectionPickups(){
  for(const pickup of this.pickups.values())if(pickup.type===PICKUP_TYPE.assetRevenue&&!pickup.collected)yield pickup;
 }
 /** The record a handle names, or nothing once it has been removed. */
 at(handle:number){return this.pickups.get(handle);}
 /** Android GetActualPickupIndex checks the counter at +0x1e, even for
  * slots whose type was cleared (0x405508). */
 coordinates(handle:number){
  const active=this.pickups.get(handle);
  if(active&&!active.collected)return active.position;
  const ref=this.references.get(handle);
  return ref?.slot.current()?ref.position:undefined;
 }
 validReference(handle:number){return this.coordinates(handle)!==undefined;}
 private create(model:number|string,type:number,position:{x:number;y:number;z:number},extra:Partial<ScmPickup>={}){
  requireAsset([position.x,position.y,position.z].every(Number.isFinite),'Invalid pickup position.');
  return this.install({handle:0,model,type,ammo:0,position:{x:nativePickupCoordinate(position.x),y:nativePickupCoordinate(position.y),z:nativePickupCoordinate(position.z)},collected:false,...extra});
 }
 private install(row:ScmPickup){
  const slot=this.place(row,()=>this.remove(row.handle));
  if(!slot)return -1;
  // Old checkpoints have sequential references in script locals and globals.
  // Keep those numbers intact while reserving real slots for their items.
  const handle=row.handle||slot.handle;
  row.handle=handle;
  this.next=Math.max(this.next,handle+1);
  this.remember(handle,row.position,slot);
  this.active.set(handle,slot);
  this.pickups.set(handle,row);
  this.uncollected++;
  this.liveVersion++;
  if(slot.collected)this.restoreCollected(handle);
  return handle;
 }
 private remember(handle:number,position:ScmPickup['position'],slot:Pick<PickupSlot,'slot'|'current'>){
  const old=this.bySlot.get(slot.slot);
  if(old!==undefined){
   this.references.delete(old);
   if(this.pickups.get(old)?.collected)this.pickups.delete(old);
  }
  this.bySlot.set(slot.slot,handle);
  this.references.set(handle,{position,slot});
 }
 /** CREATE_PICKUP and CREATE_PICKUP_WITH_AMMO: the script names both the model and the type. */
 createPickup(model:number|string,type:number,position:{x:number;y:number;z:number},ammo=0){
  return this.create(model,type,position,{ammo});
 }
 /** CREATE_MONEY_PICKUP: the money type, with the amount it pays as its ammo, as the file reader reads it. */
 createMoneyPickup(position:{x:number;y:number;z:number},amount:number,persistent=false){
  return this.create('money',persistent?PICKUP_TYPE.moneyDoesntDisappear:PICKUP_TYPE.money,position,{ammo:amount});
 }
 /** CREATE_PROTECTION_PICKUP: the asset revenue pickup, with its daily take and its limit. */
 createProtectionPickup(position:{x:number;y:number;z:number},revenueLimit:number,revenueRate:number){
  return this.create('bigdollar',PICKUP_TYPE.assetRevenue,position,{moneyPerDay:revenueRate,price:revenueLimit});
 }
 restoreProtectionTerms(pickup:ScmPickup,limit:number,rate:number){
  if(pickup.price===limit&&pickup.moneyPerDay===rate)return;
  pickup.price=limit;pickup.moneyPerDay=rate;this.liveVersion++;
 }
 /** CREATE_LOCKED_PROPERTY_PICKUP and its for-sale twin, which carry the label the HUD shows. */
 createLockedPropertyPickup(position:{x:number;y:number;z:number},text:string){
  return this.create('property_locked',PICKUP_TYPE.propertyLocked,position,{text});
 }
 createForSalePropertyPickup(position:{x:number;y:number;z:number},price:number,text:string){
  return this.create('property_fsale',PICKUP_TYPE.propertyForSale,position,{price,text});
 }
 /** The three collectables, each a one-time pickup of its own model. */
 createSnapshotPickup(position:{x:number;y:number;z:number}){return this.create('camerapickup',PICKUP_TYPE.snapshot,position);}
 createHorseshoePickup(position:{x:number;y:number;z:number}){return this.create('cj_horse_Shoe',PICKUP_TYPE.once,position);}
 createOysterPickup(position:{x:number;y:number;z:number}){return this.create('CJ_OYSTER',PICKUP_TYPE.once,position);}
 // CPickups::AddToCollectedPickupsArray and IsPickUpPickedUp use a 20-entry
 // circular buffer. Each query consumes one matching event, even for repeated handles.
 private readonly reports=new Int32Array(20);
 private nextReport=0;
 hasBeenCollected(handle:number){
  // IsPickUpPickedUp (PC 0x454B40, Android arm64 0x405324) compares all
  // 20 slots, including zeros. HEIST1 checks an unset reference when CJ
  // brings a camera. It matches an empty slot until the buffer fills.
  const slot=this.reports.indexOf(handle);
  if(slot<0)return false;
  this.reports[slot]=0;
  return true;
 }
 /** Suppress a location already taken in a previous session without inventing a new report. */
 restoreCollected(handle:number){
  const pickup=this.pickups.get(handle);if(!pickup||pickup.collected)return;
  pickup.collected=true;this.uncollected--;this.liveVersion++;
  this.release(handle);
 }
 collect(handle:number){
  const pickup=this.pickups.get(handle);if(!pickup||pickup.collected)return;
  this.reports[this.nextReport]=handle;
  this.nextReport=(this.nextReport+1)%this.reports.length;
  if(!regenerates(pickup.type))this.restoreCollected(handle);
 }
 /** Clear handles immediately, including items created earlier in this script tick
  * that have not yet been published to the world. Removal never awards a collection. */
 removeUnnecessary(at:{x:number;y:number;z:number},radius:number){
  for(const {handle,type,position:p,collected} of this.pickups.values()){
   if(!collected&&clearedByArea(type)&&Math.hypot(p.x-at.x,p.y-at.y,p.z-at.z)<radius)this.remove(handle);
  }
 }
 /** REMOVE_PICKUP: the record goes, and its handle stops naming anything. */
 remove(handle:number){
  const pickup=this.pickups.get(handle);
  if(!pickup)return;
  this.pickups.delete(handle);
  this.release(handle);
  if(!pickup.collected){this.uncollected--;this.liveVersion++;}
 }
 private release(handle:number){
  const slot=this.active.get(handle);
  this.active.delete(handle);
  slot?.release();
 }
 /** Internal membership, separate from the SCM reference check. */
 exists(handle:number){return this.pickups.has(handle);}
}
