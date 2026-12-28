/* CExplosion::AddExplosion and CWorld::TriggerExplosionSectorList, pinned gta-reversed
 * 0076f9017b4aeef7433957ac2bd8b6988e9df166 (Explosion.cpp, World.cpp). An explosion
 * applies its damage and push once, immediately or after its delay, to every vehicle, ped and object
 * whose position lies inside its radius. There is no line-of-sight test. The field the
 * source calls m_fVisibleDistance is the blast force. Native units: mass, units per
 * 1/50 s frame, Z up. */

import {nativeDistanceSquared} from '../core/nativeDistance';
import type {EntityPointLight} from '../world/nativeEntityLights';

type V3={x:number;y:number;z:number};
const dot=(a:V3,b:V3)=>a.x*b.x+a.y*b.y+a.z*b.z;

/** eExplosionType. */
export const EXPLOSION={grenade:0,molotov:1,rocket:2,weakRocket:3,car:4,quickCar:5,boat:6,aircraft:7,mine:8,object:9,tankFire:10,small:11,rcVehicle:12} as const;
export interface ExplosionParams {
 /** Blast radius at creation. */
 radius:number;
 /** m_fVisibleDistance: the push strength; zero means no damage or push at all. */
 force:number;
 /** m_fDamagePercentage, applied to vehicle damage only. */
 damagePercentage:number;
 /** Milliseconds the explosion stays active after its particle delay. */
 durationMs:number;
 /** Radius growth per frame while active. */
 propagation:number;
}
/** AddExplosion's per-type setup. */
export function explosionParams(type:number):ExplosionParams{
 const p=(radius:number,force:number,durationMs:number,propagation=0,damagePercentage=1):ExplosionParams=>({radius,force,damagePercentage,durationMs,propagation});
 switch(type){
  case EXPLOSION.grenade:return p(9,300,750,.5);
  case EXPLOSION.molotov:return p(6,0,3000);
  case EXPLOSION.rocket:return p(10,300,750,.5);
  case EXPLOSION.weakRocket:return p(10,200,750,.5,.2);
  case EXPLOSION.car:case EXPLOSION.quickCar:return p(9,300,4250,.5);
  case EXPLOSION.boat:case EXPLOSION.aircraft:return p(25,600,3000);
  case EXPLOSION.mine:case EXPLOSION.object:case EXPLOSION.tankFire:return p(10,150,750,.5);
  case EXPLOSION.small:case EXPLOSION.rcVehicle:return p(3,90,750,.5);
  default:return p(1,0,0);
 }
}

/** eExplosionType's EXPLOSION_UNDEFINED, which TestForExplosionInArea takes for any type. */
export const EXPLOSION_UNDEFINED=-1;
/** Android CExplosion::Update (0x6f6af8–b6c and 0x6f6be8–d04). Both point
 * sources stay at the original blast, even for a moving wreck. */
function explosionPointLight(type:number,at:V3):EntityPointLight|undefined{
 if(type<0||type>9)return;
 const bit=1<<type;
 if(bit&0x38d)return {position:[at.x,at.y,at.z],radius:20,color:[1,1,.5]};
 if(bit&0x70)return {position:[at.x,at.y,at.z],radius:15,color:[1,Math.fround(.7),.5]};
}
type ExplosionSlot={type:number;position:V3;expireMs:number;delayUntil?:number;onTrigger?:()=>void;update?:(dt:number)=>void;light?:EntityPointLight};
// CTimer's integer milliseconds, allowing for accumulated fractional physics steps.
const gameMs=(now:number)=>Math.floor(now+1e-6);
/** CExplosion::aExplosions: sixteen slots. AddExplosion takes the first inactive one (GetFree) and makes nothing when
 * all are active; a slot stays active until its expiry time (lifetime plus the type's own time) is reached in
 * CExplosion::Update. Positions are native. */
export class NativeExplosionSlots {
 static readonly SIZE=16;
 private readonly active:ExplosionSlot[]=[];
 readonly pointLights:EntityPointLight[]=[];
 // Expiry can release a gameplay slot between game frames. Carry just its
 // final flash forward without running another effect or occupying a slot.
 private readonly finalLights:{position:V3;light:EntityPointLight}[]=[];
 clear(){this.active.length=0;this.finalLights.length=0;this.pointLights.length=0;}
 /** RemoveAllExplosionsInArea measures a strict 3D sphere around the original explosion. */
 removeInArea(center:V3,radius:number){
  const r=Math.fround(radius),limit=Math.fround(r*r);
  for(const slots of [this.active,this.finalLights]){
   for(let i=slots.length-1;i>=0;i--)if(nativeDistanceSquared(slots[i].position,center)<limit)slots.splice(i,1);
  }
 }
 /** CExplosion::Update (Android 0x6f6a74–d0, 0x6f6d0c–e14) sweeps a Molotov
  * once per game frame, then tests its deadline. Other effects keep their own cadence. */
 update(nowMs:number,dt:number,gameFrameDue=true,frame=0){
  this.expire(nowMs,false);
  if(gameFrameDue){
   this.pointLights.length=0;
   if(frame&1)for(let i=this.finalLights.length-1;i>=0;i--)this.pointLights.push(this.finalLights[i].light);
   this.finalLights.length=0;
  }
  // A secondary explosion added by a callback starts updating next tick.
  for(let i=0,end=this.active.length;i<end&&i<this.active.length;i++){
   const slot=this.active[i];
   if(slot.delayUntil!==undefined){
    // Android 0x6f6a7c–d0 clears the deadline before TriggerExplosion.
    // No light or propagation on the frame that delivers the delayed blast.
    if(gameFrameDue&&gameMs(nowMs)>slot.delayUntil){
     slot.delayUntil=undefined;
     const trigger=slot.onTrigger;slot.onTrigger=undefined;
     trigger?.();
    }
    continue;
   }
   if(gameFrameDue&&(frame&1)&&slot.light)this.pointLights.push(slot.light);
   if(slot.type!==EXPLOSION.molotov){slot.update?.(dt);continue;}
   if(!gameFrameDue)continue;
   slot.update?.(dt);
   if(Math.fround(gameMs(nowMs))>=slot.expireMs&&this.active[i]===slot){
    this.active.splice(i--,1);end--;
   }
  }
 }
 get count(){return this.active.length;}
 /** Before a sweep, keep its slot reserved even if the deadline has passed. */
 expire(nowMs:number,includePending=true){
  const now=Math.fround(gameMs(nowMs));
  for(let i=this.active.length-1;i>=0;i--){
   const slot=this.active[i],molotov=slot.type===EXPLOSION.molotov;
   if(!includePending&&(molotov&&slot.update||slot.onTrigger))continue;
   if(now>=slot.expireMs){
    if(!includePending&&slot.light&&slot.delayUntil===undefined&&this.finalLights.length<NativeExplosionSlots.SIZE)
     this.finalLights.push({position:slot.position,light:slot.light});
    this.active.splice(i,1);
   }
  }
 }
 hasCapacity(nowMs:number){
  this.expire(nowMs,false);
  return this.active.length<NativeExplosionSlots.SIZE;
 }
 /** AddExplosion's slot: false when none is free, and the explosion is not made. */
 add(type:number,position:V3,nowMs:number,lifetimeMs=0,update?:(dt:number)=>void,onTrigger?:()=>void){
  if(!this.hasCapacity(nowMs))return false;
  const start=gameMs(nowMs)+lifetimeMs;
  const deadline=start+explosionParams(type).durationMs;
  this.active.push({type,position:{...position},expireMs:Math.fround(deadline),delayUntil:lifetimeMs>0?start:undefined,onTrigger:lifetimeMs>0?onTrigger:undefined,update,light:explosionPointLight(type,position)});
  return true;
 }
 /** TestForExplosionInArea: an active explosion of the type (or of any, for EXPLOSION_UNDEFINED) at a point within the
  * box, faces included. */
 inArea(type:number,min:{x:number;y:number;z:number},max:{x:number;y:number;z:number}){
  return this.active.some(e=>(type===EXPLOSION_UNDEFINED||e.type===type)&&e.position.x>=min.x&&e.position.x<=max.x
   &&e.position.y>=min.y&&e.position.y<=max.y&&e.position.z>=min.z&&e.position.z<=max.z);
 }
}

/** min(1, 2 (radius - distance) / radius): full strength inside half the radius. Zero outside. */
export function explosionFalloff(radius:number,distance:number){return distance>=radius?0:Math.min(1,2*(radius-distance)/radius);}
/** Direction from the blast to the entity, never pointing down. */
export function explosionDirection(point:V3,entity:V3):V3{
 const d={x:entity.x-point.x,y:entity.y-point.y,z:entity.z-point.z},l=Math.max(.01,Math.hypot(d.x,d.y,d.z));
 return {x:d.x/l,y:d.y/l,z:Math.max(0,d.z/l)};
}

/** The ped branch: ApplyMoveForce and CPedDamageResponseCalculator's damage (250 x falloff). */
export function explosionOnPed(o:{falloff:number;force:number;direction:V3;mass?:number;moveSpeed:V3;standing:boolean;timeStepMs?:number}){
 const mass=o.mass??70;
 let factor=Math.min(mass/1400*o.falloff*o.force,mass/4);
 const along=dot(o.moveSpeed,o.direction)*mass;
 if(along>2*factor)factor=Math.max(0,factor-along);
 const impulse={x:o.direction.x*factor,y:o.direction.y*factor,z:o.direction.z*factor};
 // A standing ped is lifted off its feet; an airborne one gets a frame of anti-gravity.
 impulse.z+=o.standing?4:(o.timeStepMs??20)*mass/125;
 return {impulse,damage:250*o.falloff};
}

/** CObject::Explode 0x53c3b4–408. Native axes in metres per second.
 * Each lateral component uses the low byte of a separate random draw. */
export function objectExplosionKick(random=Math.random){
 const side=()=>(Math.floor(random()*256)-128)*.01;
 return {x:side(),y:side(),z:25};
}

/** The object branch for an unfrozen object: ApplyMoveForce, ApplyTurnForce about half its
 * bounding radius above its centre of mass, and ObjectDamage(300 x falloff). */
export function explosionOnObject(o:{falloff:number;force:number;direction:V3;mass:number;turnMass:number;moveSpeed:V3;boundRadius:number;disableCollisionForce?:boolean}){
 let move:V3|undefined,turn:{impulse:V3;arm:V3}|undefined;
 if(!o.disableCollisionForce){
  const dir={...o.direction};if(dir.z<.1)dir.z=.2;
  let factor=o.mass/1400*o.falloff*o.force;
  const along=dot(o.moveSpeed,dir)*o.mass;
  if(along>4*factor)factor=Math.max(0,factor-along);
  move={x:dir.x*factor,y:dir.y*factor,z:dir.z*factor};
  const share=Math.min(1,o.turnMass/o.mass);
  turn={impulse:{x:move.x*share,y:move.y*share,z:move.z*share},arm:{x:0,y:0,z:o.boundRadius/2}};
 }
 return {move,turn,damage:300*o.falloff};
}

/** A static object inside the blast: TriggerExplosionSectorList unfreezes it when the force
 * exceeds its uproot limit. Android 0x4cc164–190 still calls ObjectDamage(300 × falloff) if left static. */
export function explosionUnfreezes(force:number,uprootLimit:number){return force>uprootLimit;}

/** The vehicle branch: InflictDamage(1100 x falloff x damage percentage), and ApplyTurnForce
 * along the blast normal at the nearest point of the vehicle's bounding box. The exploding
 * vehicle itself takes a fifth of the push. Vehicles get no move force here. `local` is the
 * blast position in the vehicle's frame; axes turn local vectors into world ones. */
export function explosionOnVehicle(o:{falloff:number;force:number;damagePercentage:number;radius:number;mass:number;local:V3;boundsMin:V3;boundsMax:V3;isVictim:boolean;
 toWorld:(v:V3)=>V3;speedAt:(worldOffset:V3)=>V3}){
 const damage=1100*o.falloff*o.damagePercentage;
 const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
 const closest={x:clamp(o.local.x,o.boundsMin.x,o.boundsMax.x),y:clamp(o.local.y,o.boundsMin.y,o.boundsMax.y),z:clamp(o.local.z,o.boundsMin.z,o.boundsMax.z)};
 const out={x:closest.x-o.local.x,y:closest.y-o.local.y,z:closest.z-o.local.z},len=Math.hypot(out.x,out.y,out.z);
 // Blast centre inside the box: push out from the box centre.
 const centre={x:(o.boundsMin.x+o.boundsMax.x)/2,y:(o.boundsMin.y+o.boundsMax.y)/2,z:(o.boundsMin.z+o.boundsMax.z)/2};
 const n=len>1e-4?{x:out.x/len,y:out.y/len,z:out.z/len}:(()=>{const c={x:centre.x-o.local.x,y:centre.y-o.local.y,z:centre.z-o.local.z},l=Math.hypot(c.x,c.y,c.z)||1;return {x:c.x/l,y:c.y/l,z:c.z/l};})();
 const normal=o.toWorld(n);
 if(normal.z>=0){if(normal.z<.2&&normal.z>0)normal.z+=.2;}else normal.z=-.2;
 const point=o.toWorld(closest);
 const reach=Math.hypot(closest.x-o.local.x,closest.y-o.local.y,closest.z-o.local.z);
 let forceFactor=Math.min(1,(o.radius-reach)/o.radius*2);
 if(o.isVictim)forceFactor*=.2;
 forceFactor*=Math.min(1,o.mass/3000)*o.force;
 const closing=dot(o.speedAt(point),normal);
 if(closing>forceFactor*3)forceFactor=Math.max(0,forceFactor-closing);
 return {damage,turnForce:{x:normal.x*forceFactor,y:normal.y*forceFactor,z:normal.z*forceFactor},point};
}
