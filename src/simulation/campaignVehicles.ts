import {requireAsset} from '../assets/binary';
import {quaternionFromRows} from '../engine/ScmObjects';
import type {ScmRuntime} from '../engine/ScmRuntime';
import {reorthogonaliseVehicleBasis} from './nativeVehicleQuaternion';
import {PLAYER_VEHICLE_HANDLE,type SavedTrainPlacement,type ScmVehiclePool,type ScriptVehiclePlacement} from './ScmVehiclePool';
import type {PhysicalProofs} from '../combat/nativePhysicalProofs';
import type {NativeCarDamage} from './nativeCarDamage';
import {VEHICLE_SLOT_CAPACITY} from './nativeVehicleSlots';
import type {NativeTrainCarriage} from './nativeTrain';
import {FREEBIE_MODEL,setDriverFreebie,type FreebieVehicle} from '../vehicle/nativeFreebies';
import type {SavedVehicleWater} from './nativeBuoyancy';
import {TRAIN_TRACK_FILES} from './nativeTrainTracks';

interface SavedDamage extends NativeCarDamage {visible:boolean}
interface SavedVehicle {
 handle:number;
 /** 0x5663e4 saves GetVehicleRef. Older browser saves have only the script handle. */
 slot?:number;
 model:number;
 position:{x:number;y:number;z:number};
 heading:number;
 rotation?:{x:number;y:number;z:number;w:number};
 health:number;
 colours:{primary:number;secondary:number;tertiary:number;quaternary:number};
 lock:number;
 dirt:number;
 upgradedStereo?:true;
 freebies?:boolean;
 pendingClub?:true;
 proofs?:PhysicalProofs;
 onlyDamagedByPlayer?:true;
 canBeDamaged?:false;
 takeLessDamage?:true;
 tyresDontBurst?:true;
 heavy?:true;
 water?:SavedVehicleWater;
 damage?:SavedDamage;
 train?:SavedTrainPlacement;
}
export interface CampaignVehicles {next:number;rows:SavedVehicle[];driver?:number;driverWorldOwned?:true}

/** The fleet starts before MAIN can validate the archive. Only use bounded
 * slot hints here. Keep the driver's slot first if the starter needs room. */
export function checkpointVehicleSlots(data?:CampaignVehicles){
 const indices=new Set<number>();
 if(!Array.isArray(data?.rows))return [];
 const add=(slot?:number)=>{if(slot!==undefined&&Number.isInteger(slot)&&slot>=0&&slot<VEHICLE_SLOT_CAPACITY)indices.add(slot);};
 if(data.driver!==undefined)add(data.rows.find(r=>r?.handle===data.driver)?.slot);
 for(const row of data.rows)add(row?.slot);
 return [...indices];
}

// A restored model can still be streaming when a second save is requested.
const loading=new WeakMap<ScmVehiclePool<unknown>,Map<number,SavedVehicle>>();

const trainModels=new Set([449,537,538,569,570,590]);
// CTrainNode distances use unsigned 16-bit thirds of a metre. The fleet
// checks the actual track length and pose once the track file is loaded.
function validTrain(t:SavedTrainPlacement|NativeTrainCarriage|undefined){
 return !!t&&Number.isInteger(t.trackId)&&t.trackId>=0&&t.trackId<TRAIN_TRACK_FILES.length&&
  Number.isFinite(t.railDistance)&&t.railDistance>=0&&t.railDistance<65536/3&&
  typeof t.clockwise==='boolean'&&typeof t.missionTrain==='boolean'&&
  typeof t.stopsAtStations==='boolean'&&typeof t.forceSlowDown==='boolean';
}
function captureTrain(entity:{train?:boolean;occupied?:boolean;carriage?:NativeTrainCarriage},model:number){
 const c=entity.carriage;
 if(!entity.train||!entity.occupied||!c||c.notOnARailRoad||!validTrain(c))return;
 if(c.isFront?model!==537&&model!==538:model!==570)return;
 // Android 0x566440 saves the flags of this carriage. Speed, cruise
 // control, next/prev links and the rest of the consist are not restored.
 const {trackId,railDistance,clockwise,missionTrain,stopsAtStations,forceSlowDown}=c;
 return {trackId,railDistance,clockwise,missionTrain,stopsAtStations,forceSlowDown,
  ...(!c.isFront?{isFront:false as const,isLast:c.isLast}:{})};
}
function eligible(runtime:ScmRuntime,pool:ScmVehiclePool<unknown>,handle:number){
 const w=runtime.world;
 if(!pool.scriptOwned(handle)||w?.vehicleIsDeadForScript?.(handle))return false;
 if(w?.vehicleHasDriver?.(handle)||w?.vehiclePassengerCount?.(handle))return false;
 if(!pool.settledFor(handle)){
  const prior=loading.get(pool)?.get(handle);
  // A pending driver-only engine cannot be re-saved as a parked vehicle.
  return !!prior&&!prior.train;
 }
 const car=pool.entity(handle) as {modelId?:number;ambientRider?:boolean;missionCar?:boolean;playersVehicle?:boolean}|undefined;
 if(!car||car.missionCar===false||car.playersVehicle||car.ambientRider)return false;
 // A train is a linked consist. Recreating just the engine as a road vehicle is invalid.
 const model=car.modelId??pool.modelOf(handle);
 return typeof model==='number'&&!trainModels.has(model);
}
export function hasCheckpointVehicle(runtime:ScmRuntime,pool:ScmVehiclePool<unknown>){
 return pool.handles.some(handle=>eligible(runtime,pool,handle));
}

/** CPools::SaveVehiclePool, Android arm64 0x566358..0x5663e0.
 * At an ordinary on-foot save, only unoccupied mission vehicles qualify.
 * A player driver qualifies independently of ownership and passengers. */
export function captureVehicles(runtime:ScmRuntime,pool:ScmVehiclePool<unknown>,driver?:{entity:unknown;slot?:number}):CampaignVehicles{
 const w=runtime.world,rows:SavedVehicle[]=[];
 const pending=loading.get(pool),liveSlots=new Set<number>();
 // Getting a script handle for a street car would mutate the running campaign.
 // Read an unreferenced car through the player's alias and reserve a handle only in the save.
 const known=driver&&pool.handleOf(driver.entity),extra=driver&&known===undefined;
 const data:CampaignVehicles={next:pool.nextHandle,rows};
 for(const handle of extra?[...pool.handles,pool.nextHandle]:pool.handles){
  const synthetic=handle===pool.nextHandle,driven=synthetic||handle===known;
  const read=synthetic?PLAYER_VEHICLE_HANDLE:handle;
  if(driven?w?.vehicleIsDeadForScript?.(read):!eligible(runtime,pool,handle))continue;
  if(!synthetic&&!pool.settledFor(handle)){
   const prior=pending?.get(handle);
   if(prior)rows.push({...prior});
   continue;
  }
  const entity=(synthetic?driver?.entity:pool.entity(handle)) as {modelId?:number;dirtLevel?:number;proofs?:PhysicalProofs;onlyDamagedByPlayer?:boolean;canBeDamaged?:boolean;
   saveWater?:()=>SavedVehicleWater|undefined;takeLessDamage?:boolean;tyresDontBurst?:boolean;heavy?:boolean;damageState?:NativeCarDamage;visiblyDamaged?:boolean;upgradedStereo?:boolean;
   freebies?:boolean;freebieModelRequested?:boolean;train?:boolean;occupied?:boolean;carriage?:NativeTrainCarriage;colourIndices?:readonly number[]}|undefined;
  if(!entity)continue;
  const model=entity.modelId??(synthetic?undefined:pool.modelOf(handle));
  if(typeof model!=='number')continue;
  const train=driven&&trainModels.has(model)?captureTrain(entity,model):undefined;
  if(trainModels.has(model)&&!train)continue;
  const health=w?.vehicleHealth?.(read);
  if(health===undefined||health<=0||!w?.vehicleColours)continue;
  const matrix=w.vehicleMatrix?.(read),basis=matrix&&reorthogonaliseVehicleBasis(matrix);
  const position=synthetic?matrix?.position??w.vehiclePosition?.(read):pool.positionOf(handle);
  const heading=synthetic?w.vehicleHeading?.(read):pool.headingOf(handle);
  if(!position||heading===undefined)continue;
  // CAutomobile::Save appends its damage manager to the base vehicle. Keep the arrays independent of later repairs.
  const d=entity.damageState;
  const damage=d&&(entity.visiblyDamaged||d.panels.some(Boolean)||d.doors.some(Boolean)||d.wheels.some(Boolean)||d.lights.some(Boolean))
   ?{panels:d.panels.slice(),doors:d.doors.slice(),wheels:d.wheels.slice(),lights:d.lights.slice(),visible:!!entity.visiblyDamaged}:undefined;
  const water=entity.saveWater?.();
  const slot=synthetic?driver?.slot:pool.slotOf(handle);
  if(slot!==undefined)liveSlots.add(slot);
  const paint=train&&entity.colourIndices;
  const colours=paint?{primary:paint[0],secondary:paint[1],tertiary:paint[2],quaternary:paint[3]}:w.vehicleColours(read);
  rows.push({handle,model,...(slot!==undefined?{slot}:{}),...(damage?{damage}:{}),...(train?{train}:{}),position,heading,
   // Android CVehicle::Save 0x565e88 copies physicalFlags into the save at +0x70.
   // Even an all-false SET_CAR_PROOFS must survive a new Rhino's constructor.
   ...(entity.proofs?{proofs:{...entity.proofs}}:{}),
   // Commands 682 and 1013 also set physicalFlags (0x419b90) and
   // vehicleFlags (0x425144) independently of the five proof bits.
   ...(entity.onlyDamagedByPlayer?{onlyDamagedByPlayer:true as const}:{}),
   ...(entity.canBeDamaged===false?{canBeDamaged:false as const}:{}),
   // SET_CAR_STRONG (0x41edd0) and SET_CAN_BURST_CAR_TYRES
   // (0x429190, inverted) use bits 15 and 31 in the same saved vehicleFlags.
   ...(entity.takeLessDamage?{takeLessDamage:true as const}:{}),
   ...(entity.tyresDontBurst?{tyresDontBurst:true as const}:{}),
   // Extract restores the heavy flag and mass pair (0x56458c–0x5645a0).
   ...(entity.heavy?{heavy:true as const}:{}),
   ...(water?{water}:{}),
   // CVehicle::Save (0x565e68) keeps vehicleFlags, including bUpgradedStereo.
   // The fitted parts, remap and nitro in a garage's CStoredCar are separate.
   ...(entity.upgradedStereo?{upgradedStereo:true as const}:{}),
   // SetDriver spends bFreebies on entry. Police cars re-arm it for
   // the shotgun, while a Caddy leaves a separate club request pending.
   ...(entity.freebies!==undefined?{freebies:entity.freebies}:{}),
   ...(model===FREEBIE_MODEL.caddy&&entity.freebieModelRequested?{pendingClub:true as const}:{}),
   rotation:basis&&quaternionFromRows(basis.right,basis.forward,basis.up),
   health,colours,lock:w.vehicleDoorLockStatus?.(read)??1,dirt:entity.dirtLevel??0});
  if(driven){
   data.driver=handle;
   if(synthetic||!pool.scriptOwned(handle))data.driverWorldOwned=true;
   if(synthetic)data.next++;
  }
 }
 // A live car's fallback allocation can take another car's requested slot
 // during streaming. Save both, but only the current owner keeps that slot.
 if(pending?.size)for(const row of rows){
  if(row.slot!==undefined&&pending.has(row.handle)&&liveSlots.has(row.slot))delete row.slot;
 }
 return data;
}

const finite=(n:number)=>Number.isFinite(n)&&Number.isFinite(Math.fround(n));
const states=(a:number[],length:number,max:number)=>Array.isArray(a)&&a.length===length&&Array.from(a).every(n=>Number.isInteger(n)&&n>=0&&n<=max);
const byte=(n:number)=>Number.isInteger(n)&&n>=0&&n<=255;
function check(ok:unknown):asserts ok{requireAsset(ok,'Invalid campaign vehicle table.');}

/** Validate everything before replacing MAIN. A stale handle can be in a local,
 * a global, an array or a radar trace, so keep the original numbers and gaps. */
export function prepareVehicles(runtime:ScmRuntime,pool:ScmVehiclePool<unknown>,data:CampaignVehicles,restoring:boolean){
 check(data&&Array.isArray(data.rows)&&Number.isInteger(data.next)&&data.next>=pool.nextHandle&&data.next<=0x7fffffff);
 let first=restoring?pool.nextHandle:pool.firstHandle;
 const slots=new Set<number>();
 for(const row of data.rows){
  check(row&&Number.isInteger(row.handle)&&row.handle>=first&&row.handle<data.next);
  if(row.slot!==undefined){
   check(Number.isInteger(row.slot)&&row.slot>=0&&row.slot<VEHICLE_SLOT_CAPACITY&&!slots.has(row.slot));
   slots.add(row.slot);
  }
  first=row.handle+1;
  const {model,position:p,rotation:q,colours:c}=row;
  check(Number.isInteger(model)&&model>=400&&model<=611);
  if(trainModels.has(model)){
   check(row.handle===data.driver&&validTrain(row.train));
   check(model===570?row.train?.isFront===false&&typeof row.train.isLast==='boolean':
    (model===537||model===538)&&row.train?.isFront===undefined&&row.train?.isLast===undefined);
   check(row.train?.colours===undefined&&row.damage===undefined&&row.upgradedStereo===undefined);
  }else check(row.train===undefined);
  check(p&&[p.x,p.y,p.z,row.heading,row.health,row.dirt].every(finite)&&row.health>0&&row.dirt>=0&&row.dirt<=15);
  check(c&&[c.primary,c.secondary,c.tertiary,c.quaternary].every(byte)&&byte(row.lock));
  check(row.upgradedStereo===undefined||row.upgradedStereo===true);
  check(row.freebies===undefined||(!row.train&&typeof row.freebies==='boolean'));
  check(row.pendingClub===undefined||(row.pendingClub===true&&model===FREEBIE_MODEL.caddy&&row.freebies!==undefined));
  check(row.onlyDamagedByPlayer===undefined||row.onlyDamagedByPlayer===true);
  check(row.canBeDamaged===undefined||row.canBeDamaged===false);
  check(row.takeLessDamage===undefined||row.takeLessDamage===true);
  check(row.tyresDontBurst===undefined||row.tyresDontBurst===true);
  check(row.heavy===undefined||row.heavy===true);
  if(row.water!==undefined){
   const s=row.water;
   check(!row.train&&s&&typeof s.touching==='boolean'&&finite(s.scale)&&s.scale>0&&s.scale<=(row.heavy?2:1));
   check(s.touching||row.heavy===true&&s.scale===1);
  }
  const flags=row.proofs;
  if(flags!==undefined)check(flags&&[flags.bullet,flags.fire,flags.explosion,flags.collision,flags.melee].every(v=>typeof v==='boolean'));
  const d=row.damage;
  if(d!==undefined)check(d&&typeof d.visible==='boolean'&&states(d.doors,6,4)&&states(d.panels,7,3)&&states(d.wheels,4,2)
   &&Array.isArray(d.lights)&&d.lights.length===4&&Array.from(d.lights).every(v=>typeof v==='boolean'));
  if(q!==undefined)check(q&&[q.x,q.y,q.z,q.w].every(finite)&&Math.abs(Math.hypot(q.x,q.y,q.z,q.w)-1)<0.001);
 }
 check(data.driver===undefined||data.rows.some(row=>row.handle===data.driver));
 check(data.driverWorldOwned===undefined||(data.driverWorldOwned===true&&data.driver!==undefined));
 return ()=>{
  const pending=new Map<number,SavedVehicle>();
  loading.set(pool,pending);
  for(const row of data.rows){
   const {handle,model,position:{x,y,z},heading,health,colours:c,rotation:q}=row;
   const position={x,y,z};
   pool.advanceTo(handle);
   // LoadVehiclePool (0x566a64) requests the saved slot only at construction.
   const spawn:ScriptVehiclePlacement=row.slot===undefined?position:{...position,vehicleSlot:row.slot};
   if(row.train)spawn.train={...row.train,colours:[c.primary,c.secondary,c.tertiary,c.quaternary]};
   if(data.driver===handle)pool.createSavedDriver(model,spawn,heading);
   else pool.create(model,spawn,heading);
   pending.set(handle,row);
   // The saved position is already the body's centre. Don't apply the model's height again.
   // A restored engine is projected onto its rails and painted at creation.
   if(!row.train)pool.setPosition(handle,position);
   pool.apply(handle,entity=>{
    pending.delete(handle);
    const w=runtime.world;
    // CVehicleSaveStructure::Extract 0x56458c restores the flags in full.
    // A legacy save without this field keeps the model's initial protections.
    if(row.proofs)w?.setVehicleProofs?.(handle,{...row.proofs});
    if(row.onlyDamagedByPlayer)w?.setVehicleOnlyDamagedByPlayer?.(handle,true);
    if(row.canBeDamaged===false)w?.setVehicleCanBeDamaged?.(handle,false);
    if(row.takeLessDamage)w?.setVehicleStrong?.(handle,true);
    if(row.tyresDontBurst)w?.setVehicleCanBurstTyres?.(handle,false);
    if(row.heavy)w?.setVehicleHeavy?.(handle,true);
    if(row.water)(entity as {restoreWater?:(water:SavedVehicleWater)=>void}).restoreWater?.(row.water);
    if(row.train){w?.setVehicleHealth?.(handle,health);return;}
    // Extract restores vehicleFlags (+0x568) before LoadVehiclePool
    // seats CJ. Older driver saves already include entry rewards in
    // the player state. Rebuild the flag without paying those again.
    const bonus=entity as FreebieVehicle;
    if(typeof bonus.freebies==='boolean'){
     if(row.freebies!==undefined)bonus.freebies=row.freebies;
     else if(data.driver===handle)setDriverFreebie(bonus);
     if(row.pendingClub)bonus.freebieModelRequested=true;
    }
    if(q)w?.setVehicleQuaternion?.(handle,q.x,q.y,q.z,q.w);
    w?.changeVehicleColour?.(handle,c.primary,c.secondary);
    w?.setExtraCarColours?.(handle,c.tertiary,c.quaternary);
    w?.setVehicleHealth?.(handle,health);
    w?.setVehicleDoorLock?.(handle,row.lock);
    w?.setVehicleDirtLevel?.(handle,row.dirt);
    // GetUpgrade(0x11) maps the restored flag to MI_STEREO_UPGRADE (0x6e4aa4).
    if(row.upgradedStereo)w?.addVehicleMod?.(handle,1086);
    if(row.damage){
     const car=pool.entity(handle) as {restoreDamage?:(damage:NativeCarDamage,visible:boolean)=>void}|undefined;
     car?.restoreDamage?.(row.damage,row.damage.visible);
    }
   });
  }
  pool.advanceTo(data.next);
 };
}
