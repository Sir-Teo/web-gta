import type {Vec3} from '../core/math';
import {scannerDistanceSquared} from './nativePedScanner';

export interface SoundEvent<E=unknown>{source:E;level:number;position:Vec3|(()=>Vec3|undefined)}
export interface SoundQuietEvent<E=unknown> extends SoundEvent<E>{position:Vec3}

/** Android CEvent::GetSoundLevel, 0x4e2eec–0x4e2fc4. Only a quiet
 * sound retains its original coordinates. A missing emitter uses 1000 m. */
export function eventSoundLevel(event:SoundEvent,at:Vec3){
 if(event.level===0)return 0;
 const f=Math.fround,p=typeof event.position==='function'?event.position():event.position;
 const d=p?Math.max(1,f(Math.sqrt(scannerDistanceSquared(at,p)))):1000;
 return f(f(f(event.level)-10*f(Math.log10(f(d*d))))+f(-d/100));
}
/** CEvent::CalcSoundLevelIncrement adds the two intensities in linear space. */
export function calcSoundLevelIncrement(level1:number,level2:number){
 if(level2===0)return 0;
 if(level1===0)return level2;
 const f=Math.fround,a=f(10**f(level1*f(.1))),b=f(10**f(level2*f(.1)));
 return f(10*f(Math.log10(f(f(a+b)/a))));
}
/** 0855 samples all matching global events before CWorld::Process flushes them. */
export function globalSoundLevel<E>(events:readonly SoundEvent<E>[],source:E|undefined,at:Vec3){
 let level=0;
 for(const event of events){
  if(source!==undefined&&event.source!==source)continue;
  const heard=eventSoundLevel(event,at);
  if(heard>0)level=Math.fround(level+calcSoundLevelIncrement(level,heard));
 }
 return level;
}
/** The player's footstep CEventSoundQuiet for his move state and move blend ratio (Ped.cpp:2407-2440): a sprint 55
 * (65 in a balaclava); a jog or run 45 (55) at a ratio of 2 or more, else (ratio − 1) × 15 + 30 past 1.5 (× 20 past
 * 1.1 in a balaclava); walking and standing nothing. */
export function playerFootstepSoundLevel(moveState:'still'|'walk'|'run'|'sprint',moveBlendRatio:number,balaclava=false){
 if(moveState==='sprint')return balaclava?65:55;
 if(moveState!=='run')return 0;
 if(moveBlendRatio>=2)return balaclava?55:45;
 if(balaclava&&moveBlendRatio>1.1)return Math.max(0,(moveBlendRatio-1)*20+30);
 if(moveBlendRatio>1.5)return Math.max(0,(moveBlendRatio-1)*15+30);
 return 0;
}
