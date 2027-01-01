import {attachedDiveFootprint,computeMoveDirToAvoidEntity} from './nativeAttachedDive';

/* A pedestrian in the path of a moving vehicle, pinned gta-reversed 0076f9017b4aeef7433957ac2bd8b6988e9df166.
 *
 * - CEventHandler::ComputeVehiclePotentialCollisionResponse (Events/EventHandler.cpp, 0x4C0C80)
 *   answers CEventPotentialGetRunOver. It is fully reversed and needs no decision maker:
 *   evasive steps, dives, raised hands, shaken fists and flights from a honking player.
 * - CVehiclePotentialCollisionScanner::ScanForVehiclePotentialCollisionEvents (0x603720) is a retail
 *   stub. The event is raised by the warning half of CCarCtrl::SlowCarDownForPedsSectorList, which
 *   `potentialGetRunOver` follows as the iOS executable has it (0x1001941b8, with ScanForPedDanger
 *   0x1001949b0 for the box): peds strictly inside a box of ±44 round the player's vehicle (±14 round
 *   one that ran FindMaximumSpeedForThisCarInTraffic, else ±11), under 6 above or below it and 3 off
 *   its slope; every one within 7 units of a honking player's vehicle; and, for a vehicle the player
 *   or the AI drives, one on its side of travel that it reaches within 1 s, moving faster than 0.05
 *   units a frame, no further to the side than half its width plus 0.35. (Vice City's had an 11-unit
 *   box, 4 units of height, 4 s and 0.5, and led a reversing vehicle with its back.)
 * - CPedGeometryAnalyser::ComputeMoveDirToAvoidEntity (0x5F3730) uses the PC projection of all three axes.
 * Vectors here are on the ground plane of one frame; the vehicle's `forward` and `right` are unit
 * vectors in that frame and its bounds are the collision model's local X (width) and Y (length). */

type V2={x:number;z:number};
const dot=(a:V2,b:V2)=>a.x*b.x+a.z*b.z;

/** ScanForPedDanger's half box: 11, or 44 round the player's vehicle. */
export const PED_DANGER_SCAN_DISTANCE=11,PLAYER_PED_DANGER_SCAN_DISTANCE=44;
export interface GetRunOverVehicle {
 position:V2;height:number;forward:V2;right:V2;
 /** The matrix's forward and right in the renderer's axes (y up); flat ones when absent. */
 forward3?:{x:number;y:number;z:number};right3?:{x:number;y:number;z:number};
 up3?:{x:number;y:number;z:number};
 boundsMin:{x:number;y:number;z?:number};boundsMax:{x:number;y:number;z?:number};
 /** Move speed along the forward vector, units per 1/50 s frame. */
 forwardSpeed:number;
 /** CVehicle::m_HornCounter is running. */
 horn:boolean;
 /** STATUS_PLAYER: the player is driving. */
 playerDriven:boolean;
 /** FindPlayerVehicle includes a passenger. Only the driver incurs anger. */
 playerPassenger?:boolean;
 /** The AI drives it under physics (a STOP_FOR_CARS car on rails, or one nobody drives, warns nobody). */
 aiDriven?:boolean;
 /** Half the scan box for an AI vehicle: 14 when it ran FindMaximumSpeedForThisCarInTraffic, else 11. */
 scanHalf?:number;
}

/** PC carctrl.cpp:2582–2611. A horn warning alone never increments
 * anger. Test the path too when the horn and the approach coincide. */
export function vehicleWarning(ped:V2&{height:number},v:GetRunOverVehicle){
 const to={x:ped.x-v.position.x,z:ped.z-v.position.z},dz=ped.height-v.height;
 const ride=v.playerDriven||v.playerPassenger;
 const half=ride?PLAYER_PED_DANGER_SCAN_DISTANCE:v.scanHalf??PED_DANGER_SCAN_DISTANCE;
 if(!(Math.abs(to.x)<half&&Math.abs(to.z)<half&&Math.abs(dz)<6))return;
 const f=v.forward3??{x:v.forward.x,y:0,z:v.forward.z},r=v.right3??{x:v.right.x,y:0,z:v.right.z};
 if(!(Math.abs(dz-(to.x*f.x+to.z*f.z)*f.y)<3))return;
 const speed=v.forwardSpeed;
 if((ride||v.aiDriven)&&Math.abs(speed)>.05){
  const along=to.x*f.x+dz*f.y+to.z*f.z,front=v.boundsMax.y;
  if((along<0)===(speed<0)&&Math.abs(along)>front&&Math.abs(along)-front<Math.abs(speed)*50&&
   Math.abs(to.x*r.x+dz*r.y+to.z*r.z)<=v.boundsMax.x+.35)return 'path';
 }
 if(ride&&v.horn&&to.x*to.x+to.z*to.z+dz*dz<49)return 'horn';
}

export function potentialGetRunOver(ped:V2&{height:number},v:GetRunOverVehicle){
 return vehicleWarning(ped,v)!==undefined;
}

/** Convert the renderer's ground plane to the native XY plane. */
function warningFootprint(v:GetRunOverVehicle){
 const toNative=(a:V2&{y?:number})=>({x:a.x,y:-a.z,z:a.y??0});
 return attachedDiveFootprint({
  position:toNative(v.position),right:toNative(v.right3??v.right),forward:toNative(v.forward3??v.forward),
  up:v.up3?toNative(v.up3):{x:0,y:0,z:1},
  bounds:{min:{...v.boundsMin,z:v.boundsMin.z??0},max:{...v.boundsMax,z:v.boundsMax.z??0}},
 },0);
}

export function avoidDirection(ped:V2,v:GetRunOverVehicle,corners=warningFootprint(v)){
 const dir=computeMoveDirToAvoidEntity({x:ped.x,y:-ped.z,z:0},corners);
 return {x:dir.x,z:-dir.y};
}

export type GetRunOverResponse=
 /** A secondary IK request can leave the primary task alone. */
 {task:'none';lookMs?:number}|
 {task:'evasiveStep'|'evasiveDive';avoid:V2}|
 /** CTaskSimpleHandsUp(3000) facing the vehicle. */
 {task:'handsUp'}|
 /** CTaskSimpleShakeFist, turned to the vehicle first when `face` is set. */
 {task:'shakeFist';face:boolean}|
 /** CTaskComplexFleeEntity from the vehicle, 60 units, 750 to 1250 ms. */
 {task:'flee';seconds:number}|
 /** CTaskSimpleAchieveHeading towards the vehicle. */
 {task:'face';lookMs:number};

/** ComputeVehiclePotentialCollisionResponse for a street ped (not the player). `random01` is
 * GetRandomNumberInRange(0.f, 1.f) and `randomInt1000` GetRandomNumberInRange(0, 1000). */
export function vehiclePotentialCollisionResponse(o:{ped:V2&{height?:number};inVehicle?:boolean;isCop:boolean;createdByGame:boolean;
 vehicle:GetRunOverVehicle;random01:number;randomInt1000:number;
 /** The event already being handled is a potential run-over. */
 respondingToRunOver:boolean;randomRange:(min:number,max:number)=>number}):GetRunOverResponse{
 const v=o.vehicle;if(o.inVehicle)return {task:'none'};
 // 0x4C0DA2: use the midpoint of the projected leading or trailing
 // face at the ped's height. The vehicle axes retain their pitch and roll.
 const corners=warningFootprint(v),avoid=()=>avoidDirection(o.ped,v,corners);
 const speed=v.forwardSpeed,perSecond=speed*50,i=speed>0?0:1;
 const toCentre={x:o.ped.x-(corners[i].x+corners[3-i].x)*.5,z:o.ped.z+(corners[i].y+corners[3-i].y)*.5};
 const forward=v.forward3??v.forward,along=dot(toCentre,forward),across=dot(toCentre,v.right3??v.right);
 if(Math.abs(along)<=Math.abs(2*perSecond)){
  if(Math.abs(speed)<=.05)return {task:'none'};
  const r=o.random01,slow=Math.abs(speed)<=.3;
  const evadeBack=slow?.02:.05,hornNeeded=slow?.05:.1,evadeFront=slow?.1:.2,margin=slow?.7:.175;
  const heightDelta=v.height-(o.ped.height??v.height);
  if(dot({x:v.position.x-o.ped.x,z:v.position.z-o.ped.z},forward)+heightDelta*(v.forward3?.y??0)>0){
   if(v.boundsMax.x-margin<Math.abs(across))return r>=evadeFront*.5?{task:'evasiveStep',avoid:avoid()}:{task:'shakeFist',face:true};
   if(r<evadeFront)return {task:'handsUp'};
  }else{
   if(r>hornNeeded&&!v.horn)return {task:'none'};
   if(r>evadeBack)return {task:'evasiveStep',avoid:avoid()};
  }
  return {task:'evasiveDive',avoid:avoid()};
 }
 if(v.playerDriven&&o.createdByGame&&v.horn&&!o.respondingToRunOver){
  const n=o.randomInt1000;
  if(n<25&&!o.isCop)return {task:'flee',seconds:o.randomRange(750,1250)/1000};
  if(n<100)return {task:'shakeFist',face:true};
  // 100 to 399 look at the car (an IK request); 100 to 199 also turn to it.
  if(n<400)return {task:n<200?'face':'none',lookMs:1300};
 }
 return {task:'none'};
}
