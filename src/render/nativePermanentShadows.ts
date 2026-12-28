/* CShadows::AddPermanentShadow, UpdatePermanentShadows and StoreStaticShadow
 * (Android 2.11.311, 5e6810, 5eb9c4 and 5e68fc). Native coordinates. */
import type {LightPool} from '../world/nativeEntityLights';

export const MAX_PERMANENT_SHADOWS=48;
type Texture='shad_heli'|'bloodpool_64';
type Camera=readonly [number,number,number];
export interface PermanentShadow {position:[number,number,number];front:[number,number];side:[number,number];intensity:number;color:[number,number,number];zDistance:number;durationMs:number;
 /** eShadowType; existing scorch callers use SHADOW_DEFAULT (1). Oil removal selects 4 and 8 only. */
 type?:number;texture?:Texture}
type Stored=PermanentShadow&{created:number;id:number};
const f=Math.fround;
/** CExplosion::AddExplosion's scorch: SHADOW_DEFAULT shad_heli, half-size 8, intensity 200, black, zDistance 10, 30 s. */
export const explosionScorch=(position:[number,number,number]):PermanentShadow=>({position,front:[8,0],side:[0,-8],intensity:200,color:[0,0,0],zDistance:10,durationMs:30000});

/** CPed::ProcessControl (58ae80–58afc4). Test the ped origin before
 * consuming any draws. Each spot keeps its own location and expiration. */
export function pedBloodPool(origin:{x:number;y:number;z:number},camera:Camera,rand:()=>number):PermanentShadow|undefined{
 const x=f(origin.x),y=f(origin.y),z=f(origin.z);
 const dx=f(x-f(camera[0])),dy=f(y-f(camera[1])),dz=f(z-f(camera[2]));
 if(f(dz*dz+f(dx*dx+f(dy*dy)))>=2500)return;
 const r=f(f(.15)+(rand()&127)*f(.0015));
 const scatter=(at:number)=>f(at+((rand()&127)-64)*f(.007));
 return {texture:'bloodpool_64',type:1,position:[scatter(x),scatter(y),f(z+1)],front:[r,0],side:[0,-r],
  intensity:255,color:[200,0,0],zDistance:4,durationMs:2000+(rand()&4095)};
}

const small=([x,y]:[number,number])=>f(f(x*x)+y*y)<.25;
export class NativePermanentShadows {
 private shadows:(Stored|undefined)[]=[];private next=0;
 get count(){return this.shadows.filter(Boolean).length;}
 add(shadow:PermanentShadow,nowMs:number){
  let slot=this.shadows.findIndex(s=>!s);
  if(slot<0&&this.shadows.length<MAX_PERMANENT_SHADOWS)slot=this.shadows.length;
  if(slot<0){
   let oldest=Infinity;
   for(const [index,s] of this.shadows.entries()){
    if(s&&s.created<oldest&&small(s.front)&&small(s.side)){slot=index;oldest=s.created;}
   }
   if(slot<0)return false;
  }
  this.shadows[slot]={...shadow,created:nowMs,id:this.next++};
  return true;
 }
 clear(){this.shadows=[];}
 /** A static shadow without any receiving polygons gives its slot back. */
 remove(id:number){
  const slot=this.shadows.findIndex(s=>s?.id===id);
  if(slot>=0)this.shadows[slot]=undefined;
 }
 /** CShadows::RemoveOilInArea (iOS 0x10038cee0): strict XY interior, independent of z; burning oil stays. */
 removeOilInArea(minX:number,maxX:number,minY:number,maxY:number){
  minX=f(minX);maxX=f(maxX);minY=f(minY);maxY=f(maxY);
  for(const [i,s] of this.shadows.entries()){
   if(s&&(s.type===4||s.type===8)&&f(s.position[0])>minX&&f(s.position[0])<maxX&&f(s.position[1])>minY&&f(s.position[1])<maxY)this.shadows[i]=undefined;
  }
 }
 pools(nowMs:number,camera?:Camera){
  const pools:(LightPool&{texture:Texture})[]=[];
  for(const [i,s] of this.shadows.entries()){
   if(!s)continue;
   const age=(nowMs-s.created)>>>0;
   if(age>=s.durationMs){this.shadows[i]=undefined;continue;}
   const dx=camera?f(f(s.position[0])-f(camera[0])):0,dy=camera?f(f(s.position[1])-f(camera[1])):0;
   const distance=f(Math.sqrt(f(f(dx*dx)+dy*dy)));
   if(distance>=40)continue;
   // UpdatePermanentShadows truncates each channel before the separate
   // StoreStaticShadow distance fade. A distant mark retains its slot.
   const elapsed=age-Math.floor(3*s.durationMs/4);
   const life=elapsed<=0?1:f(1-f(elapsed/Math.floor(s.durationMs/4)));
   const range=distance<=30?1:f(1-4*f((distance-30)/40));
   const channel=(v:number)=>Math.trunc(f(Math.trunc(f(v*life))*range));
   const [r,g,b]=s.color;
   pools.push({id:s.id,position:s.position,size:0,color:[channel(r),channel(g),channel(b)],intensity:channel(s.intensity),
    maxHeight:s.zDistance,front:s.front,side:s.side,maxDistance:Infinity,texture:s.texture??'shad_heli'});
  }
  return pools;
 }
}
