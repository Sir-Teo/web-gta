import type {Vec3} from '../core/math';
import {nativeAtanOfXY} from '../core/nativeAtan';

const f=Math.fround, PI=f(Math.PI), TWO_PI=f(2*Math.PI), ANGLE_WEIGHT=f(Math.PI/4);

export interface NativeTargetTraits {
  objectBody?:number;
  objectType?:number;
  vehicleBody?:number;
  seated?:boolean;
  attached?:boolean;
  inTrain?:boolean;
  mission?:boolean;
  pedType?:number;
  crew?:boolean;
  /** Active KillPedOnFoot or ArrestPed task, regardless of its target. */
  attacking?:boolean;
  targetPriority?:boolean;
}

/** Android CPlayerPed::FindTargetPriority (0x5ba43c). The initial pool scan
 * excludes group members before calling this helper. */
export function nativeTargetPriority(c:NativeTargetTraits):number {
  if(c.objectBody!==undefined)return f(c.objectType===2||c.objectType===6 ? .1 : .03);
  if(c.vehicleBody!==undefined&&!c.seated&&!c.attached)return f(.03);
  if(c.targetPriority)return 1;
  if(c.attacking)return f(.8);
  if(c.crew)return 0;
  if(c.seated)return f(c.inTrain ? .01 : .03);
  if(c.pedType===8)return f(.06);
  return f(c.mission ? .25 : .1);
}

// LimitRadianAngle maps +π to -π. Its input here is already in [0, 2π].
function heading(x:number,y:number) {
  const a=nativeAtanOfXY(x,y);
  return a>=PI?f(a-TWO_PI):a;
}

/** Camera or player forward in renderer axes, converted to a native XY bearing. */
export function nativeTargetHeading(forward:Pick<Vec3,'x'|'z'>):number {
  return heading(forward.x,-forward.z);
}

/** One Android EvaluateTarget pass (0x5b9a7c). Both passes measure from the
 * player's origin to the entity origin. The caller supplies the reference
 * bearing and effective range, and accepts only a strict improvement over 0. */
export function nativeTargetScore(origin:Vec3,position:Vec3,bearing:number,priority:number,reach:number):number {
  const x=f(f(position.x)-f(origin.x)), y=f(f(origin.z)-f(position.z)), z=f(f(position.y)-f(origin.y));
  // Native Y product, then fused X and Z. s8 holds the 3D distance.
  const distance=f(Math.sqrt(f(z*z+f(x*x+f(y*y)))));
  if(!(distance<=f(reach)))return 0;
  // FABD uses the separately normalized headings, with no wrap of their difference.
  const delta=Math.abs(f(heading(x,y)-f(bearing)));
  const angle=Math.max(0,f(1-ANGLE_WEIGHT*delta));
  const scale=distance>1?f(1/f(Math.sqrt(f(Math.sqrt(distance))))):1;
  return f(f(angle*scale)*f(priority));
}
