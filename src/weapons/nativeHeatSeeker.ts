/* The heat-seeking rocket's target, Android 2.11.311.
 * - CWeapon::EvaluateTargetForHeatSeekingMissile (0x702194) rates a vehicle by distance and by how far it lies off the
 *   aim line, and rejects it when the off-line distance times the tolerance reaches its distance.
 * - CWeapon::PickTargetForHeatSeekingMissile (0x700184) takes the lowest rating among living, targetable vehicles,
 *   rated from five units along the aim.
 * - Android CCam::Process_Rocket (0x45a50c–6fc) marks only visible targets and
 *   restarts the lock timer whenever the target changes or is out of sight.
 * - CWeapon::FireProjectile picks again from the ped's position and forward once CWeaponEffects::IsLockedOn (the
 *   crosshair's rotation, set with the red lock), and fires a plain rocket otherwise or when it finds none.
 * Positions and directions use renderer coordinates. Times are milliseconds. */

type V3={x:number;y:number;z:number};
export interface HeatSeekCandidate<K>{key:K;position:V3;health:number;aircraft?:boolean;targetable?:boolean;slot?:number}
const f=Math.fround;
// The 5- and 250-unit offsets each use separate FMUL and FADD instructions.
function along(p:V3,d:V3,n:number):V3{
 return {x:f(f(p.x)+f(f(d.x)*n)),y:f(f(p.y)+f(f(d.y)*n)),z:f(f(p.z)+f(f(d.z)*n))};
}
function delta(a:V3,b:V3):V3{
 return {x:f(f(a.x)-f(b.x)),y:f(f(a.y)-f(b.y)),z:f(f(a.z)-f(b.z))};
}
// 0x3b9b18–20 uses native Y first, then FMADD for X and height.
// Native Y maps to -Z here, so the two signs cancel.
function dot(a:V3,b:V3){return f(a.y*b.y+f(a.x*b.x+f(a.z*b.z)));}
/** CCollision::DistToLine (0x3b9ae8) projects onto the finite segment
 * and subtracts squared lengths. Rounding here can make close ratings tie. */
export function distToLine(a:V3,b:V3,point:V3){
 const ab=delta(b,a),ap=delta(point,a);
 return segmentDistance(ab,dot(ab,ab),b,point,ap,dot(ap,ap));
}
function segmentDistance(ab:V3,len2:number,b:V3,point:V3,ap:V3,fromStart2:number){
 const projection=dot(ab,ap);
 if(projection<=0)return f(Math.sqrt(fromStart2));
 if(projection>=len2){const bp=delta(point,b);return f(Math.sqrt(dot(bp,bp)));}
 const residual=f(fromStart2-f(f(projection*projection)/len2));
 return residual>0?f(Math.sqrt(residual)):0;
}
function aimLine(start:V3,direction:V3){
 const end=along(start,direction,250),ab=delta(end,start);
 return {start,end,ab,len2:dot(ab,ab)};
}
function rate(target:V3,line:ReturnType<typeof aimLine>,tolerance:number,aircraftPriority:boolean,preferred:boolean){
 const ap=delta(target,line.start),distance2=dot(ap,ap),distance=f(Math.sqrt(distance2));
 const offLine=segmentDistance(line.ab,line.len2,line.end,target,ap,distance2);
 if(!(f(offLine*f(tolerance))<distance))return -1;
 let rating=f(f(Math.sqrt(distance))*f(.1)+f(offLine/distance));
 if(aircraftPriority)rating=f(rating*.25);
 if(preferred)rating=f(rating*.25);
 return rating;
}
/** EvaluateTargetForHeatSeekingMissile: lower is better; -1 rejects the target. */
export function evaluateHeatSeekTarget(target:V3,origin:V3,direction:V3,tolerance:number,o:{aircraft?:boolean;planesPriority?:boolean;preferred?:boolean}={}){
 return rate(target,aimLine(origin,direction),tolerance,!!o.planesPriority&&!!o.aircraft,!!o.preferred);
}
/** 0x700210–29c and the inline player rescan at 0x6fc7d8 scan slots
 * from highest to lowest, replacing the winner only for a lower score.
 * Callers without slot information supply candidates in ascending order. */
export function pickHeatSeekTarget<K>(candidates:Iterable<HeatSeekCandidate<K>>,origin:V3,direction:V3,tolerance:number,o:{ignore?:K;planesPriority?:boolean;preferred?:K}={}){
 const line=aimLine(along(origin,direction,5),direction);
 let best:K|undefined,min=f(99999.9),bestSlot=-1;
 for(const c of candidates){
  if(c.key===o.ignore||c.targetable===false||!(f(c.health)>0))continue;
  const rating=rate(c.position,line,tolerance,!!o.planesPriority&&!!c.aircraft,o.preferred!==undefined&&c.key===o.preferred);
  if(!(rating>=0&&rating<=min))continue;
  const slot=c.slot??-1;
  if(rating===min&&(best===undefined||bestSlot>=0&&slot<=bestSlot))continue;
  min=rating;best=c.key;bestSlot=slot;
 }
 return best;
}
/** The player's and the Hydra's heat-seeker locks (CPlayerPedData's m_nFireHSMissilePressedTime, m_LastHSMissileTarget,
 * m_nLastHSMissileLOSTime and m_bLastHSMissileLOS), advanced by CCam::Process_Rocket each frame in the heat-seeker
 * camera. The Hydra stores the same fields on the plane at +c24, +c28 and +c30. */
export class HeatSeekLock<K>{
 pressedTime=0;lastTarget?:K;
 private losTested=false;
 private lastLos=false;
 /** The target CWeaponEffects::MarkTarget marks this frame, if any. */
 marked?:K;
 /** CTaskSimplePlayerOnFoot entering MODE_ROCKETLAUNCHER_HS: the press time starts and the last target clears. */
 enter(now:number){this.pressedTime=now>>>0;this.lastTarget=undefined;this.marked=undefined;}
 /** One camera frame: `pick` is PickTargetForHeatSeekingMissile from the camera, `lineOfSight` the world test. */
 update(now:number,pick:(preferred:K|undefined)=>K|undefined,lineOfSight:(target:K)=>boolean){
  const ms=now>>>0;
  if(!this.pressedTime)this.pressedTime=ms;
  const target=this.scan(ms,pick(this.lastTarget),lineOfSight);
  if(target===undefined||target!==this.lastTarget)this.pressedTime=ms;
  this.marked=target;this.lastTarget=target;
 }
 /** A Hydra firing a rocket repeats the sight test without changing the
  * target or press time saved by GetTarget (0x6e6c84–ac). */
 scan(now:number,candidate:K|undefined,lineOfSight:(target:K)=>boolean){
  const ms=now>>>0;
  // 0x45a56c–5a0 tests the low 31 bits for zero and subtracts that
  // boolean from game time. The write stores (ms > 1) in those bits.
  if(candidate!==undefined&&((ms-Number(!this.losTested))>>>0)>=1001){
   this.losTested=ms>1;
   this.lastLos=lineOfSight(candidate);
  }
  return this.lastLos?candidate:undefined;
 }
 /** The crosshair's red lock: more than 1.5 s since the press time last restarted. */
 locked(now:number){return this.marked!==undefined&&(((now>>>0)-this.pressedTime)>>>0)>=1501;}
 /** Out of the heat-seeker camera nothing is marked. */
 leave(){this.marked=undefined;}
}
