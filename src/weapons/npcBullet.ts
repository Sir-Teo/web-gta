import RAPIER from '@dimforge/rapier3d-compat';
import {Vector3} from 'three';
import {SHOTGUN_TYPES,shotgunPelletCount,shotgunPelletFrame,shotgunPelletOffset} from '../simulation/npcGun';
import {isVehicleCollisionPart} from '../simulation/nativeVehicleBody';
import type {Simulation} from '../simulation/Simulation';
import type {WorldBike} from '../simulation/WorldBike';
import type {WorldCar} from '../simulation/WorldCar';
import type {SeatedShot} from '../vehicle/nativeDieInCar';
import {pelletContact,type PelletContact} from './bulletLine';
import {bulletTyreHit,pushShotVehicle} from './bulletVehicle';
import {shotgunBodyContacts} from './shotgunObject';
import type {NpcBulletLine,NpcBulletShooter,PedBulletIntersection} from './skinnedPedBulletLine';
import type {NativeWeaponInfo} from './weaponData';

interface NpcBulletTrace {
 sim:Simulation;
 body:RAPIER.RigidBody;
 vehicle?:WorldCar|WorldBike;
 cars:Iterable<WorldCar>;
 bikes?:Iterable<WorldBike>;
 shooter?:NpcBulletShooter;
 bulletLine?:NpcBulletLine;
 seatedShot?:SeatedShot;
 playerHit?:NonNullable<Parameters<SeatedShot>[5]>['playerHit'];
 random?:()=>number;
}

/** CTaskSimpleGangDriveBy::FireGun and the on-foot gun task both call
 * CWeapon::Fire. Resolve the centre line first, including tyre and seat
 * precedence. Spread belongs to this victim only and spends no extra ammo. */
export function traceNpcBullet(source:Vector3,direction:Vector3,range:number,heading:number,info:NativeWeaponInfo,o:NpcBulletTrace){
 const {sim,body,vehicle,cars,bikes,shooter}=o;
 const line=(dir:Vector3,length:number):PedBulletIntersection|null|undefined=>o.bulletLine
  ?o.bulletLine(source,dir,length,body)
  :sim.world.castRayAndGetNormal(new RAPIER.Ray(source,dir),length,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,body);
 const check=(dir:Vector3,length:number)=>{
  const shot=line(dir,length),reach=shot?.timeOfImpact??length;
  const tyre=bulletTyreHit(cars,source,dir,reach,{bikes,excludeBody:vehicle?.car.body.handle,hitCollider:shot?.collider.handle});
  const seat=o.seatedShot?.(source,dir,length,vehicle??body,shot?.collider.parent(),{distance:tyre?.t??reach,tyre:!!tyre,playerHit:o.playerHit,shooter});
  return {shot,tyre,seated:seat&&seat.t<=length?seat:undefined};
 };
 const {shot,tyre,seated}=check(direction,range);
 const distance=seated?.t??tyre?.t??shot?.timeOfImpact??range;
 const end=source.clone().addScaledVector(direction,distance);
 let pellets=1,contacts:PelletContact[]|undefined;
 // A direct hit on an exposed rider uses the ped model. Transfer through
 // the vehicle to an occupant has already selected the head hit.
 if(SHOTGUN_TYPES.has(info.type)&&(seated?.direct||!seated&&!tyre&&shot)){
  const surface=!seated&&shot&&shot.pedPiece===undefined&&shot.collider.handle!==sim.playerCollider.handle;
  const panel=surface&&isVehicleCollisionPart(shot.collider);
  const model=surface&&(panel||sim.isObjectCollider?.(shot.collider.handle,true))
   ?shotgunBodyContacts(shot,end,direction,heading,info,undefined,o.random):undefined;
  if(model){
   pellets=model.length;
   contacts=model;
  }else{
   if(surface&&!panel)contacts=[pelletContact(shot,end)];
   const depth=Math.max(.05,distance*(.05/info.accuracy)*1.3),{right,up}=shotgunPelletFrame(direction,heading);
   for(let i=1;i<shotgunPelletCount(info.type);i++){
    const offset=shotgunPelletOffset(depth,o.random);
    const dir=end.clone().addScaledVector(right,offset.across).addScaledVector(up,offset.up).sub(source);
    const length=dir.length();dir.divideScalar(length||1);
    if(seated?.direct){
     const rider=check(dir,length+.5).seated;
     if(rider?.direct&&rider.victim===seated.victim)pellets++;
    }else{
     const pellet=line(dir,length+.5);
     if(!pellet||pellet.collider.handle!==shot?.collider.handle)continue;
     pellets++;
     contacts?.push(pelletContact(pellet,source.clone().addScaledVector(dir,pellet.timeOfImpact)));
    }
   }
  }
 }
 return {shot,tyre,seated,end,contacts,shotDamage:info.damage*pellets};
}

/** DoBulletImpact 0x100499c58–ca0 loads the base damage at each
 * vehicle contact. The final negative count scales ped damage only.
 * Each hit checks proofs and the current vehicle health independently. */
export function applyNpcVehicleHits(vehicle:WorldCar|WorldBike|import('../simulation/WorldBoat').WorldBoat|import('../simulation/WorldPlane').WorldPlane,
 shot:PedBulletIntersection,end:Vector3,info:NativeWeaponInfo,contacts:readonly PelletContact[]|undefined,shooter?:NpcBulletShooter,shooterOnBike=false){
 const by=shooter&&{ped:shooter.damageSource??shooter};
 const apply=({normal,point}:Pick<PelletContact,'normal'|'point'>)=>{
  pushShotVehicle(vehicle,normal,point,info.type);
  if('helicopter' in vehicle)vehicle.damage(info.damage,info.type,false,by);
  else vehicle.damage(info.damage,undefined,false,undefined,{weapon:info.type,byPlayer:false,by,point,shooterOnBike});
 };
 if(contacts)contacts.forEach(apply);
 else apply({normal:shot.normal,point:end});
}
