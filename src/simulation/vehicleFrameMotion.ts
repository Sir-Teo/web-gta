import type {RigidBody} from '@dimforge/rapier3d-compat';
import {GAME_FRAME_MS} from '../core/FixedClock';

const f=Math.fround;
const timeStep=f(GAME_FRAME_MS*50/1000);

// CTheScripts::IsVehicleStopped (4214b4) uses the shorter timer step.
// IsPedStopped (4201ac) uses the current one for a seated ped.
export function stoppedByTravel(distance:number,seated=false,current=timeStep,previous=timeStep){
 return f(distance)<=f(f(.01)*f(seated?current:Math.min(current,previous)));
}

type Body=Pick<RigidBody,'translation'|'isEnabled'>;
interface Travel {
 body:Body;
 start?:ReturnType<Body['translation']>;
 x:number;y:number;z:number;
 distance:number;
}

/** CPhysical::ProcessCollision (4a2c98, 4a32b8) records displacement at +120.
 * Add the two physics substeps as vectors. A script teleport, deck placement
 * or recording correction between them is outside the collision pass. */
export class VehicleFrameMotion {
 private readonly records=new WeakMap<Body,Travel>();
 private readonly active:Travel[]=[];
 private readonly frame=new Set<Travel>();
 private readonly noCollision=new WeakSet<Body>();

 // 099A clears bUsesCollision. The body can still have a move speed.
 setCollisionEnabled(body:Body,enabled:boolean){
  if(enabled)this.noCollision.delete(body);
  else this.noCollision.add(body);
 }

 capture(body:Body,status?:number){
  let record=this.records.get(body);
  // SIMPLE and GHOST take separate branches after zeroing +120.
  if(status===2||status===12||!body.isEnabled()||this.noCollision.has(body)){
   if(record){
    record.x=record.y=record.z=0;
    if(record.distance)this.frame.add(record);
   }
   return;
  }
  if(!record){
   record={body,x:0,y:0,z:0,distance:0};
   this.records.set(body,record);
  }
  record.start=body.translation();
  this.active.push(record);
 }

 endStep(){
  for(const record of this.active){
   const a=record.start!,b=record.body.translation();
   record.x+=b.x-a.x;record.y+=b.y-a.y;record.z+=b.z-a.z;
   record.start=undefined;
   this.frame.add(record);
  }
  this.active.length=0;
 }

 finishFrame(){
  for(const record of this.frame){
   // Native y is renderer -z, native z is renderer y.
   const x=f(record.x),y=f(record.z),z=f(record.y);
   record.distance=f(Math.sqrt(f(z*z+f(x*x+f(y*y)))));
   record.x=record.y=record.z=0;
  }
  this.frame.clear();
 }

 // A recording may run a collision check in between the physics steps.
 clear(body:Body){
  const record=this.records.get(body);
  if(record)record.distance=record.x=record.y=record.z=0;
 }

 distance(body:Body){return this.records.get(body)?.distance??0;}
}
