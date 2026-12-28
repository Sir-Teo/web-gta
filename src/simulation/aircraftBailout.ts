import type {WorldPlane} from './WorldPlane';

type Aircraft=Pick<WorldPlane,'helicopter'|'occupied'|'playerPassengerSeat'|'wrecked'|'disposed'|'exitAir'>;

/** CTaskSimpleCarJumpOut::ProcessPed (0x64DE74). The jump replaces
 * TASK_SIMPLE_CAR_DRIVE immediately but CarSetPedOut runs only after
 * the door animation passes its threshold. Until then the player is
 * in the aircraft and is no longer performing a sitting task. */
export class AircraftBailout {
 private task?:{aircraft:Aircraft;passengerSeat:number;startedMs:number};
 get active(){return !!this.task;}
 leaving(vehicle:unknown){
  const t=this.task;
  return !!t&&vehicle===t.aircraft&&!t.aircraft.disposed&&!t.aircraft.wrecked&&
   (t.passengerSeat===0?t.aircraft.occupied:t.aircraft.playerPassengerSeat===t.passengerSeat&&!t.aircraft.occupied);
 }
 start(aircraft:Aircraft,nowMs:number){
  if(this.leaving(aircraft))return;
  this.task={aircraft,passengerSeat:aircraft.playerPassengerSeat,startedMs:nowMs};
 }
 /** A warp or immediate task flush can replace this task without changing seats. */
 cancel(){this.task=undefined;}
 /** Advance after script queries, using simulation time. A forced removal,
  * seat change or player death cancels the old exit instead of ejecting a new rider. */
 step(vehicle:unknown,nowMs:number,interrupted:boolean){
  const t=this.task;if(!t)return;
  if(interrupted||!this.leaving(vehicle)||nowMs<t.startedMs){this.cancel();return;}
  if(nowMs-t.startedMs<=(t.aircraft.helicopter?70:150))return;
  this.cancel();
  t.aircraft.exitAir('jump');
  return t.aircraft;
 }
}
