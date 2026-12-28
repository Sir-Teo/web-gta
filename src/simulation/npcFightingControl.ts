import type {RigidBody} from '@dimforge/rapier3d-compat';
import {MeleeBlock} from './meleeBlock';

const f=Math.fround;
const rand=(random:()=>number)=>Math.floor(random()*0x80000000);
export const FIGHT_CONTROL_ANGLE=f(Math.PI/12);

/** CTaskSimpleFightingControl::ProcessPed, Android 0x61417c–1b0.
 * SET_CHAR_SHOOT_RATE also sets the unarmed attack and block rate. */
export function fightingRate(rate:number|undefined,mission:boolean,cop:boolean,statFlags:number){
 const value=(rate??40)&255;
 return value===40&&!mission&&!cop?statFlags:value;
}

/** The default multiplier at task +0x28 is one. Keep the float division
 * before the 2000 ms scale and the final truncation (0x6143d8–444). */
export function nextFightDelay(rate:number,random:()=>number){
 const speed=f(f(rate/40)*f(.7)+f(.3));
 return Math.trunc(f(2000*f(f(.25+f(rand(random)/0x80000000))/speed)));
}

type Command=0|2|3|7|8|9|10|11|12;

// aStdAnimations, Android 0x881688. Command 10 uses ID 43 (backwards).
const shuffleClips:Partial<Record<Command,string>>={
 3:'fightsh_fwd',7:'fightshf',8:'fightsh_left',9:'fightshb',10:'fightsh_bwd',
};

export class NpcFightingControl {
 readonly guard=new MeleeBlock();
 deadline?:number;
 blockMs=0;
 command:Command=0;
 /** An attack request survives the end of a guard and can be buffered
  * during a swing. The hit frame consumes a request made too early. */
 attackPending=false;

 constructor(readonly target:RigidBody){}

 get shuffleClip(){return this.attackPending?undefined:shuffleClips[this.command];}

 /** Called on native control ticks, independently of incoming blows. */
 control(now:number,stepMs:number,rate:number,trained:boolean,angle:number,distance:number,range:number,
         attacking:boolean,random:()=>number){
  let command:Command=0;
  if(this.deadline===undefined||now>=this.deadline){
   // A new secondary fight starts idle. An existing swing treats
   // a fresh controller's zero deadline as immediately due.
   if(this.deadline!==undefined||attacking)command=trained?12:11;
   this.deadline=(now+nextFightDelay(rate,random))>>>0;
  }else if(this.blockMs){
   command=2;this.blockMs=Math.max(0,this.blockMs-stepMs);
  }else if(f(f(rand(random)/0x80000000)*100)<f(rate*2/40)){
   command=2;this.blockMs=500+Math.trunc((rand(random)&65535)*1500/65536);
  }
  // CalcMoveCommand can override a freshly scheduled attack while
  // idle. An active block or attack skips the movement roll entirely.
  if(!attacking&&!this.guard.guarding){
   if(f(Math.abs(angle))>FIGHT_CONTROL_ANGLE){
    this.deadline=(this.deadline+stepMs)>>>0;command=0;
   }else{
    const first=rand(random),delta=f(f(distance)-f(range));
    if(delta>f(.1))command=3;
    else if(delta>f(-.1)){if(!(first&15))command=7;}
    else if(f(distance)<f(.8)){if(!(first&15))command=9;}
    else if(!(rand(random)&63))command=8;
    else if(!(rand(random)&63))command=10;
   }
  }
  this.command=command;
  if(command>=11)this.attackPending=true;
 }
}
