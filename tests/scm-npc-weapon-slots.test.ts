import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {decodeScmInstruction} from '../src/assets/scm';
import {WEAPON} from '../src/combat/nativeDamageAnim';
import {ScmMission} from '../src/simulation/ScmMission';
import type {ScriptPedWeapon} from '../src/simulation/ScmPedPool';
import {nativeWeaponInfo,readWeaponData,WEAPON_FLAG} from '../src/weapons/weaponData';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const data=readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
const {pistol,desertEagle,shotgun,spas12,microUzi,mp5,ak47,m4}=WEAPON;
const position={x:100,y:200,z:3};
type Body={held?:ScriptPedWeapon;health?:number;frozen?:boolean};

// As in the browser, each body exposes just the selected weapon. The script
// must retain other slots and pick up rounds actually spent by the actor.
async function passenger(){
 const info=(type:number)=>nativeWeaponInfo(data,type)!;
 const order=vi.fn(),sequence=vi.fn();
 const host={
  spawnScriptVehicle:async()=>({position}),scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>position,
  scriptVehicleMatrix:()=>({position,right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}}),
  scriptVehicleMaximumPassengers:()=>3,playerVehicleEntity:()=>undefined,playerPed:()=>({position,health:100}),
  spawnScriptPedInCar:async()=>({}),spawnScriptPedOnCar:async()=>({}),spawnScriptPed:async()=>({}),scriptPedAlive:()=>true,
  scriptPedHeading:()=>0,setScriptPedHeading:()=>{},
  placeScriptPed:()=>{},setScriptPedFrozen:(ped:Body,frozen:boolean)=>{ped.frozen=frozen;},
  scriptPedPosition:()=>position,scriptPedHealth:(ped:Body)=>ped.health??100,scriptPedArea:()=>0,
  setScriptPedHealth:(ped:Body,health:number)=>{ped.health=health;},setScriptPedArea:()=>{},removeScriptPed:()=>{},
  weaponTypeInfo:(type:number)=>({slot:info(type).slot,model:info(type).models[0],throwing:!!(info(type).flags&WEAPON_FLAG.throw)}),
  giveScriptPedOrder:order,giveScriptPedSequence:sequence,scriptPedHasOrder:()=>true,scriptVehicleSeatDoor:()=>position,
  giveScriptPedWeapon:(ped:Body,type:number,ammo:number,clip?:ScriptPedWeapon)=>{
   ped.held={type,ammo,rounds:clip?.rounds,reload:clip?.reload};
  },
  clearPedWeapon:(ped:Body,type:number)=>{if(ped.held?.type===type)ped.held=undefined;},
  clearPedWeapons:(ped:Body)=>{ped.held=undefined;},
  scriptPedActiveWeapon:(ped:Body)=>({type:ped.held?.type??0,melee:!ped.held}),
  scriptPedWeapon:(ped:Body)=>ped.held,
  setScriptPedAmmo:(ped:Body,ammo:number)=>{ped.held!.ammo=ammo;},
  pedWeaponInSlot:(ped:Body,slot:number)=>{
   const gun=ped.held&&info(ped.held.type).slot===slot?ped.held:{type:0,ammo:0};
   return {type:gun.type,ammo:gun.ammo,model:info(gun.type).models[0]};
  },
 };
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any),w=m.runtime.world!;
 const car=m.vehicles.create(492,position);
 await m.vehicles.whenSettled(car);
 const h=w.createCharInsideCar!(car,4,7,0);
 const ready=()=>vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 await ready();
 const body=()=>m.peds.entity(h) as Body;
 const attach=async(type:number)=>{
  // A seated ped must leave the cabin first (590cb0). Keep the inventory
  // assertions below on the same handle, with the rider now on the car.
  m.peds.detachFromCar(h,position);await ready();
  w.attachPedToCar!(h,car,{x:0,y:0,z:1},0,Math.PI/2,type);await ready();
 };
 const detach=async()=>{w.detachPedFromCar!(h);await ready();};
 return {m,w,h,ready,body,attach,detach,order,sequence,give:(type:number,ammo:number)=>w.givePedWeapon!(h,type,ammo),
  select:(type:number)=>w.setPedCurrentWeapon!(h,type),active:()=>w.pedActiveWeapon!(h).type,
  slot:(index:number)=>w.pedWeaponInSlot!(h,index),ammo:(type:number)=>w.pedWeaponAmmo!(h,type),
  has:(type:number)=>w.pedHasWeapon!(h,type)};
}

test('a kill task with no ammo takes the first positive slot, preserving an interrupted shotgun reload',async()=>{
 const {m,h,body,ready,give,slot,has,select}=await passenger();
 m.peds.detachFromCar(h,position);await ready();
 give(m4,60);give(pistol,0);give(shotgun,8);
 Object.assign(body().held!,{rounds:0,reload:.46});
 // An empty clip during a reload must not trigger a switch.
 expect(m.peds.depletedWeapon(body(),body().held!)).toBeUndefined();
 give(WEAPON.grenade,1);
 const held=body().held!;
 held.ammo=held.rounds=0;
 expect(m.peds.afterWeaponFire(body(),held,1)).toBeUndefined();
 expect(m.peds.weaponOf(h)).toEqual({type:WEAPON.grenade,ammo:0,rounds:0});
 const next=m.peds.depletedWeapon(body(),held);
 expect(next).toEqual({type:shotgun,ammo:8,rounds:0,reload:.46});
 body().held=next;
 expect(slot(3)).toEqual({type:shotgun,ammo:8,model:349});
 expect(has(WEAPON.grenade)).toBe(true);
 expect(slot(8)).toEqual({type:WEAPON.grenade,ammo:0,model:342});
 select(m4);expect(body().held!.ammo).toBe(60);
});

test('a kill task can switch to slot zero or unarmed while preserving a spent gun for later grants',async()=>{
 const {m,give,body,active,slot,has}=await passenger();
 give(pistol,0);
 const empty=m.peds.depletedWeapon(body(),body().held!);
 expect(empty).toEqual({type:0,ammo:0});
 body().held=undefined;
 expect(active()).toBe(0);
 expect(has(pistol)).toBe(true);
 give(pistol,10);give(WEAPON.brassKnuckle,1);give(WEAPON.molotov,0);
 body().held=m.peds.depletedWeapon(body(),body().held!);
 expect(active()).toBe(WEAPON.brassKnuckle);
 expect(slot(2)).toMatchObject({type:pistol,ammo:10});
 give(WEAPON.unarmed,3);give(WEAPON.teargas,0);
 expect(m.peds.depletedWeapon(body(),body().held!)).toEqual({type:0,ammo:3});
 body().held=undefined;
 expect(slot(0)).toMatchObject({type:0,ammo:3});
});

test('SYN5 grants tear gas, selects it and throws once despite the 500 ms script operand',async()=>{
 const {m,h,body,ready,order,active}=await passenger();
 m.peds.detachFromCar(h,position);await ready();
 // Original GIVE_WEAPON_TO_CHAR, SET_CURRENT_CHAR_WEAPON and TASK_SHOOT_AT_COORD.
 const start=1673061,end=decodeScmInstruction(script,1673077).end;
 const code=new Uint8Array(end-start+2);
 code.set(script.subarray(start,end));code.set([0x4e,0],end-start);
 const {thread}=m.runtime.start(0,[],{space:code,mission:true});
 thread.usesMissionCleanup=false;
 thread.writeInt({type:2,value:528},h);
 thread.run(0,100,1);
 expect(active()).toBe(WEAPON.teargas);
 expect(order).toHaveBeenCalledWith(body(),{kind:'gunAt',point:{x:-1652.5,y:1396,z:Math.fround(6.2)},fire:true,throwing:true,seconds:Infinity});
});

test('each satchel grants a detonator and the last selects it before a lower slot can take over',async()=>{
 const {m,give,body,active,has,slot}=await passenger();
 give(pistol,7);give(WEAPON.satchel,2);
 expect(has(WEAPON.detonator)).toBe(false);
 const held=body().held!;
 held.ammo=1;held.rounds=0;
 expect(m.peds.afterWeaponFire(body(),held,2)).toBeUndefined();
 expect(active()).toBe(WEAPON.satchel);
 expect(slot(12)).toEqual({type:WEAPON.detonator,ammo:1,model:364});
 held.ammo=0;
 body().held=m.peds.afterWeaponFire(body(),held,1);
 expect(body().held).toEqual({type:WEAPON.detonator,ammo:2,rounds:1,reload:0});
 expect(slot(8)).toEqual({type:WEAPON.satchel,ammo:0,model:363});
 expect(m.peds.depletedWeapon(body(),body().held!)).toBeUndefined();
 body().held!.ammo=body().held!.rounds=0;
 body().held=m.peds.depletedWeapon(body(),body().held!);
 expect(active()).toBe(pistol);
 expect(slot(12)).toMatchObject({type:WEAPON.detonator,ammo:0});
});

test('the last satchel selects its detonator even with infinite ammo, ignoring stale bodies',async()=>{
 const {m,give,body,slot,ready,h}=await passenger();
 give(WEAPON.satchel,1);
 const previous=body();
 m.peds.detachFromCar(h,position);await ready();
 expect(m.peds.afterWeaponFire(previous,previous.held!,1)).toBeUndefined();
 expect(m.peds.depletedWeapon(previous,{type:WEAPON.satchel,ammo:0})).toBeUndefined();
 body().held=m.peds.afterWeaponFire(body(),body().held!,1);
 expect(slot(12)).toMatchObject({type:WEAPON.detonator,ammo:1});
 expect(slot(8)).toMatchObject({type:WEAPON.satchel,ammo:1});
});

test('only direct TASK_SHOOT_AT_COORD selects ThrowControl, using the weapon at issue time',async()=>{
 const {m,w,h,give,body,ready,order,sequence}=await passenger();
 const task={kind:'shootAtCoord' as const,...position,time:50};
 const gun={kind:'gunAt',point:position,fire:true,seconds:.05};
 const throwing={...gun,throwing:true,seconds:Infinity};
 give(WEAPON.teargas,1);
 w.givePedScriptedTask!(h,task,0x668);
 expect(order).not.toHaveBeenCalled();
 await ready();
 give(shotgun,12);
 (m as any).processRunners(.02);
 expect(order).toHaveBeenLastCalledWith(body(),throwing);
 w.givePedScriptedTask!(h,task,0x668);
 expect(order).toHaveBeenLastCalledWith(body(),gun);
 for(const type of [WEAPON.grenade,WEAPON.teargas,WEAPON.molotov,WEAPON.satchel]){
  give(type,1);
  w.givePedScriptedTask!(h,task,0x668);
  expect(order).toHaveBeenLastCalledWith(body(),throwing);
  w.givePedSequence!(h,[task],false,0x618);
  expect(sequence).toHaveBeenLastCalledWith(body(),[gun],false,0);
 }
 w.givePedScriptedTask!(h,{...task,kind:'aimGunAtCoord'},0x667);
 expect(order).toHaveBeenLastCalledWith(body(),{...gun,fire:false});
 const target=m.peds.adopt({},4,7,position,0);
 w.givePedScriptedTask!(h,{kind:'shootAtPed',target,time:50},0x74d);
 expect(order).toHaveBeenLastCalledWith(body(),{kind:'gunAt',target,fire:true,seconds:.05});
});

test('selecting fists or a different gun leaves the other NPC slots available to SCM',async()=>{
 const {give,select,active,body,slot,ammo,has}=await passenger();
 give(pistol,12);give(ak47,34);
 expect(active()).toBe(ak47);
 expect(has(pistol)).toBe(true);
 expect(ammo(pistol)).toBe(12);
 select(0);
 expect(active()).toBe(0);
 // GET_CHAR_WEAPON_IN_SLOT subtracts one before calling the world adapter.
 expect(slot(2)).toEqual({type:pistol,ammo:12,model:346});
 expect(slot(5)).toEqual({type:ak47,ammo:34,model:355});
 select(pistol);
 expect(body().held).toMatchObject({type:pistol,ammo:12});
 select(desertEagle);
 expect(active()).toBe(pistol);
 select(ak47);
 expect(body().held).toMatchObject({type:ak47,ammo:34});
});

test('SET_CURRENT 0 selects slot zero while an unarmed grant replaces brass knuckles',async()=>{
 const {w,give,select,active,slot,has}=await passenger();
 expect(w.weaponTypeSlot!(WEAPON.unarmed)).toBe(0);
 expect(w.weaponTypeModel!(WEAPON.unarmed)).toBe(-1);
 expect(w.weaponTypeSlot!(WEAPON.brassKnuckle)).toBe(0);
 give(WEAPON.brassKnuckle,1);
 give(pistol,17);
 // Android 0x418648 calls SetCurrentWeapon(int) with slot 0.
 select(0);
 expect(active()).toBe(WEAPON.brassKnuckle);
 expect(slot(0)).toEqual({type:WEAPON.brassKnuckle,ammo:1,model:331});
 select(0);
 expect(active()).toBe(WEAPON.brassKnuckle);
 give(WEAPON.unarmed,1);
 expect(active()).toBe(0);
 expect(has(WEAPON.brassKnuckle)).toBe(false);
 expect(slot(0)).toMatchObject({type:0,model:-1});
 give(WEAPON.unarmed,2);
 expect(slot(0)).toEqual({type:0,ammo:3,model:-1});
 select(WEAPON.brassKnuckle);
 expect(active()).toBe(0);
 select(pistol);
 expect(active()).toBe(pistol);
});

test('a repeated gift in slot 10 reselects it without adding ammo, unlike ordinary melee weapons',async()=>{
 const {give,slot,active,has}=await passenger();
 // CPed::GiveWeapon 0x587380 returns the gift slot immediately for the same type.
 give(WEAPON.flowers,2);give(WEAPON.flowers,7);
 expect(slot(10)).toEqual({type:WEAPON.flowers,ammo:2,model:325});
 give(WEAPON.knife,3);give(WEAPON.knife,6);
 expect(slot(1)).toEqual({type:WEAPON.knife,ammo:9,model:335});
 give(WEAPON.flowers,6);
 expect(active()).toBe(WEAPON.flowers);
 expect(slot(10)).toEqual({type:WEAPON.flowers,ammo:2,model:325});
 give(WEAPON.cane,4);
 expect(slot(10)).toEqual({type:WEAPON.cane,ammo:4,model:326});
 expect(has(WEAPON.flowers)).toBe(false);
});

// ARM64 CPed::GiveWeapon 0x587398 carries ammunition for replacements in slots 3–5.
test.each([[pistol,desertEagle,5],[shotgun,spas12,14],[microUzi,mp5,14],[ak47,m4,14]])(
 'replacing type %i with %i leaves %i rounds in the slot',async(first,next,total)=>{
  const {give,active,has,ammo,slot}=await passenger();
  give(first,9);give(next,5);
  expect(active()).toBe(next);
  expect(has(first)).toBe(false);
  expect(ammo(first)).toBe(0);
  expect(ammo(next)).toBe(total);
  expect(slot(nativeWeaponInfo(data,next)!.slot)).toMatchObject({type:next,ammo:total});
 });

test('a repeat grant adds to live post-shot ammunition, including after switching away',async()=>{
 const {give,body,ammo,active,slot}=await passenger();
 give(mp5,20);
 body().held!.ammo-=3;
 give(mp5,2);
 expect(ammo(mp5)).toBe(19);
 body().held!.ammo--;
 give(pistol,8);
 expect(slot(4)).toEqual({type:mp5,ammo:18,model:353});
 give(mp5,6);
 expect(active()).toBe(mp5);
 expect(body().held).toMatchObject({type:mp5,ammo:24});
 give(mp5,99999);
 expect(ammo(mp5)).toBe(99999);
});

test('switching to a replacement SMG carries the inactive slot’s remaining rounds',async()=>{
 const {give,body,ammo,slot,active}=await passenger();
 give(microUzi,12);
 body().held!.ammo-=5;
 give(ak47,24);
 give(mp5,8);
 expect(active()).toBe(mp5);
 expect(slot(4)).toEqual({type:mp5,ammo:15,model:353});
 expect(ammo(microUzi)).toBe(0);
 expect(ammo(ak47)).toBe(24);
});

test('SET and ADD address a slot while ammo and ownership queries match an exact type',async()=>{
 const {w,h,give,select,active,slot,ammo,has,body}=await passenger();
 give(pistol,8);give(mp5,12);
 w.setPedAmmo!(h,mp5,4);
 w.addAmmoToPed!(h,microUzi,3);
 expect(body().held).toMatchObject({type:mp5,ammo:7});
 expect(ammo(microUzi)).toBe(0);
 expect(has(microUzi)).toBe(false);
 w.setPedAmmo!(h,desertEagle,9);
 w.addAmmoToPed!(h,pistol,2);
 expect(slot(2)).toEqual({type:pistol,ammo:11,model:346});
 expect(ammo(desertEagle)).toBe(0);
 expect(active()).toBe(mp5);
 expect(ammo(mp5)).toBe(7);
 select(0);
 w.addAmmoToPed!(h,ak47,5);
 expect(has(ak47)).toBe(false);
 w.setPedAmmo!(h,pistol,0);
 expect(slot(2)).toEqual({type:pistol,ammo:0,model:346});
 expect(has(pistol)).toBe(true);
 select(pistol);
 expect(body().held).toMatchObject({type:pistol,ammo:0});
 w.setPedAmmo!(h,mp5,99997);
 w.addAmmoToPed!(h,mp5,9);
 expect(ammo(mp5)).toBe(99999);
 expect(active()).toBe(pistol);
});

test('clearing a weapon requires its exact type, including an inactive or holstered slot',async()=>{
 const {w,h,give,select,active,slot,has}=await passenger();
 give(pistol,11);give(mp5,27);give(ak47,8);
 w.removeWeaponFromPed!(h,microUzi);
 expect(has(mp5)).toBe(true);
 w.removeWeaponFromPed!(h,mp5);
 expect(slot(4)).toMatchObject({type:0,ammo:0});
 expect(active()).toBe(ak47);
 w.removeWeaponFromPed!(h,ak47);
 expect(active()).toBe(0);
 expect(has(pistol)).toBe(true);
 w.removeWeaponFromPed!(h,pistol);
 expect(has(pistol)).toBe(false);
 give(ak47,3);give(pistol,4);select(0);
 w.removeAllPedWeapons!(h);
 for(const type of [ak47,pistol]){expect(has(type)).toBe(false);select(type);expect(active()).toBe(0);}
});

test('leaving a passenger seat preserves the selected weapon and other slots',async()=>{
 const {m,h,ready,body,give,select,slot,active}=await passenger();
 give(mp5,30);give(pistol,9);
 const seated=body();
 seated.held!.ammo-=2;
 m.peds.detachFromCar(h,position);
 await ready();
 expect(body()).not.toBe(seated);
 expect(active()).toBe(pistol);
 expect(slot(2)).toEqual({type:pistol,ammo:7,model:346});
 expect(slot(4)).toEqual({type:mp5,ammo:30,model:353});
 select(mp5);
 expect(body().held).toMatchObject({type:mp5,ammo:30});
});

test('a seat blocks both attachment types without replacing the held gun',async()=>{
 const {m,w,h,give,active,body}=await passenger();
 const car=m.peds.rideOf(h)!.vehicle,original=body();
 const box=m.runtime.game.objects.create('cardboardbox',position,{external:false,missionCleanup:false}).handle;
 give(pistol,17);
 w.attachPedToCar!(h,car,{x:0,y:0,z:1},0,0,mp5);
 w.attachPedToObject!(h,box,{x:0,y:0,z:1},0,0,mp5);
 expect(body()).toBe(original);
 expect(active()).toBe(pistol);
 expect(w.pedVehicle!(h)).toBe(car);
 expect(w.isCharAttachedToAnyCar!(h)).toBe(false);
 expect(original.frozen).toBeUndefined();
});

// Android 0x590e48 grants 30000 in the target slot. DettachPedFromEntity
// (0x5912c4) empties the current gun but leaves its type installed.
test.each([microUzi,mp5])('an attachment grants an MP5 over stowed type %i and leaves the MP5 empty on detach',async(previous)=>{
 const {w,h,give,attach,detach,active,has,ammo,slot,body,select}=await passenger();
 give(previous,37);give(pistol,17);
 await attach(mp5);
 expect(active()).toBe(mp5);
 expect(body().held!.ammo).toBe(30037);
 expect(has(mp5)).toBe(true);
 expect(has(microUzi)).toBe(false);
 expect(ammo(mp5)).toBe(30037);
 expect(slot(4)).toEqual({type:mp5,ammo:30037,model:353});
 w.setPedAmmo!(h,mp5,125);
 expect(body().held).toMatchObject({type:mp5,ammo:125});
 expect(ammo(mp5)).toBe(125);
 expect(slot(4)).toEqual({type:mp5,ammo:125,model:353});
 await detach();
 expect(active()).toBe(pistol);
 expect(ammo(pistol)).toBe(17);
 expect(slot(4)).toEqual({type:mp5,ammo:0,model:353});
 expect(has(mp5)).toBe(true);
 expect(has(microUzi)).toBe(false);
 select(mp5);
 expect(body().held).toMatchObject({type:mp5,ammo:0,rounds:0});
});

test('detaching restores the saved total to the original slot even when a new SMG occupies it',async()=>{
 const {give,attach,detach,active,has,body}=await passenger();
 give(microUzi,37);
 body().held!.rounds=5;
 await attach(mp5);
 expect(body().held).toMatchObject({type:mp5,ammo:30037});
 await detach();
 expect(active()).toBe(mp5);
 expect(has(microUzi)).toBe(false);
 expect(body().held).toMatchObject({type:mp5,ammo:37,rounds:0});
});

test('detaching a dead rider leaves the current weapon and its live rounds intact',async()=>{
 const {give,attach,detach,body}=await passenger();
 give(pistol,17);
 await attach(mp5);
 Object.assign(body().held!,{ammo:29993,rounds:23});
 body().health=0;
 await detach();
 expect(body().health).toBe(0);
 expect(body().held).toMatchObject({type:mp5,ammo:29993,rounds:23});
});

test('an unarmed attachment keeps the previous weapon in its inventory slot',async()=>{
 const {give,attach,detach,active,has,ammo,slot}=await passenger();
 give(pistol,17);
 await attach(0);
 expect(active()).toBe(0);
 expect(slot(0)).toEqual({type:0,ammo:30000,model:-1});
 expect(has(pistol)).toBe(true);
 expect(ammo(pistol)).toBe(17);
 expect(slot(2)).toEqual({type:pistol,ammo:17,model:346});
 await detach();
 expect(slot(0)).toEqual({type:0,ammo:0,model:-1});
 expect(active()).toBe(pistol);
 expect(ammo(pistol)).toBe(17);
});

test.each([[3,0],[0,.4]])('detaching restores the original %i rounds and %f seconds of reload',async(rounds,reload)=>{
 const {give,attach,detach,body}=await passenger();
 give(pistol,17);
 Object.assign(body().held!,{rounds,reload});
 await attach(mp5);
 expect(body().held?.type).toBe(mp5);
 await detach();
 expect(body().held).toEqual({type:pistol,ammo:17,rounds,reload});
});

test('explicitly detaching from an object restores the pistol on the same body and leaves the MP5 empty',async()=>{
 const {m,w,h,ready,give,body,active,slot,has}=await passenger();
 m.peds.detachFromCar(h,position);await ready();
 const ped=body(),box=m.runtime.game.objects.create('cardboardbox',position,{external:false,missionCleanup:false}).handle;
 give(microUzi,37);give(pistol,17);
 Object.assign(ped.held!,{rounds:3,reload:0});
 w.attachPedToObject!(h,box,{x:0,y:0,z:1},0,0,mp5);
 expect(ped.frozen).toBe(true);
 expect(active()).toBe(mp5);
 expect(slot(4)).toEqual({type:mp5,ammo:30037,model:353});
 expect(has(microUzi)).toBe(false);
 expect(slot(2)).toEqual({type:pistol,ammo:17,model:346});
 w.setPedAmmo!(h,mp5,125);
 expect(ped.held!.ammo).toBe(125);
 w.detachPedFromCar!(h);
 expect(body()).toBe(ped);
 expect(ped.frozen).toBe(false);
 expect(ped.held).toEqual({type:pistol,ammo:17,rounds:3,reload:0});
 expect(slot(4)).toEqual({type:mp5,ammo:0,model:353});
});

test.each([
 {longGun:shotgun,handgun:desertEagle,selected:shotgun},
 {longGun:spas12,handgun:desertEagle,selected:desertEagle},
 {longGun:spas12,handgun:pistol,selected:pistol},
 {longGun:spas12,handgun:undefined,selected:undefined},
])('an arrest blocked at both doors selects $selected from $longGun and $handgun',async({longGun,handgun,selected})=>{
 const {m,h,body,ready,give}=await passenger();
 m.peds.detachFromCar(h,position);await ready();
 if(handgun)give(handgun,16);
 give(longGun,8);
 Object.assign(body().held!,{rounds:2,reload:.25});
 give(WEAPON.nightstick,1);
 const next=m.peds.selectArrestWeapon(body(),body().held);
 expect(next?.type).toBe(selected);
 if(!next){
  expect(m.peds.weaponOf(h)?.type).toBe(WEAPON.nightstick);
  expect(m.peds.stowedForType(h,longGun)?.ammo).toBe(8);
  return;
 }
 expect(next.ammo).toBe(selected===shotgun?8:16);
 if(selected===shotgun)expect(next).toMatchObject({rounds:2,reload:.25});
 expect(m.peds.weaponOf(h)).toEqual(next);
 expect(m.peds.stowedForType(h,next.type)).toBeUndefined();
 expect(m.peds.stowedForType(h,WEAPON.nightstick)).toMatchObject({type:WEAPON.nightstick,ammo:1});
});

test.each([
 {longGun:shotgun,handgun:desertEagle,type:shotgun,ammo:8},
 {longGun:spas12,handgun:pistol,type:pistol,ammo:16},
 {longGun:spas12,handgun:desertEagle,type:pistol,ammo:10},
 {longGun:spas12,handgun:undefined,type:pistol,ammo:10},
])('starting a boat arrest with $longGun and $handgun selects $type with $ammo rounds',async({longGun,handgun,type,ammo})=>{
 const {m,h,body,ready,give}=await passenger();
 m.peds.detachFromCar(h,position);await ready();
 if(handgun)give(handgun,16);
 give(longGun,8);
 give(WEAPON.nightstick,1);
 const next=m.peds.selectArrestWeapon(body(),body().held,true);
 expect(next).toMatchObject({type,ammo});
 expect(m.peds.weaponOf(h)).toMatchObject({type,ammo});
 expect(m.peds.stowedForType(h,WEAPON.nightstick)?.type).toBe(WEAPON.nightstick);
});
