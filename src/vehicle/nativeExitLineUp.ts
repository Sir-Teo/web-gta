import {Quaternion,Vector3} from 'three';

type Point={x:number;y:number;z:number};
type Rotation=Point&{w:number};

/** CTaskUtilityLineUpPedWithCar (Android 0x64ef7c, 0x64f04c).
 * A negative blend time holds the door height until that fraction of the
 * clip. A positive time finishes the descent at that fraction instead. */
export function exitHeightWeight(progress:number,critical:number){
 const t=Math.min(1,Math.max(0,progress));
 if(critical>0)return t<critical?1-t/critical:0;
 const start=-critical;
 if(t<start)return 1;
 return start>=1?0:1-(t-start)/(1-start);
}

/** The native seat offset follows the whole animation. Only the vertical
 * interpolation uses the critical time. Convert a vertical adjustment
 * back into native model coordinates so the visual and physics anchors
 * agree on slopes. The ped rotates from car orientation to upright yaw. */
export function lineUpExit(local:Point,rotation:Rotation,heading:number,progress:number,
 critical:number,doorOriginY:number,standingOriginY:number,turn=progress){
 const inverse=new Quaternion(rotation.x,rotation.y,rotation.z,rotation.w).invert();
 const delta=(standingOriginY-doorOriginY)*(1-exitHeightWeight(progress,critical));
 const shift=new Vector3(0,delta,0).applyQuaternion(inverse);
 const upright=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),heading+Math.PI);
 const localRotation=new Quaternion().slerp(inverse.multiply(upright),turn);
 return {local:{x:local.x+shift.x,y:local.y-shift.z,z:local.z+shift.y},localRotation};
}

/** 0x64ef3c, 0x64f788, 0x648dbc. Standard car victims start on
 * the seat matrix. At 1.7 s the utility keeps the last world pose. */
export const DRAG_HOLD_SECONDS=1.7;
export function dragLineUpFraction(seconds:number,duration:number){
 const t=Math.min(1,Math.min(seconds,DRAG_HOLD_SECONDS)/Math.max(duration,.001));
 return Math.fround(t)<=Math.fround(.2)?0:t;
}

/** 0x64927c–350. The root's horizontal translation is in the ped's
 * frame. GETUP has an initial XY of (0,0) in the supplied ped.ifp. */
export function draggedFoot(origin:Point,heading:number,end:Point){
 const c=Math.cos(heading+Math.PI),s=Math.sin(heading+Math.PI);
 return {x:origin.x+c*end.x-s*end.y,y:origin.y,z:origin.z-s*end.x-c*end.y};
}

/** 0x64f328–390. Avoid snapping a victim down a level when one
 * side of the car hangs over the edge of a raised road. */
export function dragStandingHeight(sample:Point,origin:Point,right:Point,heightAboveRoad:number,standingY:number){
 const lateral=(sample.x-origin.x)*right.x+(sample.y-origin.y)*right.y+(sample.z-origin.z)*right.z;
 return standingY<origin.y-heightAboveRoad+lateral*right.y+.5?sample.y:standingY;
}

/** Mode 2 at 0x64f394–400 tests the next native vertical speed
 * directly. The utility only writes a new height on contact. */
export function settleDragHeight(y:number,ground:number,speed:number,seconds:number){
 const next=speed-.008*seconds*50;
 return y+next<ground?{y:ground,speed:0}:{y,speed:next};
}
