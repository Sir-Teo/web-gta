import {pedReactionMotion} from '../animation/pedReactionMotion';
import {JUMP_OUT_CARRY} from '../vehicle/entry';
import {NATIVE_PED_AIR_RESISTANCE} from './nativePlayerLocomotion';

type Horizontal={x:number;z:number};
export type VehicleFall={clip:string;elapsed:number}&(
 |{kind:'car';initialSpeed:number}
 |{kind:'bike'}
 |{kind:'train'}
);

/** CarJumpOut 0x647754. The initial speed decays from the start of
 * the clip, including the part that played before the door released. */
export function vehicleFallMotion(roll:VehicleFall,view:{
 reactionClipMotion(name:string,from:number,to:number):{x:number;y:number}
},heading:number,dt:number){
 const from=roll.elapsed,to=from+dt;
 roll.elapsed=to;
 const root=view.reactionClipMotion(roll.clip,from,to);
 // Bike falls reuse their running association. Only its forward shift
 // drives the grounded rider, with no CarJumpOut speed term.
 if(roll.kind==='bike')return pedReactionMotion({x:0,y:root.y},heading);
 if(roll.kind==='train')return pedReactionMotion(root,heading);
 const end=Math.min(to,JUMP_OUT_CARRY);
 const forward=roll.initialSpeed*Math.pow(.96,end*50)*Math.max(0,end-from);
 return pedReactionMotion({x:root.x,y:root.y+forward},heading);
}

/** CPhysical::ApplyAirResistance, then CPed::UpdatePosition 0x589e34.
 * Only a grounded ped steers toward the animation. The .01
 * native correction limit applies to the vector, not to each axis. */
export function stepVehicleFall(velocity:Horizontal,vertical:number,target:Horizontal|undefined,dt:number,limitCorrection=true){
 if(dt<=0)return;
 // 6477dc–804 sets the correction limit for class 0. An upright train
 // jump uses the complete animation velocity when CJ reaches the ground.
 if(!limitCorrection&&target){
  velocity.x=target.x/dt;velocity.z=target.z/dt;return;
 }
 const speed=Math.hypot(velocity.x,velocity.z,vertical)/50;
 const drag=Math.pow(Math.max(0,1-speed*NATIVE_PED_AIR_RESISTANCE),dt*50);
 velocity.x*=drag;velocity.z*=drag;
 if(!target)return;
 const dx=target.x/dt-velocity.x,dz=target.z/dt-velocity.z;
 const amount=Math.min(1,25*dt/(Math.hypot(dx,dz)||1));
 velocity.x+=dx*amount;velocity.z+=dz*amount;
}
