import type RAPIER from '@dimforge/rapier3d-compat';
import {Vector3} from 'three';
import {HELI_ROTOR_FLY} from './nativeFlyingControl';
import {vehicleAngularVelocity,vehicleLinearVelocity} from './nativeFrozenVehicle';
import type {RotorContact} from './nativeRotorContacts';
import type {RotorDisk} from './nativeRotorDisk';

// CHeli::ProcessFlyingCarStuff (0x6c8d6c–0x6c8dc8) scales the damage record
// by model. The physical impulses and blade speed do not use this factor.
function damageScale(id:number){
 if(id===425)return .5;
 if(id===447||id===469)return .8;
 if(id===465||id===501)return .9;
 return 1;
}

/** Android CPhysical::ApplySoftCollision (0x4a8094–0x4a812c, 0x4a8204–0x4a8294).
 * Only the helicopter responds, even against another moving vehicle. Rapier
 * stores the same scalar turn mass on all axes, with speeds in units/s. */
function bladeImpulse(body:RAPIER.RigidBody,mass:number,turnMass:number,disk:RotorDisk,hit:RotorContact,dt:number){
 const {point,normal,depth,projected,tangent}=hit,com=body.worldCom();
 const lever=new Vector3().subVectors(point,com);
 const velocity=new Vector3().crossVectors(vehicleAngularVelocity(body),lever).add(vehicleLinearVelocity(body));
 const speed=velocity.dot(normal)/50;
 let impulse=0;
 if(speed<0){
  const effectiveMass=1/(1/mass+lever.cross(normal).lengthSq()/turnMass);
  impulse=effectiveMass*(.016*(50*dt)*Math.min(depth,.5)-.95*speed);
  body.applyImpulseAtPoint(new Vector3().copy(normal).multiplyScalar(50*impulse),point,true);
 }
 // BladeColSectorList 0x6dfca0–0x6dfce8 also applies a turn force on
 // separating contacts. ApplyTurnForce (0x4a11f8–0x4a1278) subtracts the
 // rotated COM offset from the supplied hub-relative projection.
 const arm=new Vector3().subVectors(projected,disk.center).sub(com).add(body.translation());
 body.applyTorqueImpulse(arm.cross(tangent).multiplyScalar(-.0005*turnMass*50),true);
 return impulse;
}

/** One accepted solid hit per entity. CVehicle::BladeColSectorList
 * (0x6dfb78–0x6dfbc0, 0x6dfc74–0x6dfd1c) records even a slow hit. */
export function respondToRotorContact(body:RAPIER.RigidBody,modelId:number,handling:{mass:number;turnMass:number},
 disk:RotorDisk,hit:RotorContact,speed:number,dt:number){
 const {mass,turnMass}=handling;
 let impulse=0;
 speed=Math.fround(speed);
 if(speed>HELI_ROTOR_FLY){
  impulse=bladeImpulse(body,mass,turnMass,disk,hit,dt);
  speed=HELI_ROTOR_FLY;
 }else if(speed>0&&speed<Math.fround(.075))speed=-speed;
 return {speed,intensity:Math.fround(Math.max(impulse,mass*100/3000)*damageScale(modelId))};
}
