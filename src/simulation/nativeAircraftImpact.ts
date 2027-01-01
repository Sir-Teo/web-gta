import {poweredSurface,solveContactPair} from './movingContact';
import type RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import {twoBodyCollision,VEHICLE_ELASTICITY,type CollisionBody} from './nativeObjectDamage';
import type {AircraftImpactFrame} from './AircraftImpactFrame';
import type {NativeCollisionSource} from './nativeCollision';
import {isVehicleCollisionPart} from './nativeVehicleBody';
import {FixedComponentResponse,fixedImpactFrame,readVehiclePairs,strongestFixedImpact,type PropMotion} from './vehiclePropContacts';

/** Pre-solver motion in browser axes, m/s and rad/s. Center is the world
 * center of mass. Use the body's turn mass (already halved for boats). */
export interface AircraftImpactMotion extends PropMotion {
 center:Vec3;mass:number;turnMass:number;heavy?:boolean;hitWall?:boolean;elasticity?:number;
 /** Raw mass of the vehicle pulled by this tractor (+0x640), if linked. */
 towedMass?:number;
 /** Direct playback with bDisableCollisionForce. AI playback stays dynamic. */
 recorded?:boolean;
}

const perFrame=(v:Vec3)=>({x:v.x/50,y:v.y/50,z:v.z/50});

/** PC Physical.cpp:2472 and Android 0x4a6194. Only an initiating
 * tractor replaces the other vehicle's heavy multiplier. */
export function vehicleImpactMassFactor(motion:AircraftImpactMotion,initiator?:AircraftImpactMotion){
 return initiator?.towedMass!==undefined?
  Math.fround(Math.fround(initiator.mass+initiator.towedMass)/initiator.mass):motion.heavy?2:1;
}

/** Android CPhysical::ApplyCollision (0x4a6168, 0x4a6224, 0x4a645c–0x4a64bc,
 * 0x4a68d8–0x4a6934). SET_CAR_HEAVY normally doubles both mass terms.
 * The division by this factor at 0x4a6cfc is for ApplyForce,
 * after the two damage intensities have already been written. */
export function vehicleImpactBody(motion:AircraftImpactMotion,point:Vec3,initiator?:AircraftImpactMotion,extra?:Vec3):CollisionBody{
 const {center,move,turn,mass,turnMass,hitWall,elasticity}=motion;
 const factor=vehicleImpactMassFactor(motion,initiator);
 return {mass:mass*factor,turnMass:turnMass*factor,elasticity:elasticity??VEHICLE_ELASTICITY,hitWall,
  offset:{x:point.x-center.x,y:point.y-center.y,z:point.z-center.z},
  moveSpeed:extra?{x:(move.x+extra.x)/50,y:(move.y+extra.y)/50,z:(move.z+extra.z)/50}:perFrame(move),turnSpeed:perFrame(turn)};
}

/** Ordinary two-vehicle contact with both turn forces enabled. The normal
 * points from the other vehicle to the aircraft. 0x4a6c70–0x4a6ce4 solves
 * the common speed, then suppresses rebound separately for each wall hit.
 * Rapier already applied the forces, so only the damage records are needed. */
export function aircraftImpactIntensity(aircraft:AircraftImpactMotion,other:AircraftImpactMotion,point:Vec3,normal:Vec3,flipped=false){
 if(aircraft.recorded&&other.recorded)return; // CVehicle::SpecialEntityPreCollisionStuff 0x6d9ba4–0x6d9bb0.
 // Both readers use Rapier's canonical pair order as a proxy for Android's
 // moving list order. Only the dynamic side can initiate against a recording.
 const otherFirst=aircraft.recorded||!other.recorded&&flipped;
 const pair=twoBodyCollision(vehicleImpactBody(aircraft,point,otherFirst?other:undefined),vehicleImpactBody(other,point,otherFirst?undefined:aircraft),normal);
 if(pair)return {intensity:Math.fround(pair.intensityA),otherIntensity:Math.fround(pair.intensityB)};
}

/** ProcessCollisionSectorList 0x4a4048–0x4a4090 submits each point to
 * SetDamagedPieceRecord separately. As in WorldCar, use a solved impulse
 * only to confirm contact, never sum or scale the solver's impulses. */
export function strongestAircraftVehicleImpact(aircraft:AircraftImpactMotion,other:AircraftImpactMotion,
 manifold:Pick<RAPIER.TempContactManifold,'numContacts'|'contactImpulse'|'numSolverContacts'|'solverContactPoint'>,
 normal:Vec3,minimum:number,flipped=false){
 const count=manifold.numSolverContacts();
 if(!count)return;
 let solved=false;
 for(let i=0,n=manifold.numContacts();i<n;i++){
  if(manifold.contactImpulse(i)>0){solved=true;break;}
 }
 if(!solved)return;
 let best:{point:Vec3;intensity:number;otherIntensity:number}|undefined;
 for(let i=0;i<count;i++){
  const point=manifold.solverContactPoint(i);
  if(!point)continue;
  const hit=aircraftImpactIntensity(aircraft,other,point,normal,flipped);
  if(hit&&hit.intensity>minimum){
   minimum=hit.intensity;
   best={point,...hit};
  }
 }
 return best;
}

export interface AircraftDamageRecord {
 intensity:number;point:Vec3;normal:Vec3;piece:number;other:RAPIER.Collider;
 /** Signed forward animation displacement along the vehicle's contact normal. */
 pedestrian?:{player:boolean;normalShift:number};
}

/** ProcessCollisionSectorList records both sides of a chassis collision
 * (0x4a4048–0x4a4090). Scenery, vehicles and blades compete for one
 * record per aircraft across the physics ticks of a game frame. */
export function strongestAircraftFrameImpact(world:RAPIER.World,body:RAPIER.RigidBody,motion:PropMotion|AircraftImpactMotion,
 handling:{mass:number;turnMass:number},drowning:boolean,sources:ReadonlyMap<number,NativeCollisionSource>,
 record:AircraftDamageRecord|undefined,vehicles?:AircraftImpactFrame){
 if(!body.isDynamic()||body.isSleeping())return record;
 const pairs:Array<readonly [RAPIER.Collider,RAPIER.Collider]>=[];
 readVehiclePairs(world,body,pairs);
 let fixed:ReturnType<typeof fixedImpactFrame>|undefined;
 const component=vehicles?.moving.parts.get(body);
 const response=component?new FixedComponentResponse(body):undefined;
 for(const [collider,other] of pairs){
  const source=sources.get(collider.handle);
  if(!source||other.isSensor())continue; // Exclude the browser's landing gear helpers.
  const owner=other.parent(),stationary=!owner||owner.isFixed();
  const replacement=owner&&vehicles?vehicles.moving.impact(body,owner):undefined;
  if(replacement!==undefined){
   if(replacement&&replacement.collider.handle===collider.handle&&replacement.other.handle===other.handle&&replacement.intensity>(record?.intensity??0))
    record={...replacement,piece:source.kind==='mesh'?0:source.surface.flags};
   continue;
  }
  const target=!stationary&&isVehicleCollisionPart(other)&&vehicles?.motion(owner);
  if(!stationary&&!target)continue;
  const solid=stationary&&component&&solveContactPair(collider,other);
  const building=solid&&!vehicles?.aircraft(body)?.propFor?.(other)?response:undefined;
  world.contactPair(collider,other,(manifold,flipped)=>{
   const velocityAt=solid?poweredSurface(component,collider,manifold,flipped):undefined;
   if(!manifold.numSolverContacts()&&!velocityAt)return;
   const n=manifold.normal(),normal=flipped?n:{x:-n.x,y:-n.y,z:-n.z};
   const minimum=record?.intensity??0;
   let hit:{intensity:number;point:Vec3}|undefined;
   if(stationary){
    fixed??=fixedImpactFrame(body,motion.move,motion.turn,handling.mass,handling.turnMass,world.timestep,drowning);
    hit=strongestFixedImpact(fixed,collider,other,manifold,flipped,normal,minimum,velocityAt,building);
   }else if(target&&'center' in motion){
    hit=strongestAircraftVehicleImpact(motion,target,manifold,normal,minimum,flipped);
   }
   if(hit)record={intensity:hit.intensity,point:hit.point,normal,piece:source.kind==='mesh'?0:source.surface.flags,other};
  });
 }
 response?.apply();
 return record;
}
