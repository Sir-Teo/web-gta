import type {Vec3} from '../core/math';
import {goToPointMoveState} from './nativeScriptedPedTasks';

const f=Math.fround;
function planarSq(a:Vec3,b:Vec3){
 const x=f(f(a.x)-f(b.x)),z=f(f(a.z)-f(b.z));
 return f(x*x+f(z*z));
}
function walkRate(rate:number,direction:number){
 if(direction===0){
  if(Math.abs(1-rate)<.013)return rate;
  direction=Math.sign(1-rate);
 }
 return Math.max(f(.85),Math.min(1.25,f(rate+direction*f(.0125))));
}
type Leg={point:Vec3;nodes:boolean;moveState:number};
type WalkPair={leaderGoTo:boolean;followerWalking:boolean;leaderWalking:boolean;frameDue:boolean};

/** GetMoveStateFromGoToTask (0x5ab9e0) returns still for manual input. */
export function movingGoTo(order?:{kind:string;moveState?:number}){
 return (order?.kind==='goToPoint'||order?.kind==='followRoute'||order?.kind==='followNodeRoute')&&
  (order.moveState===4||order.moveState===6||order.moveState===7);
}

/** CTaskComplexWalkAlongsidePed (Android 0x6875dc). The seek samples a node
 * destination once a second, but its simple go-to can track a moving point. */
export class NativeWalkAlongside{
 private offsetX=0;
 private offsetZ=0;
 private destination?:Vec3;
 private nodes=true;
 private age=0;
 private untilRefresh=0;
 private pause=0;
 contact?:{origin:Vec3;frames:number;misses:number};
 followerRate=1;
 leaderRate=1;

 constructor(private readonly radius:number){}

 /** CPedIntelligence::ProcessStaticCounter (0x5b2010–2128). The first
  * collision counts, as do the next four frames without another hit. */
 stepContact(position:Vec3,walking:boolean,hit:boolean){
  if(!walking){this.contact=undefined;return;}
  if(hit){
   this.contact??={origin:{...position},frames:0,misses:0};
   this.contact.misses=0;
  }else if(!this.contact||++this.contact.misses>=5){this.contact=undefined;return;}
  const c=this.contact,dy=f(f(position.y)-f(c.origin.y));
  if(f(dy*dy+planarSq(position,c.origin))<1/16)c.frames++;
  else{c.frames=0;c.origin={...position};}
 }

 private stand(seconds:number){
  this.destination=undefined;
  this.pause=seconds;
  this.contact=undefined;
  this.followerRate=this.leaderRate=1;
  return null;
 }

 /** Undefined ends the parent task. A null leg stands before another seek. */
 update(dt:number,from:Vec3,leader:Vec3,heading:number,pair?:WalkPair):Leg|null|undefined{
  const separation=planarSq(from,leader);
  if(separation>100)return undefined;
  if(this.pause>0&&(this.pause-=dt)>0)return null;
  if((this.contact?.frames??0)>=9&&separation<4){
   // 0x687a88 saves the leader minus the follower, only after stalled contact.
   this.offsetX=f(leader.x-from.x);this.offsetZ=f(leader.z-from.z);
   return this.stand(.01);
  }
  const arrival=this.radius*this.radius;
  if(this.destination&&(this.age+=dt)>=50)return this.stand(.01);
  const reached=this.nodes&&this.destination&&planarSq(from,this.destination)<arrival;
  if(!this.destination||reached||(this.untilRefresh-=dt)<=0){
   const point={x:leader.x+this.offsetX,y:leader.y,z:leader.z+this.offsetZ};
   const distance=planarSq(from,point);
   if(!this.destination){
    if(distance<arrival)return this.stand(.11);
    // +30 starts at zero (follow nodes) until the first control pass sets 3.
    this.nodes=true;this.age=0;
   }else if(reached){
    if(distance<=arrival)return this.stand(.01);
    this.nodes=distance>9;
   }else if(this.nodes?distance<4:distance>16)this.nodes=!this.nodes;
   this.destination=point;
   this.untilRefresh=1;
  }
  let point=this.destination;
  if(!this.nodes){
   // In the direct subtask the same offset is multiplied by the target matrix.
   const sin=Math.sin(heading),cos=Math.cos(heading);
   point={x:leader.x-cos*this.offsetX-sin*this.offsetZ,y:leader.y,z:leader.z+sin*this.offsetX-cos*this.offsetZ};
   const behind=(point.x-from.x)*sin+(point.z-from.z)*cos>0;
   const distance=planarSq(from,point);
   if(pair?.leaderGoTo&&pair.followerWalking&&behind){
    if(distance<2){point.x+=2*sin;point.z+=2*cos;}
    if(pair.frameDue){
     const direction=Math.sign(distance-1/16);
     this.followerRate=walkRate(this.followerRate,direction);
     if(pair.leaderWalking)this.leaderRate=walkRate(this.leaderRate,-direction);
    }
    if(!pair.leaderWalking)this.leaderRate=1;
   }else this.followerRate=this.leaderRate=1;
   if(planarSq(from,point)<arrival)return this.stand(.01);
  }else this.followerRate=this.leaderRate=1;
  return {point,nodes:this.nodes,moveState:goToPointMoveState(7,Math.sqrt(planarSq(from,point)),5)};
 }
}
