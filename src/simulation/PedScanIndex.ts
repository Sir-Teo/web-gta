import {PED_BOUND_RADIUS,type PedScanPoint} from '../ped/nativePedScanner';
import {NativePhysicalSectors} from './nativeVehicleSectors';
import {NativePedSlots} from './nativePedSlots';

/** Native XY sector membership for CPeds, including the player. Both ped COL
 * models have a unit sphere at the origin (Android 0x55c360, 0x55c5e0).
 * Death and seating do not remove a CPed. The scanner filters per observer. */
export class PedScanIndex<T>{
 private readonly sectors=new NativePhysicalSectors<T>();
 private readonly moving:T[]=[];
 private readonly registered=new Set<T>();
 private readonly slots=new NativePedSlots<T>();

 constructor(private readonly position:(ped:T)=>PedScanPoint|undefined){}

 /** An unavailable position hides a registered ped until the next update. */
 private update(ped:T,reinsert:boolean){
  const p=this.position(ped);
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z)){
   this.sectors.remove(ped);
   return;
  }
  this.sectors.update(ped,p,PED_BOUND_RADIUS,reinsert);
 }

 has(ped:T){return this.registered.has(ped);}
 [Symbol.iterator](){return this.registered.values();}
 slotOf(ped:T){return this.slots.indexOf(ped);}
 poolDescending(){return this.slots.descending();}
 /** Rebind a streamed representation without changing moving-list order. */
 refresh(ped:T){if(this.has(ped))this.update(ped,false);}
 add(ped:T){
  if(this.has(ped))return;
  this.registered.add(ped);
  this.slots.add(ped);
  this.moving.push(ped);
  this.update(ped,false);
 }
 delete(ped:T){
  if(!this.registered.delete(ped))return;
  this.slots.delete(ped);
  this.moving.splice(this.moving.indexOf(ped),1);
  this.sectors.remove(ped);
 }
 teleport(ped:T){
  // CPed::Teleport (0x5903cc, 0x590420) changes both lists immediately.
  if(!this.has(ped))return;
  // Removing and re-adding the physical entity keeps its CPed slot.
  this.registered.delete(ped);this.registered.add(ped);
  this.moving.splice(this.moving.indexOf(ped),1);this.moving.push(ped);
  this.update(ped,true);
 }
 clear(){
  this.sectors.clear();
  this.moving.length=0;
  this.registered.clear();
  this.slots.clear();
 }
 /** Run after this frame's scans. CWorld visits the moving list newest
  * first (0x4ccf2c). Even SkipPhysics clears the processed flag (0x4a2bec)
  * and collision-disabled peds still call RemoveAndAdd (0x4a3270). */
 step(){
  for(let i=this.moving.length-1;i>=0;i--)this.update(this.moving[i],true);
 }
 scan(origin:{x:number;y:number},range:number){return this.sectors.scan(origin,range);}
}
