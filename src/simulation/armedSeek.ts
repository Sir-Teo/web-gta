import type {Vec3} from '../core/math';
import {ACHIEVE_HEADING_TOLERANCE,achieveHeadingStep,goToPointArrived,goToPointCircled} from './nativeScriptedPedTasks';

/** The standard SeekEntity (0x38b) used by KillPedOnFootArmed, or its
 * short, fixed GoToPointAndStandStill (0x387) sidestep. Positions are feet
 * in browser axes. Each new seek request starts with no travel state. */
export interface ArmedSeek {
 radius:number;
 startedMs:number;
 point?:Vec3;
 travel?:{
  destination:Vec3;
  refreshMs:number;
  targetSides:number;
  phase:'route'|'stop'|'turn'|'initialTurn'|'wait'|'tired'|'done';
  untilMs?:number;
 };
}
export interface ArmedSeekStep {
 destination:Vec3;
 moveState:1|4|6;
 finished:boolean;
 replan?:boolean;
 heading?:number;
 tired?:boolean;
}

const f=Math.fround;
function distanceSq(a:Vec3,b:Vec3){
 const x=f(a.x-b.x),z=f(a.z-b.z);
 return f(x*x+f(z*z));
}
function moved(a:Vec3,b:Vec3){
 return f(a.x)!==f(b.x)||f(a.z)!==f(b.z)||f(a.y)!==f(b.y);
}

/** Android 0x42f458–6d4 and 0x42f808–fa98. A zero direct-approach
 * threshold keeps the seek on FollowNodeRoute all the way to the final
 * leg. The caller advances intermediate waypoints and can supply the
 * projected next displacement toward the goal for GoToPoint's overshoot. */
export function stepArmedSeek(state:ArmedSeek,nowMs:number,actor:Vec3,target:Vec3,
 heading:number,turnRate:number,dt:number,finalLeg:boolean,step=0):ArmedSeekStep{
 const now=nowMs>>>0,radius=f(state.radius),radiusSq=f(radius*radius);
 const first=!state.travel;
 const travel:NonNullable<ArmedSeek['travel']>=state.travel??={
  destination:{...(state.point??target)},refreshMs:state.startedMs>>>0,targetSides:0,
  phase:!state.point&&distanceSq(actor,target)<radiusSq?'initialTurn':'route',
 };
 const stop=(finished=false):ArmedSeekStep=>({destination:travel.destination,moveState:1,finished});
 if(travel.phase==='done')return stop(true);
 if(travel.phase==='wait'||travel.phase==='tired'){
  if(now<travel.untilMs!)return {...stop(),tired:travel.phase==='tired'};
  travel.phase='done';
  return stop(true);
 }
 if(!state.point&&(travel.phase==='route'||travel.phase==='stop')){
  // Both armed seek flags are set. An expired route gets SimpleTired
  // for 1000 ms before returning to the parent (0x42f8f8, 0x42fa68).
  if(!first&&now>=((state.startedMs+50000)>>>0)){
   travel.phase='tired';travel.untilMs=(now+1000)>>>0;
   return {...stop(),tired:true};
  }
  if(now>=((travel.refreshMs+1000)>>>0)){
   travel.refreshMs=now;
   // FollowNodeRoute::SetTarget (0x66ae80) compares all three coordinates.
   if(moved(travel.destination,target)){
    travel.destination={...target};travel.targetSides=0;travel.phase='route';
    return {destination:travel.destination,moveState:6,finished:false,replan:true};
   }
  }
 }
 if(travel.phase==='route'){
  const destination=travel.destination;
  if(!state.point&&!finalLeg)return {destination,moveState:6,finished:false,replan:first};
  const distance2=distanceSq(actor,destination),height=f(actor.y-destination.y);
  if(!goToPointCircled(travel,destination.x-actor.x,destination.z-actor.z,height)&&
     !goToPointArrived(f(Math.sqrt(distance2)),height,radius,f(step))){
   return {destination,moveState:distance2<4?4:6,finished:false,replan:first&&!state.point};
  }
  // The final go-to ends in a one-millisecond StandStill (0x6684b0).
  travel.phase='stop';travel.untilMs=(now+1)>>>0;
  return stop();
 }
 if(travel.phase==='stop'){
  if(now<travel.untilMs!)return stop();
  if(state.point){travel.phase='done';return stop(true);}
  // 0x42f1d8: the completion check accepts equality, unlike CreateFirst.
  // Reaching the old destination can trigger a new route before the timer.
  if(distanceSq(actor,target)>radiusSq){
   travel.destination={...target};travel.targetSides=0;travel.phase='route';
   return {destination:travel.destination,moveState:6,finished:false,replan:true};
  }
  travel.phase='turn';
 }
 // 0x42f2b0 turns toward the live target. Only the initial close-range
 // sequence (0x42fff8–430074) adds a 100 ms stand after turning.
 const dx=target.x-actor.x,dz=target.z-actor.z;
 // TurnToFaceEntity (0x671df0, 0x671fcc) normalises in 3D. Only a
 // fully coincident vector gets +X (0x52fb2c). A vertical vector keeps
 // zero X. GetRadianAngleBetweenPoints substitutes .0001 for zero Z
 // in browser axes (0x496bcc–d4).
 const desired=dx||dz?Math.atan2(dx,dz):target.y===actor.y?f(Math.atan2(1,.0001)):0;
 const difference=Math.atan2(Math.sin(desired-heading),Math.cos(desired-heading));
 if(Math.abs(f(difference))>=f(ACHIEVE_HEADING_TOLERANCE)){
  return {...stop(),heading:achieveHeadingStep(heading,desired,turnRate,dt).heading};
 }
 if(travel.phase==='initialTurn'){
  travel.phase='wait';travel.untilMs=(now+100)>>>0;
  return stop();
 }
 travel.phase='done';
 return stop(true);
}
