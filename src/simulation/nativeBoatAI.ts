import {nativeAtanOfXY,nativePlanarHeading,nativeRadianDelta} from '../core/nativeAtan';
/* A script's boat under CAutoPilot as the iOS executable drives it. BOAT_GOTO_COORDS (0x02D3, iOS 0x1001d5f30) and
 * BOAT_STOP (0x02D4, iOS 0x1001d5f80) set the mission (+0x4ea), the destination (+0x51c), the cruise speed (+0x500) and
 * bEngineOn, and make the boat STATUS_PHYSICS. CBoat::ProcessControl (iOS 0x10045c26c) then runs SteerAICarWithPhysics
 * (0x1001984f0) on it with or without a driver, which writes m_fSteerAngle (+0x600), m_fGasPedal (+0x608) and
 * m_fBreakPedal (+0x60c) from SteerAICarWithPhysics_OnlyMission (0x100198dbc). gta-reversed has none of these. */
export const MISSION_NONE=0,MISSION_GOTOCOORDINATES_ASTHECROWSWIMS=14,MISSION_PLANE_CRASH_AND_BURN=57,MISSION_HELI_CRASH_AND_BURN=58;
/** CAutoPilot's m_nCruiseSpeed as its constructor sets it. */
export const DEFAULT_CRUISE_SPEED=10;
export interface BoatPilot {mission:number;target:{x:number;y:number;z:number};cruiseSpeed:number;engineOn:boolean}
export interface BoatAIBody {position:{x:number;y:number};forward:{x:number;y:number};moveSpeed:{x:number;y:number}}
export interface BoatAIControls {steer:number;gas:number;brake:number;handbrake:boolean}
/** A mission the stop and the go-to leave alone: a plane's or a heli's crash. */
const crashing=(mission:number)=>mission===MISSION_PLANE_CRASH_AND_BURN||mission===MISSION_HELI_CRASH_AND_BURN;
/** SET_BOAT_CRUISE_SPEED (0x02DB, iOS 0x1001d6064): the float truncated and stored in the byte. */
export function boatCruiseSpeed(speed:number){return Math.trunc(speed)&0xff;}
/** BOAT_GOTO_COORDS: MISSION_GOTOCOORDINATES_ASTHECROWSWIMS to (x, y); a z at or under -100 is the water's level there
 * (`waterAt`), any other the handler stores as 0. The engine is on unless broken, and a cruise speed under 2 is 1. */
export function boatGotoCoords(pilot:BoatPilot,x:number,y:number,z:number,engineBroken:boolean,waterAt:(x:number,y:number)=>number|undefined){
 if(!crashing(pilot.mission))pilot.mission=MISSION_GOTOCOORDINATES_ASTHECROWSWIMS;
 pilot.target={x,y,z:z<=-100?waterAt(x,y)??0:0};
 pilot.engineOn=!engineBroken;
 if(pilot.cruiseSpeed<=1)pilot.cruiseSpeed=1;
}
/** BOAT_STOP: no mission (unless crashing), the engine off, the cruise speed 0. */
export function boatStop(pilot:BoatPilot){
 if(!crashing(pilot.mission))pilot.mission=MISSION_NONE;
 pilot.engineOn=false;pilot.cruiseSpeed=0;
}
function boatTurn(body:BoatAIBody,target:{x:number;y:number}){
 const f=Math.fround;
 const angle=nativeAtanOfXY(f(f(target.x)-f(body.position.x)),f(f(target.y)-f(body.position.y)));
 return nativeRadianDelta(angle,nativePlanarHeading(body.forward.x,body.forward.y));
}

function boatThrottle(body:BoatAIBody,cruiseSpeed:number){
 const f=Math.fround,vx=f(body.moveSpeed.x),vy=f(body.moveSpeed.y);
 const speed=f(Math.sqrt(f(f(vx*vx)+f(vy*vy)))),cruise=f(cruiseSpeed),short=f(cruise+f(speed*-60));
 if(short<=0)return short<-5?f(-.2):f(-.1);
 const ratio=f(short/cruise);
 return ratio>.25?1:f(1+f(f(.25-ratio)*-4));
}

/** SteerAIBoatWithPhysicsHeadingForTarget (iOS 0x10019c4dc): turn toward the point by the angle between the bow and
 * it, wrapped into [-PI, PI] and held within ±0.5; open the throttle by how far the speed (60 × the move speed a frame,
 * in 2D) falls short of the cruise speed, fully once it is a quarter short, easing to none at the cruise speed; over
 * it, reverse at 0.1, or 0.2 when 5 over, with the steering turned round. No brake. */
export function steerAIBoatHeadingForTarget(body:BoatAIBody,target:{x:number;y:number},cruiseSpeed:number):BoatAIControls{
 const turn=Math.min(.5,Math.max(-.5,boatTurn(body,target))),gas=boatThrottle(body,cruiseSpeed);
 return {steer:gas<0?-turn:turn,gas,brake:0,handbrake:false};
}
/** SteerAICarWithPhysics_OnlyMission for a boat's missions: the go-to above, and MISSION_NONE's (0x100198e68) no steer
 * or gas, half brake and the handbrake. */
export function steerAIBoat(pilot:BoatPilot,body:BoatAIBody):BoatAIControls{
 if(pilot.mission===MISSION_GOTOCOORDINATES_ASTHECROWSWIMS)return steerAIBoatHeadingForTarget(body,pilot.target,pilot.cruiseSpeed);
 return {steer:0,gas:0,brake:.5,handbrake:true};
}

export const MISSION_BOAT_ATTACKPLAYER=21,MISSION_BOAT_CIRCLEPLAYER=64;
type MarineMission=typeof MISSION_BOAT_ATTACKPLAYER|typeof MISSION_BOAT_CIRCLEPLAYER;
type MarineTarget={position:{x:number;y:number;z:number};moveSpeed:{x:number;y:number}};
/** CCarAI::FindPoliceBoatMissionForWantedLevel uses far blocking for a low-level vehicle pursuit. */
export function policeBoatAssignment(wanted:number,inVehicle:boolean){
 if(!inVehicle)return MISSION_BOAT_CIRCLEPLAYER;
 return wanted>=2&&wanted<=6?MISSION_BOAT_ATTACKPLAYER:4;
}
const chaseSpeeds=[8,10,15,20,25,30,40];
/** PC CarAI.cpp 1137: the task at the start of the step owns this step's cruise speed. */
export function policeBoatSpeed(current:MarineMission,wanted:number){
 return current===MISSION_BOAT_CIRCLEPLAYER?10:chaseSpeeds[wanted];
}
export function policeBoatOrders(current:MarineMission,wanted:number,inVehicle:boolean){
 if(!wanted)return;
 const mission:MarineMission=inVehicle?MISSION_BOAT_ATTACKPLAYER:MISSION_BOAT_CIRCLEPLAYER;
 return {mission,cruiseSpeed:policeBoatSpeed(current,wanted)};
}
/** PC carctrl.cpp 7490 and 7568. Both velocities are native displacement per frame.
 * Unlike a scripted go-to, the patrol keeps the whole signed turn even when backing. */
export function steerPoliceBoat(body:BoatAIBody&MarineTarget,target:MarineTarget,mission:MarineMission,cruiseSpeed:number,seed:number){
 const f=Math.fround,p=target.position;
 const x=f(p.x-body.position.x),y=f(p.y-body.position.y),z=f(p.z-body.position.z);
 const xy=f(f(x*x)+f(y*y)),distance=f(Math.sqrt(f(xy+f(z*z))));
 let point:{x:number;y:number};
 if(mission===MISSION_BOAT_ATTACKPLAYER){
  const seconds=Math.min(2,f(distance/20));
  const lead=(v:number)=>f(f(v*seconds)*60);
  point={x:f(p.x+lead(target.moveSpeed.x)),y:f(p.y+lead(target.moveSpeed.y))};
 }else{
  const length=f(Math.sqrt(xy)),side=seed&1?-12:26;
  const dx=length?f(x/length):1,dy=length?f(y/length):0;
  point={x:f(p.x+f(dy*side)),y:f(p.y-f(dx*side))};
 }
 const steer=boatTurn(body,point);
 // The gun test uses the signed angle, including large negative turns.
 const fire=mission===MISSION_BOAT_ATTACKPLAYER&&distance<40&&steer<f(.15);
 return {steer,gas:boatThrottle(body,cruiseSpeed),brake:0,handbrake:false,fire};
}
