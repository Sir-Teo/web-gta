import type RAPIER from '@dimforge/rapier3d-compat';
import {requireAsset} from '../assets/binary';
import type {CarWheel} from './nativeDriveContacts';

type Wheels=Record<CarWheel,number>;
export const LEVEL_WHEELS:Readonly<Wheels>=Object.freeze({frontLeft:0,rearLeft:0,frontRight:0,rearRight:0});

interface SpecialModel {
 readonly body:RAPIER.RigidBody;
 readonly index:number;
 wheels:Readonly<Wheels>;
}

/** CVehicle::GetSpecialColModel (Android 0x6e3cbc). The four owners
 * share capacity across vehicle types. Rapier already holds each body's
 * private geometry. The hydraulic inputs belong to the same slot. */
export class SpecialVehicleCollision {
 private readonly slots=new Array<SpecialModel|undefined>(4).fill(undefined);

 get inUse(){return this.slots.some(Boolean);}
 get(body:RAPIER.RigidBody){
  return this.slots.find(slot=>slot?.body===body);
 }
 acquire(body:RAPIER.RigidBody){
  const current=this.get(body);
  if(current)return current;
  const index=this.slots.indexOf(undefined);
  if(index<0||!body.isValid())return;
  return this.slots[index]={body,index,wheels:LEVEL_WHEELS};
 }
 /** 07F5 (0x43ef60). Even a car without the kit can reserve a slot. */
 setWheels(body:RAPIER.RigidBody,wheels:Wheels){
  requireAsset(Object.values(wheels).every(Number.isFinite),'Invalid hydraulic levels.');
  const slot=this.acquire(body);
  if(!slot)return false;
  slot.wheels={...wheels};
  return true;
 }
 release(body:RAPIER.RigidBody){
  const slot=this.get(body);
  if(slot)this.slots[slot.index]=undefined;
  return !!slot;
 }
 clear(){this.slots.fill(undefined);}
}
