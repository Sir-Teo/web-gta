import RAPIER from '@dimforge/rapier3d-compat';
import {carHitsPed,type PedCarImpact} from '../combat/nativeCarPedHit';
import {VEHICLE_ELASTICITY} from './nativeObjectDamage';
import type {MovingContactFrame} from './movingContact';
import type {WorldCar} from './WorldCar';
import type {WorldBike} from './WorldBike';
import type {WorldBoat} from './WorldBoat';
import type {WorldPlane} from './WorldPlane';
import type {NativeCollisionSource} from './nativeCollision';
import {poweredPedSurface} from './movingPedSurface';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';

type V={x:number;y:number;z:number};
const toNative=(v:V)=>({x:v.x,y:-v.z,z:v.y});
const velocity=(v:V)=>({x:v.x/50,y:-v.z/50,z:v.y/50});
const probe=new RAPIER.Capsule(.6,.42);

export type PedVehicle=WorldCar|WorldBike|WorldBoat|WorldPlane;

// ms_colModelPed1 (55c254–310), also used by the get-up check.
export const pedBodyRadius=Math.fround(.35),pedBodyOffsets=[-.19999998807907104,.20000004768371582,.6000000238418579] as const;
const pedSphere=new RAPIER.Ball(pedBodyRadius),upright={x:0,y:0,z:0,w:1};
/** The pedestrian can find a SIMPLE car even though the car's own
 * sector scan skips peds (58b828, 4a4a8c). Test the three standing
 * spheres against the live vehicle COL before the wider injury probe. */
export function scanSimpleCar(car:WorldCar,feet:V){
 const body=car.car.body,origin=Math.fround(feet.y+PED_ORIGIN_HEIGHT);
 for(let i=0;i<body.numColliders();i++){
  const part=body.collider(i);
  if(!canHitPed(car.nativeBody,part))continue;
  for(const offset of pedBodyOffsets){
   const point={x:feet.x,y:Math.fround(origin+offset),z:feet.z};
   const hit=part.contactShape(pedSphere,point,upright,0);
   if(!hit||hit.distance>0||hit.distance===0&&part.shapeType()!==RAPIER.ShapeType.Cuboid)continue;
   if(!car.fixedPedCollision)car.promoteSimpleContact();
   return true;
  }
 }
 return false;
}

/** KillPedWithCar 0x5989d4–0x598a2c checks the same vehicle instance
 * after a physical shove. A car, bike or helicopter has no such exemption. */
export function protectsFormerRider(vehicle:PedVehicle){
 // The Vortex drives through WorldCar but retains plane subtype 4.
 return 'boatHandling' in vehicle||vehicle.modelId===539||'helicopter' in vehicle&&!vehicle.helicopter;
}

export type PedestrianHit={impact:{vehicleIntensity:number};point:V;normal:V};
export interface PedestrianRecord {
 intensity:number;point:V;normal:V;other:RAPIER.Collider;piece:number;
 pedestrian:{player:boolean;normalShift:number};
}
/** Preserve the raw winner across simultaneous hits. Automobile damage
 * needs the signed forward displacement (+638) at the time of impact. */
export function recordPedestrianHit(previous:PedestrianRecord|undefined,other:RAPIER.Collider,hit:PedestrianHit,
 player:boolean,heading:number,forwardShift:number):PedestrianRecord|undefined{
 const {impact:{vehicleIntensity:intensity},point,normal}=hit;
 if(intensity<=(previous?.intensity??0))return previous;
 const normalShift=(normal.x*Math.sin(heading)+normal.z*Math.cos(heading))*forwardShift;
 return {intensity,point,normal,piece:0,other,pedestrian:{player,normalShift}};
}

interface VehiclePedPhysics {mass:number;turnMass:number;sources?:ReadonlyMap<number,NativeCollisionSource>}
/** Use the same authored shapes for both impact and penetration. Extra
 * ground-handling wheels on an aircraft aren't part of its pedestrian COL. */
export function canHitPed(physics:VehiclePedPhysics,collider:RAPIER.Collider){
 return !collider.isSensor()&&collider.isEnabled()&&(!physics.sources||physics.sources.has(collider.handle));
}

/** CPhysical::ProcessCollisionSectorList keeps the strongest impact on a pedestrian.
 * Rapier gives a world-space normal from the pedestrian towards the vehicle.
 * carHitsPed expects native axes and velocities per 20 ms. */
export function vehiclePedContact(body:RAPIER.RigidBody,physics:VehiclePedPhysics,
 at:V,rotation:RAPIER.Rotation,pedVelocity:V,frame?:MovingContactFrame,onRails=false){
 const com=body.worldCom(),linear=body.linvel(),moveSpeed=velocity(linear),turnSpeed=velocity(body.angvel());
 const pedMove=velocity(pedVelocity);
 // Ordinary vertical support belongs to the controller. A distant
 // moving part must not turn landing on a fixed roof into a car strike.
 const rigidPedMove=frame&&pedVelocity.y?{...pedMove,z:0}:pedMove;
 let strongest:{collider:RAPIER.Collider;impact:PedCarImpact;normal:V;point:V;linear:V;moveSpeed:V;powered:boolean}|undefined;
 for(let i=0;i<body.numColliders();i++){
  const collider=body.collider(i);
  if(!canHitPed(physics,collider))continue;
  const contact=collider.contactShape(probe,at,rotation,0);
  if(!contact)continue;
  const point=contact.point1;
  let normal=contact.normal2;
  // CPed::ProcessEntityCollision 0x58c650. A train on its rails
  // suppresses the downward component of the pedestrian's normal.
  if(onRails&&normal.y>0){
   const len=Math.hypot(normal.x,normal.z);
   if(!len)continue;
   normal={x:normal.x/len,y:0,z:normal.z/len};
  }
  const offset=toNative({x:point.x-com.x,y:point.y-com.y,z:point.z-com.z});
  // Only the contact calculation sees surface motion. Later injury and
  // knockdown checks need the unmodified translation of the chassis.
  const extra=frame&&poweredPedSurface(frame,collider,point)?frame.velocityAt(point):undefined;
  const speed=extra?velocity({x:linear.x+extra.x,y:linear.y+extra.y,z:linear.z+extra.z}):moveSpeed;
  const impact=carHitsPed({mass:physics.mass,turnMass:physics.turnMass,elasticity:VEHICLE_ELASTICITY,offset,moveSpeed:speed,turnSpeed},extra?pedMove:rigidPedMove,toNative(normal));
  if(impact&&impact.pedIntensity>(strongest?.impact.pedIntensity??0))strongest={collider,impact,normal,point,linear,moveSpeed,powered:!!extra};
 }
 return strongest;
}
