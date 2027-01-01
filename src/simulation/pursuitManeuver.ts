import type {RigidBody} from '@dimforge/rapier3d-compat';
import {nativeAtanOfXY,nativeRadianDelta} from '../core/nativeAtan';
import {physicsForwardSpeed,physicsMoveMagnitude,physicsPlanarLength,physicsSteerLimit} from '../vehicle/nativeCarCtrl';
import {nativeQuaternionBasis} from './nativeVehicleQuaternion';

type V={x:number;y:number;z:number};
type Motion={position:V;forward:V;moveSpeed:V};
export type PursuitManeuver={action:'wait'|'handbrakeTurnLeft'|'handbrakeTurnRight'|'boost';ms:number;angle?:number};
const f=Math.fround;
const magnitude=(v:V)=>physicsMoveMagnitude(f(v.x),f(v.y),f(v.z));
const dotXY=(a:V,b:V)=>f(f(f(a.x)*f(b.x))+f(f(a.y)*f(b.y)));
function planarUnit(v:V){
 const x=f(v.x),y=f(v.y),length=physicsPlanarLength(x,y);
 if(!length)return {x:1,y:0,z:0};
 const inv=f(1/length);
 return {x:f(x*inv),y:f(y*inv),z:0};
}

/** CCarAI::UpdateCarAI, PC carai.cpp:1522–1613. Alignment uses the
 * horizontal axes. Speed, separation and the final side test are 3D. */
export function pursuitManeuver(car:Motion&{right:V},player:Motion):PursuitManeuver|undefined{
 const targetSpeed=magnitude(player.moveSpeed);
 if(targetSpeed<=f(.1))return;
 const speed=magnitude(car.moveSpeed);
 const gap={x:f(f(player.position.x)-f(car.position.x)),y:f(f(player.position.y)-f(car.position.y)),z:f(f(player.position.z)-f(car.position.z))};
 const distance=magnitude(gap),alignment=dotXY(planarUnit(player.forward),planarUnit(car.forward));
 if(targetSpeed>speed&&dotXY(player.forward,car.forward)>0){
  const behind=f(f(physicsPlanarLength(gap.x,gap.y)*.5)*physicsPlanarLength(f(player.moveSpeed.x),f(player.moveSpeed.y)));
  if(-dotXY(gap,player.moveSpeed)>behind){
   // At 12–20 units both can apply. BOOST overwrites WAIT.
   if(distance<20&&alignment>f(.8)&&targetSpeed>f(.6)&&speed<f(targetSpeed-f(.2))){
    const x=f(f(player.position.x)+f(f(player.moveSpeed.x)*120));
    const y=f(f(player.position.y)+f(f(player.moveSpeed.y)*120));
    const heading=nativeAtanOfXY(f(x-f(car.position.x)),f(y-f(car.position.y)));
    const angle=nativeRadianDelta(heading,nativeAtanOfXY(car.forward.x,car.forward.y));
    const limit=physicsSteerLimit(speed);
    return {action:'boost',ms:250,angle:Math.max(-limit,Math.min(limit,angle))};
   }
   if(distance>12)return {action:'wait',ms:250};
  }
 }
 if(alignment<f(-.8)&&targetSpeed>f(.3)&&distance<45&&speed>f(.5)){
  const side=physicsForwardSpeed(gap,car.right);
  if(Math.abs(side)<15)return {action:side<0?'handbrakeTurnLeft':'handbrakeTurnRight',ms:2000};
 }
}

export function pursuitMotion(body:RigidBody){
 const p=body.translation(),v=body.linvel(),q=body.rotation();
 const {forward,right}=nativeQuaternionBasis({x:q.x,y:-q.z,z:q.y,w:q.w});
 return {position:{x:p.x,y:-p.z,z:p.y},forward,right,moveSpeed:{x:v.x/50,y:-v.z/50,z:v.y/50}};
}

/** TEMPACT_BOOST_USE_STEERING_ANGLE adds forward velocity before the
 * ordinary throttle update. Convert the native 50 Hz units back to m/s. */
export function applyPursuitBoost(body:RigidBody,dt:number){
 const {forward,moveSpeed}=pursuitMotion(body),amount=f(f(dt*50)*f(.012));
 const boosted=(v:number,axis:number)=>f(f(v)+f(axis*amount))*50;
 body.setLinvel({x:boosted(moveSpeed.x,forward.x),y:boosted(moveSpeed.z,forward.z),z:-boosted(moveSpeed.y,forward.y)},true);
}
