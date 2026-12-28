import type {Vec3} from '../core/math';

export interface PlaneRestState {
 position:Vec3;
 /** Exponentially averaged move and turn speeds in native units. */
 force:Vec3;
 torque:Vec3;
 frames:number;
 skip:boolean;
}

interface PlaneRestInput {
 /** World axes, metres, m/s and radians/s before applying gravity. */
 position:Vec3;
 linear:Vec3;
 angular:Vec3;
 /** CTimer::GetTimeStep, i.e. elapsed game seconds × 50. */
 timeStep:number;
 /** The previous positive damage record's entity type. */
 vehicleHit?:boolean;
 pedHit?:boolean;
 /** No vehicle collision processed and rear-right suspension compressed. */
 idle?:boolean;
 restingOnPhysical?:boolean;
}

const f=Math.fround;
function average(old:Vec3|undefined,speed:Vec3):Vec3{
 const half=(previous:number,current:number)=>f((previous+f(f(current)/50))*.5);
 return {x:half(old?.x??0,speed.x),y:half(old?.y??0,speed.y),z:half(old?.z??0,speed.z)};
}
// Native X, Y, Z correspond to browser X, -Z, Y.
function squared(x:number,y:number,z:number){return f(f(x*x+f(z*z))+y*y);}
function within(value:Vec3,limit:number,timeStep:number){
 const radius=f(f(limit)*f(timeStep));
 return squared(value.x,value.y,value.z)<=f(radius*radius);
}

/** CAutomobile::ProcessControl (Android 0x6a7a3c–0x6a7e60, 0x6a8594–b8).
 * Sample once per control frame for an abandoned fixed-wing aircraft on
 * fixed ground. Discard the state when it leaves that mode or is relocated.
 * A sleeping aircraft still receives the damage record from the last step. */
export function stepPlaneRest(previous:PlaneRestState|undefined,input:PlaneRestInput):PlaneRestState{
 const {linear,angular,timeStep}=input;
 const position={x:f(input.position.x),y:f(input.position.y),z:f(input.position.z)};
 const force=average(previous?.force,linear),torque=average(previous?.torque,angular);
 // ProcessCollision and ProcessShift (0x4a32ec, 0x4a5490) store distance
 // travelled, independent of the body's final velocity after contact.
 const old=previous?.position??position;
 const moved=f(Math.sqrt(squared(f(position.x-old.x),f(position.y-old.y),f(position.z-old.z))));
 const idle=!!input.idle&&linear.x===0&&linear.y===0&&linear.z===0;
 const forceLimit=input.vehicleHit ? .003 : .009;
 const quiet=!input.pedHit&&moved<f(.1)&&within(force,forceLimit,timeStep)&&within(torque,.003,timeStep);
 if(input.restingOnPhysical||!idle&&!quiet)return {position,force,torque,frames:0,skip:false};
 const frames=(previous?.frames??0)+1;
 return {position,force,torque,frames:Math.min(frames,10),skip:idle||frames>10};
}
