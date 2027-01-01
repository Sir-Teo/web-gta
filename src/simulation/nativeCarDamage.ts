import {VEHICLE_ELASTICITY} from './nativeObjectDamage';

/** CDamageManager and CAutomobile::VehicleDamage rules for ordinary cars. */
/** eVehicleCollisionComponent: the COL surface piece byte. */
export const COLLISION_COMPONENT={default:0,bonnet:1,boot:2,bumpFront:3,bumpRear:4,doorLF:5,doorRF:6,doorLR:7,doorRR:8,wingLF:9,wingRF:10,wingLR:11,wingRR:12,windscreen:0x13} as const;
/** ePanelDamageState / eDoorStatus. */
export const DAMSTATE={ok:0,opened:1,damaged:2,openedDamaged:3,notPresent:4} as const;
/** tComponent. */
export const COMPONENT={wheelLF:1,wheelRF:2,wheelLR:3,wheelRR:4,bonnet:5,boot:6,doorLF:7,doorRF:8,doorLR:9,doorRR:10,wingLF:11,wingRF:12,wingLR:13,wingRR:14,windscreen:15,bumpFront:16,bumpRear:17} as const;
/** ePanels order and eDoors order, with their frame base names. */
export const PANEL_FRAMES=['wing_lf','wing_rf','wing_lr','wing_rr','windscreen','bump_front','bump_rear'] as const;
export const DOOR_FRAMES=['bonnet','boot','door_lf','door_rf','door_lr','door_rr'] as const;
const GROUP_MULT=[2.5,1.25,3.2,1.4,2.5,2.8,.5];
export interface NativeCarDamage {panels:number[];doors:number[];lights:boolean[];wheels:number[]}
export const createCarDamage=():NativeCarDamage=>({panels:[0,0,0,0,0,0,0],doors:[0,0,0,0,0,0],lights:[false,false,false,false],wheels:[0,0,0,0]});
export type ComponentChange={kind:'panel'|'door'|'wheel';index:number;state:number};
/** CDamageManager::ProgressPanelDamage. */
export function progressPanel(damage:NativeCarDamage,panel:number,random:()=>number){
 const state=damage.panels[panel];
 if(state===DAMSTATE.openedDamaged)return false;
 if(state===DAMSTATE.damaged){if(Math.floor(random()*(panel===4?2:8))!==0)return false;damage.panels[panel]=DAMSTATE.openedDamaged;return true;}
 damage.panels[panel]=state+1;return true;
}
/** 0x6fe120–15c advances the windscreen once per crossing. On entering
 * DAMSTATE_DAMAGED it rolls for a shatter on the same round. */
export function progressShotWindscreen(damage:NativeCarDamage,random:()=>number){
 if(!progressPanel(damage,4,random))return false;
 if(damage.panels[4]===DAMSTATE.damaged)progressPanel(damage,4,random);
 return true;
}
/** CDamageManager::ProgressDoorDamage. */
export function progressDoor(damage:NativeCarDamage,door:number,random:()=>number){
 const state=damage.doors[door];
 if(state===DAMSTATE.ok||state===DAMSTATE.opened){damage.doors[door]=DAMSTATE.damaged;return true;}
 if(state===DAMSTATE.damaged){damage.doors[door]=DAMSTATE.openedDamaged;return true;}
 if(state===DAMSTATE.openedDamaged){if(Math.floor(random()*8)!==0)return false;damage.doors[door]=DAMSTATE.notPresent;return true;}
 return false;
}
/** CDamageManager::ApplyDamage: group multiplier, windscreen 0.6, progression above 150. */
export function applyComponentDamage(damage:NativeCarDamage,component:number,intensity:number,random:()=>number):ComponentChange|undefined{
 let group:number,index:number;
 if(component>=COMPONENT.wheelLF&&component<=COMPONENT.wheelRR){group=1;index=component-1;}
 else if(component===COMPONENT.bonnet){group=3;index=0;}
 else if(component===COMPONENT.boot){group=4;index=1;}
 else if(component>=COMPONENT.doorLF&&component<=COMPONENT.doorRR){group=2;index=component-COMPONENT.bonnet;}
 else if(component>=COMPONENT.wingLF&&component<=COMPONENT.wingRR){group=5;index=component-COMPONENT.wingLF;}
 // GetComponentGroup puts the windscreen with the bumpers as a panel (upstream fix db11601c08; the pinned mapping
 // lit a fifth light).
 else if(component===COMPONENT.windscreen||component===COMPONENT.bumpFront||component===COMPONENT.bumpRear){group=0;index=component-COMPONENT.wingLF;}
 else return undefined;
 let value=intensity*GROUP_MULT[group];if(component===COMPONENT.windscreen)value*=.6;
 if(value<=150)return undefined;
 if(group===1){if(damage.wheels[index]>=2)return undefined;damage.wheels[index]++;return {kind:'wheel',index,state:damage.wheels[index]};}
 if(group===2||group===3||group===4)return progressDoor(damage,index,random)?{kind:'door',index,state:damage.doors[index]}:undefined;
 if(group===5)damage.lights[index]=true;
 return progressPanel(damage,index,random)?{kind:'panel',index,state:damage.panels[index]}:undefined;
}
/** CAutomobile::VehicleDamage component routing for one collision (collision path, intensity ×4). */
export function applyCollisionComponents(damage:NativeCarDamage,piece:number,intensity:number,mass:number,sideways:{localDir:number;dirDotRight:number;van?:boolean;fightWeapon?:number},random:()=>number,weapon=false){
 const changes:ComponentChange[]=[],apply=(component:number)=>{const change=applyComponentDamage(damage,component,intensity*4,random);if(change)changes.push(change);};
 switch(piece){
  case COLLISION_COMPONENT.bonnet:apply(COMPONENT.bonnet);break;
  case COLLISION_COMPONENT.boot:apply(COMPONENT.boot);break;
  case COLLISION_COMPONENT.bumpFront:{
   apply(COMPONENT.bumpFront);
   // CAutomobile::VehicleDamage builds the choice bits after the
   // bumper hit. Its switch then visits bonnet, wings and glass in order.
   const f=Math.fround,offset=f(sideways.localDir),force=f(sideways.dirDotRight);
   const impulse=f(intensity),heavy=impulse>f(f(mass)*f(.35));
   const right=offset>f(.7)||offset>.5&&force<-.5&&heavy;
   const left=offset<f(-.7)||offset<-.5&&force>.5&&heavy;
   const weaponHit=weapon||sideways.fightWeapon!==undefined&&sideways.fightWeapon<=46;
   if(damage.panels[5]>=DAMSTATE.opened&&
     (impulse>f(f(mass)*f(.3))||weaponHit&&Math.floor(random()*4)===0))apply(COMPONENT.bonnet);
   if(right)apply(COMPONENT.wingRF);
   else if(left)apply(COMPONENT.wingLF);
   // The bullet path has already checked the line against the windscreen.
   if(!weapon&&damage.panels[5]>=DAMSTATE.damaged&&impulse>f(f(mass)*f(.2)))apply(COMPONENT.windscreen);
   break;
  }
  case COLLISION_COMPONENT.bumpRear:{
   apply(COMPONENT.bumpRear);
   if(damage.panels[6]<DAMSTATE.damaged)apply(COMPONENT.boot);
   // On a van the side door is processed after the boot.
   const f=Math.fround,offset=f(sideways.localDir);
   if(sideways.van&&f(intensity)>f(f(mass)*f(.35))){
    if(offset>f(.1))apply(COMPONENT.doorRR);
    else if(offset<f(-.1))apply(COMPONENT.doorLR);
   }
   break;
  }
  case COLLISION_COMPONENT.doorLF:apply(COMPONENT.doorLF);break;
  case COLLISION_COMPONENT.doorRF:apply(COMPONENT.doorRF);break;
  case COLLISION_COMPONENT.doorLR:apply(COMPONENT.doorLR);break;
  case COLLISION_COMPONENT.doorRR:apply(COMPONENT.doorRR);break;
  case COLLISION_COMPONENT.wingLF:apply(COMPONENT.wingLF);break;
  case COLLISION_COMPONENT.wingRF:apply(COMPONENT.wingRF);break;
  case COLLISION_COMPONENT.windscreen:if(!weapon)apply(COMPONENT.windscreen);break;
 }
 return changes;
}
type ImpactVector=readonly [number,number,number];
interface FixedImpactMotion {
 linear:ImpactVector;
 angular:ImpactVector;
 mass:number;
 turnMass:number;
 /** Zero for the ordinary branch. The slow upside-down branch reads this speed limit. */
 slowLimit:number;
}

/** CPhysical::ApplyCollisionAlt (iOS 0x10024e7e4), the automobile damage intensity
 * against an immovable contact. Velocities are native units per frame and the
 * contact offset is relative to the world-space center of mass. */
export function fixedCarImpactIntensity(motion:FixedImpactMotion,offset:ImpactVector,normal:ImpactVector,component?:ImpactVector){
 const f=Math.fround,[x,y,z]=offset,[nx,ny,nz]=normal,[vx,vy,vz]=motion.linear,[wx,wy,wz]=motion.angular;
 let speedX=f(vx+f(f(wy*z)-f(wz*y))),speedY=f(vy+f(f(wz*x)-f(wx*z))),speedZ=f(vz+f(f(wx*y)-f(wy*x)));
 // Android 0x4a79e4–7a24 adds the signed component speed at this point.
 // The slow inverted branch still tests the chassis linear velocity alone.
 if(component){
  speedX=f(speedX+f(component[0]));speedY=f(speedY+f(component[1]));speedZ=f(speedZ+f(component[2]));
 }
 const normalSpeed=f(f(f(speedX*nx)+f(speedY*ny))+f(speedZ*nz));
 return fixedNormalImpactIntensity(motion,offset,normal,normalSpeed);
}

/** Same effective mass and rebound for incoming damage and the missing
 * moving-surface response after Rapier has resolved the rigid velocity. */
export function fixedNormalImpactIntensity(motion:FixedImpactMotion,offset:ImpactVector,normal:ImpactVector,normalSpeed:number){
 if(normalSpeed>=0)return 0;
 const f=Math.fround,[x,y,z]=offset,[nx,ny,nz]=normal,[vx,vy,vz]=motion.linear;
 const crossX=f(f(y*nz)-f(z*ny)),crossY=f(f(z*nx)-f(x*nz)),crossZ=f(f(x*ny)-f(y*nx));
 const squared=f(f(f(crossX*crossX)+f(crossY*crossY))+f(crossZ*crossZ));
 const effectiveMass=f(1/f(f(1/motion.mass)+f(squared/motion.turnMass)));
 const slow=motion.slowLimit;
 const multiplier=Math.abs(vx)<slow&&Math.abs(vy)<slow&&Math.abs(vz)<f(slow+slow)?f(.95):f(1+f(VEHICLE_ELASTICITY));
 return f(-f(normalSpeed*multiplier)*effectiveMass);
}

/** FightHitCar (Android 0x6132a0–308) supplies an intensity directly to VehicleDamage. */
export function fightHitIntensity(attack:number,mass:number,weapon:number){
 const f=Math.fround;
 return f(f(attack)*f(f(mass)*f(weapon===9?.00075:.01)));
}
/** Direct hit, 0x6a4748–60, 0x6a513c–170 and 0x6a53c8–54bc. The attacker is
 * a ped. With no prior collision source the player-ram divisor doesn't apply. */
export function fightHitHealth(health:number,intensity:number,collisionDamageMultiplier:number,modelId:number,playerVehicle:boolean,takeLessDamage:boolean){
 const f=Math.fround,before=f(health);
 if(intensity<=25||before<=0)return before;
 let loss=f(f(f(f(intensity-25)*f(collisionDamageMultiplier))*f(.6))*f(.333));
 if(modelId===465||modelId===501||modelId===564)loss=f(loss*30);
 const after=f(before-f(collisionDamageShare(loss,{playerVehicle,takeLessDamage,hitByPlayerVehicle:false})));
 return after<=0&&before>=1?1:Math.max(0,after);
}

/** CAutomobile::VehicleDamage's collision health loss before the player/rammed-by-player divisors (the value its
 * CEventVehicleDamageCollision test reads: over 5). */
export function collisionHealthLossRaw(input:{intensity:number;mass:number;collisionDamageMultiplier:number;modelId?:number;damagerModelId?:number;damagerIsPlayer?:boolean}){
 const minimum=input.mass/1500*25;if(input.intensity<=minimum)return 0;
 let loss=(input.intensity-minimum)*input.collisionDamageMultiplier*.6;
 // The Securicar takes seven times from the player, the RC Raider, Goblin and Tiger thirty times, and anything a
 // Rhino hits fifteen times.
 if(input.modelId===428&&input.damagerIsPlayer)loss*=7;
 else if(input.modelId===465||input.modelId===501||input.modelId===564)loss*=30;
 if(input.damagerModelId===432)loss*=15;
 return loss>0?loss:0;
}
export function collisionHealthLoss(input:{intensity:number;mass:number;collisionDamageMultiplier:number;playerVehicle:boolean;hitByPlayerVehicle:boolean;modelId?:number;damagerModelId?:number;
 /** vehicleFlags.bTakeLessDamage (SET_CAR_STRONG): a sixth for the player's car, a twelfth for any other. */
 takeLessDamage?:boolean}){
 const loss=collisionHealthLossRaw({...input,damagerIsPlayer:input.hitByPlayerVehicle});if(loss<=0)return 0;
 return collisionDamageShare(loss,input);
}
/** CBike and CAutomobile divide the loss identically after their separate thresholds. */
export function collisionDamageShare(loss:number,input:{playerVehicle:boolean;hitByPlayerVehicle:boolean;takeLessDamage?:boolean}){
 if(input.playerVehicle)return input.takeLessDamage?loss/6:loss/2;
 if(input.takeLessDamage)return loss/12;
 return input.hitByPlayerVehicle?loss/1.5:loss/4;
}
/** Native burn-out: below 250 health a car burns and blows up after 5000 ms. */
export const CAR_FIRE_HEALTH=250,CAR_BURN_SECONDS=5;
/** CVehicle::ExtinguishCarFire: a car put out is lifted to 300 health (unless wrecked). */
export const CAR_EXTINGUISHED_HEALTH=300;

/** CDamageManager::m_Engine is independent of health and any attached CFire. */
export const ENGINE_DAMAGE={smoke:100,heavySmoke:200,extinguished:215,burning:225,destroyed:250} as const;
export function engineOnFire(vehicle:unknown):vehicle is {engineStatus:number}{
 return !!vehicle&&typeof vehicle==='object'&&'engineStatus' in vehicle&&
  typeof vehicle.engineStatus==='number'&&vehicle.engineStatus>=ENGINE_DAMAGE.burning;
}
export function extinguishEngine(vehicle:unknown){
 if(engineOnFire(vehicle))vehicle.engineStatus=ENGINE_DAMAGE.extinguished;
}
/** CAutomobile::VehicleDamage, PC Automobile.cpp:2222–2244. Only a
 * newly ignited engine restarts the burn clock. BF Injection has two
 * additional smoke thresholds. Neither is a general health setter. */
export function collisionEngineDamage(car:{health:number;engineStatus:number;burnTimer:number;modelId:number}){
 if(car.health<CAR_FIRE_HEALTH){
  if(car.engineStatus<ENGINE_DAMAGE.burning){car.engineStatus=ENGINE_DAMAGE.burning;car.burnTimer=0;}
 }else if(car.modelId===424){
  if(car.health<400)car.engineStatus=ENGINE_DAMAGE.heavySmoke;
  else if(car.health<600)car.engineStatus=ENGINE_DAMAGE.smoke;
 }
}

interface RolloverRide {
 body:{rotation():{x:number;z:number};linvel():{x:number;y:number;z:number}};
 health:number;canBeDamaged:boolean;
 drowning?:boolean;readonly submergedInWater?:boolean;
 engineStatus?:number;clearFireCreator?():void;
}

/** CPlayerInfo::Process (PC player.cpp:1488–1518, iOS 0x1002541a8–2b0). The counter belongs to
 * the player. Only sample a seated automobile or boat every 32 frames.
 * Physical bit 8 excludes submersion, but a wet wheel alone does not. */
export function stepPlayerRollover(count:number,frame:number,ride?:RolloverRide){
 if(frame&31)return count;
 if(!ride||ride.drowning||ride.submergedInWater)return 0;
 const f=Math.fround,q=ride.body.rotation(),up=f(1-2*(q.x*q.x+q.z*q.z));
 if(up>=0)return 0;
 const v=ride.body.linvel(),x=f(v.x/50),y=f(v.z/50),z=f(v.y/50);
 const speed=f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));
 if(speed>=f(.05))return 0;
 count+=up<-.5?2:1;
 if(count>6&&ride.canBeDamaged){
  ride.health=Math.min(ride.health,CAR_FIRE_HEALTH-1);
  if(ride.engineStatus!==undefined){
   ride.engineStatus=ENGINE_DAMAGE.burning;
   ride.clearFireCreator?.();
  }
 }
 return count;
}
