import type RAPIER from '@dimforge/rapier3d-compat';
import type {ObjectDataRecord} from '../assets/objectData';

// Only objects that have a CObject equivalent participate. A static IPL
// dummy keeps the scenery rules until it becomes a physical object.
// Key by body, not by numeric handle, which can recur in another world.
const modes=new WeakMap<RAPIER.RigidBody,number>();

export function registerObjectCamera(body:RAPIER.RigidBody,flags:number|undefined,values:ObjectDataRecord['values']|undefined){
 if(!values||values.cameraAvoid===undefined||((flags??0)&0x800)){
  modes.delete(body); // No definition, or an IDE garage door.
  return;
 }
 let mode=values.cameraAvoid&0xff;
 // CObjectData::Initialise shares entries 0/1 and 2/3 for the two
 // common immovable types. Their stored modes are 2 and 0 respectively.
 const response=(values.specialCollisionResponse??0)&0xff;
 if(Math.fround(values.mass??0)===99999&&Math.fround(values.collisionDamageMultiplier??0)===1&&
    !((values.collisionDamageEffect??0)&0xff)&&(response===0||response===4))mode=mode===0?2:0;
 modes.set(body,mode);
}

/** CWorld::CameraToIgnoreThisObject (PC 0x563f40, Android 0x4cb128).
 * FollowPed selects collision data below index 10, FollowCar selects 10+. */
export function ignoreCameraObject(body:RAPIER.RigidBody|null,inVehicle:boolean){
 const mode=body?modes.get(body):undefined;
 if(mode===undefined||mode===2)return false;
 if(mode===1)return inVehicle;
 if(mode===3)return !inVehicle;
 return true;
}
