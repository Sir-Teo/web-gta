import {readFileSync} from 'node:fs';
import type {ScmObjects} from '../src/engine/ScmObjects';
import {ScmRuntime} from '../src/engine/ScmRuntime';

/** One POOL2 shot. Step once per script frame using elapsed game ms from cue staging.
 * Keep the mission's relative branches and locals, replacing only exits with WAIT 0. */
export function createPoolSettling(objects:ScmObjects){
 const bytes=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const {runtime,header}=ScmRuntime.load(bytes,{
  fade(){},objectSpeed:h=>objects.speed(h),
  getObjectRotationVelocity:h=>objects.getRotationVelocity(h),
  setObjectRotationVelocity:(h,x,y,z)=>objects.setRotationVelocity(h,{x,y,z}),
 });
 Object.assign(runtime.game,{objects});
 const {start,end}=header.missions[8],space=bytes.slice(start,end);
 const {thread}=runtime.start(0,[],{mission:true,space});
 const read=(index:number)=>thread.locals.getInt32(index*4,true);
 const write=(index:number,value:number)=>thread.locals.setInt32(index*4,value,true);
 const slice=(from:number,to:number)=>{
  const wait=bytes.subarray(362729,362733);
  space.set(wait,to-start);
  return (now:number,dt=0)=>{
   thread.ip=from-start;
   runtime.process(now,dt);
   if(thread.ip!==to-start+wait.length)throw new Error(`POOL2 stopped at ${thread.ip+start} instead of WAIT at ${to}`);
  };
 };
 slice(362702,362722)(0); // Speed and angular thresholds.
 slice(382748,382805)(0); // Shot timer and 16 ball flags.
 write(34,8);write(35,1); // Wait for all the balls to stop.
 const clock=slice(362733,362786),advance=slice(383737,383940),settle=slice(388838,389328);
 let previous=0;
 function step(handles:readonly number[],elapsedMs:number){
  const now=Math.trunc(elapsedMs);
  for(let i=0;i<16;i++)write(82+i,handles[i]??-1);
  clock(now,now-previous);previous=now;
  // POOL2's stage dispatch precedes the per-frame ball scan.
  if(read(34)===8)advance(now);
  settle(now);
  return Array.from({length:16},(_,i)=>read(109+i));
 }
 step.stage=()=>[read(34),read(35)];
 return step;
}
