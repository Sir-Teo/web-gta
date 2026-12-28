import type {NativeVehicleSlots} from './nativeVehicleSlots';

interface VehicleMembership<T>{add(vehicle:T):void;delete(vehicle:T):void;}

/** All vehicle classes allocate from the same native pool. Keep the usual
 * per-class iteration order for entry searches and driver handoffs. */
export class VehicleMembers<T extends object> extends Set<T>{
 constructor(private readonly slots?:NativeVehicleSlots<T>,private readonly membership?:VehicleMembership<T>){super();}
 override add(vehicle:T){
  if(!this.has(vehicle)){this.slots?.allocate(vehicle);this.membership?.add(vehicle);}
  return super.add(vehicle);
 }
 override delete(vehicle:T){
  if(!super.delete(vehicle))return false;
  this.slots?.release(vehicle);this.membership?.delete(vehicle);
  return true;
 }
 override clear(){
  for(const vehicle of this)this.delete(vehicle);
 }
}

/** Only the player's driver seat counts. Passengers, NPCs and remote controls
 * have separate state. A vehicle belongs to at most one fleet at a time. */
export abstract class DrivableVehicle {
 private playerDriving=false;
 onDriverChange?:()=>void;
 /** Unowned vehicles report the first successful player entry in either seat.
  * A script can remove CJ again before the next fleet update. */
 onFirstPlayerEntry?:()=>void;
 protected claimByPlayer(){
  const report=this.onFirstPlayerEntry;
  this.onFirstPlayerEntry=undefined;
  report?.();
 }

 get occupied(){return this.playerDriving;}
 set occupied(value:boolean){
  if(this.playerDriving===value)return;
  this.playerDriving=value;
  this.onDriverChange?.();
  if(value)this.claimByPlayer();
 }
}

/** A frame can ask hundreds of times for the same driver. Cache an empty
 * result too. Invalidate on a seat change, including within a physics step.
 * Rechecking in insertion order preserves the choice during handoffs. */
export class VehiclePool<T extends DrivableVehicle> extends VehicleMembers<T>{
 private driver?:T;
 private dirty=false;
 private readonly invalidate=()=>{this.dirty=true;};

 constructor(private readonly added?:(vehicle:T)=>void,slots?:NativeVehicleSlots<T>,membership?:VehicleMembership<T>){super(slots,membership);}

 override add(vehicle:T){
  const count=this.size;
  super.add(vehicle);
  vehicle.onDriverChange=this.invalidate;
  if(vehicle.occupied)this.dirty=true;
  if(this.size!==count)this.added?.(vehicle);
  return this;
 }

 override delete(vehicle:T){
  if(!super.delete(vehicle))return false;
  vehicle.onDriverChange=undefined;
  if(this.driver===vehicle){this.driver=undefined;this.dirty=true;}
  return true;
 }

 override clear(){
  super.clear();
  this.driver=undefined;
  this.dirty=false;
 }

 get occupied(){
  if(this.dirty){
   this.driver=undefined;
   for(const vehicle of this)if(vehicle.occupied){this.driver=vehicle;break;}
   this.dirty=false;
  }
  return this.driver;
 }
}
