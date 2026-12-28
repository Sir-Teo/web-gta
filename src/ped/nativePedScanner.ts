import {nativeDelta,nativeDistanceSquared as pedScanDistanceSquared} from '../core/nativeDistance';
export type PedScanPoint={x:number;y:number;z:number};
export type PedScanState={position:PedScanPoint;dead:boolean};
type SectorCandidates<T>=(origin:PedScanPoint,range:number)=>Iterable<T>;
/** CTempColModels::ms_colModelPed1's bounding sphere radius. */
export const PED_BOUND_RADIUS=1;
const f=Math.fround;
// Android 0x5aa29c–2b8 and EnterAnyCarAsDriver 0x63ea88–a4 use Y² followed by two FMADDs.
export function scannerDistanceSquared(a:PedScanPoint,b:PedScanPoint){
 const x=nativeDelta(b.x,a.x),y=nativeDelta(b.y,a.y),z=nativeDelta(b.z,a.z);
 return f(z*z+f(x*x+f(y*y)));
}

/** Android CEntityScanner (0x5aa00c), CTickCounter: first tick, then every 17 calls.
 * The caller supplies unique candidates in world/sector order and positions in native XYZ.
 * Ties keep that order. Deleted references leave holes until refresh. */
export class NativeEntityScanner<T> {
 private count=0;
 private entries:(T|undefined)[]=[];
 get entities():readonly (T|undefined)[]{return this.entries;}
 /** Recheck live positions between scans without changing the cached order.
  * A caller can exclude an unavailable candidate by returning no position. */
 closest(origin:PedScanPoint,position:(entity:T)=>PedScanPoint|undefined){
  let best=Infinity,closest:T|undefined;
  for(const entity of this.entries){
   if(entity===undefined)continue;
   const at=position(entity);if(!at)continue;
   const distance=scannerDistanceSquared(origin,at);
   if(distance<best){best=distance;closest=entity;}
  }
  return closest;
 }
 scan(origin:()=>PedScanPoint|undefined,range:number,candidates:SectorCandidates<T>,position:(entity:T)=>PedScanPoint|undefined){
  const trigger=this.count===0;if(++this.count>16)this.count=0;if(!trigger)return false;
  const point=origin();
  if(!point){this.entries=[];return true;}
  const from={x:f(point.x),y:f(point.y),z:f(point.z)},radius=f(range),limit=f(radius*radius);
  const found:{entity:T;distance:number}[]=[];
  for(const entity of candidates(from,radius)){
   const candidate=position(entity);if(!candidate)continue;
   const distance=scannerDistanceSquared(from,candidate);if(!(distance<limit))continue;
   const at=found.findIndex(e=>distance<e.distance);
   if(at<0){if(found.length<16)found.push({entity,distance});}
   else {found.splice(at,0,{entity,distance});if(found.length>16)found.pop();}
  }
  this.entries=found.map(e=>e.entity);return true;
 }
 forget(entity:T){for(let i=0;i<this.entries.length;i++)if(this.entries[i]===entity)this.entries[i]=undefined;}
}
/** Android CPedScanner (0x5aa748). */
export class NativePedScanner<T> extends NativeEntityScanner<T> {
 tick(observer:T,alive:boolean,player:boolean,range:number,candidates:Iterable<T>|SectorCandidates<T>,state:(entity:T)=>PedScanState|undefined){
  const sectors=typeof candidates==='function'?candidates:()=>candidates;
  return alive&&this.scan(()=>state(observer)?.position,range,sectors,entity=>{
   if(entity===observer)return undefined;
   const candidate=state(entity);return candidate&&(player||!candidate.dead)?candidate.position:undefined;
  });
 }
}
/** On-foot tasks can only use walkers, but every nearby CPed competes for
 * the same sixteen places. Keep the reference slots when an actor changes
 * seats, even while its on-foot representation is unavailable. */
export class PedScanView<Ref,Walker>{
 private readonly scan=new NativePedScanner<Ref>();
 private slots:(Walker|undefined)[]=[];
 constructor(private readonly self:Ref,
  private readonly world:{peds:SectorCandidates<Ref>;ped:(ref:Ref)=>PedScanState|undefined},
  private readonly walker:(ref:Ref)=>Walker|undefined){}
 get entities():readonly (Walker|undefined)[]{return this.slots;}
 get references(){return this.scan.entities;}
 tick(_observer:Walker,alive:boolean,player:boolean,range:number){
  return this.advance(alive,player,range);
 }
 advance(alive:boolean,player:boolean,range:number){
  if(!this.scan.tick(this.self,alive,player,range,(from,r)=>this.world.peds(from,r),ref=>this.world.ped(ref)))return false;
  this.slots=this.scan.entities.map(ref=>ref===undefined?undefined:this.walker(ref));
  return true;
 }
 /** Removing a body need not delete its CPed. */
 forget(body:Walker){
  const index=this.slots.indexOf(body);
  if(index>=0)this.slots[index]=undefined;
 }
 rebind(ref:Ref){
  const index=this.scan.entities.indexOf(ref);
  if(index>=0)this.slots[index]=this.walker(ref);
 }
 forgetRef(ref:Ref){
  const index=this.scan.entities.indexOf(ref);
  if(index<0)return;
  this.slots[index]=undefined;
  this.scan.forget(ref);
 }
}
export {pedScanDistanceSquared};
/** CanPedTargetPed raises the origin before the optional duck adjustment
 * (Android 0x59d0b8, 0x59d0d4). The intermediate float rounding matters. */
export function pedSightPoint(position:PedScanPoint,ducking=false){
 const raised=f(f(position.z)+.75);
 return {x:f(position.x),y:f(position.y),z:ducking?f(raised-1):raised};
}
/** CanPedTargetPed and CanPedTargetPoint (Android 0x59d108, 0x59cfb8).
 * Both use all three forward components and an inclusive 40-metre sphere. */
export function pedCanTargetPoint(from:PedScanPoint,forward:PedScanPoint,to:PedScanPoint){
 const x=nativeDelta(to.x,from.x),y=nativeDelta(to.y,from.y),z=nativeDelta(to.z,from.z);
 const dot=f(z*f(forward.z)+f(x*f(forward.x)+f(y*f(forward.y))));
 return dot>=0&&scannerDistanceSquared(from,to)<=1600;
}
