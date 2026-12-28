import {nativeAtanOfXY,nativeRadianDelta} from '../core/nativeAtan';
import {nativeTargetHeading,nativeTargetPriority,nativeTargetScore,type NativeTargetTraits} from './nativeTargetPriority';

type Point={x:number;y:number;z:number};
/** Where the third-person aimed crosshair sits on the screen in normalised device coordinates (53% across, 40% down:
 * the .weapon-crosshair placement); the gun's ray goes through it. */
export const AIM_CROSSHAIR_NDC={x:.06,y:.2};
export interface AimCandidate extends NativeTargetTraits {
 handle:number;
 /** Shared CPed pool index, independent of script and physics handles. */
 pedSlot?:number;
 /** Camera tracks the animated bone or object centre. Android scores the entity origin. */
 position:Point;
 origin?:Point;
 neck?:Point;
 down?:boolean;
 rangeMultiplier?:number;
}
interface AimView {
 origin:Point;
 direction:Point;
 near?:number;
 far?:number;
 playerForward?:Pick<Point,'x'|'z'>;
 swiping?:boolean;
}
/** EvaluateTarget's heading weight reaches zero near 4/π radians. */
export const AIM_ASSIST_TAKE=4/Math.PI,AIM_ASSIST_KEEP=AIM_ASSIST_TAKE;
/** How long after a finger last turned the camera the assist waits before turning it again, in seconds. */
export const AIM_ASSIST_SETTLE=.3;

/** DoesTargetHaveToBeBroken (0x5bb994). Test the skill-specific targeting range even
 * when a free shot could travel much farther. Without arm aiming, a drop of exactly
 * the horizontal distance is still allowed. */
export function inAimRange(player:Point,c:AimCandidate,range:number,armAim:boolean){
 const p=c.origin??c.position,f=Math.fround;
 const dx=f(f(p.x)-f(player.x)),dz=f(f(p.z)-f(player.z)),drop=f(f(player.y)-f(p.y));
 const horizontal=f(dx*dx+f(dz*dz));
 return (armAim||drop<=f(Math.sqrt(horizontal)))&&
  f(Math.sqrt(f(drop*drop+horizontal)))<=f(range*(c.rangeMultiplier??1));
}

/** FindNextWeaponLockOnTarget and EvaluateNeighbouringTarget (0x5ba62c,
 * 0x5bac30–0x5bad04) use bearings from the camera, wrap across ±π and
 * rank neighbours strictly inside 50 degrees by angular gap alone. The web
 * control requests the switch when the dragged sight crosses the midpoint. */
function swipeTarget(candidates:readonly AimCandidate[],held:AimCandidate,view:AimView,player:Point,reach:number,visible:(c:AimCandidate)=>boolean){
 const bearing=(c:AimCandidate)=>{
  const p=c.origin??c.position;
  return nativeAtanOfXY(p.x-view.origin.x,view.origin.z-p.z);
 };
 const start=bearing(held);
 const drag=nativeRadianDelta(nativeAtanOfXY(view.direction.x,-view.direction.z),start);
 let next=held,gap=Math.fround(50*Math.PI/180);
 for(const c of candidates){
  if(c.handle===held.handle||c.crew)continue;
  const delta=nativeRadianDelta(bearing(c),start),angle=Math.abs(delta);
  if(delta*drag<=0||angle>=gap||angle>2*Math.abs(drag))continue;
  if(!inAimRange(player,c,reach,true)||!visible(c))continue;
  next=c;gap=angle;
 }
 return next;
}

/** FindWeaponLockOnTarget runs EvaluateTarget once along the camera and once along
 * CJ's facing direction. Only the camera pass checks depth. A swipe keeps the lock until
 * the thumb crosses to a visible neighbour in the requested direction. */
export function pickAimTarget(candidates:readonly AimCandidate[],view:AimView,player:Point,reach:number,current?:number,visible:(c:AimCandidate)=>boolean=()=>true){
 if(view.swiping&&current!==undefined){
  const held=candidates.find(c=>c.handle===current&&!c.crew);
  if(held&&inAimRange(player,held,reach,true)&&visible(held))return swipeTarget(candidates,held,view,player,reach,visible);
 }
 const d=view.direction,from=view.origin,camera=nativeTargetHeading(d);
 const facing=view.playerForward&&nativeTargetHeading(view.playerForward);
 let best:AimCandidate|undefined,bestScore=0;
 for(const c of candidates){
  // The pool excludes dying and dead peds. Living Fall and GetUp tasks can still be targeted.
  if(c.crew)continue;
  const p=c.origin??c.position,range=reach*(c.rangeMultiplier??1),priority=nativeTargetPriority(c);
  const depth=(p.x-from.x)*d.x+(p.y-from.y)*d.y+(p.z-from.z)*d.z;
  let score=depth>(view.near??0)+1&&depth<(view.far??Infinity)?nativeTargetScore(player,p,camera,priority,range):0;
  if(facing!==undefined)score=Math.max(score,nativeTargetScore(player,p,facing,priority,range));
  if(score<=0||c.handle!==current&&score<=bestScore||!visible(c))continue;
  if(c.handle===current)return c;
  best=c;bestScore=score;
 }
 return best;
}
/** The turn that moves a point seen at `ndc` toward the crosshair: yaw and pitch deltas in the follow camera's own
 * convention (yaw falls to turn right, pitch falls to look up), a `share` of the whole way, for a camera with a
 * vertical field of view `fovY` (radians) and an aspect ratio `aspect`. */
export function aimAssistTurn(ndc:{x:number;y:number},fovY:number,aspect:number,share:number){
 const tanX=Math.tan(fovY/2)*aspect,tanY=Math.tan(fovY/2);
 return {yaw:-(Math.atan(ndc.x*tanX)-Math.atan(AIM_CROSSHAIR_NDC.x*tanX))*share,pitch:-(Math.atan(ndc.y*tanY)-Math.atan(AIM_CROSSHAIR_NDC.y*tanY))*share};
}
