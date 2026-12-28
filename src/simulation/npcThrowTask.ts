import type {Vec3} from '../core/math';
import {BE_HIT_BLEND_RATE} from '../combat/nativeDamageAnim';
import {THROW_BLEND,THROW_START_BLEND,THROW_START_CLIP,THROW_SECONDS,
 throwClip,throwFireTime,throwFiresNow,type ThrowClip} from '../weapons/nativeThrowProjectile';
import {armedTaskDistanceSq} from './nativeArmedTaskAction';

export type NpcThrowClip=typeof THROW_START_CLIP|ThrowClip;
export interface NpcThrowTask {
 clip?:NpcThrowClip;
 elapsed?:number;
 fired?:boolean;
 finished?:boolean;
 hit?:boolean;
 fadeAt?:number;
}
interface ThrowInfo {type:number;loop:{fire:number};loop2:{fire:number}}
interface ThrowOptions {immediate?:boolean;fallen?:boolean;dead?:boolean;hit?:boolean;point?:Vec3}
const f=Math.fround;
export function fadingNpcThrowPose(task:NpcThrowTask){
 if(!task.fadeAt||!task.clip||task.finished)return;
 const time=task.elapsed??0;
 const initialBlend=Math.min(1,task.fadeAt*(task.clip===THROW_START_CLIP?THROW_START_BLEND:THROW_BLEND));
 const remaining=Math.max(0,1-(time-task.fadeAt)*BE_HIT_BLEND_RATE);
 return {name:task.clip,time,remaining,initialBlend};
}

/** Secondary CTaskSimpleThrowProjectile (Android 0x617f80). One instance
 * per throw. Pass current entity origins in browser axes, and no info if
 * the active weapon no longer has bThrow. At fire, use the current target's
 * position and the active weapon's right-hand offset (0x6180b0–170). */
export function stepNpcThrow(task:NpcThrowTask,dt:number,info:ThrowInfo|undefined,
 origin:Vec3,target:Vec3|undefined,duration:(clip:NpcThrowClip)=>number|undefined,opts:ThrowOptions={}){
 const previous=task.clip;
 let clip=previous??THROW_START_CLIP,elapsed=task.elapsed??0,fire=false;
 // MakeAbortable (0x617ec8–f70) detaches the callback on immediate
 // removal or a fatal/fall-down damage event. Ordinary hits can fade it.
 const cancel=opts.immediate||opts.dead||opts.fallen||!info;
 if(!task.finished&&!cancel&&info){
  if(previous){
   if(opts.hit&&!task.hit)task.fadeAt??=elapsed;
   const step=f(dt);
   elapsed=f(elapsed+step);
   const seconds=f(duration(clip)||THROW_SECONDS[clip]);
   // UpdateBlend can invoke the same callback as UpdateTime. The first
   // completion advances to release, the second ends the task (0x618404).
   const faded=task.fadeAt===0||task.fadeAt!==undefined&&elapsed-task.fadeAt>=1/BE_HIT_BLEND_RATE;
   if(elapsed>=seconds||faded){
    if(clip===THROW_START_CLIP){
     const point=opts.point;
     clip=throwClip({
      targetEntityDistance:target&&Math.sqrt(armedTaskDistanceSq(origin,target)),
      targetPointDistance:point&&(point.x||point.y||point.z)?Math.sqrt(armedTaskDistanceSq(origin,point)):undefined,
      buttonReleased:false,satchel:info.type===39,
     });
     elapsed=0;task.fadeAt=undefined;
    }else task.finished=true;
   }else if(clip!==THROW_START_CLIP&&!task.fired&&throwFiresNow(throwFireTime(clip,info),elapsed,step)){
    task.fired=fire=true;
   }
  }
  task.hit=opts.hit;
  task.clip=clip;task.elapsed=elapsed;
 }else task.finished=true;
 const blend=clip===THROW_START_CLIP?THROW_START_BLEND:THROW_BLEND;
 return {clip,elapsed,blend,start:!task.finished&&previous!==clip,fire,finished:!!task.finished};
}
