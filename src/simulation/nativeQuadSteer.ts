import type {Vec3} from '../core/math';
import type {WheelValues} from './nativeDriveContacts';

/** CAutomobile::ProcessControlInputs's keyboard steering, which the quad (a CAutomobile) shares with cars: the raw
 * steer angle moves a fifth of the way to the pad's deflection each frame and is clamped to ±1. Right is positive
 * here (the game's -x/128 has left positive); the frame step is native 50 Hz steps. */
export function rawSteerTowards(raw:number,pad:number,dt:number){
 const ts=dt*50;
 return Math.max(-1,Math.min(1,raw+(Math.max(-1,Math.min(1,pad))-raw)*Math.min(1,ts/5)));
}
/** m_fSteerAngle = lock × pow(raw, 2) with the raw angle's sign, as the fraction of the steering lock. */
export function steerFraction(raw:number){return Math.sign(raw)*raw*raw;}
/** The player's automobile with the controls disabled (or bApplyBrakes) is held to 0.28 units a frame, 14 m/s, by
 * CAutomobile::ProcessControl: the factor to scale its move speed by. */
export function controlsOffSpeedScale(speed:number){return speed>14?14/speed:1;}

/** CQuadBike::ProcessControl applies two turn forces about the centre of mass
 * before calling CAutomobile. The turn mass cancels against each unit arm.
 * Chassis axes and spin use the same basis, with turn speed in radians per
 * native step. Rotation about the local up axis is unaffected here. */
export function dampQuadTurn(turn:Vec3,right:Vec3,forward:Vec3,timeStep:number,
 compression:WheelValues,counts:WheelValues,targets:{wheelie:number;stoppie:number}){
 const pitch=dot(turn,right),roll=dot(turn,forward),noseHeight=forward.z;
 let resistance=.995,speedFactor=.5;
 if(compression.frontLeft===1&&compression.frontRight===1){
  speedFactor=.995;
  if(noseHeight>0&&(compression.rearLeft<1||compression.rearRight<1))
   resistance-=Math.min(.07,.25*Math.abs(targets.wheelie-noseHeight));
 }else if(counts.rearLeft===1&&counts.rearRight===1){
  speedFactor=.995;
  if(noseHeight<0)resistance*=.9+Math.min(.1,.3*Math.abs(targets.stoppie-noseHeight));
 }
 const x=pitch*((resistance/(1+pitch*pitch*speedFactor))**timeStep-1);
 const y=roll*((.995/(1+roll*roll))**timeStep-1);
 return {x:turn.x+right.x*x+forward.x*y,y:turn.y+right.y*x+forward.y*y,z:turn.z+right.z*x+forward.z*y};
}
function dot(a:Vec3,b:Vec3){return a.x*b.x+a.y*b.y+a.z*b.z;}
