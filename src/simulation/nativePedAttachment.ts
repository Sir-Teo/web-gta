import type {Vec3} from '../core/math';
import type {NativeVehicleBasis as Basis} from './nativeVehicleQuaternion';

type Pose=Basis&{position:Vec3};
const f=Math.fround,pi=f(Math.PI),turn=2*pi;
const yaw=({forward}:Basis)=>f(Math.atan2(-forward.x,forward.y));

// CGeneral::LimitRadianAngle (496cbc): +π wraps to −π. The relative
// difference in PositionAttachedPed instead keeps both endpoints.
function normalize(angle:number){
 let a=Math.max(-25,Math.min(25,f(angle)));
 while(a>=pi)a=f(a-turn);
 while(a< -pi)a=f(a+turn);
 return a;
}

/** Turret centre in native radians. +958 is a halfword, not a two-bit mask. */
export function attachedPedBase(parent:Basis,side:number){
 const direction=side&0xffff;
 return normalize(yaw(parent)+(direction===1?pi/2:direction===2?pi:direction===3?-pi/2:0));
}

/** NPCs keep their current world heading until it crosses an arc boundary
 * (590fd4–5910a4). Player types skip this clamp in PositionAttachedPed. */
export function attachedPedHeading(parent:Basis,current:number,side:number,limit:number){
 const base=attachedPedBase(parent,side),heading=normalize(current),range=f(limit);
 let delta=f(heading-base);
 if(delta>pi)delta=f(delta-turn);
 else if(delta< -pi)delta=f(delta+turn);
 if(delta>range)return normalize(base+range);
 if(delta< -range)return normalize(base-range);
 return heading;
}

/** Native XYZ. Transform the origin before turning the ped about the parent's
 * local up axis (590f88–5910e0). Bikes use the chassis without visual lean. */
export function attachedPedMatrix(parent:Pose,offset:Vec3,heading:number):Pose{
 const {right,forward,up,position}=parent;
 const point=(k:keyof Vec3)=>position[k]+right[k]*offset.x+forward[k]*offset.y+up[k]*offset.z;
 const delta=f(f(heading)-yaw(parent)),c=Math.cos(delta),s=Math.sin(delta);
 const axis=(x:number,y:number)=>({
  x:right.x*x+forward.x*y,y:right.y*x+forward.y*y,z:right.z*x+forward.z*y
 });
 return {position:{x:point('x'),y:point('y'),z:point('z')},right:axis(c,s),forward:axis(-s,c),up:{...up}};
}
