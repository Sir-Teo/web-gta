/** CPool cursor shared by CPed (Android 587840–8e4) and CObject
 * (53962c–6f8). Slots are independent of monotonically issued SCM handles. */
export class NativePoolSlots<T>{
 constructor(private readonly capacity:number){}

 private readonly slots:T[]=[];
 private readonly indices=new Map<T,number>();
 private cursor=-1;

 has(entity:T){return this.indices.has(entity);}
 indexOf(entity:T){return this.indices.get(entity);}

 add(entity:T){
  const current=this.indices.get(entity);
  if(current!==undefined)return current;
  const index=this.nextFree();
  this.slots[index]=entity;
  this.indices.set(entity,index);
  return index;
 }

 /** Indexed CObject::operator new (5396fc–750) restores a saved slot
  * and leaves the cursor on the lowest free index. */
 restore(entity:T,index:number){
  if(!Number.isInteger(index)||index<0||index>=this.capacity||index in this.slots||this.has(entity))return false;
  this.slots[index]=entity;this.indices.set(entity,index);
  this.cursor=0;
  while(this.cursor<this.capacity&&this.cursor in this.slots)this.cursor++;
  if(this.cursor===this.capacity)this.cursor=0;
  return true;
 }

 private nextFree(){
  // operator new increments before testing.
  for(let i=0;i<this.capacity;i++){
   this.cursor=(this.cursor+1)%this.capacity;
   if(!(this.cursor in this.slots))return this.cursor;
  }
  // Native exhaustion leaves the cursor at zero. Keep any additional
  // browser entities in higher slots without moving the existing ones.
  this.cursor=0;
  let extra=this.capacity;
  while(extra in this.slots)extra++;
  return extra;
 }

 delete(entity:T){
  const index=this.indices.get(entity);
  if(index===undefined)return false;
  this.indices.delete(entity);
  delete this.slots[index];
  // operator delete can only lower the cursor.
  this.cursor=Math.min(this.cursor,index);
  return true;
 }

 *descending(){
  for(let i=this.slots.length-1;i>=0;i--)if(i in this.slots)yield this.slots[i];
 }

 clear(){
  this.indices.clear();
  this.slots.length=0;
  this.cursor=-1;
 }
}
