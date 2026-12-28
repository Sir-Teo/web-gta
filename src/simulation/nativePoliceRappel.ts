import type {Vec3} from '../core/math';
import {MISSION_HELI_CRASH_AND_BURN,MISSION_HELI_POLICE_BEHAVIOUR} from './nativeHeliAI';
import {ropePoint,ROPE_FREED_TOP_GRAVITY,ROPE_REMOVE_BELOW_Z,type Rope} from './nativeRope';
import type {RopeRef,ScmRopes} from './ScmRopes';
import type {SwatRopeLine} from './nativeScriptedPedTasks';

/** The pursuit helicopter in browser space. worldPoint takes native right, forward and up. */
interface RappelHeli {
 disposed:boolean;occupied:boolean;health:number;inWater:boolean;
 heliPilot?:{mission:number};
 body:{translation():Vec3;linvel():Vec3;isValid():boolean};
 worldPoint(local:Vec3):Vec3;
 waterLevel?(x:number,y:number,z:number):number|undefined;
}
export interface PoliceRappelDrop {heli:RappelHeli;slot:number;top:Vec3;ground:number;cancelled?:()=>boolean}

// CHeli::FindSwatPositionRelativeToHeli, Android 0x6c8678. Slots are consumed from 3 down to 0.
function seat(slot:number):Vec3{return {x:slot&1?1.2:-1.2,y:slot&2?1:-1,z:-.5};}
function intact(h:RappelHeli){return !h.disposed&&h.health>0&&h.body.isValid()&&h.heliPilot?.mission!==MISSION_HELI_CRASH_AND_BURN;}
export function canRappel(h:RappelHeli){return intact(h)&&!h.inWater&&!h.occupied&&h.heliPilot?.mission===MISSION_HELI_POLICE_BEHAVIOUR;}

/** CHeli::SendDownSwat (0x6c82b0). The caller checks the pursuit mission and model residency.
 * A pending character load reserves the next seat until the officer exists. */
export class PoliceRappel {
 private readonly counts=new WeakMap<RappelHeli,number>();
 private readonly pending=new WeakSet<RappelHeli>();
 remaining(h:RappelHeli){return this.counts.get(h)??4;}
 /** CHeli::TestSniperCollision empties the downed helicopter (0x6ca8dc, 0x6ca9d0). */
 empty(h:RappelHeli){this.counts.set(h,0);}
 tryDeploy(h:RappelHeli,target:Vec3,groundBelow:(top:Vec3)=>number|undefined,
  deploy:(drop:PoliceRappelDrop)=>boolean|Promise<boolean>,random:()=>number=Math.random):boolean|Promise<boolean>{
  const slot=this.remaining(h)-1;
  if(slot<0||this.pending.has(h)||!canRappel(h)||Math.floor(random()*128)!==0)return false;
  const p=h.body.translation(),v=h.body.linvel();
  if(Math.hypot(p.x-target.x,p.y-target.y,p.z-target.z)>50||Math.hypot(v.x,v.y,v.z)>5)return false;
  const top=h.worldPoint(seat(slot)),ground=groundBelow(top);
  if(ground===undefined||!(Math.abs(ground-target.y)<2.5))return false;
  const water=h.waterLevel?.(top.x,-top.z,top.y);
  if(water!==undefined&&water>=ground)return false;
  const complete=(ok:boolean)=>{
   if(!ok||!this.remaining(h))return false;
   this.counts.set(h,slot);return true;
  };
  const result=deploy({heli:h,slot,top,ground,cancelled:()=>this.remaining(h)===0});
  if(typeof result==='boolean')return complete(result);
  this.pending.add(h);
  return result.then(complete).finally(()=>this.pending.delete(h));
 }
}

const native=(p:Vec3):Vec3=>({x:p.x,y:-p.z,z:p.y});
function riderPoint(rope:Rope<RopeRef>,share:number):Vec3{
 const p=ropePoint(rope,share);
 return {x:p.x,y:p.z,z:-p.y};
}

/** Capture the registered rope while the mission ped is streaming. A missed
 * registration still creates the ped. A later occupant of the same slot or
 * serial cannot take over an existing rider. */
export function scriptSwatLine(pool:ScmRopes,top:Vec3,nowMs:number):SwatRopeLine|undefined{
 const id=pool.createRopeForSwatPed(top,nowMs),rope=pool.findSwatRope(id);
 if(!rope)return;
 return {
  get active(){return pool.findSwatRope(id)===rope;},
  point(share:number){return riderPoint(rope,share);},
 };
}

/** Type 8 uses the shared CRopes pool, including its node physics and rendering. Unlike a scripted
 * SWAT rope, the helicopter passes expires=false, so the 20000 ms argument does not pin the top. */
export class PoliceRappelLine implements SwatRopeLine {
 private frames=170;
 private freeSeconds?:number;
 private constructor(readonly drop:PoliceRappelDrop,public rope:Rope<RopeRef>|undefined,private pool:ScmRopes){}
 static create(ropes:ScmRopes,drop:PoliceRappelDrop){
  const rope=ropes.registerHeliRope(drop.heli,drop.slot,native(drop.top));
  return new PoliceRappelLine(drop,rope,ropes);
 }
 get ground(){return this.drop.ground;}
 get pending(){return !this.rope&&this.frames>0;}
 get ownsRope(){return !!this.rope&&this.pool.findSwatRope(this.rope.id)===this.rope;}
 get active(){return this.ownsRope&&intact(this.drop.heli);}
 /** CHeli::ProcessControl (0x6c7b18–a8) pins the top for 170 game frames, then kicks
  * it away in the aircraft's local axes. The rope keeps falling after the officer lands. */
 update(frameDue:boolean,dt:number){
  const {heli,slot}=this.drop;
  if(!this.pending&&!this.ownsRope)return;
  if(heli.disposed||!heli.body.isValid()){this.remove();return;}
  if(!intact(heli))this.frames=0;
  if(!this.frames){
   if(!this.rope)return;
   // Inside 200 m only the simulated top determines removal. On slow redraws
   // rope physics is capped and can run behind the officer's game clock.
   if(this.pool.inUpdateRange(this.rope)){this.freeSeconds=undefined;return;}
   // Beyond that range physics stops. Bound the orphaned slot's lifetime
   // by the continuous fall from its last simulated position to the cutoff.
   if(this.freeSeconds===undefined){
    const g=-ROPE_FREED_TOP_GRAVITY,v=this.rope.speeds[0].z,d=Math.max(0,this.rope.segments[0].z-ROPE_REMOVE_BELOW_Z);
    this.freeSeconds=(v+Math.sqrt(v*v+2*g*d))/(50*g);
   }
   this.freeSeconds-=dt;
   if(this.freeSeconds<0)this.remove();
   return;
  }
  // SendDownSwat tests the sign bit of RegisterRope's result, so zero
  // still starts the 170-frame counter. ProcessControl keeps registering
  // that seat. A later vacancy can produce a rope after the officer fell.
  if(this.pending&&!frameDue)return;
  const offset=seat(slot);
  this.rope=this.pool.registerHeliRope(heli,slot,native(heli.worldPoint(offset)));
  if(frameDue&&--this.frames===0&&this.rope){
   const at=heli.body.translation(),kick=heli.worldPoint({x:offset.x*.05,y:offset.y*.05,z:offset.z*.05});
   // 0x6c7ba0 clears world Z after the rotation. The local downward
   // component still affects the horizontal speed on a banked aircraft.
   this.rope.speeds[0]={x:kick.x-at.x,y:at.z-kick.z,z:0};
  }
 }
 /** CRopes::FindCoorsAlongRope (0x4ba0e0), converted back to browser axes. */
 point(share:number):Vec3{
  return this.rope?riderPoint(this.rope,share):this.drop.top;
 }
 remove(){this.frames=0;if(this.rope&&this.ownsRope)this.rope.type=0;}
}
