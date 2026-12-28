/** CCover uses native coordinates, with Z up. Building markers are DFF effect 9.
 * Objects and vehicles are ranked by their origin before resolving a hiding place. */
type Position={x:number;y:number;z:number};
export type CoverSource=Position&{key:string;type:number}&(
 |{dir:number;kind?:'building'}
 |{kind:'object'|'vehicle';point:(ped:Position,target:Position)=>Position|undefined}
);
export interface CoverReservation {
 key:string;
 type:number;
 /** CTaskSimpleGoToPoint owns its destination even if the underlying entity is removed. */
 travel?:Position&{targetSides:number};
}
const f=Math.fround;
export function coverDistance(a:Position,b:Position){
 const x=f(a.x-b.x),y=f(a.y-b.y);
 return f(Math.sqrt(f(x*x+f(y*y))));
}
function direction(point:CoverSource){return 'dir' in point?point.dir:255;}

/** AddCoverPoint (0x60c9c0). Reject near duplicates regardless of facing within
 * 0.8 m, or within two metres if the packed directions are close modulo 256. */
function addPoints(slots:(CoverSource|undefined)[],sources:Iterable<CoverSource>){
 for(const candidate of sources){
  const index=slots.indexOf(undefined);
  if(index<0)break;
  if(slots.some(other=>{
   if(!other)return false;
   if(other.key===candidate.key)return true;
   const x=f(other.x-candidate.x),y=f(other.y-candidate.y),z=f(other.z-candidate.z);
   const d=f(Math.sqrt(f(z*z+f(x*x+f(y*y)))));
   return d<f(.8)||d<2&&((direction(other)-direction(candidate)-32)&255)>191;
  }))continue;
  slots[index]=candidate;
 }
}

/** CCover::Update (0x60c384). Existing points survive between scans. While
 * CJ is in a vehicle the building pass can remove points but can't add any. */
export class GuardCover {
 private readonly slots=Array<CoverSource|undefined>(100).fill(undefined);
 points:readonly CoverSource[]=[];
 update(frame:number,dynamic:readonly CoverSource[],buildings:()=>readonly CoverSource[],riding:boolean){
  const scanBuildings=(frame&7)===5;
  if(!scanBuildings&&!dynamic.length&&!this.points.some(p=>'point' in p))return;
  const added=scanBuildings?buildings():undefined;
  const current=new Map<string,CoverSource>();
  for(const p of dynamic)current.set(p.key,p);
  if(added)for(const p of added)current.set(p.key,p);
  // 0x60cb1c fills the first vacant slot. Compacting the pool on removal
  // would change which point wins equal-distance searches.
  for(let i=0;i<this.slots.length;i++){
   const old=this.slots[i];
   if(old&&(scanBuildings||'point' in old))this.slots[i]=current.get(old.key);
  }
  const phase=frame&31;
  if(phase===26||phase===28)addPoints(this.slots,dynamic.filter(p=>p.kind===(phase===26?'vehicle':'object')));
  if(added&&!riding)addPoints(this.slots,added);
  this.points=this.slots.filter((p):p is CoverSource=>!!p);
 }
}

/** DoesCoverPointStillProvideCover (0x60d888) checks the positive half-plane.
 * The game encodes directions in 255 steps but expands the byte using 2π/256. */
export function providesCover(point:CoverSource,target:Position){
 if(!('dir' in point))return true;
 const angle=f(point.dir*f(Math.PI/128));
 return f(f(Math.cos(angle))*f(target.y-point.y))-f(Math.sin(angle))*f(target.x-point.x)>0;
}
export function coverCoordinates(point:CoverSource,ped:Position,target:Position){
 return 'point' in point?point.point(ped,target):point;
}

/** FindAndReserveCoverPoint (0x60d29c) chooses the first nearest free entry.
 * FindCoordinatesCoverPoint and the task's LOS checks can reject that one
 * choice. A rejected choice does not try the next-nearest point. */
export function findArmedCover(points:readonly CoverSource[],occupied:ReadonlySet<string>,ped:Position,target:Position,
 limitRetreat:boolean,maxDistance:number|undefined,clear:(from:Position,to:Position)=>boolean):CoverReservation|undefined{
 let best:CoverSource|undefined,nearest=15;
 const retreat=f(coverDistance(ped,target)+4);
 for(const point of points){
  if(occupied.has(point.key)||Math.abs(f(point.z-ped.z))>=4||!providesCover(point,target))continue;
  const distance=coverDistance(ped,point);
  if(distance>=nearest||limitRetreat&&coverDistance(point,target)>=retreat)continue;
  nearest=distance;best=point;
 }
 if(!best)return;
 const at=coverCoordinates(best,ped,target);
 if(!at||maxDistance!==undefined&&coverDistance(at,target)>=maxDistance)return;
 const travel={x:at.x,y:at.y,z:f(at.z+1),targetSides:0};
 if(clear(travel,ped))return {key:best.key,type:best.type,travel};
}
