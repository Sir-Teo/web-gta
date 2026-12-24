import type {VehicleIdeRecord} from '../assets/vehicleIde';
import type {CarWheel} from '../simulation/nativeDriveContacts';
import {nativeWheelScale} from '../vehicle/nativeWheelScale';
import {bindNativeCarFrames} from './nativeCarFrames';
import {bindNativeWheelAnimation,type WheelAnimationPoses} from './nativeWheelAnimation';
import {Matrix4,type Object3D} from 'three';
import {requireAsset} from '../assets/binary';
import type {BikeWheelFrames} from '../assets/bikeWheelFrames';
/** Roll the imported wheel frames about native X, leaving their centers, parents and original scale intact. */
export function bindBikeWheelRoll(root:Object3D,frames:BikeWheelFrames){
 const indices=[...frames.front,...frames.rear];
 requireAsset(new Set(indices).size===indices.length&&frames.front.length>0&&frames.rear.length>0,'Bike wheels require distinct frames on both axles.');
 const targets=indices.map(index=>{
  const matches:Object3D[]=[];root.traverse(object=>{if(object.userData.nativeFrame===index)matches.push(object);});
  requireAsset(matches.length===1&&!matches[0].matrixAutoUpdate,'Expected one imported bike wheel frame.');
  const frame=matches[0],basis=frame.matrix.clone(),position=[basis.elements[12],basis.elements[13],basis.elements[14]] as const;basis.setPosition(0,0,0);
  return {frame,basis,position};
 });
 const rotation=new Matrix4();
 return {update(previous:readonly number[],current:readonly number[],alpha:number){
  requireAsset(previous.length===targets.length&&current.length===targets.length&&[...previous,...current,alpha].every(Number.isFinite)&&alpha>=0&&alpha<=1,'Invalid bike wheel interpolation.');
  targets.forEach(({frame,basis,position},i)=>{
   rotation.makeRotationX(previous[i]+(current[i]-previous[i])*alpha);
   frame.matrix.copy(rotation).multiply(basis).setPosition(...position);frame.matrixWorldNeedsUpdate=true;
  });
 }};
}

/** Offset the four quad wheel dummies from the authored centres along local Z and
 * let the automobile renderer mirror the left wheels and steer the front pair. */
export function bindQuadWheelRoll(root:Object3D,indices:Record<CarWheel,number>,vehicle:Pick<VehicleIdeRecord,'type'|'id'|'misc'|'frontWheelSize'|'rearWheelSize'>){
 const frames=bindNativeCarFrames(root,indices);
 const scale=(rear:boolean)=>vehicle.frontWheelSize&&vehicle.rearWheelSize?nativeWheelScale({
  rear,frontSize:vehicle.frontWheelSize,rearSize:vehicle.rearWheelSize,wheelScale:1,handlingFlags:0,
  modelId:vehicle.id,vehicleType:vehicle.type,wheelModel:(vehicle.misc??-1)!==-1,
 }):undefined;
 const front=scale(false),back=scale(true);
 const animation=bindNativeWheelAnimation(frames,wheel=>wheel.startsWith('rear')?back:front);
 // resolveBikeWheelFrames stores left/right pairs in axle order.
 const order=['frontLeft','frontRight','rearLeft','rearRight'] as const;
 const poses=()=>Object.fromEntries(order.map(wheel=>[wheel,{rotation:0,speed:0,steering:0,height:frames.wheels[wheel].matrix.elements[14]}])) as WheelAnimationPoses;
 const rest=poses(),before=poses(),after=poses();
 return {update(previous:readonly number[],current:readonly number[],alpha:number,steer=0,previousHeight?:readonly number[],currentHeight?:readonly number[]){
  for(const [i,wheel] of order.entries()){
   before[wheel].height=rest[wheel].height+(previousHeight?.[i]??0);
   after[wheel].height=rest[wheel].height+(currentHeight?.[i]??0);
   before[wheel].rotation=previous[i];after[wheel].rotation=current[i];
   before[wheel].steering=after[wheel].steering=i<2?steer:0;
  }
  animation.update(before,after,alpha);
 }};
}
