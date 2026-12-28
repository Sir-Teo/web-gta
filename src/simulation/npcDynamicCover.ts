import type {Vec3} from '../core/math';
import type {CarRecordingMatrix} from '../engine/carRecordingPlayback';
import {coverDistance,type CoverSource} from './npcCover';

type Bounds={min:readonly number[];max:readonly number[]};
interface Vehicle {
 key:string;matrix:CarRecordingMatrix;bounds:Bounds;speed:number;automobile:boolean;providesCover?:boolean;
}
interface Prop {
 key:string;position:Vec3;upZ:number;bounds:Bounds;model:number|string;objectType:number;ideFlags?:number;
}
const f=Math.fround;

function offset(point:Vec3,from:Vec3,to:Vec3,amount:number){
 const x=f(to.x-from.x),y=f(to.y-from.y),length=coverDistance(to,from);
 const inv=f(1/length),dx=length?f(x*inv):1,dy=length?f(y*inv):0;
 return {x:f(point.x+f(dx*amount)),y:f(point.y+f(dy*amount)),z:point.z};
}

/** Android CFormation::FindCoverPointsBehindBox (0x609a20). The two corners
 * adjacent to the nearest one are each stepped toward the far corner, then
 * away from the threat. Local z=0 preserves the vehicle's roll and pitch. */
function vehiclePoint(matrix:CarRecordingMatrix,{min,max}:Bounds,ped:Vec3,target:Vec3){
 if(Math.abs(f(target.z-matrix.position[2]))>=7)return;
 const corner=(x:number,y:number)=>{
  const axis=(i:number)=>f(f(matrix.right[i]*x+f(matrix.forward[i]*y))+matrix.position[i]);
  return {x:axis(0),y:axis(1),z:axis(2)};
 };
 const corners=[corner(min[0],min[1]),corner(min[0],max[1]),corner(max[0],max[1]),corner(max[0],min[1])];
 const distances=corners.map(c=>coverDistance(c,target));
 let nearest=0;
 for(let i=1;i<4;i++)if(distances[i]<distances[nearest])nearest=i;
 const points:Vec3[]=[];
 for(let i=0;i<4;i++){
  if(i===nearest||i===(nearest^2)||distances[i]>=1000000)continue;
  const c=corners[i],step=offset(c,c,corners[nearest^2],1);
  points.push(offset(step,target,step,.75));
 }
 if(points.length===2)return coverDistance(ped,points[0])<coverDistance(ped,points[1])?points[0]:points[1];
}

/** CCover::Update (0x60c384). Admission and removal have different thresholds.
 * Browser vehicle speeds are metres per second, native move speed is /50. */
export function dynamicVehicleCover(v:Vehicle,player:Vec3,registered=false){
 const [x,y,z]=v.matrix.position,origin={x,y,z},speed=f(v.speed/50);
 if(registered?speed>f(.01):!v.automobile||v.providesCover===false||speed>=f(.005)||coverDistance(origin,player)>=25)return;
 return {...origin,key:v.key,kind:'vehicle' as const,type:0,point:(ped:Vec3,target:Vec3)=>vehiclePoint(v.matrix,v.bounds,ped,target)};
}

/** CObject::CanBeUsedToTakeCoverBehind (0x53cba0) and
 * CCover::FindCoordinatesCoverPoint (0x60d6b8). Only mission type 2 is exempt.
 * The offset uses positive extents, even for asymmetric collision boxes. */
export function dynamicObjectCover(o:Prop,player:Vec3,registered=false){
 const {position,bounds:{min,max}}=o;
 if(registered){if(f(o.upZ)<f(.9))return;}
 else{
  if(o.objectType===2||f(o.upZ)<=f(.95)||coverDistance(position,player)>=25)return;
  const height=f(max[2]-min[2]),flags=o.ideFlags??0;
  if(o.model!==1211&&o.model!=='fire_hydrant'&&
   ((flags&0x480000)===0x400000||height<=.75||height>=1.25))return;
 }
 const amount=f(Math.max(max[0],max[1])+f(.4));
 return {...position,key:o.key,kind:'object' as const,type:0,point:(_:Vec3,target:Vec3)=>offset(position,position,target,-amount)};
}

export type CoverReader=(player:Vec3,registered:boolean)=>CoverSource|undefined;

/** Track live entity transforms between the two sparse reverse pool scans.
 * GuardCover owns the combined 100-point pool and rejects nearby duplicates. */
export class DynamicCoverPool {
 private readonly active=new Map<string,CoverReader>();
 update(player:Vec3,frame:number,vehicles:()=>Iterable<CoverReader>,objects:()=>Iterable<CoverReader>,previous:readonly CoverSource[]){
  const points:CoverSource[]=[];
  // Entries rejected by the shared pool must pass admission again. Check on
  // the tick after each scan, when GuardCover has finished adding points.
  if(this.active.size&&((frame&31)===27||(frame&31)===29)){
   const accepted=new Set(previous.map(point=>point.key));
   for(const key of this.active.keys())if(!accepted.has(key))this.active.delete(key);
  }
  for(const [key,read] of this.active){
   const point=read(player,true);
   if(point)points.push(point);else this.active.delete(key);
  }
  const phase=frame&31,scan=phase===26?vehicles:phase===28?objects:undefined;
  if(scan)for(const read of [...scan()].reverse()){
   const point=read(player,false);
   if(!point||this.active.has(point.key))continue;
   this.active.set(point.key,read);points.push(point);
  }
  return points;
 }
}
