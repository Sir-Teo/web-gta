import RAPIER from '@dimforge/rapier3d-compat';
import {Vector3} from 'three';
import type {Vec3} from '../core/math';
import {shotgunPelletCount,shotgunPelletFrame,shotgunPelletOffset} from '../simulation/npcGun';
import {isVehicleCollisionPart} from '../simulation/nativeVehicleBody';
import {pelletContact,type PelletContact} from './bulletLine';

/** SetUpPelletCol (0x6fed90–6ff0dc) places short, parallel lines around
 * the primary impact. For a prop or vehicle the pattern shifts into the surface by
 * the projection of the shot on the normal. ProcessColModels (0x3bcb70)
 * keeps one nearest contact per line across the victim's entire model. */
export function shotgunBodyContacts(hit:RAPIER.RayColliderIntersection,point:Vec3,forward:Vec3,heading:number,
 info:{accuracy:number;type:number},trace?:(end:Vec3)=>void,random?:()=>number):PelletContact[]|undefined{
 const body=hit.collider.parent();if(!body)return;
 const depth=hit.timeOfImpact*(.065/info.accuracy),count=shotgunPelletCount(info.type);
 const {right,up}=shotgunPelletFrame(forward,heading),f=new Vector3().copy(forward);
 const start=new Vector3().copy(point).addScaledVector(f,-depth*(2+f.dot(hit.normal)));
 // Reuse the primary surface for the central pellet, including a thin pane
 // whose entry point is exactly on a triangle.
 const contacts=[pelletContact(hit,point)];
 trace?.(point);
 // Suspension helpers belong to the same rigid body but not its COL model.
 const vehicle=isVehicleCollisionPart(hit.collider),shapes:RAPIER.Collider[]=[];
 for(let i=0;i<body.numColliders();i++){
  const c=body.collider(i);
  if(c.isEnabled()&&!c.isSensor()&&(!vehicle||isVehicleCollisionPart(c)))shapes.push(c);
 }
 for(let i=1;i<count;i++){
  const {across,up:height}=shotgunPelletOffset(depth,random);
  const origin=start.clone().addScaledVector(right,across).addScaledVector(up,height);
  const ray=new RAPIER.Ray(origin,forward);
  let limit=4*depth,nearest:PelletContact|undefined;
  for(const shape of shapes){
   const contact=shape.castRayAndGetNormal(ray,limit,true);
   if(!contact||contact.timeOfImpact>=limit)continue;
   let normal=contact.normal;
   if(contact.timeOfImpact===0){
    // ProcessLineSphere uses the near root only. ProcessLineBox accepts
    // interior starts at depth zero with the nearest face's normal.
    if(shape.shapeType()===RAPIER.ShapeType.Ball&&origin.distanceToSquared(shape.translation())<shape.radius()**2)continue;
    if(shape.shapeType()===RAPIER.ShapeType.Cuboid){
     const face=shape.projectPoint(origin,false);
     if(face?.isInside)normal=new Vector3().copy(face.point).sub(origin).normalize();
    }
   }
   limit=contact.timeOfImpact;
   nearest={point:ray.pointAt(limit),normal,collider:shape.handle,featureType:contact.featureType,featureId:contact.featureId};
  }
  if(nearest)contacts.push(nearest);
  if(i<8)trace?.(nearest?.point??ray.pointAt(limit));
 }
 return contacts;
}
