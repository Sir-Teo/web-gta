import {MovingVehicleContacts} from './MovingVehicleContacts';
import type RAPIER from '@dimforge/rapier3d-compat';
import type {WorldCar} from './WorldCar';
import type {WorldFleet} from './WorldFleet';
import type {WorldPlane} from './WorldPlane';
import {sampleAircraftImpactMotion} from './recordedAircraftImpact';
import type {AircraftImpactMotion} from './nativeAircraftImpact';

type Vehicles=Pick<WorldFleet,'planes'|'cars'|'bikes'|'boats'|'trains'>;

/** One pre-solver snapshot for aircraft and moving vehicle parts.
 * Cars, boats and bikes finish their physics step before aircraft. Reading
 * their velocities then would erase the closing speed at the hit. */
export class AircraftImpactFrame {
 readonly moving=new MovingVehicleContacts();
 private world?:RAPIER.World;
 private readonly held=new Map<RAPIER.RigidBody,AircraftImpactMotion>();
 get active(){return this.planes.size>0||this.moving.parts.size>0;}
 private readonly planes=new Map<RAPIER.RigidBody,WorldPlane>();
 private readonly motions=new Map<RAPIER.RigidBody,AircraftImpactMotion>();
 aircraft(body:RAPIER.RigidBody){
  const plane=this.planes.get(body);
  return plane&&!plane.disposed&&body.isValid()?plane:undefined;
 }
 motion(body:RAPIER.RigidBody){
  const motion=this.motions.get(body);
  return motion&&body.isValid()?motion:undefined;
 }
 /** Read the contact manifolds before scripts reposition the participants. */
 collect(){
  if(this.world&&this.moving.parts.size){
   // A held chassis can operate a ramp. Keep its kinematic sample out of
   // the normal aircraft damage pass and never recoil against the hold.
   this.moving.collect(this.world,this.motions,this.held);
  }
  for(const [body,plane] of this.planes){
   const motion=this.motion(body);
   // Playback restores the recorded side and clears its damage record
   // (0x409f18–24, 0x6ba11c, 0x4a2c0c). The dynamic side keeps its hit.
   if(motion&&!plane.disposed&&body.isDynamic())plane.collectChassisImpact(this,motion);
  }
 }
 private sample(body:RAPIER.RigidBody,handling:{mass:number;turnMass:number},slot:number,heavy=false,boat=false,hitWall=false){
  const motion=sampleAircraftImpactMotion(body,handling,slot,heavy,boat,hitWall);
  if(motion)this.motions.set(body,motion);
  else if(this.moving.parts.size&&body.isValid()&&body.isEnabled()&&body.isKinematic()){
   this.held.set(body,{center:body.worldCom(),move:body.linvel(),turn:body.angvel(),heavy,hitWall,
    mass:handling.mass,turnMass:boat?handling.turnMass*.5:handling.turnMass,elasticity:boat?.1:undefined});
  }
  return motion;
 }
 capture(fleet:Vehicles|undefined,standalone?:WorldCar,world?:RAPIER.World){
  this.planes.clear();this.motions.clear();this.held.clear();this.moving.clear();this.world=world;
  if(!fleet)return;
  if(world){
   const dt=world.timestep;
   const part=(v:WorldCar|WorldPlane)=>{
    if(v.disposed)return;
    const frame=v.movingContactFrame(dt);
    if(frame)this.moving.parts.set(v.body,frame);
   };
   for(const car of fleet.cars)part(car);
   if(standalone&&!fleet.cars.has(standalone))part(standalone);
   for(const plane of fleet.planes)part(plane);
  }
  if(!fleet.planes.size&&!this.moving.parts.size)return;
  for(const plane of fleet.planes){
   if(plane.disposed||!plane.body.isValid()||!plane.body.isEnabled())continue;
   this.planes.set(plane.body,plane);
   if(this.moving.parts.size&&plane.occupied)this.moving.player(plane.body);
   this.sample(plane.body,plane.heavy?plane.nativeBody:plane.assets.handling.values,plane.recordingSlot,plane.heavy);
  }
  if(!this.motions.size&&!this.moving.parts.size)return;
  const carMotion=(car:WorldCar)=>{
   if(car.disposed)return;
   if(this.moving.parts.size&&car.occupied)this.moving.player(car.body);
   const motion=this.sample(car.body,car.heavy?car.nativeBody:car.assets.handling.values,car.recordingSlot,car.heavy);
   const trailer=car.towedVehicle;
   if(motion&&trailer&&!trailer.disposed)motion.towedMass=trailer.heavy?trailer.nativeBody.mass:trailer.assets.handling.values.mass;
  };
  for(const car of fleet.cars)carMotion(car);
  if(standalone&&!fleet.cars.has(standalone))carMotion(standalone);
  for(const bike of fleet.bikes)if(!bike.disposed){if(bike.occupied)this.moving.player(bike.body);this.sample(bike.body,bike.assets.handling.values,bike.recordingSlot);}
  for(const boat of fleet.boats)if(!boat.disposed){if(boat.occupied)this.moving.player(boat.body);this.sample(boat.body,boat.assets.handling.values,boat.recordingSlot,false,true,boat.collisionHitWall);}
  for(const train of fleet.trains)if(!train.disposed)this.sample(train.body,train.asset.handling.values,train.recordingSlot);
 }
}
