import type {NativeCollisionAudio} from '../audio/native/NativeCollisionAudio';
import type {Vec3} from '../core/math';
import {fxPrtMult} from './fx/NativeFx';
import type {NativeFxEffects} from './fx/nativeFxEffects';
import {rotorSparks,type RotorContact} from './nativeRotorContacts';
import type {WorldPlane} from './WorldPlane';

interface RotorFrame {
 camera:Vec3;frame:number;nowMs:number;
 effects?:NativeFxEffects;
 collisions?:Pick<NativeCollisionAudio,'reportCollision'>;
}

const SPARK_MULT=fxPrtMult(1,1,1,1,1,0,.8);
const nativeSpeed=(v:Vec3)=>({x:v.x/50,y:-v.z/50,z:v.y/50});

/** Fx_c::AddSparks (0x4d57bc–0x4d59a8) with blade settings: type 1
 * selects prt_spark at +0x50. Across is zero, so the trail ages in place.
 * The directional spread is applied before scaling by the impact force. */
function emitSparks(hit:RotorContact,velocity:Vec3,{camera,frame,effects}:RotorFrame){
 const system=effects?.statics.prt_spark;
 if(!effects||!system)return;
 const p=hit.projected,d2=(p.x-camera.x)**2+(p.y-camera.y)**2+(p.z-camera.z)**2;
 if(d2>150**2||d2>15**2&&(frame&1))return;
 const {direction:d,force}=rotorSparks(hit,velocity);
 const component=(v:number)=>(v+effects.fx.world.random()*.4-.2)*force;
 for(let i=0;i<16;i++){
  system.addParticle([p.x,-p.z,p.y],[component(d.x),component(-d.z),component(d.y)],.05*(1-i/16),SPARK_MULT);
 }
}

/** CVehicle::BladeColSectorList (0x6dfeac–0x6dffc8) shares one collision
 * deadline across the world. Spark bursts are independent of this timer. */
export class NativeRotorEffects {
 private nextSound=0;
 constructor(private random:()=>number=Math.random){}

 contact(plane:Pick<WorldPlane,'remoteControlled'|'body'>,hit:RotorContact,velocity:Vec3,context:RotorFrame){
  emitSparks(hit,velocity,context);
  const {camera,collisions}=context,now=context.nowMs>>>0;
  // Unsigned timer comparison, with recovery after a clock reset.
  if(now<=this.nextSound&&now>=((this.nextSound-2000)>>>0))return;
  if(collisions){
   const {projected:p,collider}=hit;
   let point=p;
   if(!plane.remoteControlled){
    const x=p.x-camera.x,y=p.y-camera.y,z=p.z-camera.z,d=Math.hypot(x,y,z);
    point=d?{x:camera.x+4*x/d,y:camera.y+4*y/d,z:camera.z+4*z/d}:{...camera,x:camera.x+4};
   }
   // The collision engine changes surface 64 to CAR for the aircraft
   // (0x3798c0–c8). With a null contact normal its up vector is unused.
   const vehicle={moveSpeed:nativeSpeed(velocity),turnSpeed:nativeSpeed(plane.body.angvel()),up:{x:0,y:0,z:1}};
   collisions.reportCollision({key:plane,surface:64,vehicle},{key:collider.parent()??collider,surface:63},
    {x:point.x,y:-point.z,z:point.y},undefined,.15,1);
  }
  this.nextSound=(now+150+Math.floor(Math.floor(this.random()*65536)*100/65536))>>>0;
 }
}
