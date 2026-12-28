import RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import {ROTOR_SEMI_THICKNESS,rotorSphereHit,type RotorDisk} from './nativeRotorDisk';

interface SurfaceHit {collider:RAPIER.Collider;point:Vec3;normal:Vec3;depth:number}
/** Browser axes. The collision response uses the original point on the target.
 * Sparks and blade torque use the projection onto the rotor plane. Tangent
 * is blade speed per native 50 Hz step. */
export interface RotorContact extends SurfaceHit {projected:Vec3;tangent:Vec3}

const IDENTITY={x:0,y:0,z:0,w:1};

function surfaceHit(disk:RotorDisk,ball:RAPIER.Ball,collider:RAPIER.Collider):SurfaceHit|undefined{
 const type=collider.shapeType();
 if(type===RAPIER.ShapeType.Ball){
  const center=collider.translation(),radius=collider.radius();
  const hit=rotorSphereHit(disk,{center,radius});
  if(!hit)return;
  const c=disk.center;
  const separation=Math.fround(Math.fround(Math.hypot(center.x-c.x,center.y-c.y,center.z-c.z))-radius);
  return {collider,...hit,depth:Math.fround(disk.radius-separation)};
 }
 if(type!==RAPIER.ShapeType.Cuboid&&type!==RAPIER.ShapeType.TriMesh)return;
 const hit=collider.contactShape(ball,disk.center,IDENTITY,0);
 // ProcessSphereBox accepts tangency (0x3b90a8) and ProcessSphereTriangle
 // requires penetration (0x3b9948). A hub inside a box uses the opposite
 // point on the sphere for the contact (0x3b911c–0x3b9174).
 if(!hit||hit.distance>0||type===RAPIER.ShapeType.TriMesh&&hit.distance===0)return;
 const inside=type===RAPIER.ShapeType.Cuboid&&hit.distance<=-disk.radius;
 return {collider,point:inside?hit.point2:hit.point1,normal:hit.normal1,depth:-hit.distance};
}

/** ProcessColModels keeps the first equal distance in COL order (spheres,
 * boxes, triangles). A containing sphere has distance zero. A containing
 * box writes a new contact unconditionally (0x3b911c–0x3b9198). */
function nearer(a:SurfaceHit,b:SurfaceHit,radius:number,body:RAPIER.RigidBody){
 const da=Math.max(0,radius-a.depth),db=Math.max(0,radius-b.depth);
 if(da!==db)return da<db;
 const ta=a.collider.shapeType(),tb=b.collider.shapeType();
 const inside=da===0&&ta===RAPIER.ShapeType.Cuboid;
 if(ta!==tb){
  if(da===0&&tb===RAPIER.ShapeType.Cuboid)return false;
  return inside||ta===RAPIER.ShapeType.Ball||tb===RAPIER.ShapeType.TriMesh;
 }
 // Rapier broad-phase enumeration need not follow installation order.
 for(let i=0;i<body.numColliders();i++){
  const handle=body.collider(i).handle;
  if(handle===a.collider.handle)return !inside;
  if(handle===b.collider.handle)return inside;
 }
 return false;
}

/** Android CVehicle::BladeColSectorList (0x6dfbdc–0x6dfc60).
 * A near-planar contact passes directly. Farther points pass on a shallow
 * approach, measured against the distance along the collision normal. */
function bladeContact(disk:RotorDisk,hit:SurfaceHit):RotorContact|undefined{
 const {point:p,normal:n}=hit,{center:c,normal:up}=disk;
 const x=p.x-c.x,y=p.y-c.y,z=p.z-c.z;
 const height=x*up.x+y*up.y+z*up.z;
 if(Math.abs(height)>2*ROTOR_SEMI_THICKNESS&&Math.abs(height)>.3*Math.abs(x*n.x+y*n.y+z*n.z))return;
 const projected={x:p.x-height*up.x,y:p.y-height*up.y,z:p.z-height*up.z};
 // Axis -3 supplies -0.2 * up. Crossing it with the radius cancels the
 // height component (0x6df874 and 0x6dfad8–0x6dfb0c).
 const tangent={x:.2*(y*up.z-z*up.y),y:.2*(z*up.x-x*up.z),z:.2*(x*up.y-y*up.x)};
 return {...hit,projected,tangent};
}

/** ProcessColModels receives one rotor sphere and a false multiple-contact
 * flag (0x6dfa18–0x6dfa34). Select the deepest contact per entity before
 * testing its distance from the rotor plane. The host identifies eligible
 * world and vehicle COL shapes, excluding extra physics helpers. */
export function rotorContacts(world:RAPIER.World,disk:RotorDisk,aircraftBody:RAPIER.RigidBody,
 eligible:(collider:RAPIER.Collider)=>boolean):RotorContact[]{
 const r=disk.radius,ball=new RAPIER.Ball(r),near:RAPIER.Collider[]=[];
 // Finish the broad phase before calling back into Rapier for each shape.
 world.collidersWithAabbIntersectingAabb(disk.center,{x:r,y:r,z:r},c=>{near.push(c);return true;});
 const closest=new Map<number|RAPIER.Collider,SurfaceHit>();
 for(const collider of near){
  const body=collider.parent();
  if(body?.handle===aircraftBody.handle||!collider.isEnabled()||collider.isSensor()||body&&!body.isEnabled()||!eligible(collider))continue;
  const hit=surfaceHit(disk,ball,collider);
  if(!hit)continue;
  const key=body?.handle??collider,previous=closest.get(key);
  if(!previous||body&&nearer(hit,previous,r,body))closest.set(key,hit);
 }
 const contacts:RotorContact[]=[];
 for(const hit of closest.values()){
  const contact=bladeContact(disk,hit);
  if(contact)contacts.push(contact);
 }
 return contacts;
}

/** AddSparks (0x6dfb14–0x6dfb74) includes the helicopter's move speed.
 * Supply velocity in browser m/s. NormaliseAndMag returns 1 on zero (0x52fb34). */
export function rotorSparks(contact:Pick<RotorContact,'projected'|'tangent'>,velocity:Vec3){
 const {projected:position,tangent:t}=contact;
 const x=t.x+velocity.x/50,y=t.y+velocity.y/50,z=t.z+velocity.z/50;
 const speed=Math.hypot(x,y,z);
 const direction=speed>0?{x:x/speed,y:y/speed,z:z/speed}:{x:1,y:0,z:0};
 return {position,direction,force:15*(speed||1)};
}
