import {Quaternion,Vector3,type Matrix4} from 'three';
import {ANIM_GROUP} from '../assets/vehicleAnimGroups';
import {angleDelta,clamp,type Vec3} from '../core/math';
import {TORSO_INFO} from '../animation/nativeBoneInfo';
import {DOOR} from './nativeDoor';
import type {WorldCar} from './WorldCar';
import type {WorldBike} from './WorldBike';

export type DriveBySide='left'|'right';
export type DriveByFace=DriveBySide|'front'|'back';
export const pillionClips=['pass_driveby_fwd','pass_driveby_lhs','pass_driveby_bwd','pass_driveby_rhs'] as const;
export type PillionDriveByClip=typeof pillionClips[number];
export type DriveByFirePose={matrix:Matrix4;boundsMin:Vec3;boundsMax:Vec3};
/** CTaskSimpleGangDriveBy's clip for a bike's pillion (iOS 0x1003b7830): the target's heading against the bike's
 * (CVector::Heading, atan2(-x, y) in the native plane), wrapped, turned an eighth on and cut into quarters, picks
 * BIKE_DBZ's Pass_Driveby_FWD, _LHS, _BWD or _RHS; the angle that lands on a fifth quarter picks none. */
function aimSector(bikeHeading:number,targetHeading:number){
 let d=targetHeading-bikeHeading;
 if(d>Math.PI)d-=Math.PI*2;else if(d<-Math.PI)d+=Math.PI*2;
 d+=Math.PI/4;if(d<0)d+=Math.PI*2;
 return Math.trunc(d/(Math.PI/2));
}
export function pillionDriveByClip(bikeHeading:number,targetHeading:number):PillionDriveByClip|undefined{
 return pillionClips[aimSector(bikeHeading,targetHeading)];
}
export function isPillionDriveByClip(clip:string):clip is PillionDriveByClip{
 return pillionClips.some(name=>name===clip);
}
/** FireGun (Android 0x61ff54–0x62013c) supplies FireInstantHit a separate ray origin from the animation's vehicle face. */
export function driveByRayOrigin(muzzle:Vector3,aim:Vec3,position:Vec3,rotation:{x:number;y:number;z:number;w:number},pose:Pick<DriveByFirePose,'boundsMin'|'boundsMax'>,lateral:boolean,negative:boolean){
 const axis=new Vector3(lateral?1:0,0,lateral?0:-1).applyQuaternion(new Quaternion(rotation.x,rotation.y,rotation.z,rotation.w));
 const direction=new Vector3(aim.x,aim.y,aim.z).sub(muzzle).normalize();
 const sign=negative?-1:1,forward=sign*direction.dot(axis);
 if(forward<=Math.fround(.1))return muzzle;
 const bounds=negative?pose.boundsMin:pose.boundsMax,face=lateral?bounds.x:bounds.y;
 const offset=muzzle.clone().sub(position).dot(axis);
 // The test and divisor use the outward dot, but the face and margin retain their signed coordinates.
 return muzzle.clone().addScaledVector(direction,(face-offset+sign*Math.fround(.2))/forward);
}
export function openDriveByWindow(car:WorldCar,seat:number){
 const door=[DOOR.rightFront,DOOR.leftRear,DOOR.rightRear][seat];
 if(door!==undefined)car.car.setWindowOpen?.(door,true);
}
// 0x61EF64 uses the zero-based passenger slot for the three ordinary seats.
// Extra seats retain the task's handedness. The target selects an aim sector separately.
export function driveByRightSeat(seat:number,fallback=false){
 return seat===0||seat===2?true:seat===1?false:fallback;
}
export function scriptDriveByCarClip(d:{side:DriveBySide;aimSide?:DriveByFace}){
 const seat=d.side==='left'?'lhs':'rhs';
 if(d.aimSide==='front'||d.aimSide==='back')return `gang_driveby${seat}_${d.aimSide==='front'?'fwd':'bwd'}`;
 return `gang_driveby${d.aimSide&&d.aimSide!==d.side?'top_':''}${seat}`;
}
/** CVehicle::CanPedLeanOut. Script rider indices start at zero for the front passenger. */
export function canLeanOut(car:WorldCar|WorldBike,seat:number|'driver'|undefined){
 const group=car.assets?.handling?.values?.animationGroup;
 if(group===ANIM_GROUP.van)return seat==='driver'||seat===0;
 if(group>=ANIM_GROUP.rustler&&group<=ANIM_GROUP.kart)return false;
 return true;
}

export type PassengerCamera={origin:Vec3;direction:Vec3};
/** Find3rdPersonCamTargetVector, mode 55. The depth of the hand (or
 * the adjusted shot origin) determines where the camera ray starts. */
export function passengerCameraPoint(camera:PassengerCamera,at:Vec3,distance:number){
 const dir=new Vector3().copy(camera.direction).normalize();
 const depth=new Vector3().copy(at).sub(camera.origin).dot(dir);
 return new Vector3().copy(camera.origin).addScaledVector(dir,depth+distance);
}

const faces=['front','left','back','right'] as const;
type Rotation={x:number;y:number;z:number;w:number};
const vehicleHeading=(q:Rotation)=>Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y));
export function pillionClipForFace(face:DriveByFace){return pillionClips[faces.indexOf(face)];}
type PassengerBlock='drivebys'|'bike_dbz'|'quad_dbz';
export interface PassengerAim {
 block:PassengerBlock;clip:string;key:string;face:DriveByFace;
}
/** PlayerTarget (0x61f5c0) uses the raw camera forward, independent of
 * the crosshair. Only the seat in a car selects a left/right clip bank. */
export function passengerAimClip(block:PassengerBlock,right:boolean,q:Rotation,front:Vec3):PassengerAim|undefined{
 const heading=vehicleHeading(q);
 const sector=aimSector(heading,Math.atan2(-front.x,-front.z)),face=faces[sector];
 if(!face)return;
 const clip=block==='drivebys'?scriptDriveByCarClip({side:right?'right':'left',aimSide:face}):pillionClips[sector];
 // NativeCharacter caches by name. Both rear-seat blocks reuse the same
 // clip names with different bone tracks, even within one character's ride history.
 return {block,clip,key:block==='quad_dbz'?'quad_dbz:'+clip:clip,face};
}

const radians=Math.PI/180;
export type PassengerTorso={heading:number;side:boolean;yaw:number;pitch:number};
/** AimGun (0x620420–5a4) subtracts the direction already supplied by
 * the gesture. Only motorcycles compensate pitch for bike lean and grade.
 * CPedIK measures pitch down from the horizontal. */
export function stepPassengerTorso(prev:PassengerTorso|undefined,pose:Pick<PassengerAim,'block'|'face'>,origin:Vec3,shoulderY:number,target:Vec3,q:Rotation,lean:number):PassengerTorso{
 const dx=target.x-origin.x,dz=target.z-origin.z,heading=vehicleHeading(q);
 const angle=angleDelta(heading,Math.atan2(-dx,-dz));
 const {face}=pose;
 const offset=face==='left'?Math.PI/2:face==='right'?-Math.PI/2:face==='back'?Math.PI:0;
 const yaw=angleDelta(offset,angle);
 let pitch=0;
 if(pose.block==='bike_dbz'){
  const up=2*(q.w*q.x-q.y*q.z);
  pitch=Math.atan2(shoulderY-target.y,Math.hypot(dx,dz))+Math.sin(angle)*lean+Math.cos(angle)*Math.asin(clamp(up,-1,1));
  if(face==='left'||face==='back')pitch=-pitch;
 }
 // PointGunInDirection uses the incremental MoveLimb, once per game frame.
 const move=(value=0,to:number,step:number,min:number,max:number)=>
  clamp(value+clamp(to-value,-step*radians,step*radians),min*radians,max*radians);
 const t=TORSO_INFO;
 return {heading,side:face==='left'||face==='right',
  yaw:move(prev?.yaw,yaw,t.yawStep,t.minYaw,t.maxYaw),
  pitch:move(prev?.pitch,pitch,t.pitchStep,t.minPitch,t.maxPitch)};
}

const f=Math.fround,HOLD=f(.2667),FIRE=f(.3),END=f(.4333);
// The previous clip can be another window. Fade back to the actual
// seated pose, never to a captured frame of the previous firing pose.
export function passengerGunMotion(d:{returnDuration?:number;poseBlend?:number;torso?:PassengerTorso},seat:string,animation?:import('../assets/ifp').NativeAnimation){
 return d.returnDuration
  ?{blend:1,overlay:{clip:seat,animation,amount:1-(d.poseBlend??1)}}
  :{blend:d.poseBlend,passengerTorso:d.torso};
}
/** FinishAnimGangDriveByCB deletes the association after the tail of
 * the seated clip and its 4/s fade. Never wrap through the fire marker. */
export function passengerReturn(seconds:number,blend:number,dt:number,duration:number){
 if(seconds>=duration)return {seconds:duration,blend:Math.max(0,f(blend-4*dt))};
 return {seconds:Math.min(duration,f(seconds+f(dt))),blend:Math.min(1,f(blend+4*dt))};
}
/** CTaskSimpleGangDriveBy::ManageAnim and ProcessPed. The player's
 * command comes from GetWeapon, independent of the AI burst timer. */
export class PlayerPassengerDriveBy {
 pose?:PassengerAim;
 torso?:PassengerTorso;
 seconds=0;
 blend=0;
 private phase:'aim'|'fire'|'return'='aim';
 private tap=false;
 constructor(readonly block:PassengerBlock,readonly right:boolean){}
 get returning(){return this.phase==='return';}
 get aiming(){return this.blend>.5||this.seconds===HOLD;}
 step(dt:number,pose:PassengerAim|undefined,held:boolean,pressed:boolean,reloading=false,duration=50/60){
  // A short touch may finish between simulation steps or while the IFP
  // streams. Keep one press for the next loop, never a queue of rounds.
  if(pressed&&this.phase==='aim')this.tap=true;
  if(!pose)return false;
  if(this.pose?.key!==pose.key){
   // A new association consumes the command and plays in from zero.
   // A turn starts paused at the aim frame (0x61ed38–0x61ed68).
   this.seconds=this.pose?HOLD:0;
   this.phase=!this.pose&&(held||this.tap)?'fire':'aim';
   if(this.phase==='fire')this.tap=false;
   this.pose=pose;
   this.blend=0;
  }
  const before=this.seconds,advance=f(before+f(dt));
  if(this.phase==='return'){
   // Flags 28. Let the clip finish, then fade it at 4/s. The task
   // can blend a fresh association after deletion (0x620754).
   const tail=passengerReturn(before,this.blend,dt,duration);
   this.seconds=tail.seconds;this.blend=tail.blend;
   if(!this.blend){this.pose=undefined;this.phase='aim';}
   return false;
  }
  this.blend=Math.min(1,f(this.blend+4*dt));
  if(this.phase==='aim'){
   this.seconds=Math.min(HOLD,advance);
   if(this.blend>f(.9)&&this.seconds===HOLD&&(held||this.tap)){
    this.phase='fire';
    this.tap=false;
   }
   return false;
  }
  this.seconds=advance;
  const marker=this.blend>f(.9)&&before<=FIRE&&advance>FIRE;
  if(advance>END){
   // A reload in progress skips the rewind (0x61f208–238). A
   // player's GetWeapon replaces the separate AI hold immediately.
   if(reloading)this.phase='return';
   else{this.seconds=HOLD;this.phase=held?'fire':'aim';}
  }
  return marker;
 }
 /** A pad lock must discard any input that might fire after unlock. */
 suppress(){
  this.tap=false;
  if(this.phase==='fire'){this.phase='aim';this.seconds=Math.min(this.seconds,HOLD);}
 }
}
