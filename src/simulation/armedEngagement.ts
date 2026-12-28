import type {Vec3} from '../core/math';

const f=Math.fround;
function horizontalDirection(x:number,z:number){
 const length=f(Math.sqrt(f(x*x+f(z*z))));
 if(!length)return {x:1,z:0};
 const scale=f(1/length);
 return {x:f(x*scale),z:f(z*scale)};
}

/** IsPedInLeaderFiringLine (Android 0x61e0b4–1c8). All three points are
 * entity origins in renderer axes. The projection uses a horizontal line
 * extending past the lock. The forward and range tests include height. */
export function inLeaderFiringLine(guard:Vec3,leader:Vec3,lock:Vec3){
 const x=f(f(guard.x)-f(leader.x)),z=f(f(guard.z)-f(leader.z)),y=f(f(guard.y)-f(leader.y));
 const tx=f(f(lock.x)-f(leader.x)),tz=f(f(lock.z)-f(leader.z)),ty=f(f(lock.y)-f(leader.y));
 const direction=horizontalDirection(tx,tz);
 const along=f(x*direction.x+f(z*direction.z));
 const dx=f(f(f(leader.x)+f(along*direction.x))-f(guard.x));
 const dz=f(f(f(leader.z)+f(along*direction.z))-f(guard.z));
 return f(dx*dx+f(dz*dz))<4&&f(ty*y+f(tx*x+f(tz*z)))>0&&f(y*y+f(x*x+f(z*z)))<100;
}

/** CreateSubTask (0x61d130–1bc). Try native left first, at the target's
 * feet, and reverse the same perpendicular for the second probe. */
export function armedSeekOffset(actor:Vec3,target:Vec3,side:-1|1){
 const d=horizontalDirection(f(f(target.x)-f(actor.x)),f(f(target.z)-f(actor.z)));
 return {x:f(f(target.x)-side*f(1.5*d.z)),y:target.y,z:f(f(target.z)+side*f(1.5*d.x))};
}

/** 0x61e47c. The sign uses the shooter's facing, including during a turn. */
export function approachingShooter(velocity:Pick<Vec3,'x'|'z'>,heading:number){
 return f(f(velocity.x)*f(Math.sin(heading))+f(f(velocity.z)*f(Math.cos(heading))))<0;
}
