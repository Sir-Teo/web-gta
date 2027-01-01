import {exitCheckSeconds} from './nativeVehicleExitSpeed';
import {vehicleLinearVelocity} from './nativeFrozenVehicle';
import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {CarExitSpace,type ExitSurface} from './nativeCarExit';
import {crawlOutSide} from '../vehicle/nativeCarUpsideDown';
import {LINE_UP_SECONDS,steeringQuitsEntry} from '../vehicle/entry';
import {exitHeightWeight} from '../vehicle/nativeExitLineUp';
import type {NativeAnimation} from '../assets/ifp';
import {rootMotion} from '../animation/rootMotion';
import {VEHICLE_ANIM} from '../assets/vehicleAnimGroups';
import type {VehicleAnimationLibrary} from '../assets/vehicleAnimations';
import {clipRootEnd} from './CarEntry';
import type {Simulation} from './Simulation';
import type {WorldBike} from './WorldBike';
const rotate=(q:{x:number;y:number;z:number;w:number},v:V3)=>new Vector3(v.x,v.y,v.z).applyQuaternion(q as never);
type V3={x:number;y:number;z:number};
export type BikeSide='left'|'right';
export type BikeMountPhase='pullout'|'pickUp'|'mount'|'getOff'|'forceOut'|'waitClips'|'waitSlow'|'jumpOff'|'jacked';
/** CTaskSimpleCarJumpOut for bikes: the ped is set out at 0.35 s and carried by the bike's speed until 0.7333 s. */
export const BIKE_JUMP_SET_OUT=.35,BIKE_JUMP_CARRY=44/60;
const f=Math.fround;
const units=(perSecond:number)=>f(perSecond/50);

/** 0x64d474–5fc. Test the entrant in the bike's forward cone using
 * the horizontal forward vector, independently of the rendered lean. */
export function bikeFrontAngle(dx:number,dz:number,forward:Pick<V3,'x'|'z'>,rightY:number){
 if(Math.abs(f(rightY))>=f(.1))return false;
 const across=f(f(dx*forward.z)-f(dz*forward.x)),along=f(f(dx*forward.x)+f(dz*forward.z));
 return along>0&&Math.abs(f(Math.atan2(across,along)))<f(Math.PI/6);
}
const planarSquared=(v:V3)=>{
 const x=units(v.x),z=units(v.z);
 return f(x*x+f(z*z));
};
/** CBmx::ProcessAI (0x6be4c0). The parked brake uses all three
 * axes, unlike the approach task's horizontal speed limit. */
export function bmxMountHandbrake(v:V3){
 const y=units(v.y);
 return f(y*y+planarSquared(v))<f(.01);
}
/** CVehicle::CanPedStepOutCar (Android 0x6dca3c). Compare in native
 * float units per frame. Renderer Y is the vertical axis. */
export function bikeCanStepOut(v:V3,w:V3){
 const y=units(w.y);
 return f(Math.sqrt(planarSquared(v)))<=f(.01)&&Math.abs(units(v.y))<=f(.05)&&
  f(y*y+planarSquared(w))<=f(.0004);
}
/** CanPedJumpOutCar (0x6dcb70). Only a bike driver with a passenger
 * is barred by occupancy. CQuadBike uses automobile speed limits. */
export function bikeCanJumpOut(v:V3,pillion:boolean,quad=false,tippedAfterCrash=false){
 const speed=planarSquared(v);
 return quad?speed>=f(.1)&&(tippedAfterCrash||speed<=f(.5)):!pillion&&speed>=f(.07);
}
interface ClipUse{key:string;clip:NativeAnimation}
/** The walking actor keeps this task until the seat claim commits. The two
 * clips share one door even if the bike rolls during the pickup. */
export interface BikeEntry{
 bike:WorldBike;side:BikeSide;rear:boolean;front?:boolean;phase:'pullout'|'pickUp'|'mount';time:number;pulledOccupant?:boolean;quitAfterPullout?:boolean;
 clip:ClipUse;mount:ClipUse;offset:{x:number;z:number};
}
/** CTaskComplexEnterCar checks planar speed at the door and again
 * after pickup. Players get a 10 m/s limit, NPCs get 5 m/s. */
export function bikeTooFastToBoard(bike:{body:{linvel():V3}},player=true){
 return f(Math.sqrt(planarSquared(vehicleLinearVelocity(bike.body))))>f(player ? .2 : .1);
}
/** Lying past 30° either way (|right.z| ≥ 0.5) or upside down (up.z ≤ 0), as TaskComplexEnterCar tests a bike. */
export function bikeLying(bike:{body:{rotation():{x:number;y:number;z:number;w:number}};overBalanced?:()=>boolean}){
 const q=bike.body.rotation();
 return Math.abs(rotate(q,{x:1,y:0,z:0}).y)>=.5||rotate(q,{x:0,y:1,z:0}).y<=0||!!bike.overBalanced?.();
}
/** CBike::GetCorrectedWorldDoorPosition: the approach keeps pitch but uses an unrolled basis. */
export function bikeDoorApproachPoint(position:V3,rotation:{x:number;y:number;z:number;w:number},local:V3,boundsMax:V3){
 const forward=rotate(rotation,{x:0,y:0,z:-1});
 const right=forward.clone().cross(new Vector3(0,1,0)),up=right.clone().cross(forward);
 const lean=rotate(rotation,{x:0,y:1,z:0}).dot(right)*Math.max(0,boundsMax.z-boundsMax.x);
 return new Vector3(position.x,position.y,position.z)
  .addScaledVector(forward,local.y).addScaledVector(right,local.x+lean).addScaledVector(up,local.z);
}
type CrawlPose={position:V3;heading:number};
interface ScriptDismount {
 rear:boolean;
 stillSeated():boolean;
 place(foot:V3,heading:number,velocity?:V3):void;
 finish():void;
}
interface ScriptBikeJacked {
 rear:boolean;
 secondFall?:boolean;
 stillSeated():boolean;
 release(clip:string):void;
 finish():void;
}
type OpenerTime=()=>number|undefined;
/** Start the rider's 826 only after the opener has reached the
 * selected door and acquired the matching clip. */
export interface OccupiedBikeSeat {
 pull(opener:OpenerTime):boolean;
}
/** Both rear doors share one reservation through the end of an exit. */
export type BikePassengerEntry=OccupiedBikeSeat|'busy'|0;
export type BikeDriverEntry=OccupiedBikeSeat|'driver';
// The player and walking script actors share the entry sequence.
// The player's leave, roll-off and jack tasks also use this controller.
export class BikeMount {
 private entry?:BikeEntry&{seatPlayer:()=>void};
 bike?:WorldBike;phase?:BikeMountPhase;side:BikeSide='left';time=0;message?:string;
 private setOut=false;private jumpSpeed=0;
 private crawl?:CrawlPose&ClipUse;
 private script?:ScriptDismount;
 private jack?:{opener?:OpenerTime;rear:boolean;secondFall:boolean;lieMs?:number;task?:ScriptBikeJacked;hit:ClipUse};
 private rearJump=false;
 private get rear(){return this.entry?.rear??this.jack?.rear??this.script?.rear??(this.passengerExiting||this.rearJump);}
 /** A seat is free in CVehicle after JumpOut sets the ped out, but
  * LeaveCar holds both side flags for that row until its destructor
  * (0x63a65c, 0x63f410). The other saddle has independent flags. */
 reservesExit(bike:WorldBike,seat:'driver'|number){
  return this.bike===bike&&(this.phase==='getOff'||this.phase==='jumpOff'||this.phase==='forceOut')&&
   (this.rear?seat===0:seat==='driver');
 }
 private passengerRelease?:()=>void;
 private readonly clipLoads=new WeakMap<WorldBike,'pending'|'settled'>();
 private waitingJump=false;
 exitSurface?:ExitSurface;
 nearestExitNode?:(at:V3)=>V3|undefined;
 get passengerExiting(){return !!this.passengerRelease||!!(this.jack?.rear&&!this.jack.task);}
 constructor(private sim:Simulation,readonly clips:VehicleAnimationLibrary){}
 get active(){return this.phase!==undefined;}
 get entering(){return this.phase==='pullout'||this.phase==='pickUp'||this.phase==='mount';}
 driverEntry?:(bike:WorldBike,front:boolean)=>BikeDriverEntry|undefined;
 releaseDriver?:(bike:WorldBike)=>boolean;
 get pullingPillion(){return !!this.entry?.rear&&!!this.entry.pulledOccupant;}
 reservesEntry(bike:WorldBike,seat:'driver'|number){
  return this.entry?.bike===bike&&(this.entry.rear?seat===0:seat==='driver');
 }
 /** The mount task owns the entity: the on-foot controller does not move it. */
 get pinned(){return this.entering||this.phase==='getOff'||this.phase==='forceOut'||this.phase==='jumpOff'&&!this.setOut;}
 get rolling(){return this.phase==='jumpOff'&&this.setOut;}
 /** Request the bike's clips and report whether its animation group is ready. */
 ready(bike:WorldBike,request=true){
  const group=bike.assets.animGroup;
  if(!group)return false;
  if(this.clips.loaded(group))return true;
  if(request)void this.clips.load(group).catch(()=>{});
  return false;
 }
 /** Keep an accepted entry or exit while its IFP streams. A completion only
  * changes availability, never the task or the current rider. */
 prepareClips(bike:WorldBike,retry=false){
  const group=bike.assets.animGroup;
  if(!group)return true;
  if(this.clips.loaded(group)){this.clipLoads.delete(bike);return true;}
  const state=this.clipLoads.get(bike);
  if(state==='pending')return false;
  if(state==='settled'&&!retry)return true;
  this.clipLoads.set(bike,'pending');
  const settled=()=>{this.clipLoads.set(bike,'settled');};
  void this.clips.load(group).then(settled,settled);
  return false;
 }
 private slot(bike:WorldBike,slot:number):ClipUse|undefined{const group=bike.assets.animGroup,found=group&&this.clips.slot(group,slot);return found?{key:found.key,clip:found.clip}:undefined;}
 private sideClip(bike:WorldBike,left:number,right:number,side=this.side){return this.slot(bike,side==='left'?left:right);}
 pulloutClip(bike:WorldBike,side:BikeSide):ClipUse|undefined{
  const key=side==='left'?'bike_elbowl':'bike_elbowr';
  const slot=this.sideClip(bike,VEHICLE_ANIM.pulloutLHS,VEHICLE_ANIM.pulloutRHS,side);
  if(slot?.key===key)return slot;
  const clip=this.clips.ped(key);return clip?{key,clip}:undefined;
 }
 /** The side point in the bike's native model space: the seat less the jump-on clip's final root key. */
 sidePoint(bike:WorldBike,side:BikeSide):V3|undefined{
  const seat=bike.seat(),on=this.sideClip(bike,VEHICLE_ANIM.getinLHS,VEHICLE_ANIM.getinRHS,side);if(!seat||!on)return;
  const end=clipRootEnd(on.clip);return {x:seat.x-end.x,y:seat.y-end.y,z:seat.z-end.z};
 }
 worldPoint(bike:WorldBike,local:V3){
  const q=bike.body.rotation(),p=bike.body.translation(),v=new Vector3(local.x,local.z,-local.y).applyQuaternion(q as unknown as import('three').Quaternion);
  return v.add(new Vector3(p.x,p.y,p.z));
 }
 /** GetNearestCarDoor tries the closer side first, but can use the other if it has no room. */
 scriptDoor(bike:WorldBike,seat:V3,from:{x:number;z:number},object:(c:RAPIER.Collider)=>boolean,vehicle:(c:RAPIER.Collider)=>boolean,rear=false){
  const {world}=this.sim,body=bike.body,q=body.rotation(),flags=RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
  const upsideDown=rotate(q,{x:0,y:1,z:0}).y<0?.5:0;
  const route=this.driverApproach(bike,seat,from,(side,at)=>{
   const saddle=this.worldPoint(bike,{...seat,x:side==='left'?-seat.x:seat.x});
   saddle.y+=upsideDown;
   const line=at.clone().add(new Vector3(0,.2+upsideDown,0)).sub(saddle),length=line.length();
   if(length>0&&world.castRay(new RAPIER.Ray(saddle,line.divideScalar(length)),length,true,flags,undefined,undefined,body,object))return false;
   const probe=at.clone();probe.y+=.55+upsideDown;
   if(world.intersectionWithShape(probe,{x:0,y:0,z:0,w:1},new RAPIER.Ball(.35),flags,undefined,undefined,body,c=>object(c)||vehicle(c)))return false;
   if(world.castRay(new RAPIER.Ray(probe,{x:0,y:1,z:0}),.6,true,flags,undefined,undefined,body,object))return false;
   return !!world.castRay(new RAPIER.Ray(probe,{x:0,y:-1,z:0}),1000,true,flags,undefined,undefined,body,object);
  },rear);
  if(route)return {x:route.at.x,y:route.at.y,z:route.at.z,side:route.side};
 }
 driverApproach(bike:WorldBike,seat:V3,from:{x:number;z:number},clear?:(side:BikeSide,at:Vector3)=>boolean,rear=false){
  const body=bike.body,q=body.rotation(),p=body.translation();
  // Equal distances favor driver right (0x64d738) and pillion left
  // (0x64c750). The opposite side remains available if one is blocked.
  const sides:BikeSide[]=rear?['left','right']:['right','left'];
  const points=sides.map(side=>{
   const local=this.dragPoint(bike,side,rear)??{...seat,x:seat.x+(side==='left'?-1:1)};
   return {side,at:bike.quad?this.worldPoint(bike,local):bikeDoorApproachPoint(p,q,local,bike.nativeBody.boundsMax)};
  });
  const distance=({at}:typeof points[number])=>(at.x-from.x)**2+(at.z-from.z)**2;
  points.sort((a,b)=>distance(a)-distance(b));
  const space=new CarExitSpace(this.sim,bike,this.exitSurface);
  return points.find(({side,at})=>clear?clear(side,at):space.clear(side==='left'?0:1,at));
 }
 /** Door 18 uses the full chassis and the kick clip's final root.
  * Its approach and line-up use different root signs (0x64d0b8, 0x650040). */
 private kickPoint(bike:WorldBike,lineUp:boolean){
  const clip=this.slot(bike,VEHICLE_ANIM.getinBike),seat=bike.seat();
  if(!seat||!clip)return;
  const end=clipRootEnd(clip.clip),sign=lineUp?1:-1;
  return this.worldPoint(bike,{x:seat.x+sign*end.x,y:seat.y+end.y,z:seat.z+sign*end.z});
 }
 frontDoor(bike:WorldBike,from:Pick<V3,'x'|'z'>){
  if(!bike.motorbike||!this.ready(bike,false))return;
  const q=bike.body.rotation(),p=bike.body.translation();
  if(!bikeFrontAngle(f(from.x-p.x),f(from.z-p.z),rotate(q,{x:0,y:0,z:-1}),2*(q.x*q.y+q.w*q.z)))return;
  const at=this.kickPoint(bike,false);
  if(at&&new CarExitSpace(this.sim,bike,this.exitSurface).clear(0,at))return at;
 }
 private ground(point:V3,bike:WorldBike){
  const hit=this.sim.world.castRay(new RAPIER.Ray({x:point.x,y:point.y+1.5,z:point.z},{x:0,y:-1,z:0}),6,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,bike.body);
  return hit?point.y+1.5-hit.timeOfImpact:undefined;
 }
 /** Standing room at a side point: ground under it and no overlap for the standing capsule. */
 private room(bike:WorldBike,side:BikeSide){
  const world=this.exitPoint(bike,side,false,1,true);if(!world)return;
  const ground=this.ground(world,bike);if(ground===undefined)return;
  if(this.sim.world.intersectionWithShape({x:world.x,y:ground+.95,z:world.z},{x:0,y:0,z:0,w:1},new RAPIER.Capsule(.55,.3),undefined,undefined,this.sim.playerCollider,bike.body))return undefined;
  return world;
 }
 /** Choose the nearest unrolled door with room, keeping it even if the
  * lean changes sign before the jump-on. */
 mount(bike:WorldBike,front=false){
  if(this.phase||this.sim.player.health<=0||this.sim.knockdown>0||!this.ready(bike)||bikeTooFastToBoard(bike))return false;
  const occupant=this.driverEntry?this.driverEntry(bike,front):bike.hasDriver?undefined:'driver';
  if(!occupant)return false;
  const p=this.sim.player.position;
  const sides=front?[{side:'right' as const,d:0}]:(['right','left'] as const).flatMap(side=>{
   const at=this.room(bike,side);
   return at?[{side,d:(at.x-p.x)**2+(at.z-p.z)**2}]:[];
  }).sort((a,b)=>a.d-b.d);
  for(const {side} of sides){
   const entry=this.makeEntry(bike,side,p,false,front);
   if(!entry)continue;
   if(occupant!=='driver'&&!this.beginPullout(entry,occupant,()=>this.entry===entry))return false;
   this.beginPlayerEntry(entry,()=>bike.finishEnter());
   return true;
  }
  this.message='No room beside the bike.';return false;
 }
 /** The scripted rear seat uses its own 807 clip and 811 callback.
  * It must never run the driver's 812 handoff or release the driver. */
 mountPassenger(bike:WorldBike,side:BikeSide,seatPlayer:()=>void,occupant?:OccupiedBikeSeat){
  if(this.active||this.sim.player.health<=0||this.sim.knockdown>0||bike.disposed||bike.wrecked||
    bike.playersVehicle||!bike.backSeat()||bikeTooFastToBoard(bike))return 'failed';
  const entry=this.makeEntry(bike,side,this.sim.player.position,true);
  if(!entry)return occupant?'failed':'missingClip';
  if(occupant&&!this.beginPullout(entry,occupant,()=>this.entry===entry))return 'failed';
  this.beginPlayerEntry(entry,seatPlayer);
  return 'started';
 }
 private beginPlayerEntry(entry:BikeEntry,seatPlayer:()=>void){
  this.bike=entry.bike;this.side=entry.side;this.entry=Object.assign(entry,{seatPlayer});this.begin(entry.phase);
  this.sim.playerCollider.setEnabled(false);this.pinEntry(entry);
 }
 /** Task 820 plays through even if the victim leaves before the final key. */
 beginPullout(entry:BikeEntry,occupant:OccupiedBikeSeat,active:()=>boolean){
  // A kick (363) is itself the opener for 826. It omits 820.
  const clip=entry.front?entry.mount:this.pulloutClip(entry.bike,entry.side);
  if(!clip||!occupant.pull(()=>active()&&entry.clip===clip?entry.time:undefined))return false;
  if(!entry.front)entry.phase='pullout';
  entry.pulledOccupant=true;entry.clip=clip;
  return true;
 }
 /** 0x64e424 and 0x635a3c. A player can give up the seat during
  * the elbow, but the opener and victim still play through the hit. */
 checkPulloutInput(x:number,y:number,cameraYaw:number,meleeJustDown:boolean,fire=false){
  const entry=this.entry;
  if(entry?.phase!=='pullout'||entry.quitAfterPullout||entry.bike.disposed)return;
  const inward=entry.bike.heading()+(entry.side==='left'?-Math.PI/2:Math.PI/2);
  if(fire||meleeJustDown||steeringQuitsEntry(x,y,cameraYaw,inward,Infinity))entry.quitAfterPullout=true;
 }
 /** CTaskSimpleBikeJacked (826) holds the saddle through the hit clip. */
 jacked(bike:WorldBike,opener?:OpenerTime,rear=false,secondFall=rear,lieMs?:number){
  if(rear?bike.playerPassengerSeat!==1:!bike.occupied)return false;
  return this.beginJack(bike,opener,rear,secondFall,lieMs);
 }
 jackedScripted(bike:WorldBike,opener:OpenerTime,task:ScriptBikeJacked){
  return this.beginJack(bike,opener,task.rear,task.secondFall??task.rear,undefined,task);
 }
 private beginJack(bike:WorldBike,opener:OpenerTime|undefined,rear:boolean,secondFall:boolean,lieMs?:number,task?:ScriptBikeJacked){
  if(this.active||bike.disposed||bike.wrecked)return false;
  const hit=this.hitClip(bike);if(!hit)return false;
  this.jack={opener,rear,secondFall,lieMs,task,hit};
  this.bike=bike;this.begin('jacked');return true;
 }
 private hitClip(bike:WorldBike):ClipUse|undefined{
  const prefix=bike.assets.vehicle.animation;if(!prefix)return undefined;
  // Ride-group ID 201 aliases Still on bicycles and Ride on quads (0x858aa8–0x858c68).
  const block=prefix.toLowerCase();
  const key=block==='wayfarer'?'wf_hit':block==='quad'?'quad_ride':
   ['bmx','mtb','choppa'].includes(block)?`${block}_still`:`${block}_hit`;
  const clip=this.clips.peek(prefix,key);return clip?{key,clip}:undefined;
 }
 /** CTaskComplexLeaveCar for the rider: step off, tumble off the back at speed, or wait for speed on a scripted leave. */
 dismount(bike:WorldBike,mode:'manual'|'script'|'immediate'='manual'){
  if(this.phase||this.sim.player.health<=0||!bike.occupied||bike.disposed||bike.wrecked)return false;
  const step=bike.canStepOut(),jump=!step&&(mode==='immediate'||bike.canJumpOut());
  if(!step&&!jump&&mode==='manual')return false;
  this.bike=bike;
  const ready=this.prepareClips(bike,true);
  if(!step&&!jump){this.begin('waitSlow');return true;}
  if(!ready){this.waitingJump=jump;this.begin('waitClips');return true;}
  return jump?this.beginJumpOff(bike):this.beginGetOff(bike);
 }
 /** ComputeTargetDoorToExit chooses front-left 10 for the driver
  * and rear-left 11 for the pillion. Both sides use the left
  * entry offset, even with an RHS clip name (0x64e2ec, 0x650124). */
 dragPoint(bike:WorldBike,side:BikeSide,rear=false){
  if(!this.slot(bike,VEHICLE_ANIM.getinLHS))return;
  return this.localExitPoint(bike,side,rear,1,true);
 }
 private localExitPoint(bike:WorldBike,side:BikeSide,rear:boolean,progress:number,clearance:boolean){
  const seat=rear?bike.backSeat():bike.seat();if(!seat)return;
  const clip=this.slot(bike,rear&&!clearance?VEHICLE_ANIM.getinRearLHS:VEHICLE_ANIM.getinLHS);
  const end=clip?clipRootEnd(clip.clip):{x:0,y:0,z:0};
  const offset=end.x+progress*(clearance&&!bike.quad?0:bike.assets.handling.values.seatOffset);
  // Clearance subtracts from the unmirrored dummy (0x64d130).
  // This differs from line-up by .78 mm on the Sanchez.
  const x=side==='right'?seat.x+offset:(clearance&&!bike.quad?seat.x:-seat.x)-offset;
  return {x,y:seat.y-end.y,z:seat.z-end.z};
 }
 exitPoint(bike:WorldBike,side:BikeSide,rear:boolean,progress=1,clearance=false){
  const local=this.localExitPoint(bike,side,rear,progress,clearance);if(!local)return;
  return bike.quad?this.worldPoint(bike,local):bikeDoorApproachPoint(bike.body.translation(),bike.body.rotation(),local,bike.nativeBody.boundsMax);
 }
 passengerDoorPoint(bike:WorldBike,side:BikeSide,progress=1){return this.exitPoint(bike,side,true,progress);}
 private exitDoor(side:BikeSide){
  return this.rear?(side==='left'?2:3):(side==='left'?0:1);
 }
 private exitFoot(bike:WorldBike,side:BikeSide,force=false){
  const space=new CarExitSpace(this.sim,bike,this.exitSurface),rear=this.rear;
  const seat=(rear?bike.backSeat():bike.seat())!,point=this.exitPoint(bike,side,rear)!;
  if(!force){
   const foot={...point,y:(space.ground(point)??point.y-1)+.03},origin={...foot,y:foot.y+1};
   if(!space.obstructed(origin)){
    if(!space.occupiedLanding(origin))return foot;
    const other=space.besideWalker(foot);if(other)return other;
   }
  }
  const other=!bike.quad&&side==='left'?this.exitPoint(bike,'right',rear):undefined;
  return space.forcedFoot(this.exitDoor(side),point,seat,this.nearestExitNode??this.sim.nearestPedNode,other);
 }
 /** Each scripted rider owns a separate task. The shared animation
  * library may finish loading after the seat has changed hands. */
 dismountScripted(bike:WorldBike,jump:boolean,task:ScriptDismount){
  if(this.active||bike.disposed||bike.wrecked||!(task.rear?bike.backSeat():bike.seat()))return false;
  this.bike=bike;this.script=task;
  if(!this.prepareClips(bike,true)){this.waitingJump=jump;this.begin('waitClips');return true;}
  return jump?this.beginJumpOff(bike):this.beginGetOff(bike);
 }
 dismountPassenger(bike:WorldBike,jump:boolean,release:()=>void){
  if(this.passengerExiting)return this.bike===bike;
  if(this.active||this.sim.player.health<=0||bike.disposed||bike.wrecked||bike.playerPassengerSeat!==1||!bike.backSeat())return false;
  if(!this.prepareClips(bike))return false;
  this.bike=bike;this.passengerRelease=release;
  return jump?this.beginJumpOff(bike):this.beginGetOff(bike);
 }
 private setOutAt(bike:WorldBike,foot:V3){
  if(this.script){
   const q=bike.body.rotation(),jump=this.rolling;
   const inverted=jump&&1-2*(q.x*q.x+q.z*q.z)<0;
   this.script.place(foot,this.crawl?.heading??bike.heading()+(inverted?Math.PI:0),jump?vehicleLinearVelocity(bike.body):undefined);
   return;
  }
  const release=this.passengerRelease;
  if(!release){bike.finishExit(foot);this.sim.player.heading=this.crawl?.heading??bike.heading();return;}
  this.rearJump=this.rolling;this.passengerRelease=undefined;
  bike.setPlayerOutAsPassenger(foot,this.crawl?.heading??bike.heading());release();
 }
 /** CTaskSimplePickUpBike::StartAnim uses the high clip on the side the bike leans away from. */
 private pickUpClip(bike:WorldBike,side=this.side){const rightZ=rotate(bike.body.rotation(),{x:1,y:0,z:0}).y;
  return side==='left'?this.slot(bike,rightZ<=0?VEHICLE_ANIM.alignHiLHS:VEHICLE_ANIM.alignLHS):this.slot(bike,rightZ>=0?VEHICLE_ANIM.alignHiRHS:VEHICLE_ANIM.alignRHS);}
 makeEntry(bike:WorldBike,side:BikeSide,from:V3,rear:boolean,front=false):BikeEntry|undefined{
  const mount=front?this.slot(bike,VEHICLE_ANIM.getinBike):rear?this.sideClip(bike,VEHICLE_ANIM.getinRearLHS,VEHICLE_ANIM.getinRearRHS,side):
   this.sideClip(bike,VEHICLE_ANIM.getinLHS,VEHICLE_ANIM.getinRHS,side);
  const at=front?this.kickPoint(bike,true):this.exitPoint(bike,side,rear);
  if(!mount||!at)return;
  const pickup=!front&&!bike.quad&&!bike.hasDriver&&bikeLying(bike)?this.pickUpClip(bike,side):undefined;
  return {bike,side,rear,front,phase:pickup?'pickUp':'mount',time:0,clip:pickup??mount,mount,offset:{x:from.x-at.x,z:from.z-at.z}};
 }
 /** 804 raises the bike while its animation is still playing. 807 then
  * advances to the end of the jump-on before releasing the foot actor. */
 stepEntry(task:BikeEntry,dt:number,player=false){
  const {bike,clip}=task,previous=task.time;
  task.time+=dt;
  const done=f(task.time)>=f(clip.clip.duration);
  if(task.phase==='mount'){
   bike.stepMount(previous,dt);
   return done?'seated':'playing';
  }
  if(task.phase==='pullout'){
   if(!done)return 'playing';
   if(task.quitAfterPullout)return 'quit';
  }else{
   this.liftBike(bike,previous,task.time,dt);
   if(!done)return 'playing';
   if(bikeTooFastToBoard(bike,player))return 'fall';
  }
  task.phase='mount';task.time=0;task.clip=task.mount;task.offset={x:0,z:0};
  return 'playing';
 }
 private liftBike(bike:WorldBike,previous:number,time:number,dt:number){
  if(time<=.4667)return;
  if(previous<=.4667&&bike.overBalanced())bike.recoverVerticalBike();
  bike.stepMount(0,dt);
 }
 private begin(phase:BikeMountPhase){this.phase=phase;this.time=0;this.setOut=false;this.message=undefined;}
 private beginGetOff(bike:WorldBike){
  const space=new CarExitSpace(this.sim,bike,this.exitSurface);
  for(const side of ['left','right'] as const){
   const point=this.exitPoint(bike,side,this.rear,1,true);
   if(!point||!space.clear(this.exitDoor(side),point))continue;
   this.side=side;this.begin('getOff');
   // ComputeAnimID 0x647390: a quad is automobile type 0. Both
   // upside-down animation IDs resolve to the same ped.ifp clip.
   if(bike.quad&&bike.upsideDownForCheck()){
    const q=bike.body.rotation(),rightY=2*(q.x*q.y+q.w*q.z);
    const clip=crawlOutSide(rightY,side==='left')&&this.clips.ped('CAR_crawloutRHS');
    if(clip){
     const at=this.exitPoint(bike,side,this.rear)!,c=bike.body.translation();
     const position={x:at.x,y:(space.ground(at)??at.y-1)+.03,z:at.z};
     this.crawl={position,heading:Math.atan2(at.z-c.z,c.x-at.x),clip,key:'car_crawloutrhs'};
    }
   }
   if(!this.clipFor()){this.setOutAt(bike,this.exitFoot(bike,side));this.finish();}
   return true;
  }
  // ForcePedOut waits for a tandem passenger's driver while the
  // opposite door flag is reserved (0x647e24). Drivers can leave.
  if(this.rear&&bike.hasDriver){this.side='left';this.begin('forceOut');return true;}
  this.setOutAt(bike,this.exitFoot(bike,'left',true));this.finish();return true;
 }
 private beginJumpOff(bike:WorldBike){
  if(!this.slot(bike,VEHICLE_ANIM.rolloutLHS))return this.beginGetOff(bike);
  const v=vehicleLinearVelocity(bike.body);this.jumpSpeed=Math.hypot(v.x,v.y,v.z)/50;this.side='left';this.begin('jumpOff');return true;
 }
 private finish(){
  const script=this.script??this.jack?.task;this.script=undefined;this.jack=undefined;this.crawl=undefined;this.passengerRelease=undefined;this.rearJump=false;
  this.phase=undefined;this.bike=undefined;this.time=0;this.setOut=false;this.entry=undefined;
  script?.finish();
 }
 /** Cancels whatever is running (a death, an arrest): the rider stays wherever the sequence left him. */
 abandon(){if(this.entering)this.sim.playerCollider.setEnabled(true);this.finish();}
 clipFor():ClipUse|undefined{
  const bike=this.bike;if(!bike||!this.phase)return;
  switch(this.phase){
   case 'pullout':case 'pickUp':case 'mount':return this.entry?.clip;
   case 'getOff':if(this.crawl)return this.crawl;
    return this.rear?this.sideClip(bike,VEHICLE_ANIM.getoutRearLHS,VEHICLE_ANIM.getoutRearRHS)
    :this.sideClip(bike,VEHICLE_ANIM.getoutLHS,VEHICLE_ANIM.getoutRHS);
   case 'jumpOff':return this.slot(bike,VEHICLE_ANIM.rolloutLHS);
   case 'jacked':return this.jack?.opener?undefined:this.jack?.hit;
   case 'waitClips':case 'forceOut':case 'waitSlow':return undefined;
  }
 }
 /** Every clip the sequence can play, for the renderer. */
 requiredClips(){
  const bike=this.bike;if(!bike)return {};
  const out:Record<string,NativeAnimation>={};
  for(const slot of [VEHICLE_ANIM.alignLHS,VEHICLE_ANIM.alignRHS,VEHICLE_ANIM.alignHiLHS,VEHICLE_ANIM.alignHiRHS,VEHICLE_ANIM.getinLHS,VEHICLE_ANIM.getinRHS,VEHICLE_ANIM.getinRearLHS,VEHICLE_ANIM.getinRearRHS,VEHICLE_ANIM.getoutLHS,VEHICLE_ANIM.getoutRHS,VEHICLE_ANIM.getoutRearLHS,VEHICLE_ANIM.getoutRearRHS,VEHICLE_ANIM.rolloutLHS]){const c=this.slot(bike,slot);if(c)out[c.key]=c.clip;}
  if(this.entry)out[this.entry.clip.key]=this.entry.clip.clip;
  if(this.crawl)out[this.crawl.key]=this.crawl.clip;
  const hit=this.hitClip(bike);if(hit)out[hit.key]=hit.clip;
  return out;
 }
 /** Offset the unrolled door from the actor's original position for
  * 600 ms. The final animation key supplies the rest of the movement. */
 entryPoint(entry:BikeEntry,seconds=entry.time){
  const {bike,side,rear,offset}=entry;
  const progress=entry.phase==='mount'?Math.min(1,seconds/entry.clip.clip.duration):0;
  const at=entry.front?this.kickPoint(bike,true):this.exitPoint(bike,side,rear,1-progress);
  if(!at)return;
  const weight=Math.max(0,1-seconds/LINE_UP_SECONDS);
  at.x+=offset.x*weight;at.z+=offset.z*weight;
  return at;
 }
 private pinEntry(entry:BikeEntry){
  const w=this.entryPoint(entry);if(!w)return;
  const {bike,side,time}=entry,player=this.sim.player,ground=this.ground(w,bike)??w.y-1;
  const q=bike.body.rotation(),invert=side==='right'&&1-2*(q.x*q.x+q.z*q.z)<=-.8;
  const delta=bike.heading()-(entry.front||invert?Math.PI:0)-player.heading;
  player.heading+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,time/LINE_UP_SECONDS);
  player.previous={...player.position};player.position={x:w.x,y:ground,z:w.z};player.speed=0;player.verticalSpeed=0;player.grounded=true;
  this.sim.playerBody.setTranslation({x:w.x,y:ground+.9,z:w.z},true);this.sim.playerBody.setNextKinematicTranslation({x:w.x,y:ground+.9,z:w.z});
 }
 /** Model rendering already includes CalculateLeanMatrix. Reconstruct
  * the same basis for the physics handoff between simulation ticks. */
 private rideFrame(bike:WorldBike){
  const rotation=new Quaternion().copy(bike.body.rotation()),position=new Vector3().copy(bike.body.translation());
  bike.applyLean(position,rotation);
  return {position,rotation};
 }
 private jumpOrigin(bike:WorldBike,time:number,frame=this.rideFrame(bike)){
  const seat=this.rear?bike.backSeat():bike.seat();
  const {rotation}=frame,position=frame.position.clone();
  if(seat)position.add(new Vector3(seat.x,seat.z,-seat.y).applyQuaternion(rotation));
  // FindZCoorForPed only lifts a low saddle. JumpOut uses time / .27,
  // even after .27 seconds (0x647ca0–d0).
  const floor=new CarExitSpace(this.sim,bike,this.exitSurface).ground(position);
  if(floor!==undefined&&floor+1>position.y)position.y+=(floor+1-position.y)*time/.27;
  return {position,floor};
 }
 private getOffOrigin(bike:WorldBike,progress:number){
  const world=this.exitPoint(bike,this.side,this.rear,progress)!;
  const groundAt=bike.quad?this.exitPoint(bike,this.side,this.rear)!:world;
  const ground=new CarExitSpace(this.sim,bike,this.exitSurface).ground(groundAt);
  if(ground===undefined)return world;
  // A low bike starts at the suspension's road height and reaches
  // the pavement over the full clip (0x64f440). Higher saddles and
  // quads follow the group's critical time.
  const standing=ground+1.03,low=!bike.quad&&standing>world.y;
  const initial=low?bike.body.translation().y-bike.frontRideHeight+1:world.y;
  const weight=exitHeightWeight(progress,low?1:bike.assets.animGroup!.times.getOut);
  world.y=standing+(initial-standing)*weight;
  return world;
 }
 /** Line the clip up with the selected saddle, then tilt the rider
  * onto the chassis as the jump finishes (0x64f5e4). Both the root
  * translation and rotation are relative to the rendered lean frame. */
 getInFrame(entry:BikeEntry,heading:number,seconds=entry.time){
  const {bike}=entry,progress=Math.min(1,seconds/entry.clip.clip.duration);
  const world=this.entryPoint(entry,seconds);if(!world)return;
  const ground=new CarExitSpace(this.sim,bike,this.exitSurface).ground(world);
  if(ground!==undefined){
   const standing=ground+1.03;
   const target=!bike.quad&&standing>world.y?bike.body.translation().y-bike.frontRideHeight+1:world.y;
   world.y=standing+(target-standing)*Math.min(1,progress*2);
  }
  const {position,rotation}=this.rideFrame(bike),inverse=rotation.invert();
  const at=world.sub(position).applyQuaternion(inverse);
  const upright=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),heading+Math.PI);
  const seated=new Quaternion().copy(bike.body.rotation());
  if(entry.front)seated.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI));
  return {local:{x:at.x,y:-at.z,z:at.y},localRotation:inverse.multiply(upright.slerp(seated,progress))};
 }
 private getOffFrame(bike:WorldBike,progress:number){
  const {position,rotation}=this.rideFrame(bike),inverse=rotation.invert();
  const offset=this.getOffOrigin(bike,progress).sub(position).applyQuaternion(inverse);
  // The rendered root already includes lean. GetOut slerps the
  // chassis before that lean toward the upright, desired yaw.
  const chassis=new Quaternion().copy(bike.body.rotation());
  const invertedRight=this.side==='right'&&1-2*(chassis.x**2+chassis.z**2)<=-.8;
  const upright=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),bike.heading()+(invertedRight?0:Math.PI));
  return {local:{x:offset.x,y:-offset.z,z:offset.y},localRotation:inverse.multiply(chassis.slerp(upright,progress))};
 }
 /** LeaveCar::MakeAbortable retains the selected door and the
  * current ped origin. SetPedOut repositions only on obstruction. */
 abortFoot(bike:WorldBike){
  if(bike!==this.bike||bike.disposed||this.rolling)return;
  const clip=this.clipFor();if(!clip)return;
  const at=this.crawl?{...this.crawl.position,y:this.crawl.position.y+1}:
   this.phase==='getOff'?this.getOffOrigin(bike,Math.min(1,this.time/clip.clip.duration)):
   this.phase==='jumpOff'?this.jumpOrigin(bike,this.time).position:undefined;
  if(!at)return;
  const blocked=new CarExitSpace(this.sim,bike,this.exitSurface).obstructed(at);
  return blocked?this.exitFoot(bike,this.side,true):{x:at.x,y:at.y-1,z:at.z};
 }
 flushExit(bike:WorldBike){
  const foot=this.abortFoot(bike);if(!foot)return false;
  this.setOutAt(bike,foot);
  this.finish();return true;
 }
 /** One fixed step. Returns the jump-off tumble's world motion once the rider is set out. */
 step(dt:number,arrested=false,heading?:number,gameFrameDue?:boolean):{x:number;z:number}|undefined{
  const bike=this.bike;if(!this.phase||!bike)return;
  // A bike deleted or cleared away under the mount or dismount ends it (its body is gone).
  if(bike.disposed&&!this.rolling){this.abandon();return;}
  if(this.phase==='jacked'){
   const jack=this.jack!;
   if(bike.wrecked||!(jack.task?jack.task.stillSeated():jack.rear?bike.playerPassengerSeat===1:bike.occupied)){this.finish();return;}
   if(!jack.task&&!jack.rear){bike.brake=true;bike.throttle=0;}
   // 0x64a260–2c0 waits for a live opener's elbow. A lost association
   // starts the hit immediately, and the opener is not sampled again.
   if(jack.opener){
    const elapsed=jack.opener();
    if(elapsed!==undefined&&f(elapsed)<=f(.3))return;
    jack.opener=undefined;
   }
   this.time+=dt;
   if(f(this.time)<f(jack.hit.clip.duration))return;
   if(jack.task){
    jack.task.release(jack.secondFall?'bike_fallr':'bike_fall_off');
    if(this.jack===jack)this.finish();
   }else{
    this.finish();bike.pulledOff(jack.rear,jack.secondFall,jack.lieMs);
   }
   return;
  }
  if(this.script){
   if(!this.rolling&&(bike.wrecked||!this.script.stillSeated())){this.abandon();return;}
  }else{
   if(bike.wrecked&&(this.passengerExiting||this.phase!=='jumpOff')){this.abandon();return;}
   // Recovery owns a seated rider. A voluntary exit must not detach them mid-fade.
   // A forced pull-off or a jump already clear of the saddle has its own motion.
   const leaving=this.phase==='waitClips'||this.phase==='waitSlow'||this.phase==='forceOut'||this.phase==='getOff'||this.phase==='jumpOff'&&!this.setOut;
   const interrupted=(this.entering||leaving)&&(this.sim.player.health<=0||arrested);
   if(interrupted||this.entering&&this.sim.knockdown>0){this.abandon();return;}
   // CTaskComplexLeaveCar::ControlSubTask winds the leave up once the rider is already out (a tip-over or knock-off).
   if(!this.entering&&!this.setOut&&(this.passengerExiting?bike.playerPassengerSeat!==1:!bike.occupied)){this.finish();return;}
  }
  if(this.entry){
   const result=this.stepEntry(this.entry,dt,true);
   if(result==='fall'||result==='quit'){this.abandon();return;}
   if(result==='seated'&&!this.entry.rear){
    if(this.releaseDriver?.(bike)===false||bike.hasDriver){this.abandon();return;}
   }
   this.phase=this.entry.phase;this.time=this.entry.time;this.pinEntry(this.entry);
   if(result==='seated'){
    const {seatPlayer}=this.entry;
    this.finish();seatPlayer();
   }
   return;
  }
  const clip=this.clipFor(),previous=this.time;this.time+=dt;
  const finished=!!clip&&Math.fround(this.time)>=Math.fround(clip.clip.duration);
  switch(this.phase){
   case 'waitClips':{
    if(this.prepareClips(bike)){
     if(this.waitingJump)this.beginJumpOff(bike);else this.beginGetOff(bike);
    }
    return;
   }
   case 'waitSlow':{
    bike.brake=true;bike.throttle=0;
    if(!this.prepareClips(bike))return;
    const elapsed=bike.quad?exitCheckSeconds(dt,gameFrameDue):dt;
    if(!elapsed)return;
    if(bike.canStepOut())this.beginGetOff(bike);else if(bike.canJumpOut(elapsed))this.beginJumpOff(bike);
    return;
   }
   case 'forceOut':{
    // This task retains the original reservation. Clearing a wall
    // cannot switch it back to GetOut (0x63aa68, 0x647e20).
    if(!bike.hasDriver){this.setOutAt(bike,this.exitFoot(bike,this.side,true));this.finish();}
    return;
   }
   case 'getOff':{
    if(!this.script&&!this.passengerExiting){bike.brake=true;bike.throttle=0;}
    if(finished||!clip){
     const foot=this.crawl?this.abortFoot(bike):undefined;
     this.setOutAt(bike,foot??this.exitFoot(bike,this.side));this.finish();
    }
    return;
   }
   case 'jumpOff':{
    // m_initialVehSpeed decays by 0.96^timeStep from the clip's start; the rider leaves the saddle at 0.35 s.
    if(!this.setOut){
     this.jumpSpeed*=Math.pow(.96,(Math.min(this.time,BIKE_JUMP_SET_OUT)-previous)*50);
     if(Math.fround(this.time)<=Math.fround(BIKE_JUMP_SET_OUT))return;
     this.setOut=true;
     // SetPedOut runs before the next SetPedPosition. Keep the last
     // seated height correction on the first detached tick.
     const {position:w,floor}=this.jumpOrigin(bike,previous);
     const foot={x:w.x,y:Math.max(floor??w.y-1,w.y-1),z:w.z};
     const space=new CarExitSpace(this.sim,bike,this.exitSurface);
     const scripted=!!this.script;
     this.setOutAt(bike,space.obstructed(w)?this.exitFoot(bike,this.side,true):foot);
     // The pedestrian takes over the clip on the next tick.
     if(scripted){
      this.jumpSpeed*=Math.pow(.96,(this.time-BIKE_JUMP_SET_OUT)*50);
      return;
     }
     const q=bike.body.rotation(),inverted=1-2*(q.x*q.x+q.z*q.z)<0;
     this.sim.player.heading=bike.heading()+(inverted?Math.PI:0);
     this.sim.inheritVehicleExitVelocity(vehicleLinearVelocity(bike.body));
     // CTaskSimpleCarJumpOut::ProcessPed: m_pEntityIgnoredCollision = the vehicle, as he leaves from its saddle.
     this.sim.ignoreVehicleOnJump(bike);
    }
    let forward=0;
    if(previous<BIKE_JUMP_CARRY){const to=Math.min(this.time,BIKE_JUMP_CARRY),from=Math.max(previous,BIKE_JUMP_SET_OUT),frames=Math.max(0,to-from)*50;this.jumpSpeed*=Math.pow(.96,frames);forward=this.jumpSpeed*frames;}
    const motion=clip?rootMotion(clip.clip,{track:clip.clip.tracks.findIndex(t=>t.boneId===0&&t.translations),axes:['x','y']}).delta(Math.max(previous,BIKE_JUMP_SET_OUT),Math.min(this.time,clip.clip.duration),false,new Vector3()):new Vector3();
    const h=heading??this.sim.player.heading,right={x:-Math.cos(h),z:Math.sin(h)},ahead={x:Math.sin(h),z:Math.cos(h)},along=forward+motion.y;
    if(finished||!clip)this.finish();
    return {x:right.x*motion.x+ahead.x*along,z:right.z*motion.x+ahead.z*along};
   }
  }
 }
 /** Render pose: bike space at the side point (the clip carries the body), or the world after the jump-off. */
 get extractedClips(){
  const jump=this.bike&&this.slot(this.bike,VEHICLE_ANIM.rolloutLHS);
  return jump?[jump.key]:[];
 }
 pose():{bike?:WorldBike;crawl?:CrawlPose;local?:V3;localRotation?:Quaternion;world?:boolean;heading?:number;clip:string;seconds:number;blend?:number}|undefined{
  const bike=this.bike,clip=this.clipFor();if(!bike||!clip||bike.disposed&&!this.rolling)return;
  if(this.crawl)return {world:true,crawl:this.crawl,heading:this.crawl.heading,clip:clip.key,seconds:this.time};
  if(this.phase==='pickUp'||this.phase==='pullout')return {world:true,heading:this.sim.player.heading,
   clip:clip.key,seconds:this.time,blend:this.phase==='pullout'?1:Math.min(1,this.time*8)};
  if(this.rolling)return {world:true,heading:this.sim.player.heading,clip:clip.key,seconds:this.time};
  if(this.phase==='jumpOff'){
   const frame=this.rideFrame(bike),w=this.jumpOrigin(bike,this.time,frame).position;
   const offset=w.sub(frame.position).applyQuaternion(frame.rotation.invert());
   return {bike,local:{x:offset.x,y:-offset.z,z:offset.y},clip:clip.key,seconds:this.time,blend:Math.min(1,this.time*8)};
  }
  if(this.phase==='getOff'){
   const progress=Math.min(1,this.time/Math.max(1e-3,clip.clip.duration));
   return {bike,...this.getOffFrame(bike,progress),clip:clip.key,seconds:this.time};
  }
  if(this.phase==='jacked'){const seat=this.rear?bike.backSeat():bike.seat();return seat?{bike,local:seat,clip:clip.key,seconds:this.time,blend:Math.min(1,this.time*8)}:undefined;}
  const frame=this.entry&&this.getInFrame(this.entry,this.sim.player.heading);
  return frame?{bike,...frame,clip:clip.key,seconds:this.time,blend:Math.min(1,this.time*4)}:undefined;
 }
}
