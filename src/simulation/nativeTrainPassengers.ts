import type {WorldTrain} from './WorldTrain';

/** The one ped at CTrain +788. A boarding sequence initially owns a walker,
 * then a seated rider. LeaveCarAndWander hands its rider back to the street. */
export interface TrainPassengerTask {
 readonly kind:'alight'|'board';
 readonly actor:object;
 advance(seconds:number):'waiting'|'seated'|'gone';
 cancel(reason:'retire'|'player'):void;
}
export interface TrainPassengerHost {
 alight(train:WorldTrain):TrainPassengerTask|undefined;
 board(train:WorldTrain):TrainPassengerTask|undefined;
}

/** Streak passenger cars, Android CTrain::ProcessControl 6d4688–46dc,
 * 6d485c–4908. +783's low nibble counts down at exit, then counts entry
 * assignments. +782 advances immediately, even while a task is in flight. */
export class TrainPassengerTurnover {
 phase=4;
 remaining=0;
 assigned=0;
 target=0;
 current?:TrainPassengerTask;
 private open=false;

 step(train:WorldTrain,seconds:number,host:TrainPassengerHost,random:()=>number){
  const c=train.carriage;
  // Flag 7 enables seeking the next station. An existing hold survives
  // release from a mission even with station seeking disabled.
  const eligible=train.passengerCoach&&!c.missionTrain&&!c.notOnARailRoad;
  const open=eligible&&c.stoppedAtStation&&c.passengersCanEnterAndLeave;
  if(open&&!this.open){
   this.phase=0;
   this.remaining=this.assigned=this.target=0;
  }
  this.open=open;
  if(!open)this.phase=4;
  // Existing tasks run outside ProcessControl too. The last successful
  // entry stays in the seat until the population releases that pedestrian.
  const status=this.current?.advance(seconds);
  if(status==='gone')this.current=undefined;
  // Both population helpers reject CJ's active EnterCar target, even
  // before +708 has settled into a fully occupied driver seat.
  if(!open||this.phase===4||train.cabEntry)return;
  if(this.phase===0){
   this.remaining=train.occupied?0:(random()&3)+1;
   this.phase=1;
  }
  if(this.phase===1){
   // A walker whose entry failed can hold +788 through phase 3. On the
   // next stop RemoveRandomPassenger only waits for a ped still in a seat.
   if(this.current?.kind==='board'&&status==='waiting')this.clear();
   if(this.remaining&&!train.occupied&&!this.current){
    // RemoveRandomPassenger (6d5814–5864) rolls the occupation and
    // override even though 570 selects its model from the local roster.
    random();random();
    this.current=host.alight(train);
    if(this.current)this.remaining--;
   }
   if(this.remaining)return;
   this.phase=2;
  }
  if(this.phase===2){
   this.target=train.occupied?0:(random()&3)+1;
   this.phase=3;
  }
  if(this.assigned<this.target&&!train.occupied){
   // 6d59a4–5a18 waits for the last exit or an approaching pedestrian.
   // Only a subsequent assignment retires a successfully boarded rider.
   if(this.current?.kind==='board'&&status==='seated')this.clear();
   if(!this.current){
    this.current=host.board(train);
    if(this.current)this.assigned++;
   }
  }
  if(this.assigned===this.target)this.phase=4;
 }

 clear(reason:'retire'|'player'='retire'){
  const task=this.current;
  this.current=undefined;
  task?.cancel(reason);
 }
}
