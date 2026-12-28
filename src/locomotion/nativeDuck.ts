/** A crouched ped's move clip: GUNCROUCHFWD/BWD, CROUCH_ROLL_L/R, or none. */
export type DuckMoveClip='fwd'|'bwd'|'rollL'|'rollR'|'stop';

/** CTaskSimpleDuck's move command, m_MoveCmd: `y` below 0 crouch-walks forward and above 0 back, `x` of ±1 rolls. */
export class NativeDuckMove {
 x=0;y=0;
 /** CTaskSimpleDuck::ControlDuckMove (Android 0x697740): a roll ignores the pad.
  * Both stick thresholds are strict float32 comparisons. timeStep is in 1/50 s frames. */
 control(moveX:number,moveY:number,timeStep:number){
  if(Math.abs(this.x)===1)return;
  const f=Math.fround,max=f(f(timeStep)*f(.07)),delta=f(f(moveY)-this.y);
  this.y=f(delta>max?this.y+max:delta<-max?this.y-max:moveY);
  if(Math.abs(f(moveY))<f(.1)&&Math.abs(f(moveX))>f(.9)){this.y=0;this.x=moveX<=0?-1:1;}
 }
 /** CTaskSimpleDuck::SetMoveAnim (0x6939F0): the clip, played at max(0.6, |y|) for the crouch walks. */
 get clip():DuckMoveClip{return this.x!==0?this.x>0?'rollR':'rollL':this.y>0?'bwd':this.y<0?'fwd':'stop';}
 get speed(){return Math.max(.6,Math.abs(this.y));}
 /** A roll cannot be aborted (MakeAbortable), and CTaskSimpleDuck::StopFireGun holds the gun meanwhile. */
 get rolling(){return this.x!==0;}
 /** DeleteDuckAnimCB when a roll clip ends. */
 rollFinished(){this.x=0;}
 /** CTaskSimpleDuck::ForceStopMove (0x6924B0): CTaskSimpleUseGun::SetMoveAnim stops the crouch walk while it fires or
  * reloads. */
 forceStopMove(){this.y=0;}
 reset(){this.x=0;this.y=0;}
}

/** CTaskSimplePlayerOnFoot::PlayerControlDucked (reversed): the pad's walk axes (−1..1, up negative) become the duck's
 * move. Aiming a gun passes them straight on; otherwise the ped turns to the stick and only walks forward at its
 * blend ratio. */
export function playerDuckMove(padX:number,padY:number,aimingGun:boolean){
 if(aimingGun)return {x:padX,y:padY};
 return {x:0,y:-Math.min(1,Math.hypot(padX,padY))};
}
