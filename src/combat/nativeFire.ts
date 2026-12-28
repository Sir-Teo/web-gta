import type {EntityPointLight,LightPool} from '../world/nativeEntityLights';
import {fireGlow,firePointLight} from './nativeFireGlow';
import {nativeDistanceSquared,nativeDistanceSquared2D} from '../core/nativeDistance';
import {fireGenerations,MAX_FIRE_GENERATIONS,inFireArea,inFireRange,type ScriptFireRecord} from './fireQueries';
/* CFire and CFireManager, pinned gta-reversed 0076f9017b4aeef7433957ac2bd8b6988e9df166
 * (Fire.cpp, FireManager.cpp). A pool of 60 fires, each either at a world position or
 * attached to a ped, the player, a vehicle or an object. Fires set the player alight
 * within the square root of 1.2 units, set vehicles within 2 units alight one frame in
 * 32, merge with weak neighbours, and die down one strength step at a time once their
 * burn time runs out. Native units, Z up; `timeStep` is 1 per 1/50 s. */

type V3={x:number;y:number;z:number};
export const MAX_NUM_FIRES=60;
export {MAX_FIRE_GENERATIONS};

export type FireTarget={kind:'ped'|'vehicle'|'object';key:unknown}|{kind:'player';key:unknown};
export class NativeFire {
 active=false;script=false;firstGeneration=true;beingExtinguished=false;
 position:V3={x:0,y:0,z:0};timeToBurn=0;target?:FireTarget;creator?:unknown;strength=1;generations=100;removalDistance=60;
 /** Bumped whenever CreateFxSysForStrength would recreate the effect. */
 fxSerial=0;
 /** Where the effect sits: the fire's position led by 2 × timeStep × the burning entity's move speed (SetOffsetPos). */
 fxPosition?:V3;
 /** SetConstTime runs on the live FX system. Growth alone never replaces it. */
 fxTime?:number;
 fxName:'fire'|'fire_med'|'fire_large'='fire';
 restartFx(){
  this.fxName=this.strength>2?'fire_large':this.strength>1?'fire_med':'fire';
  // The new system starts at the current fire position. SetOffsetPos runs on the next update (493e74, 494230).
  this.fxPosition=undefined;this.fxTime=undefined;this.fxSerial++;
 }
 extinguish(){if(!this.active)return;this.timeToBurn=0;this.active=false;this.beingExtinguished=false;this.firstGeneration=true;this.target=undefined;this.fxPosition=undefined;this.fxTime=undefined;}
}

/** What CFire::ProcessFire reads from and does to the world. */
interface FireSurface {
 nowMs:number;random:()=>number;
 groundBelow?:(point:V3,depth:number)=>number|undefined;
 waterLevel?:(x:number,y:number,z:number)=>number|undefined;
}
export interface FireWorld extends FireSurface {
 timeStep:number;
 /** A burning target's position, or undefined once it no longer exists. */
 targetPosition:(target:FireTarget)=>V3|undefined;
 /** Peds: dead or dying (the fire sits a unit lower). */
 targetDead?:(target:FireTarget)=>boolean;
 /** InflictDamage(WEAPON_FLAMETHROWER, 1.2 x timeStep) on a burning vehicle. */
 damageVehicle?:(target:FireTarget,amount:number,creator?:unknown)=>void;
 /** CFireManager::StartFire's refusals for a car: bFireProof, and an engine already burning (status 225 or more). */
 vehicleFireOptions?:(target:FireTarget)=>{modelId?:number;fireproof?:boolean;engineDamaged?:boolean};
 /** A vehicle fire's position: the main front light dummy, 0.15 up. */
 vehicleFirePosition?:(target:FireTarget)=>V3|undefined;
 /** A burning entity's move speed (units a frame): the effect is set 2 × timeStep of it ahead of the fire. */
 targetMoveSpeed?:(target:FireTarget)=>V3|undefined;
 /** The player when it can catch fire: on foot, not burning, not fireproof. */
 ignitablePlayer?:()=>{key:unknown;position:V3}|undefined;
 /** CVehicle::IsSubBMX: the one-in-32 spread sets the player alight instead of the bike. */
 bmx?:(target:FireTarget)=>boolean;
 /** The player when CFireManager::StartFire would take him wherever he is: in control (alive, not in the air),
  * not burning, not fireproof; at his position, in a vehicle or not. */
 playerInControl?:()=>{key:unknown;position:V3}|undefined;
 /** Vehicles whose position is within `radius`, for the one-in-32 spread. */
 vehiclesNear?:(position:V3,radius:number)=>FireTarget[];
 /** iOS CFire::ProcessFire sends ObjectFireDamage within three units on one in four updates. */
 damageObjects?:(position:V3,radius:number,amount:number)=>void;
 cameraPosition:V3;
}

export class NativeFireManager {
 maxGenerations=MAX_FIRE_GENERATIONS;
 /** One set of light requests per game frame, held between physics and display updates. */
 readonly pointLights:EntityPointLight[]=[];
 lightPools:LightPool[]=[];
 readonly fires=Array.from({length:MAX_NUM_FIRES},()=>new NativeFire());
 /** CFire::ExtinguishWithWater's two prt_smokeII_3_expand puffs (native position and upward speed). */
 onSteam?:(position:V3,rise:number)=>void;
 random:()=>number=Math.random;
 get active(){return this.fires.filter(f=>f.active);}
 fireOn(key:unknown){return this.fires.find(f=>f.active&&f.target?.key===key);}
 /** GetNextFreeFire(false). */
 private free(){return this.fires.find(f=>!f.active&&!f.script);}
 /** CFireManager::StartFire at a position (0x539F00). */
 startFire(position:V3,timeToBurnMs:number,generations:number,world:FireSurface & {underwater?:boolean},creator?:unknown){
  // StartFire checks every candidate independently, including scatter on the far side of a shoreline.
  if(world.underwater)return undefined;
  const water=world.waterLevel?.(position.x,position.y,position.z);
  if(water!==undefined&&position.z<water)return undefined;
  const fire=this.free();if(!fire)return undefined;
  Object.assign(fire,{active:true,script:false,beingExtinguished:false,firstGeneration:true,target:undefined,creator,generations:fireGenerations(generations,this.maxGenerations),strength:1,removalDistance:60,position:{...position}});
  // The position overload uses a full random fraction and two float32 multiply-adds (494388–3b4).
  const scale=Math.fround(1+Math.fround(world.random())*(Math.fround(1.3)-1));
  fire.timeToBurn=Math.trunc(Math.fround(Math.trunc(timeToBurnMs)*scale+Math.fround(Math.trunc(world.nowMs))));
  fire.restartFx();
  return fire;
 }
 /* CFireManager::StartScriptFire (0x53A300) as the mirror of a script's own table: the browser keeps one fire
  * for each of the script's, at the place its record says, and lets it go when that record does. A script's
  * fire takes a slot the streamer will not reclaim, which is what the script flag is for. Script fires share the one
  * pool: water or an extinguisher puts them out like any other (CFire::ExtinguishWithWater), and the keys of those that
  * went out are returned so the script's own record goes out too (IS_SCRIPT_FIRE_EXTINGUISHED). */
 syncScriptFires(records:readonly ScriptFireRecord[]){
  const wanted=new Map(records.map(record=>[record.key,record])),out:number[]=[];
  // Drain old mappings before allocating; otherwise a new record can revive an extinguished slot.
  for(const [key,fire] of this.scripted){
   if(wanted.has(key)){if(fire.script&&fire.active)continue;out.push(key);wanted.delete(key);}
   // ExtinguishPoint can already have released this slot to an ordinary fire.
   if(fire.script){fire.script=false;fire.extinguish();}
   this.scripted.delete(key);this.scriptState.delete(key);
  }
  for(const record of records){
   if(!wanted.has(record.key))continue;
   let fire=this.scripted.get(record.key);
   const target:FireTarget|undefined=record.player?{kind:'player',key:'player'}:record.target;
   const placed=fire?.target?.key;
   if(!fire){
    if(target)this.fireOn(target.key)?.extinguish();
    // The script table has already resolved conflicts between script handles.
    const free=this.free()??this.fires.find(f=>!f.script&&f.firstGeneration);
    if(!free){out.push(record.key);continue;}
    free.extinguish();
    Object.assign(free,{active:true,script:true,beingExtinguished:false,firstGeneration:true,target,
     creator:undefined,removalDistance:60,timeToBurn:0,strength:record.strength,generations:record.generations,position:{...record.position}});
    free.restartFx();this.scripted.set(record.key,free);fire=free;
   }
   // An entity may finish streaming after the first sync.
   if(target?.key!==fire.target?.key||target?.kind!==fire.target?.kind){
    if(target)this.fireOn(target.key)?.extinguish();
    fire.target=target;
   }
   // Only replay changes from the script. Merges move the survivor and lower its generation
   // count, attached fires follow their targets and water weakens the live flame.
   const previous=this.scriptState.get(record.key);
   if(target?placed!==target.key:!previous||dist2(previous.position,record.position)!==0)fire.position={...record.position};
   if(previous?.generations!==record.generations)fire.generations=record.generations;
   if(previous?.strength!==record.strength){
    const changed=Math.trunc(fire.strength)!==Math.trunc(record.strength);
    fire.strength=record.strength;
    if(changed)fire.restartFx();
   }
   this.scriptState.set(record.key,record);
  }
  return out;
 }
 /** ClearAllScriptFireFlags keeps the live flame and its remaining strength.
  * Script ignition starts with a zero burn timer. ProcessFire now owns decay. */
 releaseScriptFires(records:readonly ScriptFireRecord[]){
  this.syncScriptFires(records);
  for(const fire of this.fires)fire.script=false;
  this.scripted.clear();this.scriptState.clear();
 }
 removeAllScriptFires(){
  // Descendants inherit script ownership but have no SCM handle of their own.
  for(const fire of this.fires)if(fire.script){fire.script=false;fire.extinguish();}
  this.scripted.clear();this.scriptState.clear();
 }
 private readonly scripted=new Map<number,NativeFire>();
 private readonly scriptState=new Map<number,ScriptFireRecord>();
 /** CFireManager::StartFire on an entity (0x53A050). */
 startFireOn(target:FireTarget,position:V3,lifetimeMs:number,generations:number,world:{nowMs:number;random:()=>number},creator?:unknown,options:{fireproof?:boolean;inControl?:boolean;engineDamaged?:boolean}={}){
  if(this.fireOn(target.key)||options.fireproof)return undefined;
  if((target.kind==='ped'||target.kind==='player')&&options.inControl===false)return undefined;
  if(target.kind==='vehicle'&&options.engineDamaged)return undefined;
  const fire=this.free();if(!fire)return undefined;
  Object.assign(fire,{active:true,script:false,beingExtinguished:false,firstGeneration:true,target,creator,generations:fireGenerations(generations,this.maxGenerations),strength:1,removalDistance:60,position:{...position}});
  // 494868–8a0 uses the low 16 bits of rand() as a fraction in [0,1).
  const extra=target.kind==='player'?0:Math.trunc(Math.floor(world.random()*65536)*1000/65536);
  fire.timeToBurn=Math.trunc(world.nowMs)+(target.kind==='player'?2333:target.kind==='vehicle'?extra+3000:extra+Math.trunc(lifetimeMs));
  fire.restartFx();
  return fire;
 }
 /** CFireManager::GetNumFiresInRange: non-script fires within `radius` in 2D. */
 numFiresInRange(point:Pick<V3,'x'|'y'>&{z?:number},radius:number){
  let count=0;
  for(const f of this.fires)if(f.active&&!f.script&&inFireRange(f.position,point,radius))count++;
  return count;
 }
 numFiresInArea(min:V3,max:V3){
  let count=0;
  for(const f of this.fires)if(f.active&&!f.script&&inFireArea(f.position,min,max))count++;
  return count;
 }
 /** CFireManager::ExtinguishPoint. */
 extinguishPoint(point:V3,radius:number){for(const f of this.fires)if(f.active&&dist2(f.position,point)<=radius*radius){f.script=false;f.extinguish();}}
 /** iOS ExtinguishPointWithWater's script check (iosWaterExtinguishMultiplier); the host sets it. */
 waterMultiplier=():number=>1;
 /** CTimer::m_FrameCounter, the host's 30 fps game frames. */
 frameCounter=():number=>0;
 /** CFireManager::ExtinguishPointWithWater and CFire::ExtinguishWithWater. */
 extinguishPointWithWater(point:V3,radius:number,waterStrength:number,dtSeconds:number){
  // iOS (0x10023d984): the two steam puffs, and the being-extinguished flag, only on every fourth game frame.
  let any=false;const multiplier=this.waterMultiplier(),steamFrame=(this.frameCounter()&3)===0;
  for(const f of this.fires){
   // Android arm64 0x494cec–f0 skips the exact boundary too.
   if(!f.active||dist2(f.position,point)>=radius*radius)continue;
   any=true;const before=f.strength;f.strength-=waterStrength*dtSeconds*multiplier;
   if(steamFrame){
    if(this.onSteam){const r=this.random,at={x:f.position.x+(r()*2-1)*1.28,y:f.position.y+(r()*2-1)*1.28,z:f.position.z+(r()*2-1)*.64};this.onSteam(at,.8);this.onSteam(at,1.4);}
    f.beingExtinguished=true;
   }
   if(f.strength<0)f.extinguish();else if(Math.trunc(before)!==Math.trunc(f.strength))f.restartFx();
  }
  return any;
 }
 // CCreepingFire uses a wrapped 32 x 32 grid. Zero is ready to burn.
 private readonly burnt=new Uint8Array(32*32);
 tryCreepingFire(point:V3,depth:number,generations:number,script:boolean,world:FireSurface){
  const index=(point.x&31)*32+(point.y&31);
  if(this.burnt[index]||!world.groundBelow)return;
  let free=0;
  for(const fire of this.fires)if(!fire.active&&++free===6)break;
  if(free<6)return;
  const z=world.groundBelow(point,depth);
  if(z===undefined)return;
  // The cell is marked on contact, even if StartFire then rejects a submerged spot.
  this.burnt[index]=6;
  const fire=this.startFire({...point,z},20000,generations,world);
  if(fire){fire.firstGeneration=false;fire.script=script;}
  return fire;
 }
 /** CFireManager::Update: CFire::ProcessFire for every active fire. Returns the targets newly set alight. */
 update(world:FireWorld){
  const frame=this.frameCounter(),index=(frame&31)*32+((frame>>5)&31);
  const status=this.burnt[index];
  if(status)this.burnt[index]=status===4?0:status-1;
  const ignited:{target:FireTarget;creator?:unknown}[]=[];
  this.pointLights.length=0;
  let processed=false;
  for(const fire of this.fires)if(fire.active){
   processed=true;
   this.process(fire,world,ignited);
  }
  if(processed)this.lightPools=fireGlow(this.fires,world.cameraPosition,this.random);
  else this.lightPools.length=0;
  return ignited;
 }
 /** CFire::ProcessFire (Android arm64 0x493794). */
 private process(fire:NativeFire,world:FireWorld,ignited:{target:FireTarget;creator?:unknown}[]){
  // FCSEL EQ at 493808 accepts fractional growth only within the current whole level.
  const now=Math.trunc(world.nowMs);
  const grown=Math.min(3,Math.fround(Math.fround(fire.strength)+Math.fround(world.timeStep)*Math.fround(.002)));
  if(Math.trunc(fire.strength)===Math.trunc(grown))fire.strength=grown;
  const target=fire.target;
  if(target){
   const at=world.targetPosition(target);
   if(!at){fire.extinguish();return;}
   fire.position={...at};
   if((target.kind==='ped')&&world.targetDead?.(target))fire.position.z-=1;
   if(target.kind==='vehicle'){
    if(!fire.script)world.damageVehicle?.(target,world.timeStep*1.2,fire.creator);
    const light=world.vehicleFirePosition?.(target);if(light)fire.position={...light};
   }
   const move=world.targetMoveSpeed?.(target),lead=world.timeStep*2;
   fire.fxPosition=move?{x:fire.position.x+move.x*lead,y:fire.position.y+move.y*lead,z:fire.position.z+move.z*lead}:undefined;
  }
  if(!target||target.kind!=='vehicle'){
   const player=world.ignitablePlayer?.();
   if(player&&nativeDistanceSquared(player.position,fire.position)<Math.fround(1.2)){
    const lit=this.startFireOn({kind:'player',key:player.key},player.position,7000,100,world,fire.creator);
    if(lit)ignited.push({target:{kind:'player',key:player.key},creator:fire.creator});
   }
  }
  if(Math.trunc(world.random()*32)===0){
   for(const vehicle of world.vehiclesNear?.(fire.position,2)??[]){
    // 49406c–128 excludes an existing fire and FIRETRUK before the BMX diversion.
    // CBmx::BurstTyre itself returns false (6c062c).
    if(this.fireOn(vehicle.key))continue;
    const options=world.vehicleFireOptions?.(vehicle);
    if(options?.modelId===407)continue;
    if(world.bmx?.(vehicle)){
     const player=world.playerInControl?.();
     if(player&&this.startFireOn({kind:'player',key:player.key},player.position,7000,100,world,fire.creator))ignited.push({target:{kind:'player',key:player.key},creator:fire.creator});
     continue;
    }
    const at=world.targetPosition(vehicle);if(!at)continue;
    if(this.startFireOn(vehicle,at,7000,0,world,fire.creator,options))ignited.push({target:vehicle,creator:fire.creator});
   }
  }
  if(world.damageObjects&&Math.trunc(world.random()*32768)%4===0)world.damageObjects(fire.position,3,world.timeStep*24);
  if(world.groundBelow&&fire.generations>0&&Math.trunc(world.random()*128)===0&&this.active.length<25){
   const x=world.random()*2-1,y=world.random()*2-1,length=Math.hypot(x,y),distance=2+world.random();
   const p=fire.position;
   this.tryCreepingFire({x:p.x+distance*(length?x/length:1),y:p.y+distance*(length?y/length:0),z:p.z+2},
    10,fire.generations-1,fire.script,world);
  }
  if(fire.strength<=2&&fire.generations&&Math.trunc(world.random()*16)===0){
   const nearby=this.fires[Math.trunc(world.random()*MAX_NUM_FIRES)];
   if(nearby!==fire&&nearby.active&&!nearby.script&&nearby.strength<=1&&Math.sqrt(dist2(nearby.position,fire.position))<3.5){
    fire.position={x:nearby.position.x*.3+fire.position.x*.7,y:nearby.position.y*.3+fire.position.y*.7,z:nearby.position.z*.3+fire.position.z*.7};
    fire.strength=Math.fround(fire.strength+1);fire.timeToBurn=Math.max(fire.timeToBurn,now+7000);fire.restartFx();
    fire.generations=Math.min(fire.generations,nearby.generations);nearby.extinguish();
   }
  }
  // 493d70–db4 converts the remaining milliseconds as unsigned, including a script's zero deadline.
  const remaining=(fire.timeToBurn-now)>>>0;
  fire.fxTime=Math.min(fire.strength-Math.trunc(fire.strength),Math.fround(Math.fround(remaining)/3500));
  const burning=now<fire.timeToBurn&&Math.fround(Math.sqrt(nativeDistanceSquared2D(world.cameraPosition,fire.position)))<fire.removalDistance;
  if(fire.script||burning){
   // 493e10–ef4. A strength step or retirement skips the point light for this frame.
   this.pointLights.push(firePointLight(fire.position,Math.trunc(this.random()*16)));
   return;
  }
  if(fire.strength<=1)fire.extinguish();
  else{fire.strength=Math.fround(fire.strength-1);fire.timeToBurn=now+7000;fire.restartFx();}
 }
 clear(){this.pointLights.length=0;this.lightPools.length=0;this.burnt.fill(0);this.scripted.clear();this.scriptState.clear();for(const f of this.fires){f.extinguish();f.script=false;}}
}
const dist2=(a:V3,b:V3)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;

/** AddExplosion (Android 6f6604–6624) toggles bit 1 for a Molotov. */
export function explosionFireCount(type:'molotov'|'other',randomInt:number){
 return type==='molotov'?(randomInt&3)^2:(randomInt+1)&3;
}
