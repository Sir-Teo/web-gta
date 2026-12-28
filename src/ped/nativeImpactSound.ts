import type {Vec3} from '../core/math';

const f=Math.fround;
const PED_MASS=70, PED_ELASTICITY=f(.05); // CPed constructor, Android 0x586ef4–0x586fa8

// Renderer m/s to GTA units per step. ARM accumulates native Y, X, Z.
function normalSpeed(v:Vec3,n:Vec3){
 return f(f(v.y/50)*f(n.y)+f(f(v.x/50)*f(n.x)+f(f(v.z/50)*f(n.z))));
}

/** ApplyCollisionAlt, 0x4a7b18–48. Use incoming velocity, before sliding,
 * and a unit normal pointing out of the obstruction towards the player. */
export function fixedPedImpact(velocity:Vec3,normal:Vec3){
 const speed=normalSpeed(velocity,normal);
 return speed<0?f(-speed*PED_MASS):0;
}

interface MovingProp {
 mass:number;
 turnMass:number;
 elasticity:number;
 pointVelocity:Vec3; // Includes rotation at the contact, m/s
 offset:Vec3; // World contact minus world centre of mass, metres
 hinge?:boolean; // bDisableMoveForce
 hitWall?:boolean; // Player's bHasHitWall suppresses restitution
}

/** ApplyCollision for a ped against a moving or just uprooted object
 * (0x4a61e8, 0x4a6650, 0x4a6984–6a18, 0x4a6fb0–707c). Returns the
 * player's damage intensity, not the impulse used to move the object. */
export function dynamicPedImpact(velocity:Vec3,normal:Vec3,prop:MovingProp){
 const player=normalSpeed(velocity,normal),object=normalSpeed(prop.pointVelocity,normal);
 if(player>=object)return 0;
 const r=prop.offset,n=normal;
 const x=f(r.y*n.z-r.z*n.y),y=f(r.z*n.x-r.x*n.z),z=f(r.x*n.y-r.y*n.x);
 const armSquared=f(y*y+f(x*x+f(z*z)));
 // A hinged object has no translational term and no tenfold mass factor.
 const inverse=prop.hinge?f(armSquared/prop.turnMass):
  f(f(1/f(10*prop.mass))+f(armSquared/f(10*prop.turnMass)));
 const mass=f(1/inverse);
 const common=inverse===0?object:f(f(PED_MASS*player+f(mass*object))/f(PED_MASS+mass));
 if(!(player<common))return 0;
 const elasticity=prop.hitWall?0:f(PED_ELASTICITY+f(prop.elasticity))*.5;
 const after=f(common-f(player-common)*elasticity);
 return f(PED_MASS*f(after-player));
}

export type ImpactKind='building'|'object'|'hinge'|'other';
type AngularSpeed=number|(()=>number);

/** CPhysical::SetDamagedPieceRecord keeps only the strongest contact
 * (0x4a1040–84). ProcessFirst scans it before clearing the record on the
 * following logic frame. Eligibility is checked after selection. */
export class MaskedImpactSounds {
 private intensity=0;
 private kind:ImpactKind='other';
 private angularSpeedY:AngularSpeed=0;
 private lastImpact=0;
 private lastHinge=0;

 offer(impulse:number,kind:ImpactKind,angularSpeedY:AngularSpeed=0){
  const intensity=f(impulse);
  if(!(intensity>this.intensity))return;
  this.intensity=intensity;
  this.kind=kind;
  this.angularSpeedY=angularSpeedY;
 }

 clear(){
  this.intensity=0;
  this.kind='other';
  this.angularSpeedY=0;
 }

 reset(){
  this.clear();
  this.lastImpact=this.lastHinge=0;
 }

 /** CCollisionEventScanner 0x5b0430–5b0518. Both unsigned timers start at
  * zero. A moving hinge bypasses the ordinary intensity thresholds. */
 consume(nowMs:number,masked:boolean):0|30|40{
  const {intensity,kind,angularSpeedY}=this;
  this.clear();
  if(!masked||kind==='other')return 0;
  const now=nowMs>>>0;
  if(kind==='hinge'){
   const speed=typeof angularSpeedY==='function'?angularSpeedY():angularSpeedY;
   if(!(Math.abs(f(speed/50))>f(.04))||now<=((this.lastHinge+2000)>>>0))return 0;
   this.lastHinge=now;
   return 40;
  }
  if(intensity<=1||now<=((this.lastImpact+1000)>>>0))return 0;
  this.lastImpact=now;
  return intensity>3?40:30;
 }
}
