import {Vector3,type Quaternion} from 'three';
import {steeringQuitsEntry} from '../vehicle/entry';
import {MODEL_FLAG} from './nativeDoor';
import type {WorldBoat} from './WorldBoat';

type Player={position:{x:number;y:number;z:number};heading:number};
type Input={x:number;y:number;cameraYaw:number};

/** PC TaskCarAccessories.cpp:3163–3285. Walk to the transformed front
 * seat, then play the standing or seated clip before taking control. */
export class BoatApproach {
 private target?:Vector3;
 private elapsed=0;
 private best=Infinity;
 private stall=0;
 readonly clip:'car_sit'|'drive_boat';
 seconds?:number;
 constructor(readonly boat:WorldBoat){
  this.clip=boat.modelFlags&MODEL_FLAG.sitInBoat?'car_sit':'drive_boat';
 }
 step(dt:number,player:Player,input:Input,duration:number|undefined){
  const b=this.boat;
  if(b.disposed||b.wrecked||b.occupied||!b.body.isEnabled())return;
  const p=player.position,seat=b.seat();
  if(!seat)return;
  this.elapsed+=dt;
  const wheel=new Vector3(seat.x,seat.z,-seat.y).applyQuaternion(b.body.rotation() as Quaternion).add(b.body.translation());
  if(!this.target||this.target.distanceToSquared(wheel)>.2*.2)this.target=wheel;
  const dx=this.target.x-p.x,dz=this.target.z-p.z,d=Math.hypot(dx,dz);
  if(this.seconds===undefined){
   if(steeringQuitsEntry(input.x,input.y,input.cameraYaw,player.heading,this.elapsed))return;
   if(d<this.best-.05){this.best=d;this.stall=0;}else this.stall+=dt;
   // A departing hull or a blocked approach must not pull CJ to a distant seat.
   if(this.stall>3||!b.playerAboardOrTouching())return;
   if(d>.5){
    const c=Math.cos(input.cameraYaw),s=Math.sin(input.cameraYaw);
    return {x:(dx*c-dz*s)/d,y:(-dx*s-dz*c)/d,walk:true};
   }
   this.seconds=0;
  }else this.seconds+=dt;
  if(!b.playerAboardOrTouching()||d>1.5)return;
  if(this.seconds>=(duration??2)){
   b.finishEnter();
   return;
  }
  return {x:0,y:0,walk:true};
 }
}
