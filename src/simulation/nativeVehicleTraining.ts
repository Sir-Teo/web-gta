const f=Math.fround;
type Velocity=readonly [number,number,number];

/** Convert world metres per second to native vehicle axes per 50 Hz step. */
export function trainingVelocity(v:{x:number;y:number;z:number}):[number,number,number]{
 return [f(v.x/50),f(-v.z/50),f(v.y/50)];
}

/** Android CPlayerInfo 0x4ae82c and the four CStats training routines square
 * Y first, then accumulate X and Z with a single rounding per FMADD. */
export function nativeSpeedSquared(velocity:Velocity){
 const x=f(velocity[0]),y=f(velocity[1]),z=f(velocity[2]);
 return f(z*z+f(x*x+f(y*y)));
}

interface FlyingTrainingInput {
 velocity:Velocity;
 grounded:boolean;
 /** Z component of the aircraft's up vector. Negative while inverted. */
 upZ:number;
 skill:number;
}

/** CStats::UpdateStatsWhenFlying (Android 0x4bf59c). CPlayerInfo dispatches
 * moving planes and helicopters. The partial timer survives landing and exit. */
export class NativeFlyingTraining{
 counter=0;
 constructor(private readonly values:readonly number[]){}
 step(timeStep:number,input:FlyingTrainingInput,showUpdates=true){
  const value=(i:number)=>f(this.values[i]??0);
  let skill=input.skill|0;
  // The award is tested before checking wheel contact. The crossing frame
  // only advances the counter, the next moving frame delivers the award.
  if(f(this.counter)>f(value(38)*1000)){
   this.counter=0;
   const gain=value(5);
   if(gain>0)skill=Math.min(1000,f((skill+Math.min(32767,Math.trunc(gain)))|0))|0;
   return {skill,messages:showUpdates&&gain>1&&skill<1000?[{increase:true,stat:223,value:gain,max:1000}]:[]};
  }
  if(!input.grounded){
   const speed=f(Math.sqrt(nativeSpeedSquared(input.velocity)));
   const rate=speed>f(1.3)||f(input.upZ)<0?1.5:speed>.5?.5:0;
   const ms=Math.trunc(f(f(f(timeStep)/50)*1000));
   if(rate)this.counter=Math.trunc(f(f(this.counter)+f(ms)*rate))>>>0;
  }
  return {skill,messages:[]};
 }
}
