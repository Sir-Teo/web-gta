import type RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Triangle,Vector3} from 'three';
import type {Vec3} from '../core/math';
import type {MovingContactFrame} from './movingContact';
import {MOVING_COMPONENT_SURFACE} from './nativeMovingComponent';

const triangle=new Triangle(),local=new Vector3(),nearest=new Vector3(),rotation=new Quaternion();
// Allow a millimetre for the round trip through Rapier's float world coordinates.
const CONTACT_TOLERANCE_SQ=.001**2;

/** A capsule contact supplies the point on the vehicle but no triangle ID.
 * Match the current COL in its own axes. ProcessSphereTriangle (Android
 * 0x3b9948–99c4) keeps the first material on ties, including the dozer's
 * coincident blade faces 10 and 11. */
export function poweredPedSurface(frame:MovingContactFrame,collider:RAPIER.Collider,point:Vec3):boolean{
 const source=frame.sources.get(collider.handle);
 if(!source)return false;
 if(source.kind!=='mesh'){
  const {material,flags}=source.surface;
  return material===MOVING_COMPONENT_SURFACE&&(flags<13||flags>16);
 }
 // The split forklift meshes each contain exactly one class of faces.
 if(source.component)return source.component==='moving';
 const {positions,indices,materials}=source.mesh;
 local.copy(point).sub(collider.translation()).applyQuaternion(rotation.copy(collider.rotation()).invert());
 local.set(local.x,-local.z,local.y);
 let best=CONTACT_TOLERANCE_SQ,powered=false;
 for(let i=0;i<materials.length;i++){
  triangle.a.fromArray(positions,indices[i*3]*3);
  triangle.b.fromArray(positions,indices[i*3+1]*3);
  triangle.c.fromArray(positions,indices[i*3+2]*3);
  const distanceSq=triangle.closestPointToPoint(local,nearest).distanceToSquared(local);
  if(distanceSq<best){
   best=distanceSq;
   powered=materials[i]===MOVING_COMPONENT_SURFACE;
   if(best===0)break;
  }
 }
 return powered;
}
