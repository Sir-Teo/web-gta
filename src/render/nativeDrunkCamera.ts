import {Matrix4,Vector3,type Camera} from 'three';

/** CCamera::Process after view selection and collision, before positional
 * shake. A single game frame can be rendered or queried for aim more than once. */
export class NativeDrunkCamera{
 private phase=0;
 private cosine=0;
 private sine=0;
 private readonly front=new Vector3();
 private readonly right=new Vector3();
 private readonly up=new Vector3();
 private readonly basis=new Matrix4();

 advance(intensity:number){
  if(!intensity){this.cosine=this.sine=0;return;}
  const strength=Math.min(1,Math.max(0,intensity/255));
  const angle=this.phase*Math.PI/180;
  this.cosine=Math.cos(angle)*strength;
  this.sine=Math.sin(angle)*strength;
  this.phase=(this.phase+5)%360;
 }

 apply(camera:Camera){
  const c=this.cosine,s=this.sine;
  if(!c&&!s)return;
  // Native X,Y,Z correspond to renderer X,-Z,Y. Source moves in X,Z,
  // while front and up move in X,Y. Preserve the selected camera's roll.
  camera.position.x-=.02*c;
  camera.position.y-=.02*s;
  const {up,front,right}=this;
  up.set(0,1,0).applyQuaternion(camera.quaternion);
  up.x+=.05*c;up.z-=.05*s;up.normalize();
  front.set(0,0,-1).applyQuaternion(camera.quaternion);
  front.x-=.1*c;front.z+=.1*s;front.normalize();
  right.crossVectors(front,up).normalize();
  up.crossVectors(right,front).normalize();
  camera.quaternion.setFromRotationMatrix(this.basis.makeBasis(right,up,front.negate()));
 }
}
