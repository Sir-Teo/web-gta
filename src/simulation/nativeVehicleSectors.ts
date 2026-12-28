// CPhysical::GetBoundRect uses the model's transformed collision sphere,
// independent of the entity origin used later for the distance test.
type Point={x:number;y:number};
const f=Math.fround;
/** Shared, unclipped coordinate for physical lists and train wake scans.
 * ARM64 0x6d5e50–68 divides in float32 before adding the world offset. */
export function nativeVehicleSector(value:number){return Math.floor(f(f(f(value)/50)+60));}
// Each 24-byte repeat sector has independent vehicle (+0) and ped (+8)
// lists. Their addressing and insertion order are identical.
const index=(x:number,y:number)=>((y&15)<<4)|(x&15);

interface Membership<T>{
 entity:T;
 minX:number;maxX:number;minY:number;maxY:number;
 links:Link<T>[];
 seen:number;
}
interface Link<T>{
 member:Membership<T>;
 slot:number;
 next?:Link<T>;
 prev?:Link<T>;
}

/** CPhysical lists and CEntityScanner traversal in native XY.
 * A scanner's first encounter wins a distance tie. Keep the lists independent
 * of allocation order, and reuse links during ordinary physics updates. */
export class NativePhysicalSectors<T>{
 private readonly heads=new Array<Link<T>|undefined>(16*16);
 private readonly members=new Map<T,Membership<T>>();
 private scanCode=0;

 private unlink(link:Link<T>){
  if(link.prev)link.prev.next=link.next;
  else this.heads[link.slot]=link.next;
  if(link.next)link.next.prev=link.prev;
 }

 private prepend(link:Link<T>){
  const head=this.heads[link.slot];
  link.prev=undefined;link.next=head;
  if(head)head.prev=link;
  this.heads[link.slot]=link;
 }

 /** Initial Add or a change of coverage. Pass reinsert for RemoveAndAdd,
  * which promotes even an entity still in the same sectors. */
 update(entity:T,center:Point,radius:number,reinsert=false){
  const x=f(center.x),y=f(center.y),r=f(radius);
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(r)||r<0)return;
  const minX=nativeVehicleSector(x-r),maxX=nativeVehicleSector(x+r);
  const minY=nativeVehicleSector(y-r),maxY=nativeVehicleSector(y+r);
  let member=this.members.get(entity);
  if(member){
   if(member.minX===minX&&member.maxX===maxX&&member.minY===minY&&member.maxY===maxY){
    if(reinsert)for(const link of member.links)if(link.prev){this.unlink(link);this.prepend(link);}
    return;
   }
   for(const link of member.links)this.unlink(link);
   member.minX=minX;member.maxX=maxX;member.minY=minY;member.maxY=maxY;
  }else{
   // Android 0x4a09f8–0a30: unsigned (sector - 121) < -241
   // rejects any edge outside [-120,120] on Add. RemoveAndAdd wraps.
   if(!reinsert&&(minX< -120||minY< -120||maxX>120||maxY>120))return;
   member={entity,minX,maxX,minY,maxY,links:[],seen:0};
   this.members.set(entity,member);
  }
  // Only the first visit to a repeated list can matter. Bounding the span
  // also handles search radii wider than the entire repeat grid.
  const width=Math.min(16,maxX-minX+1),height=Math.min(16,maxY-minY+1);
  let count=0;
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
   const slot=index(minX+col,minY+row);
   const link=member.links[count++]??={member,slot};
   link.slot=slot;
   this.prepend(link);
  }
  member.links.length=count;
 }

 remove(entity:T){
  const member=this.members.get(entity);
  if(!member)return;
  for(const link of member.links)this.unlink(link);
  this.members.delete(entity);
 }

 clear(){
  this.heads.fill(undefined);this.members.clear();
 }

 /** Android 0x5aa09c–110, 0x5aa1c0–268. Clip the search to world sectors,
  * then visit repeat lists in Y-major order. NativeEntityScanner applies
  * the strict 3D range and 16-entry limit to these unique candidates. */
 scan(origin:Point,range:number):T[]{return this.candidates(origin,range,0,119);}
 /** TestSphereAgainstWorld traverses the same lists beyond the map edges. */
 placementCandidates(origin:Point,range:number):T[]{return this.candidates(origin,range,-Infinity,Infinity);}
 private candidates(origin:Point,range:number,min:number,max:number):T[]{
  const x=f(origin.x),y=f(origin.y),r=f(range);
  const minX=Math.max(min,nativeVehicleSector(x-r)),minY=Math.max(min,nativeVehicleSector(y-r));
  const maxX=Math.min(max,nativeVehicleSector(x+r),minX+15),maxY=Math.min(max,nativeVehicleSector(y+r),minY+15);
  const code=++this.scanCode,result:T[]=[];
  for(let sy=minY;sy<=maxY;sy++)for(let sx=minX;sx<=maxX;sx++){
   for(let link=this.heads[index(sx,sy)];link;link=link.next){
    if(link.member.seen===code)continue;
    link.member.seen=code;
    result.push(link.member.entity);
   }
  }
  return result;
 }
}

export {NativePhysicalSectors as NativeVehicleSectors};
