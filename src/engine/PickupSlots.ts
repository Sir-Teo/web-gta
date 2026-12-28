import {PICKUP_SLOTS,PICKUP_TYPE} from '../assets/pickupTypes';

/** A pickup reference packs the slot in the low half and a generation in
 * the high half. Removal frees the slot. Reuse invalidates the reference. */
export interface PickupSlot {
 readonly slot:number;
 readonly handle:number;
 release():void;
 current():boolean;
}
interface Owner {type:number;evict:()=>void}

/** CPickups::GenerateNewOne, Android ARM64 0x404d38–0x404ddc. */
export class PickupSlots {
 private readonly entries=new Array<Owner|undefined>(PICKUP_SLOTS);
 private readonly generations=new Uint16Array(PICKUP_SLOTS).fill(1);
 // A save may be loaded after the read-ahead list or other owners changed
 // slot order. Keep displaced script references unique until their slot is reused.
 private readonly displaced=new Set<number>();
 private readonly handles=new Int32Array(PICKUP_SLOTS);
 private firstFree=0;
 counters(){return Array.from(this.generations);}
 /** A slot last used by a cash or weapon drop has no script row to
  * restore, but its next reference still needs a fresh generation. */
 restoreCounters(counters:readonly number[]){
  for(let slot=0;slot<PICKUP_SLOTS;slot++)if(!this.entries[slot]){
   this.displaced.delete(this.handles[slot]);
   this.handles[slot]=0;
   this.generations[slot]=counters[slot];
  }
 }
 /** A read-ahead placement can already own a slot when the save restores
  * another item with the same numeric reference to a different slot. */
 displacedReference(handle:number){return this.displaced.has(handle);}
 /** Restore the last generation of a vacant slot without occupying it. */
 restoreVacant(slot:number,handle:number){
  if(slot<0||slot>=PICKUP_SLOTS||this.entries[slot])return;
  this.displaced.delete(this.handles[slot]);
  this.handles[slot]=handle;
  if(slot===(handle&0xffff))this.generations[slot]=(handle>>>16)||1;
  else this.displaced.add(handle);
  return {slot,current:()=>this.handles[slot]===handle};
 }
 private freeIndex(reverse:boolean){
  if(reverse){
   for(let i=PICKUP_SLOTS-1;i>=this.firstFree;i--)if(!this.entries[i])return i;
  }else{
   while(this.firstFree<PICKUP_SLOTS&&this.entries[this.firstFree])this.firstFree++;
   if(this.firstFree<PICKUP_SLOTS)return this.firstFree;
  }
  // Even a request searching backwards reclaims from the beginning.
  const cash=this.entries.findIndex(owner=>owner?.type===PICKUP_TYPE.money);
  return cash>=0?cash:this.entries.findIndex(owner=>
   owner?.type===PICKUP_TYPE.onceTimeout||owner?.type===PICKUP_TYPE.onceTimeoutSlow);
 }
 reserve(type:number,evict:()=>void,savedHandle?:number,reverse=false):PickupSlot|undefined{
  const preferred=savedHandle===undefined?-1:savedHandle&0xffff;
  const savedGeneration=(savedHandle??0)>>>16;
  const restoring=savedGeneration>0&&preferred<PICKUP_SLOTS&&!this.entries[preferred];
  const slot=restoring?preferred:this.freeIndex(reverse||type===11||type===13);
  if(slot<0)return;
  const previous=this.entries[slot],owner={type,evict};
  // Init sets the counter to 1. GenerateNewOne increments before
  // returning a reference and wraps 0xfffe back to 1 (0x405028).
  const previousHandle=this.handles[slot];
  if((previousHandle&0xffff)!==slot)this.displaced.delete(previousHandle);
  const next=(value:number)=>value>=0xfffe?1:value+1;
  let generation=restoring?savedGeneration:next(this.generations[slot]);
  while(this.displaced.has((generation<<16)|slot))generation=next(generation);
  const handle=savedHandle??((generation<<16)|slot);
  if(savedHandle!==undefined&&preferred!==slot)this.displaced.add(handle);
  this.generations[slot]=generation;
  this.handles[slot]=handle;
  this.entries[slot]=owner;
  // Publish the replacement before retiring its predecessor. A delayed
  // model completion or a cleanup callback cannot release the new owner.
  previous?.evict();
  return {
   slot,handle,
   current:()=>this.handles[slot]===handle,
   release:()=>{
    if(this.entries[slot]!==owner)return;
    this.entries[slot]=undefined;
    this.firstFree=Math.min(this.firstFree,slot);
   },
  };
 }
}
