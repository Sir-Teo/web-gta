import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import type {Vec3} from '../core/math';
import type {FleetVehicle} from './WorldFleet';
import {isVehicleCollisionPart} from './nativeVehicleBody';

// CEntity::GetIsTouching uses the model's original COL sphere. Its centre
// can be offset from the body origin even on a stationary vehicle.
function vehicleSphere(vehicle:FleetVehicle){
 const body=vehicle.body;
 if(!body.isValid())return;
 const bounds=('asset' in vehicle?vehicle.asset:vehicle.assets).collision!.bounds;
 const [x,y,z]=bounds.center;
 return {center:new Vector3(x,z,-y).applyQuaternion(body.rotation()).add(body.translation()),radius:bounds.radius};
}

export function vehicleObjectSpheresTouch(vehicle:FleetVehicle,center:Vec3,radius:number){
 const sphere=vehicleSphere(vehicle);
 return !!sphere&&sphere.center.distanceToSquared(center)<(sphere.radius+radius)**2;
}

export function vehicleSpheresTouch(a:FleetVehicle,b:FleetVehicle){
 const sphere=vehicleSphere(b);
 return !!sphere&&vehicleObjectSpheresTouch(a,sphere.center,sphere.radius);
}

// A script can move or attach a vehicle and detach it before Rapier updates
// the colliders' world transforms. Compose both poses from current bodies.
function hullParts(body:RAPIER.RigidBody){
 const origin=body.translation(),rotation=new Quaternion().copy(body.rotation()),parts=[];
 for(let i=0;i<body.numColliders();i++){
  const collider=body.collider(i);
  if(!isVehicleCollisionPart(collider))continue;
  const offset=collider.translationWrtParent(),local=collider.rotationWrtParent();
  if(!offset||!local)continue;
  parts.push({shape:collider.shape,ball:collider.shapeType()===RAPIER.ShapeType.Ball,
   center:new Vector3().copy(offset).applyQuaternion(rotation).add(origin),rotation:new Quaternion().copy(local).premultiply(rotation)});
 }
 return parts;
}

/** CPhysical::DettachEntityFromEntity (0x4aba30–a8) tests the two COL
 * models without suspension lines. Each tested pair includes a sphere. */
export function vehicleHullOverlap(a:FleetVehicle,b:FleetVehicle){
 if(!a.body.isValid()||!b.body.isValid())return false;
 const left=hullParts(a.body),right=hullParts(b.body);
 return left.some(x=>right.some(y=>(x.ball||y.ball)&&x.shape.intersectsShape(x.center,x.rotation,y.shape,y.center,y.rotation)));
}
