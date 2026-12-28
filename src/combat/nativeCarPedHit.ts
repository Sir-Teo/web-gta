import {PED_PIECE,WEAPON} from './nativeDamageAnim';

/* A vehicle striking a pedestrian, pinned gta-reversed 0076f9017b4aeef7433957ac2bd8b6988e9df166.
 *
 * - `carHitsPed`: the branch of CPhysical::ApplyCollision (Entity/Physical.cpp) taken when
 *   the struck entity has bDisableTurnForce, as peds do. The vehicle's mass counts ten
 *   times (fThisMassFactor), so a car barely slows while the ped takes the impact.
 * - `killPedWithCarTask`: CTaskSimpleKillPedWithCar::ProcessPed
 *   (Tasks/TaskTypes/TaskSimpleKillPedWithCar.cpp): which side was struck, run over or
 *   thrown onto the bonnet, the ped's new speed, the damage event and the push back on
 *   the car.
 *
 * CPed::KillPedWithCar (PC 0x5F0360) is a stub in the PC reference. The
 * impact thresholds below come from the mobile implementation. Native units: mass, units per 1/50 s frame, Z up. */

type V3={x:number;y:number;z:number};
const dot=(a:V3,b:V3)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V3,b:V3):V3=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const scale=(v:V3,s:number):V3=>({x:v.x*s,y:v.y*s,z:v.z*s});
const length=(v:V3)=>Math.hypot(v.x,v.y,v.z);

/** CPed's constructor: m_fMass 70, m_fTurnMass 100, m_fElasticity 0.05. */
export const PED_MASS=70,PED_ELASTICITY=.05;
/** ApplyCollision's fThisMassFactor when the other entity has bDisableTurnForce. */
export const VEHICLE_MASS_FACTOR_AGAINST_PED=10;
export const PED_CAR_KILL_INTENSITY=12;
/** CPed::KillPedWithCar (iOS 0x100333064–0x100333128). Cars and bikes use
 * the same gate. The signed normal is the one recorded on the pedestrian.
 * The player never takes the high-damage branch. */
export function pedVehicleImpact(intensity:number,normalZ:number,player=false){
 const hit=Math.fround(intensity);
 if(!player&&hit>PED_CAR_KILL_INTENSITY)return 'severe';
 if(hit>(player?10:6)||hit>3&&Math.fround(normalZ)<Math.fround(-.8))return 'rammed';
 return 'push';
}

const f=Math.fround,fastSquared=f(f(.05)*f(.05));
/** Chassis speed gate in the player scanner. Also used to avoid treating
 * an NPC running into a parked chassis as a vehicle-initiated collision. */
export const vehicleKillsPeds=(speedSq:number)=>f(speedSq)>fastSquared;

export interface VehicleAtContact {mass:number;turnMass:number;elasticity:number;
 /** Contact point relative to the vehicle's centre of mass. */
 offset:V3;moveSpeed:V3;turnSpeed:V3;hitWall?:boolean}
export interface PedCarImpact {
 /** thisDamageIntensity and entityDamageIntensity. */
 vehicleIntensity:number;pedIntensity:number;
 /** ApplyForce on the vehicle at `offset` and ApplyMoveForce on the ped. */
 vehicleForce:V3;pedForce:V3;
}

/** `normal` points from the ped towards the vehicle. Undefined when they separate. */
export function carHitsPed(vehicle:VehicleAtContact,pedMoveSpeed:V3,normal:V3,pedElasticity=PED_ELASTICITY,pedMass=PED_MASS):PedCarImpact|undefined{
 const f=VEHICLE_MASS_FACTOR_AGAINST_PED,{offset,turnSpeed}=vehicle;
 const pointSpeed={x:vehicle.moveSpeed.x+turnSpeed.y*offset.z-turnSpeed.z*offset.y,y:vehicle.moveSpeed.y+turnSpeed.z*offset.x-turnSpeed.x*offset.z,z:vehicle.moveSpeed.z+turnSpeed.x*offset.y-turnSpeed.y*offset.x};
 const vThis=dot(pointSpeed,normal),vPed=dot(pedMoveSpeed,normal);
 const arm=cross(offset,normal),thisMass=1/(dot(arm,arm)/(f*vehicle.turnMass)+1/(f*vehicle.mass));
 const common=(pedMass*vPed+thisMass*vThis)/(pedMass+thisMass),difference=vThis-common;
 if(difference>=0)return undefined;
 const e=(pedElasticity+vehicle.elasticity)*.5;
 const thisAfter=vehicle.hitWall?common:common-e*difference,pedAfter=common-(vPed-common)*e;
 const vehicleIntensity=(thisAfter-vThis)*thisMass,pedIntensity=-((pedAfter-vPed)*pedMass);
 const vehicleForce=scale(normal,vehicleIntensity/f);if(vehicleForce.z<0)vehicleForce.z=0;
 const pedForce=scale(normal,-pedIntensity);
 if(pedForce.z<0){
  pedForce.z=0;
  if(Math.abs(vThis)<.01){pedForce.x*=.5;pedForce.y*=.5;}
 }
 return {vehicleIntensity,pedIntensity,vehicleForce,pedForce};
}

/** eDirection as CEventDamage stores it: 0 front, 1 left, 2 back, 3 right. */
export type PedHitSide=0|1|2|3;
export interface KillPedWithCarInput {
 carPosition:V3;right:V3;forward:V3;up:V3;
 /** The vehicle collision model's bounding box. */
 boundsMin:V3;boundsMax:V3;
 carMoveSpeed:V3;carMass:number;
 pedPosition:V3;
 /** CPedGeometryAnalyser::ComputePedHitSide(ped, car): still a retail stub, so the
  * caller derives it from the car's speed in the ped's frame. */
 pedHitSide:PedHitSide;
}
export interface KillPedWithCarResult {
 weapon:number;pedPiece:number;direction:PedHitSide;
 /** The ped's new move speed, units per frame. */
 pedMoveSpeed:V3;
 /** bKnockedUpIntoAir: thrown up onto the bonnet. */
 knockedUpIntoAir:boolean;
 /** AE_PED_CRUNCH on the vehicle audio (with CLocalisation::KnockDownPeds). */
 crunch:boolean;
 /** The ped landed on the bonnet: DamageCarBonnet may tear an open bonnet off. */
 onBonnet:boolean;
 /** ApplyMoveForce on the vehicle. */
 vehicleForce:V3;
 /** CEventDamage's damage from CPedDamageResponseCalculator. */
 damage:number;
}

/** CTaskSimpleKillPedWithCar::ProcessPed (0x6564A0). */
export function killPedWithCarTask(o:KillPedWithCarInput):KillPedWithCarResult{
 const goingForward=dot(o.forward,o.carMoveSpeed)>=0;
 const pedToCar={x:o.pedPosition.x-o.carPosition.x,y:o.pedPosition.y-o.carPosition.y,z:o.pedPosition.z-o.carPosition.z};
 // "Ped's position in the car's object space". The reversed code calls TransformPoint,
 // which would map it into world space; the comparisons against the bounding box need
 // the object-space coordinates, so the inverse rotation is used.
 const local={x:dot(pedToCar,o.right),y:dot(pedToCar,o.forward),z:dot(pedToCar,o.up)};
 let direction=o.pedHitSide,weapon:number=WEAPON.rammedByCar,pedMoveSpeed:V3={x:0,y:0,z:0},crunch=false,onBonnet=false;
 let side:'left'|'right'|'back';
 const runOver=()=>{
  pedMoveSpeed={x:o.carMoveSpeed.x*.9,y:o.carMoveSpeed.y*.9,z:0};crunch=true;
  if(direction===1||direction===3)direction=0;
 };
 if(Math.abs(local.x)>o.boundsMax.x*.99){
  side=local.x<0?'left':'right';
  if(Math.abs(local.y)<Math.abs((goingForward?o.boundsMax.y:o.boundsMin.y)*.85)){weapon=WEAPON.runOverByCar;runOver();}
 }else if(local.z>.1){
  side='back';onBonnet=true;
  const speed=length(o.carMoveSpeed);
  const apply=(x:number,w:number)=>{const t=(x-o.pedPosition.z)/(w/speed);pedMoveSpeed=speed>0?scale(o.carMoveSpeed,t/speed):{x:0,y:0,z:0};};
  const b=o.boundsMin,B=o.boundsMax;
  if(o.forward.z<=-.2)apply(b.y*o.forward.z+B.x*o.up.z+o.carPosition.z,goingForward?B.y-b.y:-b.y);
  else if(o.forward.z>=.1)apply(B.y*o.forward.z+B.z*o.up.z+o.carPosition.z,B.y<=0?B.y-b.y:B.y);
  else apply(B.z*o.up.z+o.carPosition.z,goingForward?B.y:-b.y);
 }else{side='back';runOver();}
 const pedPiece=side==='left'?PED_PIECE.leftArm:side==='right'?PED_PIECE.rightArm:PED_PIECE.ass;
 const distance=length(pedToCar)||1,push=Math.min(1,o.carMass/1400)*-100/distance;
 return {weapon,pedPiece,direction,pedMoveSpeed,knockedUpIntoAir:side==='back',crunch,onBonnet,vehicleForce:scale(pedToCar,push),damage:1000};
}

export interface PlayerCarScan {
 /** Native axes. Pedestrian origin relative to the car, before projection. */
 relative:V3;right:V3;forward:V3;up:V3;boundsMin:V3;boundsMax:V3;
 /** Linear speed in native units per frame. No wheel or blade velocity. */
 speed:V3;intensity:number;normalZ:number;stuck:boolean;standing:boolean;walkDot:number;
}
const nativeDot=(v:V3,w:V3)=>f(v.z*w.z+f(v.x*w.x+f(v.y*w.y)));
function unit(v:V3):V3{
 const len=f(Math.sqrt(nativeDot(v,v)));
 if(!len)return {x:1,y:0,z:0};
 const inv=f(1/len);
 return {x:f(v.x*inv),y:f(v.y*inv),z:f(v.z*inv)};
}

/** CCollisionEventScanner 0x5b0290. Choose a cone using the COL centre,
 * then measure approach from the vehicle origin or along its side axis. */
function approach(o:PlayerCarScan,v:V3){
 const {boundsMin:lo,boundsMax:hi,relative:r,right,forward,up}=o;
 const x=(lo.x+hi.x)*.5,y=(lo.y+hi.y)*.5,z=(lo.z+hi.z)*.5;
 const dx=right.x*x+forward.x*y+up.x*z-r.x,dy=right.y*x+forward.y*y+up.y*z-r.y;
 const pi=f(Math.PI),cone=f(Math.atan2(hi.x-lo.x,hi.y-lo.y));
 let angle=f(f(Math.atan2(-forward.x,forward.y))-f(Math.atan2(-dx,dy)));
 if(angle>=pi)angle=f(angle-2*pi);
 else if(angle< -pi)angle=f(angle+2*pi);
 if(Math.abs(angle)<cone||Math.abs(angle)>f(pi-cone))return nativeDot(unit(r),v);
 return (angle>0?-1:1)*nativeDot(right,v);
}

/** ProcessCollisionSectorList may already have accepted a direct wall
 * impact. Otherwise the on-foot player uses the scanner at 0x5afb7c.
 * The event kind also records the scanner result for browser diagnostics. */
export function playerCarScan(o:PlayerCarScan):PlayerCarResponse{
 const v={x:f(o.speed.x),y:f(o.speed.y),z:f(o.speed.z)},none:PlayerCarResponse={event:{kind:'none'}};
 if(!vehicleKillsPeds(nativeDot(v,v)))return none;
 if(o.stuck&&pedVehicleImpact(o.intensity,o.normalZ,true)==='rammed')
  return {killWithCar:o.intensity,event:{kind:'hit',intensity:o.intensity}};
 if(approach(o,v)<=f(.1))return none;
 const own=o.standing?Math.min(0,f(o.walkDot)):0;
 const intensity=Math.max(0,Math.min(20,f(f(o.intensity)+own*PED_MASS)));
 return {event:{kind:'hit',intensity}};
}

/** KillPedWithCar 0x5992c0. Class 9 (CBike and CBmx) uses −0.75. Velocity in m/s gives
 * the impulse in kg m/s. The vertical bias comes after projection. */
export function playerCarReaction(relative:V3,up:V3,velocity:V3,mass:number,bike=false){
 const h=dot(relative,up),plane={x:relative.x-up.x*h,y:relative.y-up.y*h,z:relative.z-up.z*h};
 const n=unit(plane),amount=(bike?-.75:-.5)*nativeDot(n,velocity)*Math.min(mass,1600)*Math.min(mass/1600,1);
 return {arm:scale(plane,.25),impulse:scale({...n,z:n.z-.2},amount)};
}

/** CEventHandler::ComputeVehicleCollisionResponse for an event that
 * reached the handler (Android 0x4f2c78). Ordinary on-foot CJ contacts
 * bypass this event and go through playerCarScan above. */
export interface PlayerCarCollision {
 /** Vehicle move speed squared, in units per frame. */
 carSpeedSq:number;
 /** The player's impact intensity from carHitsPed. */
 intensity:number;
 /** CEntity::m_bIsStuck: the player could not be moved out of the way. */
 stuck:boolean;standing:boolean;inAir:boolean;
 /** (forward x m_vecAnimMovingShiftLocal.y) . impact normal, in units per frame. */
 forwardImpactDot:number;
 /** CPlayerData::m_fMoveBlendRatio. */
 moveBlendRatio:number;
 hasDriver:boolean;
 /** Unarmed, brass knuckles, golf club or knife. */
 fistWeapon:boolean;
 pedMass?:number;
}
export type PlayerCarResponse={killWithCar?:number;
 event:{kind:'hit';intensity:number}|{kind:'look'}|{kind:'shakeFist'}|{kind:'annoy'}|{kind:'none'}};
export function playerVehicleCollision(o:PlayerCarCollision):PlayerCarResponse{
 const out:PlayerCarResponse={event:{kind:'none'}};
 if(o.stuck&&vehicleKillsPeds(o.carSpeedSq))out.killWithCar=o.intensity;
 if(f(Math.sqrt(f(o.carSpeedSq)))>f(.05)){
  let intensity=o.intensity;
  if(o.standing&&o.forwardImpactDot<0)intensity=Math.max(0,o.forwardImpactDot*(o.pedMass??PED_MASS)+intensity);
  out.event={kind:'hit',intensity:Math.min(20,intensity)};
 }else if(!o.inAir){
  if(o.moveBlendRatio!==0||!o.hasDriver)out.event={kind:'look'};
  else out.event={kind:o.fistWeapon?'shakeFist':'annoy'};
 }else if(f(Math.sqrt(f(o.carSpeedSq)))>f(.001))out.event={kind:'hit',intensity:o.intensity};
 return out;
}
export const PLAYER_CAR_DAMAGE=30,PLAYER_TRAIN_DAMAGE=150;

/** CPhysical::ProcessCollisionSectorList 0x4a47f0. Signed normal on
 * the pedestrian, never the magnitude of the resulting impulse. */
export function trainDirectImpact(speed:V3,normal:V3,fallen:boolean){
 const v={x:f(speed.x),y:f(speed.y),z:f(speed.z)};
 return nativeDot(v,normal)>f(.2)||fallen&&nativeDot(v,v)>f(.0005);
}

/** KillPedWithCar 0x598c74. Keep the speed perpendicular to the rail
 * and replace the parallel component. All inputs share the same units. */
export function trainPedSpeed(velocity:V3,train:V3,wall:boolean):V3{
 if(wall)return {x:0,y:0,z:0};
 const n=unit(train),along=dot(n,velocity);
 return {x:velocity.x-n.x*along+.3*train.x,y:velocity.y-n.y*along+.3*train.y,z:0};
}
