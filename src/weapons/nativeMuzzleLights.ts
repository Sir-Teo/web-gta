import type {Vec3} from '../core/math';
import type {EntityPointLight} from '../world/nativeEntityLights';
import type {NativeAnimLoop} from './weaponData';

const f=Math.fround;
const FRAME=1/30;

/** One game frame of point lights across the host's 60 Hz physics steps.
 * Advance before firing so a round on either substep survives to presentation. */
export class NativeMuzzleLights{
 readonly pointLights:EntityPointLight[]=[];
 private readonly ages:number[]=[];
 private alternate=false;

 advance(dt:number){
  if(!(dt>0))return;
  let live=0;
  for(let i=0;i<this.ages.length;i++){
   const age=this.ages[i]+dt;
   if(age>=FRAME)continue;
   this.ages[live]=age;
   this.pointLights[live++]=this.pointLights[i];
  }
  this.ages.length=this.pointLights.length=live;
 }

 clear(){this.ages.length=this.pointLights.length=0;}

 /** FireInstantHit 6fab18–6facec gates the light, gunshot particles and shell together.
  * Call once per ordinary shot with its primary loop, before hit or pellet processing. */
 instantHit(id:number,muzzle:Vec3,loop?:Pick<NativeAnimLoop,'start'|'end'>):boolean{
  if(!(id>=22&&id<=32||id===34||id===38))return false;
  if(id===30||id===31||id===38){
   // The shared byte at cf84d8 starts at zero and tests its old low bit. Of the
   // shipped AK, M4 and minigun loops only the minigun scores below 50.
   const short=loop?Math.trunc(f(f(f(loop.end)-f(loop.start))*900))<=49:id===38;
   if(short){
    this.alternate=!this.alternate;
    if(this.alternate)return false;
   }
  }
  this.round(muzzle);
  return true;
 }

 /** FireInstantHitFromCar2 and FireOneInstantHitRound, 700780 and 7013b0. */
 round(muzzle:Vec3){this.add(muzzle,.25,f(.22));}

 /** DoPlaneGunFireFX 6e8528, one separate light per barrel. */
 aircraft(muzzle:Vec3){this.add(muzzle,.5,f(.4));}

 private add({x,y,z}:Vec3,red:number,green:number){
  this.pointLights.push({position:[x,-z,y],radius:3,color:[red,green,0],castExtraShadows:false});
  this.ages.push(0);
 }
}
