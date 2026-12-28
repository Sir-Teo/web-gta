// CPools::Initialise (Android 0x4b1440–14b4, literal 0x23d568) allocates
// 110 vehicles of all classes together and initializes the cursor to −1.
export const VEHICLE_SLOT_CAPACITY=110;

/** Vehicle pool indices for native iteration order. The browser's script
 * references are assigned separately, before the vehicle model arrives. */
export class NativeVehicleSlots<T extends object>{
 private readonly occupied=new Uint8Array(VEHICLE_SLOT_CAPACITY);
 private readonly indices=new WeakMap<T,number>();
 private cursor=-1;
 private used=0;

 /** Includes slots reserved for incoming checkpoint vehicles. */
 get count(){return this.used;}
 hasSpace(amount=1){return this.used+amount<=VEHICLE_SLOT_CAPACITY;}
 indexOf(vehicle:T){return this.indices.get(vehicle);}

 // During browser startup traffic can stream before LoadVehiclePool.
 // A hold (2) skips normal allocation without moving the pool cursor.
 // The matching indexed reservation takes ownership (1) when its row loads.
 holdForLoad(indices:readonly number[]){
  for(const index of indices){
   if(!Number.isInteger(index)||index<0||index>=VEHICLE_SLOT_CAPACITY||this.occupied[index])continue;
   this.occupied[index]=2;this.used++;
  }
 }
 releaseLoadHolds(){
  for(let i=0;i<this.occupied.length;i++)if(this.occupied[i]===2){this.occupied[i]=0;this.used--;}
 }

 /** LoadVehiclePool supplies a slot before the model has finished loading.
  * Reserve immediately so ordinary spawns and faster models cannot take it.
  * Indexed new (0x6d9388–93d0) sets the cursor to the lowest free index. */
 reserve(index:number){
  if(!Number.isInteger(index)||index<0||index>=VEHICLE_SLOT_CAPACITY||this.occupied[index]===1)return;
  if(!this.occupied[index])this.used++;
  this.occupied[index]=1;
  this.cursor=Math.max(0,this.occupied.indexOf(0));
  let pending=true;
  return {
   claim:(vehicle:T)=>{
    if(!pending||this.indices.has(vehicle))return;
    pending=false;
    this.indices.set(vehicle,index);
   },
   cancel:()=>{
    if(!pending)return;
    pending=false;
    this.free(index);
   },
  };
 }

 allocate(vehicle:T):number|undefined{
  const existing=this.indexOf(vehicle);
  if(existing!==undefined)return existing;
  // CVehicle::operator new (0x6d92fc–9384) increments before testing,
  // including when delete has just moved the cursor onto a free slot.
  for(let i=0;i<VEHICLE_SLOT_CAPACITY;i++){
   this.cursor=(this.cursor+1)%VEHICLE_SLOT_CAPACITY;
   if(this.occupied[this.cursor])continue;
   this.occupied[this.cursor]=1;this.used++;
   this.indices.set(vehicle,this.cursor);
   return this.cursor;
  }
  // A failed allocation leaves the native cursor at the second wrap.
  this.cursor=0;
  return undefined;
 }

 release(vehicle:T):void{
  const index=this.indexOf(vehicle);
  if(index===undefined)return;
  this.indices.delete(vehicle);
  this.free(index);
 }

 private free(index:number){
  this.occupied[index]=0;this.used--;
  // CVehicle::operator delete (0x6d9244–928c).
  this.cursor=Math.min(this.cursor,index);
 }
}
