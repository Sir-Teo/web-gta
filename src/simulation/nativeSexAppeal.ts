import type {ScmStats} from '../engine/ScmGameState';

type Point={x:number;z:number};
type Ride={modelId:number;disposed:boolean;health:number;car:{body:{translation():Point}}};
const f=Math.fround;

// CStats::UpdateSexAppealStat (Android 2.11.311, 0x4be74c) groups the
// vehicles.ide classes with bit masks 0x8a2, 0x20c and 0x450.
function classWeight(name:string){
 switch(name.toLowerCase()){
  case 'poorfamily':case 'big':case 'moped':case 'bicycle':return f(.1);
  case 'richfamily':case 'executive':case 'leisureboat':return 1;
  case 'worker':case 'taxi':case 'workerboat':return f(.3);
  default:return .5;
 }
}

export class NativeSexAppeal {
 private last?:Ride;
 private weight=.5;
 constructor(private vehicleClass:(model:number)=>string|undefined){}

 update(stats:ScmStats,player:Point,ride:Ride|undefined,max:boolean){
  // FindPlayerVehicle(-1,false) includes passengers. RegisterReference
  // retains the last vehicle on foot, even when it leaves bonus range.
  if(ride&&ride!==this.last){
   this.last=ride;
   this.weight=classWeight(this.vehicleClass(ride.modelId)??'');
  }
  if(this.last?.disposed)this.last=undefined;
  let bonus=0;
  if(this.last){
   const p=ride?player:this.last.car.body.translation();
   const x=f(p.x-f(player.x)),z=f(p.z-f(player.z));
   if(f(Math.sqrt(f(x*x+f(z*z))))<35){
    const condition=Math.max(0,Math.min(1000,f(f(this.last.health)*2-1000)));
    bonus=f(condition*this.weight);
   }
  }
  stats.set(25,max?1000:Math.max(0,Math.min(1000,f(bonus*.5+stats.get(80)*.5))));
 }
}
