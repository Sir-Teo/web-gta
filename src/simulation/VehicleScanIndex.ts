import {nativeQuaternionBasis} from './nativeVehicleQuaternion';
import {NativeVehicleSectors} from './nativeVehicleSectors';
import type {FleetVehicle} from './WorldFleet';

type Bounds={center:readonly number[];radius:number};
type Point={x:number;y:number};
const f=Math.fround;

/** CEntity::GetBoundCentre and CMatrix * CVector (Android 0x48be9c, 0x52faa4).
 * Rotate the COL sphere in native axes, then add translation, rounding each operation. */
export function vehicleSectorCenter(position:{x:number;z:number},q:{x:number;y:number;z:number;w:number},center:readonly number[]):Point{
 const [x,y,z]=center;
 const {right,forward,up}=nativeQuaternionBasis({x:q.x,y:-q.z,z:q.y,w:q.w});
 return {
  x:f(f(position.x)+f(up.x*z+f(right.x*x+f(forward.x*y)))),
  y:f(f(-position.z)+f(up.y*z+f(right.y*x+f(forward.y*y)))),
 };
}

/** CWorld's moving list is shared across vehicle classes, independent of pool slot.
 * Creation and teleport prepend. Ordinary collision processing prepends again in
 * moving-list order, including stopped/frozen vehicles (Android 0x4ccf2c). */
export class VehicleScanIndex{
 private readonly moving:FleetVehicle[]=[];
 private readonly sectors=new NativeVehicleSectors<FleetVehicle>();
 constructor(private readonly boundsOf:(vehicle:FleetVehicle)=>Bounds|undefined,private readonly removed?:(vehicle:FleetVehicle)=>void){}
 add(vehicle:FleetVehicle){
  this.moving.push(vehicle);
  this.update(vehicle,false);
 }
 private detach(vehicle:FleetVehicle){
  const i=this.moving.indexOf(vehicle);
  if(i<0)return false;
  this.moving.splice(i,1);
  this.sectors.remove(vehicle);
  return true;
 }
 delete(vehicle:FleetVehicle){
  if(this.detach(vehicle))this.removed?.(vehicle);
 }
 teleport(vehicle:FleetVehicle){
  // Remove/Add changes traversal order but does not resolve or clear scanner references.
  if(this.detach(vehicle))this.add(vehicle);
 }
 private update(vehicle:FleetVehicle,reinsert:boolean){
  const bounds=this.boundsOf(vehicle);
  if(!bounds||vehicle.disposed||!vehicle.car.body.isValid()){this.sectors.remove(vehicle);return;}
  const body=vehicle.car.body;
  const at=body.translation(),[x,y,z]=bounds.center;
  const center=x||y||z?vehicleSectorCenter(at,body.rotation(),bounds.center):{x:at.x,y:-at.z};
  this.sectors.update(vehicle,center,bounds.radius,reinsert);
 }
 step(){
  // On-rail trains reinsert in ProcessControl and skip the collision pass (0x6d551c).
  for(let i=this.moving.length-1;i>=0;i--){
   const v=this.moving[i];
   if('carriage' in v&&!v.carriage.notOnARailRoad)this.update(v,true);
  }
  for(let i=this.moving.length-1;i>=0;i--){
   const v=this.moving[i];
   if(!('carriage' in v)||v.carriage.notOnARailRoad)this.update(v,true);
  }
 }
 /** CPed's ignored body may sit outside the sphere's repeat sectors. */
 vehicleForBody(body:import('@dimforge/rapier3d-compat').RigidBody){
  return this.moving.find(v=>!v.disposed&&v.car.body===body);
 }
 placementCandidates(origin:Point,range:number){return this.sectors.placementCandidates(origin,range);}
 scan(origin:Point,range:number){return this.sectors.scan(origin,range);}
}
