import {requireAsset} from '../assets/binary';
import {quaternionFromRows} from '../engine/ScmObjects';
import type {ScmRuntime} from '../engine/ScmRuntime';
import {reorthogonaliseVehicleBasis} from './nativeVehicleQuaternion';
import type {ScmVehiclePool} from './ScmVehiclePool';
import type {NativeCarDamage} from './nativeCarDamage';

interface SavedDamage extends NativeCarDamage {visible:boolean}
interface SavedVehicle {
 handle:number;
 model:number;
 position:{x:number;y:number;z:number};
 heading:number;
 rotation?:{x:number;y:number;z:number;w:number};
 health:number;
 colours:{primary:number;secondary:number;tertiary:number;quaternary:number};
 lock:number;
 dirt:number;
 damage?:SavedDamage;
}
export interface CampaignVehicles {next:number;rows:SavedVehicle[]}

// A restored model can still be streaming when a second save is requested.
const loading=new WeakMap<ScmVehiclePool<unknown>,Map<number,SavedVehicle>>();

const trainModels=new Set([449,537,538,569,570,590]);
function eligible(runtime:ScmRuntime,pool:ScmVehiclePool<unknown>,handle:number){
 const w=runtime.world;
 if(!pool.scriptOwned(handle)||w?.vehicleIsDeadForScript?.(handle))return false;
 if(w?.vehicleHasDriver?.(handle)||w?.vehiclePassengerCount?.(handle))return false;
 if(!pool.settledFor(handle))return !!loading.get(pool)?.has(handle);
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
 * The separate IsMissionSave and player-driver paths are not save discs. */
export function captureVehicles(runtime:ScmRuntime,pool:ScmVehiclePool<unknown>):CampaignVehicles{
 const w=runtime.world,rows:SavedVehicle[]=[];
 for(const handle of pool.handles){
  if(!eligible(runtime,pool,handle))continue;
  if(!pool.settledFor(handle)){
   const prior=loading.get(pool)?.get(handle);
   if(prior)rows.push(prior);
   continue;
  }
  const entity=pool.entity(handle) as {modelId?:number;dirtLevel?:number;damageState?:NativeCarDamage;visiblyDamaged?:boolean};
  const model=entity.modelId??pool.modelOf(handle);
  if(typeof model!=='number')continue;
  const health=w?.vehicleHealth?.(handle);
  if(health===undefined||health<=0||!w?.vehicleColours)continue;
  const matrix=w.vehicleMatrix?.(handle),basis=matrix&&reorthogonaliseVehicleBasis(matrix);
  // CAutomobile::Save appends its damage manager to the base vehicle. Keep the arrays independent of later repairs.
  const d=entity.damageState;
  const damage=d&&(entity.visiblyDamaged||d.panels.some(Boolean)||d.doors.some(Boolean)||d.wheels.some(Boolean)||d.lights.some(Boolean))
   ?{panels:d.panels.slice(),doors:d.doors.slice(),wheels:d.wheels.slice(),lights:d.lights.slice(),visible:!!entity.visiblyDamaged}:undefined;
  rows.push({handle,model,...(damage?{damage}:{}),position:pool.positionOf(handle),heading:pool.headingOf(handle),
   rotation:basis&&quaternionFromRows(basis.right,basis.forward,basis.up),
   health,colours:w.vehicleColours(handle),lock:w.vehicleDoorLockStatus?.(handle)??1,dirt:entity.dirtLevel??0});
 }
 return {next:pool.nextHandle,rows};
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
 for(const row of data.rows){
  check(row&&Number.isInteger(row.handle)&&row.handle>=first&&row.handle<data.next);
  first=row.handle+1;
  const {model,position:p,rotation:q,colours:c}=row;
  check(Number.isInteger(model)&&model>=400&&model<=611&&!trainModels.has(model));
  check(p&&[p.x,p.y,p.z,row.heading,row.health,row.dirt].every(finite)&&row.health>0&&row.dirt>=0&&row.dirt<=15);
  check(c&&[c.primary,c.secondary,c.tertiary,c.quaternary].every(byte)&&byte(row.lock));
  const d=row.damage;
  if(d!==undefined)check(d&&typeof d.visible==='boolean'&&states(d.doors,6,4)&&states(d.panels,7,3)&&states(d.wheels,4,2)
   &&Array.isArray(d.lights)&&d.lights.length===4&&Array.from(d.lights).every(v=>typeof v==='boolean'));
  if(q!==undefined)check(q&&[q.x,q.y,q.z,q.w].every(finite)&&Math.abs(Math.hypot(q.x,q.y,q.z,q.w)-1)<0.001);
 }
 return ()=>{
  const pending=new Map<number,SavedVehicle>();
  loading.set(pool,pending);
  for(const row of data.rows){
   const {handle,model,position:{x,y,z},heading,health,colours:c,rotation:q}=row;
   const position={x,y,z};
   pool.advanceTo(handle);
   pool.create(model,position,heading);
   pending.set(handle,row);
   // The saved position is already the body's centre. Don't apply the model's height again.
   pool.setPosition(handle,position);
   pool.apply(handle,()=>{
    pending.delete(handle);
    const w=runtime.world;
    if(q)w?.setVehicleQuaternion?.(handle,q.x,q.y,q.z,q.w);
    w?.changeVehicleColour?.(handle,c.primary,c.secondary);
    w?.setExtraCarColours?.(handle,c.tertiary,c.quaternary);
    w?.setVehicleHealth?.(handle,health);
    w?.setVehicleDoorLock?.(handle,row.lock);
    w?.setVehicleDirtLevel?.(handle,row.dirt);
    if(row.damage){
     const car=pool.entity(handle) as {restoreDamage?:(damage:NativeCarDamage,visible:boolean)=>void}|undefined;
     car?.restoreDamage?.(row.damage,row.damage.visible);
    }
   });
  }
  pool.advanceTo(data.next);
 };
}
