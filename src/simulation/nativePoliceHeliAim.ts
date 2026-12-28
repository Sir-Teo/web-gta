import type {Vec3} from '../core/math';

/** CHeli::ProcessControl, Android 2.11.311. Native XYZ coordinates, Z up.
 * Target and velocity describe FindPlayerEntity, in metres and metres per second. */
export interface PoliceHeliAimInput {
 nowMs:number;previousMs:number;
 position:Vec3;forward:Vec3;up:Vec3;
 target:Vec3;velocity:Vec3;
 wanted:number;inVehicle:boolean;
 news?:boolean;playerAircraft?:boolean;playerNoRain?:boolean;
 /** The airframe is destroyed or submerged. */
 disabled?:boolean;
 noPolice?:boolean;backOff?:boolean;
 /** The initial firing check includes buildings alone. The round has its own collision test. */
 blocked:(from:Vec3,to:Vec3)=>boolean;
}
export interface PoliceHeliAim {
 target:Vec3;intensity:number;
 shot?:{from:Vec3;to:Vec3;intensity:20};
}

const f=Math.fround;
const vector=(v:Vec3)=>({x:f(v.x),y:f(v.y),z:f(v.z)});
const horizontalSquared=(a:Vec3,b:Vec3)=>{
 const dx=f(a.x-b.x),dy=f(a.y-b.y);
 return f(dx*dx+f(dy*dy));
};
const rand=(random:()=>number)=>Math.floor(random()*0x80000000);
// 0x6c800c–8030 and the four words at 0x25d7b0.
const delays=[10000,5000,3500,2000];

function shotFrom(muzzle:Vec3,target:Vec3,random:()=>number):NonNullable<PoliceHeliAim['shot']>{
 // 0x6c816c–825c. Offset both ends three metres toward the unperturbed
 // target. Only the far end gets horizontal spread.
 const z=f(target.z-muzzle.z),squared=f(z*z+horizontalSquared(target,muzzle));
 const inv=squared>0?f(1/f(Math.sqrt(squared))):0;
 const dx=squared>0?f(3*f(f(target.x-muzzle.x)*inv)):3;
 const dy=f(3*f(f(target.y-muzzle.y)*inv)),dz=f(3*f(z*inv));
 const scatter=(v:number)=>f(v+((rand(random)&255)-128)*f(.02));
 return {
  from:{x:f(muzzle.x+dx),y:f(muzzle.y+dy),z:f(muzzle.z+dz)},
  to:{x:f(scatter(target.x)+dx),y:f(scatter(target.y)+dy),z:f(target.z+dz)},
  intensity:20
 };
}

/** One history and set of shot timers per response helicopter. CHeli's
 * constructor clears the six samples per axis (0x6c7890–78c4). */
export class NativePoliceHeliAim {
 private readonly x=new Float32Array(6);
 private readonly y=new Float32Array(6);
 private sampleMs:number;
 private nextCheckMs:number;
 private resetMs=0;
 private nextShotMs=0;
 constructor(spawnMs:number){this.sampleMs=this.nextCheckMs=spawnMs>>>0;}

 private aim(now:number,target:Vec3,velocity:Vec3){
  // 0x6c7d54, 0x6c7e10–7f0c. Record a two-second prediction once per
  // second. The light interpolates the older samples and uses live height.
  const elapsed=(now-this.sampleMs)|0;
  if(elapsed>1000){
   const count=Math.floor((elapsed-1)/1000);
   this.sampleMs=(this.sampleMs+count*1000)>>>0;
   const shift=(history:Float32Array,v:number,speed:number)=>{
    history.copyWithin(count,0);
    history.fill(f(v+2*f(speed)),0,count);
   };
   shift(this.x,target.x,velocity.x);shift(this.y,target.y,velocity.y);
  }
  const t=f(((now-this.sampleMs)|0)/1000);
  const at=(history:Float32Array)=>f(history[1]*t+f(history[2]*f(1-t)));
  return {x:at(this.x),y:at(this.y),z:target.z};
 }

 update(o:PoliceHeliAimInput,random=Math.random):PoliceHeliAim|undefined{
  // 0x6c7a90–7a9c, 0x6c7c58–7d38. Mission 40 tracks ground targets.
  // GenerateHeli gives the news helicopter mission 41.
  if(o.news||o.playerAircraft||o.playerNoRain||o.disabled)return;
  const now=o.nowMs>>>0,target=vector(o.target),position=vector(o.position);
  const aim=this.aim(now,target,o.velocity);
  const distance=f(Math.sqrt(horizontalSquared(aim,position)));
  const intensity=distance<40?1:distance>60?0:f(1+f(f(distance-40)/-20));
  const result:PoliceHeliAim={target:aim,intensity};
  // 0x6c7f10–7ff4. Losing intensity or missing by over seven metres
  // restarts both clocks. The separate 4.5–8.595s timer consumes a draw.
  if(intensity<f(.9)||horizontalSquared(aim,target)>49)this.resetMs=this.nextShotMs=now;
  else if(now>this.nextCheckMs)this.nextCheckMs=(now+4500+(rand(random)&4095))>>>0;
  if(o.backOff){this.resetMs=this.nextShotMs=now;return result;}
  const delay=o.inVehicle?5000:((delays[o.wanted-3]??999999)>>(o.noPolice?1:0));
  const ready=(this.resetMs+delay)>>>0;
  if(now<=ready)return result;
  // 0x6c80c0–8168. Transform (0,3.5,-1) from the helicopter matrix.
  // Recheck cover only on the step that crosses the firing deadline.
  const axis=(k:keyof Vec3)=>f(position[k]+f(f(f(o.forward[k])*3.5)-f(o.up[k])));
  const muzzle={x:axis('x'),y:axis('y'),z:axis('z')};
  if((o.previousMs>>>0)<=ready&&o.blocked(muzzle,target)){
   this.resetMs=this.nextShotMs=now;
   return result;
  }
  if(now>this.nextShotMs){
   result.shot=shotFrom(muzzle,target,random);
   // 0x6c8278–82a4. Most rounds have a 150ms gap, 15% have a 400ms gap.
   this.nextShotMs=(now+(f(random())<f(.15)?400:150))>>>0;
  }
  return result;
 }
}
