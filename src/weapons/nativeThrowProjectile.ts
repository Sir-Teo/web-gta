/* Android CTaskSimpleThrowProjectile::StartAnim (0x6181dc–314).
 * The grenade association table at 0x8552c8 maps E4 to windup, E5 to
 * WEAPON_throwu and E6 to WEAPON_throw. The player's hold counter is
 * capped at 533 ms, divided by 20, then scaled by 0.0375 for launch. */
export const THROW_BUTTON_CAP_MS=533,THROW_COUNTER_DIVISOR=20,THROW_FORCE_PER_COUNTER=0.0375,THROW_CLOSE_RANGE=10;
export const THROW_START_BLEND=16,THROW_BLEND=1000;
export const THROW_START_CLIP='weapon_start_throw',THROW_CLIP='weapon_throw',THROW_UP_CLIP='weapon_throwu';
// The last keyframes in grenade.ifp, used only while a clip is loading.
export const THROW_SECONDS={[THROW_START_CLIP]:12/60,[THROW_CLIP]:52/60,[THROW_UP_CLIP]:40/60};
/** Android CWeapon::Fire (0x6f9f6c–6fa03c) uses the 3D distance from
 * the ped's origin. An absent point takes the non-player default. */
export function npcThrowForce(distanceSq?:number){
 const f=Math.fround;
 if(distanceSq===undefined)return f(.3);
 const pastTen=f(f(Math.sqrt(distanceSq))-10);
 return Math.min(1,Math.max(f(.2),f(pastTen*f(.1))));
}
export type ThrowClip=typeof THROW_CLIP|typeof THROW_UP_CLIP;
/** m_fAttackButtonCounter at the fire frame: held milliseconds capped at 533, over 20. */
export function throwButtonCounter(heldMs:number){return Math.min(Math.max(0,heldMs),THROW_BUTTON_CAP_MS)/THROW_COUNTER_DIVISOR;}
export interface ThrowChoice {
 /** Distance to m_TargetEntity, undefined without one. */
 targetEntityDistance?:number;
 /** Distance to m_TargetPos, undefined when the point is zero. */
 targetPointDistance?:number;
 buttonReleased:boolean;
 satchel:boolean;
}
/** StartAnim after WEAPON_start_throw: which throw clip plays. */
export function throwClip(c:ThrowChoice):ThrowClip{
 // Either distant target forces the overarm throw before the release
 // and satchel checks. PlayerOnFoot supplies no entity or target point.
 if((c.targetEntityDistance??0)>THROW_CLOSE_RANGE||(c.targetPointDistance??0)>THROW_CLOSE_RANGE)return THROW_CLIP;
 return c.buttonReleased||c.satchel?THROW_UP_CLIP:THROW_CLIP;
}
/** The clip time the projectile leaves at: anim loop 2 for WEAPON_throw, anim loop for WEAPON_throwu. */
export function throwFireTime(clip:ThrowClip,loops:{loop:{fire:number};loop2:{fire:number}}){return clip===THROW_CLIP?loops.loop2.fire:loops.loop.fire;}
/** ProcessPed's frame test: the fire time was crossed by this step. */
export function throwFiresNow(fireTime:number,current:number,step:number){
 // The ARM64 subtraction at 0x618028 rounds to float. At 60 Hz a
 // double subtraction can miss frame 8 even after reaching it exactly.
 const f=Math.fround;
 return f(fireTime)<f(current)&&f(f(current)-f(step))<=f(fireTime);
}
