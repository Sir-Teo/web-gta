import {physicsPlanarLength} from '../vehicle/nativeCarCtrl';

export interface PoliceBikePursuit {
 mission:'cruise'|'far'|'close'|'dismount';
 stoppedMs:number;
 zoneExit?:true;
}

/** CCarAI's cruising patrol exit box, shared by cars and bikes. */
export function insidePoliceCruiseExitBox(dx:number,dz:number){
 return Math.abs(dx)<10&&Math.abs(dz)<10;
}

/** CCarAI's bike approach missions and CAutoPilot's 20-unit straight-line distance. */
export function stepPoliceBikePursuit(state:PoliceBikePursuit,dx:number,dz:number,dt:number,chase:boolean,
 vehicle?:{speed:number;upsideDown:boolean},closeInZone=false):PoliceBikePursuit{
 if(state.mission==='dismount')return state;
 const next=approach(state,dx,dz,dt,chase,vehicle);
 return closeInZone&&next.mission!=='dismount'?{mission:'dismount',stoppedMs:0,zoneExit:true}:next;
}

function approach(state:PoliceBikePursuit,dx:number,dz:number,dt:number,chase:boolean,
 vehicle?:{speed:number;upsideDown:boolean}):PoliceBikePursuit{
 if(!chase)return {mission:'cruise',stoppedMs:0};
 const f=Math.fround,distance=physicsPlanarLength(f(dx),f(dz));
 switch(state.mission){
  case 'cruise':return {mission:insidePoliceCruiseExitBox(dx,dz)?'dismount':'far',stoppedMs:0};
  case 'far':return {mission:distance<20?'close':'far',stoppedMs:0};
  case 'close':{
   if(distance>50)return {mission:'far',stoppedMs:0};
   // PC carai.cpp:1218–1231. COPBIKE uses the longer timeout. Each frame adds
   // Timer.h's truncated milliseconds to CVehicle's unsigned 16-bit counter.
   const elapsed=Math.trunc(f(f(f(dt*50)/50)*1000));
   const stoppedMs=vehicle&&f(vehicle.speed)<f(.05)?(state.stoppedMs+elapsed)&0xffff:0;
   return {mission:distance<10&&(!vehicle||vehicle.upsideDown||stoppedMs>20000)?'dismount':'close',stoppedMs};
  }
  case 'dismount':return state;
 }
}
