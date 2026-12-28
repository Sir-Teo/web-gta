import type {RigidBody} from '@dimforge/rapier3d-compat';
import {nativeMatrixOf} from '../../src/simulation/recordingBody';
import {nativeWeaponInfo} from '../../src/weapons/weaponData';

interface Ride {
 body:RigidBody;
 model:number;
 vehicleType:number;
 subtype:number;
 look:'left'|'right'|'forward';
 shotReady:boolean;
}

/** Capture the actual drive-by inputs and final ray for the native replay.
 * Only on-foot shots normally call aimSpread. Observe that call independently
 * of the shot path so a regression in spread remains visible in the recording. */
export function recordDriveByShot(system:any,ride:Ride,rows:unknown[],fire:()=>boolean){
 const {body,model,look,shotReady,vehicleType,subtype}=ride;
 const vehicle=nativeMatrixOf(body.rotation(),body.translation()),v=body.linvel();
 const {inventory,vehicleFirePose,driveByRandom,driveByAimQuery,fireInstantHit,aimSpread}=system;
 const info=inventory.native&&nativeWeaponInfo(inventory.native,inventory.selected,1);
 const timeStep=Math.fround(system.planeGunStepSeconds*50),draws:number[]=[];
 let pose:any,query:any,ray:any;
 system.vehicleFirePose=()=>{
  const value=vehicleFirePose?.call(system);
  pose=value&&structuredClone(value);
  return value;
 };
 system.driveByRandom=()=>{
  const value=driveByRandom.call(system);draws.push(value);return value;
 };
 system.driveByAimQuery=(start:number[],end:number[],own:RigidBody,aimVehicles:boolean)=>{
  const targets=driveByAimQuery.call(system,start,end,own,aimVehicles);
  query={start:[...start],end:[...end],...structuredClone(targets)};
  return targets;
 };
 system.fireInstantHit=(...args:any[])=>{
  if(args[6]==='driveBy')ray={from:{...args[2]},direction:{...args[3]},range:args[5],spread:false};
  return fireInstantHit.apply(system,args);
 };
 system.aimSpread=(...args:any[])=>{
  if(ray)ray.spread=true;
  return aimSpread.apply(system,args);
 };
 try{
  const result=fire();
  if(pose&&query&&ray&&info)rows.push({model,look,shotReady,
   seedInput:{vehicleMatrix:[vehicle.right,vehicle.forward,vehicle.up,vehicle.position],handMatrix:pose.handMatrix,
    velocity:[v.x/50,-v.z/50,v.y/50],fireOffset:info.fireOffset,range:info.weaponRange,timeStep,
    left:look==='left',right:look==='right',vehicleType,random:draws},
   actualSeed:{start:query.start,end:query.end},
   aimInput:{...query,owner:pose.owner,vehicle:vehicle.position,subtype,model,hasOwner:true},ray});
  return result;
 }finally{
  Object.assign(system,{vehicleFirePose,driveByRandom,driveByAimQuery,fireInstantHit,aimSpread});
 }
}
