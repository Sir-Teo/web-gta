import {bikeTooFastToBoard,type BikeMount} from './BikeMount';
import {steeringQuitsEntry} from '../vehicle/entry';
import {carDoorInRange} from './nativeScriptedPedTasks';
import type {WorldBike} from './WorldBike';

// enterCheck accepts requests up to four metres away. Start the clip only
// beside the bike, with a little room for contact against a wheel.
const BOARD_DISTANCE=1.6;
const BLOCKED_BOARD_DISTANCE=2;

/** Both an Enter press and a script request own the same walk and wait for the saddle.
 * Keep the request cancellable while the animation streams. Never board in a load callback. */
export class BikeApproach {
 time=0;
 best=Infinity;
 stall=0;
 private waiting?:number;
 private front=false;
 private constructor(readonly bike:WorldBike,private mount:BikeMount,private blocked:(bike:WorldBike,front:boolean)=>boolean,private scriptElapsed?:number){}
 static start(bike:WorldBike,mount:BikeMount,blocked:(bike:WorldBike,front:boolean)=>boolean,scriptElapsed?:number,front=false){
  // A script may start the walk while a fast bike slows. The speed
  // check at the saddle still applies to both kinds of entry.
  if(mount.active||bike.disposed||bike.occupied||bike.wrecked||scriptElapsed===undefined&&bikeTooFastToBoard(bike))return;
  const task=new BikeApproach(bike,mount,blocked,scriptElapsed);
  // Even when the wheel is within reach, door 18 starts at the
  // kick clip's root, almost three metres ahead of the saddle.
  task.front=front;
  if(front||bike.distance()>BOARD_DISTANCE){
   mount.ready(bike); // Stream during the walk.
   return task;
  }
  if(!task.board(0))return task;
 }
 /** True once the task has either handed off to the animation or given up. */
 private board(dt:number){
  const {bike,mount}=this;
  if(bike.enterCheck()||this.blocked(bike,this.front))return true;
  if(mount.ready(bike,this.waiting===undefined)){
   mount.mount(bike,this.front); // A rejected side or an occupied seat must never become a warp.
   return true;
  }
  this.waiting=(this.waiting??0)+dt;
  if(bike.assets.animGroup&&this.waiting<2)return false;
  // Models with no animation group and failed streams must remain playable.
  if(!bike.hasDriver)bike.interact();
  return true;
 }
 step(dt:number,player:{position:{x:number;y:number;z:number};heading:number;moveBlend?:number},input:{x:number;y:number;cameraYaw:number}){
  const b=this.bike;
  this.time+=dt;
  if(b.disposed||b.wrecked||b.occupied||this.mount.active)return;
  const t=b.body.translation();
  // 643388–530. A direct approach asks for a fresh door each tick.
  // Turning out of the cone or losing speed can undo the initial choice.
  const kick=Math.fround(player.moveBlend??0)>1.5?this.mount.frontDoor(b,player.position):undefined;
  if(this.front!==!!kick){this.front=!!kick;this.stall=0;this.best=Infinity;}
  const target=kick??t,dx=target.x-player.position.x,dz=target.z-player.position.z,d=Math.hypot(dx,dz);
  const outOfRange=this.scriptElapsed===undefined?Math.hypot(t.x-player.position.x,t.z-player.position.z)>12||this.time>10:!carDoorInRange(player.position,t);
  if(outOfRange)return;
  if(steeringQuitsEntry(input.x,input.y,input.cameraYaw,player.heading,this.time+(this.scriptElapsed??0)))return;
  // A rolling bicycle can leave reach while its animation loads.
  // Resume walking and start a fresh wait at the new position, so
  // neither a ready clip nor the fallback can pull the rider to it.
  if(this.waiting!==undefined&&d>BLOCKED_BOARD_DISTANCE){
   this.waiting=undefined;
   this.best=Infinity;
  }
  if(d<this.best-.05){this.best=d;this.stall=0;}else this.stall+=dt;
  if(kick?d<.5:this.waiting!==undefined||d<=BOARD_DISTANCE||this.stall>.8&&d<=BLOCKED_BOARD_DISTANCE){
   if(this.board(dt))return;
   return {x:0,y:0,walk:true};
  }
  const ax=dx/d,az=dz/d,c=Math.cos(input.cameraYaw),s=Math.sin(input.cameraYaw);
  return {x:ax*c-az*s,y:-ax*s-az*c,walk:!kick&&d<2.5};
 }
}
