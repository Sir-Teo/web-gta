import type {Vec3} from '../core/math';

/** CTaskComplexKillPedOnFootArmed constructor (Android 0x61c824–34).
 * An empty cache represents zero timers and native positions (0,0,-9999). */
export type AttackSight={
 clearMs?:number;blockedMs?:number;
 shooter?:Vec3;target?:Vec3;
};
const initial={x:0,y:-9999,z:0},f=Math.fround;

function movedSq(a:Vec3,b:Vec3=initial){
 // Renderer axes, fused multiply-adds in native Y, X, Z order.
 const x=f(a.x-b.x),y=f(a.y-b.y),z=f(a.z-b.z);
 return f(y*y+f(x*x+f(z*z)));
}

/** LineOfSightClearForAttack (0x61cc78–cda0, 0x61ce80–ec). Clear results
 * ignore movement. Only a blocked ray retains both actors' positions.
 * Priority applies to an interior shooter, or a player target when the
 * current area is nonzero or the shooter was created by a mission. */
export function attackSight(cache:AttackSight,nowMs:number,shooter:Vec3,target:Vec3,
 priority:boolean,lowLoad:boolean,probe:()=>boolean):boolean{
 const now=nowMs>>>0,timeout=priority?5000:10000;
 if(((now-(cache.clearMs??0))>>>0)<timeout)return true;
 const threshold=priority&&lowLoad?4:9;
 if(((now-(cache.blockedMs??0))>>>0)<=timeout&&
  movedSq(target,cache.target)<=threshold&&movedSq(shooter,cache.shooter)<=threshold)return false;
 const clear=probe();
 cache.clearMs=clear?now:0;
 cache.blockedMs=clear?0:now;
 if(!clear){
  cache.shooter={x:shooter.x,y:shooter.y,z:shooter.z};
  cache.target={x:target.x,y:target.y,z:target.z};
 }
 return clear;
}
