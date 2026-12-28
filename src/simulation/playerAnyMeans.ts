import {anyMeansCanScan,anyMeansWalk,GO_STRAIGHT_MOVE_STATE_RADIUS,GO_STRAIGHT_TARGET_RADIUS,type ScriptedPedOrder} from './nativeScriptedPedTasks';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import type {Vec3} from '../core/math';

type Trip=Extract<ScriptedPedOrder,{kind:'goToCoordAnyMeans'}>;
export interface PlayerTripWorld{
 currentRide?():{vehicle:number;driver:boolean}|undefined;
 /** Turn the current-car alias into a stable pool handle. A stale reference is absent. */
 tripVehicle?(handle:number,recovering:boolean):number|undefined;
 findDriverVehicle?(closestOnly:boolean):number|undefined;
}

/** One 0603 sequence slot can own several ordinary player tasks. The
 * host still performs the approach, door animations, driving and exit. */
export class PlayerAnyMeans{
 private vehicle?:number;
 private retrySeat=false;
 private phase:'transfer'|'walk'|'board'|'drive'|'leave'|'finish'='walk';
 constructor(private readonly order:Trip,private readonly world:PlayerTripWorld){}

 /** ARM64 0x671928. Only the driver may use an unnamed current vehicle. */
 start():ScriptedPedOrder{
  const ride=this.world.currentRide?.(),handle=this.order.vehicle;
  const named=handle>=0?this.world.tripVehicle?.(handle,false):undefined;
  if(ride){
   if(named===undefined?ride.driver:named===ride.vehicle)return this.drive(ride.vehicle);
   this.phase='transfer';
   return {kind:'leaveCar',vehicle:ride.vehicle,immediately:false};
  }
  return named===undefined?this.walk():this.board(named);
 }
 private walk(){
  this.phase='walk';
  return anyMeansWalk(this.order,this.order.speed);
 }
 private board(vehicle:number,retry=false):ScriptedPedOrder{
  this.phase='board';this.vehicle=vehicle;this.retrySeat=retry;
  return {kind:'enterCar',vehicle,seat:'driver',seconds:Infinity};
 }
 private drive(vehicle:number):ScriptedPedOrder{
  this.phase='drive';this.vehicle=vehicle;
  const {x,y,z}=this.order;
  return {kind:'carDriveToCoord',vehicle,x,y,z,cruise:-1,mode:0,style:0};
 }
 /** The walking task tests only slot zero, and remembers its last
  * failed attempt. A lost seat during a drive gets a full search. */
 scan(feet:Vec3){
  if(this.phase!=='walk'||!anyMeansCanScan({x:feet.x,y:-feet.z,z:feet.y+PED_ORIGIN_HEIGHT},this.order))return;
  const car=this.world.findDriverVehicle?.(true);
  if(car!==undefined&&car!==this.vehicle)return this.board(car);
 }
 private replacement(){
  const car=this.world.findDriverVehicle?.(false);
  return car===undefined?this.walk():this.board(car);
 }
 /** A normal drive ends in LeaveCar then a single direct approach
  * (0x671620–6fc). A fall instead restarts the interrupted drive. */
 next():ScriptedPedOrder|undefined{
  const ride=this.world.currentRide?.();
  switch(this.phase){
   case 'transfer':if(!ride)return this.start();break;
   case 'board':
    if(ride?.driver&&ride.vehicle===this.vehicle)return this.drive(ride.vehicle);
    if(!ride)return this.retrySeat?this.replacement():this.walk();
    break;
   case 'drive':{
    if(!ride){
     const car=this.vehicle===undefined?undefined:this.world.tripVehicle?.(this.vehicle,true);
     return car===undefined?this.replacement():this.board(car,true);
    }
    if(ride.vehicle!==this.vehicle)break;
    this.phase='leave';
    return {kind:'leaveCar',vehicle:ride.vehicle,immediately:false};
   }
   case 'leave':{
    if(ride)break;
    this.phase='finish';
    const {x,y,z,speed}=this.order;
    return {kind:'goToPoint',x,y,z,moveState:speed,radius:GO_STRAIGHT_TARGET_RADIUS,
     moveStateRadius:GO_STRAIGHT_MOVE_STATE_RADIUS,seconds:Infinity};
   }
  }
 }
}
