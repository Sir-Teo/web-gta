import type {Vec3} from '../core/math';

const f=Math.fround;
const RAND_SCALE=2**31;

/** FireInstantHit, Android arm64 0x6fa8c8–0x6fa9ec. Input is the unit shot
 * direction after any auto-aim. Only vehicle statuses 0 and 8 are controlled.
 * Each barrel draws independently in native world axes, even on a clear miss. */
export function vehicleGunDirection(direction:Vec3,modelId:number,controlled:boolean,random:()=>number):Vec3{
 const narrow=modelId===447||modelId===469||modelId===564;
 const factor=f(!controlled ? .6 : narrow ? .1 : .3);
 const spread=(halfWidth:number)=>{
  const u=f(Math.floor(random()*RAND_SCALE)/RAND_SCALE);
  return f(f(u*f(2*halfWidth)-f(halfWidth))*factor);
 };
 const x=f(f(direction.x)+spread(.2)),y=f(-f(direction.z)+spread(.2)),z=f(f(direction.y)+spread(.1));
 // CVector::Normalise (0x52faf4) starts with native Y squared, then
 // accumulates X and Z with one rounding per multiply-add.
 const squared=f(z*z+f(x*x+f(y*y)));
 if(!(squared>0))return {x:1,y:0,z:0};
 const inverse=f(1/f(Math.sqrt(squared)));
 return {x:f(x*inverse),y:f(z*inverse),z:-f(y*inverse)};
}
