import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Triangle,Vector3} from 'three';
import type {ColModel} from '../assets/col';
import {GET_UP_CLEAR_RADIUS,getUpBlockedBy} from '../ped/nativeGetUp';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import type {FleetVehicle} from './WorldFleet';
import {canHitPed,pedBodyRadius as pedRadius,pedBodyOffsets as pedOffsets} from './vehiclePedContact';
import {isVehicleCollisionPart} from './nativeVehicleBody';

type Point={x:number;y:number;z:number};
const f=Math.fround;
const clearance=new RAPIER.Ball(GET_UP_CLEAR_RADIUS),identity={x:0,y:0,z:0,w:1};
const triangle=new Triangle(),nearest=new Vector3();
const modelOf=(v:FleetVehicle)=>('carriage' in v?v.asset:v.assets)?.collision;
const twoWheelerOrQuad=(v:FleetVehicle)=>'quad' in v&&(v.isBike||v.quad);

// A ray starting inside a parked car can report its underside as the
// floor. Only accept a support surface at the actor's resolved feet,
// allowing the character controller's 2.5 cm gap and step tolerance.
export function getUpSupport(world:RAPIER.World,feet:Point){
 const gap=.05;
 const ray=new RAPIER.Ray({x:feet.x,y:feet.y+gap,z:feet.z},{x:0,y:-1,z:0});
 const hit=world.castRay(ray,2*gap,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,isVehicleCollisionPart);
 return hit&&hit.timeOfImpact>0?hit.collider.parent()??undefined:undefined;
}

function distanceSquared(x:number,y:number,z:number){
 return f(z*z+f(x*x+f(y*y)));
}
function sphereOverlap(x:number,y:number,z:number,radius:number,queryRadius:number){
 const distance=f(Math.sqrt(distanceSquared(f(x),f(y),f(z))));
 return f(distance-radius)<queryRadius;
}

// LoadPedObject 0x5535c8 uses ms_colModelPed1. Its three spheres stay
// upright even when the animation is lying down (0x55c254–310).
function sphereHitsModel(p:Vector3,col:ColModel){
 for(const sphere of col.spheres){
  const [x,y,z]=sphere.center;
  if(sphereOverlap(p.x-x,p.y-y,p.z-z,sphere.radius,pedRadius))return true;
 }
 for(const {min,max} of col.boxes){
  const dx=Math.max(min[0]-p.x,0,p.x-max[0]),dy=Math.max(min[1]-p.y,0,p.y-max[1]),dz=Math.max(min[2]-p.z,0,p.z-max[2]);
  if(f(Math.hypot(dx,dy,dz))<=pedRadius)return true;
 }
 const {positions,indices}=col.mesh;
 for(let i=0;i<indices.length;i+=3){
  triangle.a.fromArray(positions,indices[i]*3);
  triangle.b.fromArray(positions,indices[i+1]*3);
  triangle.c.fromArray(positions,indices[i+2]*3);
  if(f(triangle.closestPointToPoint(p,nearest).distanceTo(p))<pedRadius)return true;
 }
 return false;
}

/** The secondary and ignored-vehicle tests read the original model,
 * even when a moving component has installed special collision. */
export function getUpPedTouchesVehicle(origin:Point,vehicle:FleetVehicle){
 const model=modelOf(vehicle);
 if(!model)return false;
 const body=vehicle.car.body,at=body.translation(),inverse=new Quaternion().copy(body.rotation()).invert();
 const local=new Vector3();
 for(const offset of pedOffsets){
  local.set(origin.x-at.x,f(origin.y+offset)-at.y,origin.z-at.z).applyQuaternion(inverse);
  local.set(f(local.x),f(-local.z),f(local.y));
  if(sphereHitsModel(local,model))return true;
 }
 return false;
}

/** ProcessCollisionSectorList 0x4a37f4 tests bound centres, not the
 * centres of the Rapier bodies or the radius of the fallen collider. */
export function pedWithinVehicleBounds(origin:Point,v:FleetVehicle,radius=1){
 const bounds=modelOf(v)?.bounds;
 if(!bounds)return true;
 const body=v.car.body,[x,y,z]=bounds.center;
 const c=new Vector3(x,z,-y).applyQuaternion(body.rotation()).add(body.translation());
 const reach=f(bounds.radius+radius);
 return distanceSquared(f(f(c.x)-origin.x),f(f(c.y)-origin.y),f(f(c.z)-origin.z))<f(reach*reach);
}

function firstVehicle(origin:Point,vehicles:Iterable<FleetVehicle>){
 for(const v of vehicles){
  if(v.disposed)continue;
  const body=v.car.body;
  if(!body.isValid()||!body.isEnabled())continue;
  if(!pedWithinVehicleBounds(origin,v,GET_UP_CLEAR_RADIUS))continue;
  // The live hull includes powered parts, but excludes handling wheels.
  for(let i=0;i<body.numColliders();i++){
   const collider=body.collider(i);
   if(!canHitPed(v.nativeBody,collider))continue;
   const shape=collider.shapeType();
   if(shape===RAPIER.ShapeType.Ball){
    // ProcessSphereSphere 0x3bc540 subtracts after the rounded sqrt.
    // Rapier compares with the summed radii and can lose close hits.
    const c=collider.translation();
    if(!sphereOverlap(origin.x-c.x,origin.y-c.y,origin.z-c.z,collider.radius(),GET_UP_CLEAR_RADIUS))continue;
   }else{
    const hit=collider.contactShape(clearance,origin,identity,0);
    if(!hit||hit.distance>0||hit.distance===0&&shape!==RAPIER.ShapeType.Cuboid)continue;
   }
   // CPedPlacement 0x5b43e8 stops at the first hull even if this
   // additional test fails. Only a regular, non-big car skips it.
   const regular='isTrailer' in v&&!v.isTrailer&&v.modelId!==539&&!(v.modelFlags&8);
   return regular||getUpPedTouchesVehicle(origin,v)?v:undefined;
  }
 }
}

export interface GetUpCheck {
 feet:Point;vehicles:Iterable<FleetVehicle>;frame:number;seed:number;
 standingOn?:RAPIER.RigidBody;attachedTo?:unknown;ignored?:FleetVehicle;
}
/** CTaskSimpleGetUp::StartAnim 0x6796f8. The ignored exit vehicle
 * can delay the get-up, but the damage event retains the primary result. */
export function getUpObstruction(o:GetUpCheck){
 const {feet,ignored}=o;
 const origin={x:f(feet.x),y:f(feet.y+PED_ORIGIN_HEIGHT),z:f(feet.z)};
 const source=firstVehicle(origin,o.vehicles);
 const primary=getUpBlockedBy(source&&{bike:twoWheelerOrQuad(source),
  standingOn:source.car.body===o.standingOn,attached:source===o.attachedTo});
 const blocked=primary||!!(ignored&&!ignored.disposed&&ignored.car.body.isValid()&&!twoWheelerOrQuad(ignored)&&
  (((o.frame+o.seed)&7)!==3||getUpPedTouchesVehicle(origin,ignored)));
 return {blocked,source};
}
