import type {NativeAnimation} from '../assets/ifp';
import {VEHICLE_ANIM as slot,VEHICLE_ANIM_SPECIAL as flags,nativeDoorAnimRatio,type VehicleAnimGroupData} from '../assets/vehicleAnimGroups';
import type {VehicleAnimationLibrary} from '../assets/vehicleAnimations';
import {dragLineUpFraction,exitHeightWeight} from '../vehicle/nativeExitLineUp';
import {PLAYER_ENTER_SPEED_LIMIT,steeringQuitsEntry} from '../vehicle/entry';
import {CAR_DOOR_SEEK_SECONDS,carDoorApproach} from './nativeScriptedPedTasks';
import {clipRootEnd,nativeDoorPoint} from './CarEntry';
import type {WorldTrain} from './WorldTrain';

type Point={x:number;y:number;z:number};
type Side='left'|'right';
type Motion={key:string;clip:NativeAnimation};
type Phase='align'|'open'|'pullout'|'getIn'|'closeInside'|'shuffle';
type Step=Motion&{phase:Phase};
type Player={position:Point;heading:number;speed:number};
type Input={x:number;y:number;cameraYaw:number};
type DoorSound=(level:60|120)=>void;
export interface CabDriver{
 onDoorSound?:DoorSound;
 actor:object;
 canDisplace():boolean;
 setOut(drag?:{motion:Motion;position:Point}):void;
 discard():void;
}

/** CTaskComplexEnterCar, 635a3c–635c48 & 635ee0–635f60. The left
 * pull and victim are two concurrent tasks. From the passenger door the
 * driver starts to leave only when CJ starts shuffling across. */
export class TrainCabEntry{
 onDoorSound?:DoorSound;
 private index=-1;
 elapsed=0;
 private outsideZ=0;
 private driverSeconds=0;
 private leaving=false;
 private lastDistance=Infinity;
 private stalled=0;
 private readonly driver?:CabDriver;
 private readonly offset:number;
 private readonly ratio={left:0,right:0};
 private constructor(readonly train:WorldTrain,readonly side:Side,private group:VehicleAnimGroupData,
  readonly steps:Step[],readonly victim:Motion|undefined,private front:Point){
  this.driver=train.engineDriver;
  this.offset=train.asset.handling.values.seatOffset;
 }
 static create(train:WorldTrain,feet:Point,clips:Pick<VehicleAnimationLibrary,'slot'>,rightBlocked=false){
  const group=train.asset.animGroup;
  const locomotive=train.modelId===537||train.modelId===538;
  if(!group||(train.passengerCoach?group.id!==21:!locomotive||group.id!==2))return;
  const c=train.carriage;
  const left=rightBlocked||(feet.x-c.position[0])*c.right[0]-(feet.z+c.position[1])*c.right[1]<=0;
  const phases:[Phase,number][]=[['align',left?slot.alignLHS:slot.alignRHS]];
  if(!(group.special&flags.noOpenDoor))phases.push(['open',left?slot.openLHS:slot.openRHS]);
  if(left&&train.engineDriver)phases.push(['pullout',slot.pulloutLHS]);
  phases.push(['getIn',left?slot.getinLHS:slot.getinRHS]);
  if(!(group.special&flags.noCloseAfterIn))phases.push(['closeInside',left?slot.closedoorLHS:slot.closedoorRHS]);
  if(!left)phases.push(['shuffle',slot.shuffle]);
  const steps:Step[]=[];
  for(const [phase,id] of phases){
   const motion=clips.slot(group,id);
   if(!motion?.clip.duration)return;
   steps.push({...motion,phase});
  }
  const victim=train.engineDriver&&clips.slot(group,left?slot.jackedLHS:slot.getoutLHS),getIn=clips.slot(group,slot.getinLHS);
  if(train.engineDriver&&!victim?.clip.duration||!getIn)return;
  return new TrainCabEntry(train,left?'left':'right',group,steps,victim,clipRootEnd(getIn.clip));
 }
 get phase():Phase|'approach'|'seated'{return this.index<0?'approach':this.steps[this.index]?.phase??'seated';}
 get pinned(){return this.index>=0&&this.index<this.steps.length;}
 get finished(){return this.phase==='seated'&&!this.leaving;}
 get occupant(){return this.leaving?this.driver?.actor:undefined;}
 get animations(){return Object.fromEntries(this.steps.map(({key,clip})=>[key,clip]));}
 private local(side:Side,fraction:number){
  return nativeDoorPoint(this.train.seatPose('driver').local,this.front,this.offset,side,fraction);
 }
 private world(local:Point){
  const c=this.train.carriage;
  const at=(i:number)=>c.position[i]+c.right[i]*local.x+c.forward[i]*local.y+c.up[i]*local.z;
  return {x:at(0),y:at(2),z:-at(1)};
 }
 feetHeight(){return this.outsideZ+this.train.carriage.position[2]-1;}
 doorPoint(){
  // Model flag 8: use the collision floor for the walking destination.
  return this.world({...this.local(this.side,1),z:this.train.carriage.model.boxMinZ+.95});
 }
 valid(){
  const t=this.train;
  if(t.disposed||t.carriage.notOnARailRoad||t.wrecked||t.onFire||t.health<=0||t.locked||t.frozen||t.recordingSlot>=0)return false;
  if((this.phase==='approach'||this.phase==='align'||this.phase==='open')&&t.carriage.planarSpeed>Math.fround(PLAYER_ENTER_SPEED_LIMIT))return false;
  return !t.engineDriver||t.engineDriver===this.driver&&t.engineDriver.canDisplace();
 }
 approach(dt:number,player:Player,input:Input){
  this.elapsed+=dt;
  const target=this.doorPoint(),p=player.position,dx=target.x-p.x,dz=target.z-p.z;
  const distance=Math.hypot(dx,dz),height=p.y+1-target.y;
  if(steeringQuitsEntry(input.x,input.y,input.cameraYaw,player.heading,this.elapsed)||this.elapsed>CAR_DOOR_SEEK_SECONDS)return;
  if(distance<this.lastDistance-.02){this.lastDistance=distance;this.stalled=0;}else this.stalled+=dt;
  const approach=carDoorApproach(distance,height,player.speed*dt);
  if(approach==='reached'||this.stalled>1.2&&distance<1.2&&Math.abs(height)<2){
   this.outsideZ=p.y+1-this.train.carriage.position[2];
   this.index=0;this.elapsed=0;
   return {x:0,y:0,walk:false};
  }
  if(approach==='missed'||this.stalled>1.2)return;
  const c=Math.cos(input.cameraYaw),s=Math.sin(input.cameraYaw);
  return {x:(dx*c-dz*s)/distance,y:(-dx*s-dz*c)/distance,walk:distance<1};
 }
 private angle(side:Side,value:number,sound?:DoorSound){
  this.ratio[side]=value;
  if(this.train.passengerCoach)this.train.setCoachDoor(side,value,sound);
  else this.train.setCabDoor(side,value,sound);
 }
 private swing(side:Side,kind:'open'|'closeInside'|'getOut',seconds:number){
  const value=nativeDoorAnimRatio(this.group,kind,seconds,this.ratio[side]);
  // The other side belongs to the driver leaving during a shuffle.
  if(value!==undefined)this.angle(side,value,side===this.side?this.onDoorSound:this.driver?.onDoorSound);
 }
 private setOut(){
  this.leaving=false;
  if(!this.driver||this.train.engineDriver!==this.driver)return;
  if(this.side==='left'&&this.victim){
   const end=clipRootEnd(this.victim.clip),anchor=this.local('left',dragLineUpFraction(this.driverSeconds,this.victim.clip.duration));
   this.driver.setOut({motion:this.victim,position:this.world({x:anchor.x+end.x,y:anchor.y+end.y,z:anchor.z})});
  }else this.driver.setOut();
 }
 private advanceDriver(dt:number){
  if(!this.leaving||!this.victim)return;
  this.driverSeconds+=dt;
  if(this.side==='right')this.swing('left','getOut',this.driverSeconds);
  if(this.driverSeconds+1e-6>=this.victim.clip.duration)this.setOut();
 }
 advance(dt:number){
  if(this.index<0)return;
  // A script can remove the original occupant while CJ opens the cab.
  if(this.train.engineDriver!==this.driver)this.leaving=false;
  while(dt>0){
   const step=this.steps[this.index];
   if(!step){this.advanceDriver(dt);return;}
   const delta=Math.min(dt,step.clip.duration-this.elapsed);
   dt-=delta;this.elapsed+=delta;
   this.advanceDriver(delta);
   if(step.phase==='open'||step.phase==='closeInside')this.swing(this.side,step.phase,this.elapsed);
   if(this.elapsed+1e-6<step.clip.duration)return;
   // Group 21 skips the body animations for 802 and 805, but each
   // still issues ProcessOpenDoor at time 1 on its way to the next task.
   // The standard clip-end callbacks pass a null ped (0x6441e4,
   // 0x644d08). Only the skipped tasks pass CJ on their time-1 call.
   if(step.phase==='open')this.angle(this.side,1);
   if(step.phase==='closeInside')this.angle(this.side,0);
   if(step.phase==='align'&&this.group.special&flags.noOpenDoor)this.angle(this.side,1,this.onDoorSound);
   if(step.phase==='getIn'&&this.group.special&flags.noCloseAfterIn)this.angle(this.side,0,this.onDoorSound);
   this.index++;this.elapsed=0;
   if(this.phase==='pullout'&&!this.train.engineDriver)this.index++;
   if((this.phase==='pullout'||this.phase==='shuffle')&&this.driver&&this.driver===this.train.engineDriver)this.leaving=true;
  }
 }
 playerPose(){
  const step=this.steps[this.index];if(!step)return;
  const {phase,clip,key}=step,t=this.elapsed/clip.duration;
  const outside=phase==='getIn'?1-t:phase==='closeInside'||phase==='shuffle'?0:1;
  if(phase==='getIn'&&this.train.passengerCoach){
   const local=this.train.coachClipAnchor(clip,outside,this.side==='left'?-1:1,this.outsideZ);
   return {local,key,clip,seconds:this.elapsed};
  }
  const local=this.local(this.side,outside);
  // LineUpPedWithCar grounds the outside clips, then blends to the
  // door anchor over the first half of the climb.
  if(outside>0)local.z+=(this.outsideZ-local.z)*(phase==='getIn'?Math.max(0,1-2*t):1);
  if(phase==='shuffle'){
   const end=clipRootEnd(clip),seat=this.train.seatPose('driver').local;
   local.x+=(seat.x-end.x-local.x)*t;
   local.y+=(seat.y-end.y-local.y)*t;
   local.z+=(seat.z-end.z-local.z)*t;
  }
  return {local,key,clip,seconds:this.elapsed};
 }
 driverPose(){
  if(!this.leaving||!this.victim)return;
  const {clip,key}=this.victim,t=this.driverSeconds/clip.duration;
  const part=this.side==='left'?dragLineUpFraction(this.driverSeconds,clip.duration):t;
  const local=this.local('left',part);
  local.z+=(this.outsideZ-local.z)*(1-exitHeightWeight(t,this.side==='left'?-.3:-.5));
  return {key,clip,seconds:this.driverSeconds,local};
 }
 cancel(immediate=false){
  if(this.train.disposed)return;
  // FlushImmediately aborts the current door task with CJ still
  // attached (0x643d44, 0x644960). EnterCar then closes from outside
  // at 0x6349d0, before any script warp moves CJ to the destination.
  const forced=immediate&&this.pinned&&!this.train.passengerCoach;
  if(forced&&(this.phase==='open'||this.phase==='closeInside'))this.swing(this.side,this.phase,1);
  if(this.leaving)this.setOut();
  this.angle(this.side,0,forced?this.onDoorSound:undefined);
  if(this.side==='right'&&this.driver)this.angle('left',0);
 }
}

/** Tasks 813 → 806 → 816. Unlike the forced driver exit during a
 * right-hand shuffle, a normal step out keeps the driver pointer until
 * the outside close completes. Both coach passengers and CJ use this. */
export class TrainCabExit{
 onDoorSound?:DoorSound;
 private closing=false;
 private ratio=0;
 private outsideZ:number;
 elapsed=0;
 private constructor(readonly train:WorldTrain,readonly side:Side,private group:VehicleAnimGroupData,
  private front:Point,private out:Motion,private close:Motion){
  this.outsideZ=train.carriage.model.boxMinZ+1;
 }
 static create(train:WorldTrain,clips:Pick<VehicleAnimationLibrary,'slot'>,side:Side='left'){
  const group=train.asset.animGroup;
  if(!group||!train.passengerCoach&&train.modelId!==537&&train.modelId!==538)return;
  const left=side==='left';
  const getIn=clips.slot(group,slot.getinLHS),out=clips.slot(group,left?slot.getoutLHS:slot.getoutRHS);
  const close=clips.slot(group,left?slot.closeLHS:slot.closeRHS);
  if(!getIn||!out?.clip.duration||!close?.clip.duration)return;
  return new TrainCabExit(train,side,group,clipRootEnd(getIn.clip),out,close);
 }
 get animations(){return {[this.out.key]:this.out.clip,[this.close.key]:this.close.clip};}
 get phase(){return this.closing?'closeOutside':'getOut';}
 private at(fraction:number){
  return nativeDoorPoint(this.train.seatPose('driver').local,this.front,this.train.asset.handling.values.seatOffset,this.side,fraction);
 }
 doorPoint(){return {...this.at(1),z:this.train.carriage.model.boxMinZ+.95};}
 setGround(y:number){this.outsideZ=y+1-this.train.carriage.position[2];}
 private angle(value:number,sound?:DoorSound){
  this.ratio=value;
  if(this.train.passengerCoach)this.train.setCoachDoor(this.side,value,sound);
  else this.train.setCabDoor(this.side,value,sound);
 }
 cancel(){if(!this.train.disposed)this.angle(0);}
 /** Return true on the 816 handoff. Keep animation time in seconds,
  * as CVehicle::ProcessOpenDoor uses raw handling.cfg windows. */
 advance(dt:number,skipClose=false){
  while(dt>0){
   const clip=this.closing?this.close.clip:this.out.clip;
   const delta=Math.min(dt,clip.duration-this.elapsed);
   this.elapsed+=delta;dt-=delta;
   const ratio=nativeDoorAnimRatio(this.group,this.phase,this.elapsed,this.ratio);
   if(ratio!==undefined)this.angle(ratio,this.onDoorSound);
   if(this.elapsed+1e-6<clip.duration)return false;
   this.angle(this.closing?0:1);
   if(this.closing||skipClose||this.group.special&flags.noCloseAfterOut)return true;
   this.closing=true;this.elapsed=0;
  }
  return false;
 }
 pose(){
  const {clip,key}=this.closing?this.close:this.out;
  const t=this.closing?1:Math.min(1,this.elapsed/clip.duration);
  const local=this.at(t);
  const weight=exitHeightWeight(t,this.group.times.getOut);
  local.z+=(this.outsideZ-local.z)*(1-weight);
  return {key,clip,seconds:this.elapsed,local};
 }
}
