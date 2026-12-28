import {NativeEntityScanner,NativePedScanner,scannerDistanceSquared,PED_BOUND_RADIUS,type PedScanPoint,type PedScanState,type PedScanView} from './nativePedScanner';

type Bound={position:PedScanPoint;radius:number};
export interface DriveTargetScanWorld<Ped,Vehicle>{
 peds(origin:PedScanPoint,range:number):Iterable<Ped>;
 vehicles(origin:PedScanPoint,range:number):Iterable<Vehicle>;
 ped(ped:Ped):PedScanState|undefined;
 vehicle(vehicle:Vehicle):Bound|undefined;
}

const f=Math.fround;
/** The two lists owned by a driver, independent of the lifetime of a particular drive order. Native XYZ throughout. */
export class NativeDriveTargetScan<Ped,Vehicle>{
 private readonly vehicles=new NativeEntityScanner<Vehicle>();
 // In the world, the population or rider update advances the shared CPedScanner once.
 // A standalone driver owns its scanner and advances it alongside the vehicle list.
 constructor(private readonly world:DriveTargetScanWorld<Ped,Vehicle>,
  private readonly peds:NativePedScanner<Ped>|Pick<PedScanView<Ped,unknown>,'references'|'forgetRef'>=new NativePedScanner<Ped>()){}
 tick(driver:Ped,o:{alive:boolean;player?:boolean;seated:boolean;missionCreated?:boolean;range:number}){
  if(!o.alive)return;
  const from=()=>this.world.ped(driver)?.position;
  // CVehicleScanner leaves the cached list untouched for a seated non-mission ped.
  if(!o.seated||o.missionCreated)this.vehicles.scan(from,o.range,(origin,range)=>this.world.vehicles(origin,range),v=>this.world.vehicle(v)?.position);
  if(!('references' in this.peds))this.peds.tick(driver,true,!!o.player,o.range,(origin,range)=>this.world.peds(origin,range),p=>this.world.ped(p));
 }
 /** CEventScanner reads the current slots directly, including holes. */
 get vehicleScanner(){return this.vehicles;}
 get pedEntries(){return 'references' in this.peds?this.peds.references:this.peds.entities;}
 /** A change of seat keeps the same ped reference. Only deletion clears the slot. */
 forgetPed(ped:Ped){if('forgetRef' in this.peds)this.peds.forgetRef(ped);else this.peds.forget(ped);}
 forgetVehicle(vehicle:Vehicle){this.vehicles.forget(vehicle);}
 /** CPedIntelligence::GetPedScanner keeps references across vehicle transitions.
  * Recheck health and task state at query time, including deaths since the scan. */
 deadCandidates(status:(ped:Ped)=>{alive:boolean;ducking:boolean}){
  const result:{position:PedScanPoint;ducking:boolean}[]=[];
  for(const ped of this.pedEntries){
   if(ped===undefined)continue;
   const current=this.world.ped(ped);if(!current)continue;
   const state=status(ped);
   if(!state.alive)result.push({position:current.position,ducking:state.ducking});
  }
  return result;
 }
 /** CTaskComplexDriveToPoint::IsTargetBlocked (0x6452C0/0x6432A0). Cached references use their live positions. */
 blocked(driver:Ped,vehicle:Vehicle,target:PedScanPoint){
  const origin=this.world.ped(driver)?.position;
  if(!origin||scannerDistanceSquared(origin,target)>36)return false;
  const own=this.world.vehicle(vehicle);if(!own)return false;
  const ownDistSq=scannerDistanceSquared(own.position,target);
  const obstructs=(at:PedScanPoint,radius:number)=>{
   const sum=f(f(radius)+f(own.radius));
   // Android 0x63e71c–72c promotes the squared radius sum before multiplying by 1.5.
   return scannerDistanceSquared(at,target)<f(f(radius)*f(radius))&&ownDistSq<f(sum*sum)*1.5;
  };
  for(const ped of this.pedEntries){
   if(ped===undefined)continue;
   const state=this.world.ped(ped);
   if(state&&obstructs(state.position,PED_BOUND_RADIUS))return true;
  }
  for(const other of this.vehicles.entities){
   if(other===undefined||other===vehicle)continue;
   const state=this.world.vehicle(other);
   if(state&&obstructs(state.position,state.radius))return true;
  }
  return false;
 }
}
