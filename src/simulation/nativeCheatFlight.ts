import type RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import {sampleNativeChassis} from './nativeChassis';
import {padSteeringAxis} from './nativeSteeringInput';
import type {FlyingHandling} from '../assets/flyingHandling';
import {FLIGHT_MODEL,planeFlyingControl,stickFactor,type FlyingBody,type FlyingInputs,type NativeVec} from './nativeFlyingControl';
import {CHEATS} from './nativeCheats';

export interface FlightPad {
 leftRight:number;upDown:number;gunUpDown:number;gas:number;brake:number;
}

/** FlyingControl's -9999.99 sentinel reads the raw pad (Android 0x6dd584,
 * 0x6de660). Roll defaults to the rudder after the stick correction. */
export function cheatFlightControls(pad:FlightPad|undefined):FlyingInputs{
 if(!pad)return {rudder:0,pitch:0,roll:0,accel:0};
 const rudder=pad.leftRight/128,pitch=(Math.abs(pad.gunUpDown)>1?-pad.gunUpDown:pad.upDown)/128;
 return {rudder,pitch,roll:rudder*stickFactor(rudder,pitch),accel:(pad.gas-pad.brake)/255};
}

/** ProcessFlyingCarStuff (0x6a5870) accepts PLAYER, PHYSICS and REMOTE.
 * CBoat::ProcessControl (0x6c1f64) calls the same routine after the boat forces.
 * GetFlyingPointer (0x6c7784) defaults non-aircraft to the SEAPLANE row. */
export function flyingCheat(body:FlyingBody,flight:FlyingHandling['values'],ts:number,kind:'car'|'boat',modelId:number,status:number,pad?:FlightPad,wind?:NativeVec){
 const boat=kind==='boat';
 if(ts<=0||!CHEATS.isActive(boat?'boatsFly':'carsFly'))return false;
 if(!boat&&(modelId===539||!(status===0||status===3||status===8)||body.moveSpeed.every(v=>v===0)))return false;
 if(boat&&modelId===460)return false;
 const input=cheatFlightControls(status===0?pad:undefined);
 planeFlyingControl(body,flight,input,boat?FLIGHT_MODEL.boat:FLIGHT_MODEL.plane,ts,{wind});
 return true;
}

export function cheatFlightPad(steer:number,pitch:number,gunUpDown:number,pedals:{accelerate:number;reverse:number}):FlightPad{
 return {leftRight:padSteeringAxis(steer),upDown:padSteeringAxis(pitch),gunUpDown,
  gas:Math.round(pedals.accelerate*255),brake:Math.round(pedals.reverse*255)};
}

export interface CheatFlightFrame {flight:FlyingHandling['values'];wind?:Vec3;pad?:FlightPad}
interface Ride {body:RAPIER.RigidBody;modelId:number;missionCar:boolean;nativeBody:{boundsMin:Vec3};occupied:boolean}

/** Both drivetrains already applied gravity, drag and their road or water
 * forces. Convert only the resulting velocities for FlyingControl. */
export function stepCheatFlight(frame:CheatFlightFrame,ride:Ride,dt:number,kind:'car'|'boat',status:number,airborne:boolean,disabled=false){
 const {body}=ride;
 if(!CHEATS.isActive(kind==='boat'?'boatsFly':'carsFly')||!body.isDynamic())return;
 const c=sampleNativeChassis(body),p=body.translation(),tuple=(v:Vec3):NativeVec=>[v.x,v.y,v.z];
 const input:FlyingBody={moveSpeed:tuple(c.linear),turnSpeed:tuple(c.angular),position:[p.x,-p.z,p.y],
  right:tuple(c.right),forward:tuple(c.forward),up:[-c.direction.x,-c.direction.y,-c.direction.z],
  comWorld:tuple(c.centerOfMass),tailY:ride.nativeBody.boundsMin.y,allWheelsInAir:airborne,gearStatus:1};
 const wind=!ride.missionCar&&frame.wind?tuple(frame.wind).map(n=>-n*frame.flight.windMultiplier) as NativeVec:undefined;
 if(!flyingCheat(input,frame.flight,dt*50,kind,ride.modelId,status,!disabled&&ride.occupied?frame.pad:undefined,wind))return;
 const [mx,my,mz]=input.moveSpeed,[tx,ty,tz]=input.turnSpeed;
 body.setLinvel({x:mx*50,y:mz*50,z:-my*50},true);
 body.setAngvel({x:tx*50,y:tz*50,z:-ty*50},true);
}
