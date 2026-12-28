import {Matrix3,Vector3,type Matrix4,type Object3D} from 'three';
import type {DffModel} from '../assets/dff';
import {frameModelPosition} from '../vehicle/nativeBikeWheels';

export interface BikeBars{
 chassisMatrix:Matrix4;
 grip:Vector3;
 authored:boolean;
}
export interface RiderHands{bars:BikeBars;right:boolean}

/** Slot 1 is the leaned chassis. The steering fork in slot 2 rotates
 * independently. Dummy 10 is stored in native clump coordinates. */
export function bindBikeBars(root:Object3D,model:Pick<DffModel,'frames'>,id:number):BikeBars|undefined{
 const chassis=root.getObjectByName('chassis_dummy');if(!chassis)return;
 const index=model.frames.findIndex(f=>f.name.toLowerCase()==='bargrip');
 const grip=new Vector3().copy(frameModelPosition(model,index));
 const authored=grip.lengthSq()>0;
 if(!authored)grip.set(.25,id===509 ? .21 : .29,id===509 ? .69 : .525);
 // composeVehicleRoot updates this matrix in place each frame. Keep
 // animation snapshots independent of the scene graph and its parent links.
 return {chassisMatrix:chassis.matrixWorld,grip,authored};
}

/** CBike::FixHandsToBars, Android 0x6bd86c. Post-process the sampled
 * driver pose without rotating the bones. Fingers inherit the entire
 * wrist shift. The next animation sample restores the local matrices. */
export class BikeHandPlacement{
 private basis=new Matrix3();
 private palm=new Vector3();
 private target=new Vector3();
 private delta=new Vector3();
 private local=new Vector3();
 constructor(private bone:(id:number)=>Object3D|undefined){}

 apply({bars:{chassisMatrix:matrix,grip,authored},right}:RiderHands){
  const hand=this.bone(24);if(!hand)return;
  this.palm.copy(grip);
  if(authored){
   // Both grips use the same palm adjustment measured on the right hand.
   const offset=this.target.set(-.075,-.03,0).applyMatrix3(this.basis.setFromMatrix4(hand.matrixWorld));
   this.palm.add(offset.applyMatrix3(this.basis.setFromMatrix4(matrix).transpose()));
  }
  if(right)this.place(22,301,.333,.667,this.target.copy(this.palm).applyMatrix4(matrix));
  this.palm.x=-this.palm.x;
  this.place(32,302,.4,.75,this.target.copy(this.palm).applyMatrix4(matrix));
 }

 private place(id:number,helperId:number,upperWeight:number,lowerWeight:number,target:Vector3){
  const upper=this.bone(id),lower=this.bone(id+1),wrist=this.bone(id+2);
  if(!upper||!lower||!wrist)return;
  this.delta.setFromMatrixPosition(wrist.matrixWorld).sub(target).negate();
  // Native writes absolute skin matrices. Here the parent already
  // contributes its displacement to each child in the hierarchy.
  this.shift(upper,upperWeight);
  this.shift(lower,lowerWeight-upperWeight);
  this.shift(wrist,1-lowerWeight);
  const helper=this.bone(helperId);
  if(helper&&helper.parent!==upper)this.shift(helper,upperWeight);
  upper.updateMatrixWorld(true);
  if(helper&&helper.parent!==upper)helper.updateMatrixWorld(true);
 }
 private shift(bone:Object3D,weight:number){
  if(!bone.parent)return;
  const shift=this.local.copy(this.delta).multiplyScalar(weight).applyMatrix3(this.basis.setFromMatrix4(bone.parent.matrixWorld).invert());
  const m=bone.matrix.elements;
  m[12]+=shift.x;m[13]+=shift.y;m[14]+=shift.z;
  bone.matrixWorldNeedsUpdate=true;
 }
}
