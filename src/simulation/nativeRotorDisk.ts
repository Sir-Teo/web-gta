import type {DffModel} from '../assets/dff';
import type {Vec3} from '../core/math';

/** Model space (native XYZ) before the helicopter's body transform. */
export interface NativeRotorDisk {center:Vec3;radius:number}
/** Browser world coordinates. The main rotor lies perpendicular to the helicopter's unit up vector. */
export interface RotorDisk {center:Vec3;radius:number;normal:Vec3}

/** BladeColSectorList (0x6dfa78–a8, 0x6dfe04–90). The strike direction is
 * horizontal toward the aircraft's body. The FX system uses native XYZ. */
export function rotorPedContact(origin:Vec3,aircraft:Vec3){
 const dx=aircraft.x-origin.x,dz=aircraft.z-origin.z,length=Math.hypot(dx,dz);
 const x=length?dx/length:1,z=length?dz/length:0;
 return {x,z,position:{x:origin.x+x*.35,y:-origin.z-z*.35,z:origin.y+.6},velocity:{x:x*.01,y:-z*.01,z:.01}};
}

/** Android CHeli::ProcessFlyingCarStuff (0x6c8d04–0x6c8df0) reads frame 12
 * (static_rotor) and a renderable atomic on that frame (0x6a0dbc).
 * Only the radius comes from its morph sphere. The center is the frame's
 * own translation, even on models where the sphere is well below it. */
export function nativeRotorDisk(model:Pick<DffModel,'frames'|'atomics'|'geometries'>):NativeRotorDisk|undefined{
 const index=model.frames.findIndex(f=>f.name.toLowerCase()==='static_rotor');
 if(index<0)return;
 const atomic=model.atomics.find(a=>a.frame===index&&(a.flags&4));
 if(!atomic)return;
 const radius=model.geometries[atomic.geometry]?.morphBounds?.[0]?.radius;
 if(radius===undefined||!(radius>Math.fround(.1))||!Number.isFinite(radius))return;
 const m=model.frames[index].matrix;
 return {center:{x:m[12],y:m[13],z:m[14]},radius};
}

/** CVehicle::DoBladeCollision, axis -3 (0x6df44c–0x6df538).
 * ROTOR_SEMI_THICKNESS at 0x884c6c bounds the single collision sphere. */
export const ROTOR_SEMI_THICKNESS=Math.fround(.05);

/** BladeColSectorList accepts a ped hit as soon as ProcessColModels finds
 * a contact (0x6dfa34–0x6dfa50). The target sphere first has to overlap
 * the rotor box (0x3bc06c), then penetrate the rotor sphere (0x3bc50c).
 * The sphere test also covers both in-plane extents of the box. */
export function rotorSphereHit(disk:RotorDisk,sphere:{center:Vec3;radius:number}){
 const x=disk.center.x-sphere.center.x,y=disk.center.y-sphere.center.y,z=disk.center.z-sphere.center.z;
 const up=disk.normal,r=Math.fround(sphere.radius);
 const height=Math.fround(Math.abs(x*up.x+y*up.y+z*up.z));
 if(Math.fround(height-r)>ROTOR_SEMI_THICKNESS)return;
 const length=Math.hypot(x,y,z),distance=Math.max(0,Math.fround(Math.fround(length)-r));
 if(!(distance<disk.radius))return;
 // CVector::Normalise (0x52faf4) chooses +X for a zero vector.
 const normal=length>0?{x:x/length,y:y/length,z:z/length}:{x:1,y:0,z:0};
 const point={x:disk.center.x-normal.x*distance,y:disk.center.y-normal.y*distance,z:disk.center.z-normal.z*distance};
 return {point,normal};
}
