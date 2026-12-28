import type {Vec3} from '../core/math';
import {iosRandomIntInRange} from '../engine/nativeRandomRange';
import type {ArmedTaskAction} from './nativeScriptedPedTasks';

export interface ArmedActionResult {
 lastAttemptMs:number;
 /** An absent request differs from a request with a zero timer. */
 duckMs?:number;
 /** If a duck task already exists, call SetDuckTimer on it instead of replacing it. */
 refresh?:boolean;
}

/** 0x61e314–0x61e348 squares native Y first, then two FMADDs for X and height.
 * Native Y maps to -Z in renderer space. The sign drops out when squared. */
export function armedTaskDistanceSq(from:Vec3,target:Vec3){
 const f=Math.fround;
 const x=f(f(target.x)-f(from.x)),z=f(f(target.z)-f(from.z)),height=f(f(target.y)-f(from.y));
 return f(height*height+f(x*x+f(z*z)));
}

/** Android 2.11.311 CTaskComplexKillPedOnFootArmed::ControlSubTask (0x61e2b4–0x61e404).
 * Runs for a live target before the gun-control/seek subtask split. The armed task starts with
 * lastAttemptMs = 0 (0x61c820). The delay is a full word for scheduling, a halfword for ducking.
 * Parent +0x18 bit 0 is copied to armed +0x43 (0x61af68) and cleared each pass (0x61b370).
 * This pulse is independent of the script flags. */
export function armedTaskAction(action:ArmedTaskAction,nowMs:number,lastAttemptMs:number,distanceSq:number,
 ducking:boolean,parentPulse=false,random:()=>number=Math.random):ArmedActionResult{
 const {flags,actionDelay,actionChance}=action;
 // Both mobile draws truncate (rand() & 0xffff) * 100 / 65536.
 const succeeds=()=>iosRandomIntInRange(random,0,100)<(actionChance>>>0);
 const now=nowMs>>>0;
 if((flags&4)&&now>((lastAttemptMs+actionDelay+2000)>>>0)&&!ducking){
  // A due check consumes the interval even out of range, but only rolls inside 20 metres.
  if(Math.fround(distanceSq)<400&&succeeds())return {lastAttemptMs:now,duckMs:actionDelay&0xffff};
  return {lastAttemptMs:now};
 }
 if((flags&1)&&parentPulse&&succeeds())return {lastAttemptMs,duckMs:actionDelay&0xffff,refresh:true};
 return {lastAttemptMs};
}
