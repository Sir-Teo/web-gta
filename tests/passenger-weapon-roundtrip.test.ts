import {expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {WorldPedestrians,type PassengerKeep,type Pedestrian} from '../src/simulation/WorldPedestrians';
import type {CarEntry} from '../src/simulation/CarEntry';
import type {WorldCar} from '../src/simulation/WorldCar';
import {streetPassengerReference} from '../src/simulation/streetPassenger';
import {deadPedMoney} from '../src/simulation/MoneyDrops';
import {deadPedWeaponDrops} from '../src/simulation/WeaponDrops';
import {weaponWhenJoiningGang} from '../src/simulation/groupFormation';
import {CHEATS} from '../src/simulation/nativeCheats';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';

// Animation-only load, without a held mesh.
function weapon(type:number,clip:number,skill=1){
 return {info:{type,clip,skill},reloadSeconds:1.3,clip:{name:'fire'}} as NonNullable<Pedestrian['weapon']>;
}
function fixture(modelRef:string|number='FAM1'){
 const actor=()=>({modelRef,id:7,gang:1,health:87,follow:true,followSlot:0,gunAccuracy:60,
  view:{installReactions:vi.fn()}} as unknown as Pedestrian);
 const ped=actor(),people=[ped];
 const armedWith=vi.fn(async(type:number,_cop:boolean,skill:number)=>weapon(type,17,skill));
 const catalog={armedWith,models:[{}],modelSpeeds:[],modelStats:[],gangClips:{},character:async()=>({}),
  characterStats:async()=>({attack:1,defend:1}),characterSpeeds:async()=>({walk:1,run:2,sprint:3})};
 const host=Object.assign(Object.create(WorldPedestrians.prototype),{catalog,people,disposed:false,nextId:8,
  nearestNode:()=>undefined,remove:vi.fn(),createPed({weapon}:{weapon?:Pedestrian['weapon']}){
   const p=actor();p.weapon=weapon;
   if(weapon)p.gunState={time:0,active:false,reload:0,rounds:weapon.info.clip};
   people.push(p);return p;
  }});
 const board=()=>host.boardPassenger(7).keep as PassengerKeep;
 const exit=async(keep:PassengerKeep)=>{
  expect(await host.spawnPassenger(modelRef,{x:0,y:0,z:0},0,true,keep)).toBe(true);
  return people[0];
 };
 return {host,ped,board,exit,armedWith,catalog};
}

test.each([0,'FAM1'])('a passenger returns with the clip and ammo left after a drive-by (%s)',async model=>{
 const {ped,board,exit,armedWith}=fixture(model);
 const held=weapon(28,50,2);
 Object.assign(ped,{weapon:held,weaponType:28,totalAmmo:72,weaponSkill:2,gunAccuracy:89,shootingRate:73,
  gunState:{rounds:9,reload:0,time:.4,active:true,burstLeft:4}});
 const keep=board();
 expect(keep).toMatchObject({weapon:held,weaponType:28,totalAmmo:72,rounds:9,reload:0,weaponSkill:2,gunAccuracy:89,shootingRate:73});
 keep.rounds=6;keep.totalAmmo=69;
 const restored=await exit(keep);
 expect(restored.weapon).toBe(held);
 expect(restored).toMatchObject({weaponType:28,totalAmmo:69,weaponSkill:2,gunAccuracy:89,shootingRate:73});
 expect(restored.gunState).toEqual({rounds:6,reload:0,time:0,active:false});
 expect(armedWith).not.toHaveBeenCalled();
});

test('the ordinary recruitment pistol is not lost if the recruit boards before it loads',async()=>{
 const {host,ped,board,exit,armedWith}=fixture();
 const recruit=weaponWhenJoiningGang({recruitAk:false,rocketMayhem:false});
 let finish!:(armed:NonNullable<Pedestrian['weapon']>)=>void;
 const load=new Promise<NonNullable<Pedestrian['weapon']>>(resolve=>{finish=resolve;});
 armedWith.mockReturnValue(load);
 host.giveWeapon(ped,recruit.type,recruit.ammo);
 const keep=board();
 expect(keep).toMatchObject({weapon:undefined,weaponType:22,totalAmmo:200});
 const restored=await exit(keep);
 expect(restored).toMatchObject({weaponType:22,totalAmmo:200});
 expect(armedWith).toHaveBeenLastCalledWith(22,false,1);
 const pistol=weapon(22,17);
 finish(pistol);await load;
 expect(ped.weapon).toBeUndefined();
 expect(restored.weapon).toBe(pistol);
 expect(restored.gunState?.rounds).toBe(17);
 expect(restored.view.installReactions).toHaveBeenCalledWith({police_fire:pistol.clip},true);
});

test('a pending weapon switch leaves the old clip behind and loads the correct skill row',async()=>{
 const {ped,board,exit,armedWith}=fixture();
 Object.assign(ped,{weapon:weapon(22,17),weaponType:29,weaponSkill:0,totalAmmo:4,gunState:{rounds:1,reload:1}});
 const keep=board();
 expect(keep.weapon).toBeUndefined();
 expect(keep.rounds).toBeUndefined();
 const restored=await exit(keep);
 expect(armedWith).toHaveBeenCalledWith(29,false,0);
 expect(restored.weapon?.info).toMatchObject({type:29,skill:0});
 expect(restored.gunState).toMatchObject({rounds:4,reload:0});
});

test('a disarm while the walking model streams wins over the original passenger weapon',async()=>{
 const {ped,board,exit,armedWith,catalog}=fixture();
 Object.assign(ped,{weapon:weapon(22,17),weaponType:22,totalAmmo:90,gunState:{rounds:5}});
 const keep=board();
 let resume!:()=>void;
 catalog.character=()=>new Promise(resolve=>{resume=()=>resolve({});});
 const pending=exit(keep);
 keep.weapon=undefined;keep.weaponType=undefined;keep.totalAmmo=undefined;keep.rounds=undefined;
 resume();
 const restored=await pending;
 expect(restored.weapon).toBeUndefined();
 expect(restored.weaponType).toBeUndefined();
 expect(restored.gunState).toBeUndefined();
 expect(armedWith).not.toHaveBeenCalled();
});

test('an uncounted ambient loadout stays uncounted and resumes a pending reload',async()=>{
 const {ped,board,exit,armedWith}=fixture();
 const held=weapon(22,17);
 Object.assign(ped,{weapon:held,gunState:{rounds:0,reload:.36}});
 const restored=await exit(board());
 expect(restored.weapon).toBe(held);
 expect(restored.totalAmmo).toBeUndefined();
 expect(restored.gunState).toMatchObject({rounds:0,reload:.36});
 expect(armedWith).not.toHaveBeenCalled();
});

test('a resupplied empty pistol keeps its ready state through reselection and a ride',async()=>{
 const {host,ped,board,exit}=fixture();
 host.giveWeapon(ped,22,5,{rounds:0,reload:0});
 await Promise.resolve();
 expect(ped.gunState).toMatchObject({rounds:0,reload:0});
 const restored=await exit(board());
 expect(restored).toMatchObject({totalAmmo:5,gunState:{rounds:0,reload:0}});
});

test('a spent clip cannot produce a refilled gun or extra death pickup on exit',async()=>{
 const {host,ped,board,exit}=fixture();
 Object.assign(ped,{weapon:weapon(22,17),weaponType:22,totalAmmo:2,gunState:{rounds:2}});
 const keep=board();keep.totalAmmo=0;keep.rounds=0;
 const restored=await exit(keep);
 expect(restored.totalAmmo).toBe(0);
 expect(restored.gunState).toMatchObject({rounds:0,reload:0});
 expect(deadPedWeaponDrops(host.carriedWeapons(restored))).toEqual([]);
});

test('a recruit boards with both death pickup flags and returns with the latest values',async()=>{
 const {ped,board,exit}=fixture();
 ped.flags={doesntDropWeaponsWhenDead:true,deathPickupsPersist:true};
 const keep=board();
 expect(keep).toMatchObject({doesntDropWeaponsWhenDead:true,deathPickupsPersist:true});
 keep.doesntDropWeaponsWhenDead=false;
 const restored=await exit(keep);
 expect(restored.flags).toMatchObject({doesntDropWeaponsWhenDead:false,deathPickupsPersist:true});
});

test('a street recruit keeps his ranges through boarding, damage and a change while the exit model loads',async()=>{
 const {ped,board,exit,catalog}=fixture();
 ped.ranges={sense:80,followNodeThreshold:50,informFriends:12};
 const keep=board(),passenger={modelRef:'FAM1',seat:1 as const,follow:true,keep};
 const rider=streetPassengerReference({} as CarEntry,{heading:()=>0} as WorldCar,passenger,'FAM1');
 expect(rider.ranges).toEqual(ped.ranges);
 expect(rider.ranges).not.toBe(ped.ranges);
 // A wound replaces the current seat record. Commands must still reach the same recruit.
 passenger.keep={...keep,health:65,ranges:{...keep.ranges}};
 let resume!:()=>void;
 catalog.character=()=>new Promise(resolve=>{resume=()=>resolve({});});
 const pending=exit(passenger.keep);
 (rider.ranges??={}).sense=20;
 resume();
 const restored=await pending;
 expect(keep.ranges?.sense).toBe(80);
 expect(restored.ranges).toEqual({sense:20,followNodeThreshold:50,informFriends:12});
 expect(restored.ranges).not.toBe(rider.ranges);
});

test.each([true,false])('a seated recruit keeps a script priority change (%s) when getting out',async priority=>{
 const {ped,board,exit}=fixture();
 ped.flags={targetPriority:!priority};
 const keep=board(),passenger={modelRef:'FAM1',seat:1 as const,follow:true,keep};
 const rider=streetPassengerReference({} as CarEntry,{heading:()=>0} as WorldCar,passenger,'FAM1');
 expect(rider.targetPriority).toBe(!priority);
 // Passenger damage replaces the retained record before the script changes its flags.
 passenger.keep={...keep,health:50};
 rider.targetPriority=priority;
 rider.hidden=true;
 expect(keep.targetPriority).toBe(!priority);
 expect(passenger.keep).toMatchObject({targetPriority:priority,hidden:true});
 const restored=await exit(passenger.keep);
 expect(restored).toMatchObject({flags:{targetPriority:priority},hidden:true,health:50});
});

test('a street passenger uses the gang default until a seated SET_SENSE_RANGE explicitly assigns zero',async()=>{
 const {board,exit}=fixture(0);
 const keep=board(),passenger={modelRef:0,seat:1 as const,follow:true,keep};
 const rider=streetPassengerReference({} as CarEntry,{heading:()=>0} as WorldCar,passenger,'FAM1');
 expect(rider.ranges).toBeUndefined();
 (rider.ranges??={}).sense=0;
 expect(keep.ranges).toEqual({sense:0});
 expect((await exit(keep)).ranges).toEqual({sense:0});
});

test.each([0,'FAM1'])('a recruit retains scripted cash on a normal ride (%s)',async model=>{
 const {ped,board,exit}=fixture(model);
 Object.assign(ped,{money:500,moneyByScript:true});
 const keep=board();
 expect(keep).toMatchObject({money:500,moneyByScript:true});
 const restored=await exit(keep);
 expect(restored).toMatchObject({money:500,moneyByScript:true});
 expect(deadPedMoney({...restored,mission:true})).toBe(500);
});

test.each([0,10000])('the seated script reference writes %i to the current passenger record',async amount=>{
 const {ped,board,exit}=fixture();
 ped.money=23;
 const keep=board(),passenger={modelRef:'FAM1',seat:1 as const,follow:true,keep};
 const rider=streetPassengerReference({} as CarEntry,{heading:()=>0} as WorldCar,passenger,'FAM1');
 expect(rider.money).toBe(23);
 expect(rider.moneyByScript).toBeUndefined();
 // Passenger damage replaces the record before SET_CHAR_MONEY runs.
 passenger.keep={...keep,health:50};
 rider.money=amount;rider.moneyByScript=true;
 expect(keep.money).toBe(23);
 expect(passenger.keep).toMatchObject({money:amount,moneyByScript:true});
 const restored=await exit(passenger.keep);
 expect(restored).toMatchObject({health:50,money:amount,moneyByScript:true});
 expect(deadPedMoney({...restored,mission:true})).toBe(amount);
});

test('a dead passenger leaves no cash when the body is unloaded',async()=>{
 const {host,ped,board,exit}=fixture();
 Object.assign(ped,{money:10000,moneyByScript:true});
 host.restoreDeadScriptPed=vi.fn();
 const keep=board();keep.health=0;
 const body=await exit(keep);
 expect(body.money).toBe(0);
 expect(deadPedMoney(body)).toBe(0);
});

test('an escape driver retains both the balance and its scripted origin',()=>{
 const {host,ped}=fixture();
 Object.assign(ped,{money:3000,moneyByScript:true});
 const keep=host.keepEscapeDriver(ped),replacement=fixture().ped;
 host.restoreEscapeDriver(replacement,keep);
 expect(replacement).toMatchObject({money:3000,moneyByScript:true});
});

test('reselecting a weapon restores its partial magazine immediately and a fresh grant refills it',async()=>{
 const {host,ped,armedWith}=fixture();
 const pistol=weapon(22,17);
 let finish!:(armed:typeof pistol)=>void;
 const load=new Promise<typeof pistol>(resolve=>{finish=resolve;});
 armedWith.mockReturnValue(load);
 host.giveWeapon(ped,22,25,{rounds:3,reload:0});
 expect(ped.gunState).toMatchObject({rounds:3,reload:0});
 finish(pistol);await load;
 expect(ped.gunState).toMatchObject({rounds:3,reload:0});
 host.giveWeapon(ped,22,25);
 expect(ped.gunState).toMatchObject({rounds:17,reload:0});
 host.giveWeapon(ped,22,4);
 expect(ped.gunState).toMatchObject({rounds:4,reload:0});
});

test('an immediate switch removes the previous gun and remains correct if the new loads finish in reverse',async()=>{
 const {host,ped,armedWith}=fixture();
 const dispose=vi.fn();
 Object.assign(ped,{weaponType:22,weapon:weapon(22,17),gun:{dispose},gunState:{rounds:13,active:true}});
 const pending=new Map<number,(gun:NonNullable<Pedestrian['weapon']>)=>void>();
 armedWith.mockImplementation(type=>new Promise(resolve=>pending.set(type,resolve)));
 host.giveWeapon(ped,28,50,{rounds:9});
 expect(dispose).toHaveBeenCalledOnce();
 expect(ped.weapon).toBeUndefined();expect(ped.gun).toBeUndefined();
 expect(ped.gunState).toMatchObject({rounds:9,active:false});
 host.giveWeapon(ped,29,8,{rounds:2});
 pending.get(29)!(weapon(29,30));await Promise.resolve();
 pending.get(28)!(weapon(28,50));await Promise.resolve();
 expect(ped.weapon?.info.type).toBe(29);
 expect(ped.gunState).toMatchObject({rounds:2,reload:0});
});

test('the partial clip survives boarding a second time before the gun model arrives',async()=>{
 const {host,ped,board,exit,armedWith}=fixture(0);
 let finish!:(gun:NonNullable<Pedestrian['weapon']>)=>void;
 const load=new Promise<NonNullable<Pedestrian['weapon']>>(resolve=>{finish=resolve;});
 armedWith.mockReturnValue(load);
 host.giveWeapon(ped,29,34,{rounds:4});
 const first=await exit(board());
 expect(first.gunState?.rounds).toBe(4);
 const second=await exit(board());
 finish(weapon(29,30));await load;
 expect(first.weapon).toBeUndefined();
 expect(second.gunState?.rounds).toBe(4);
 expect(second.totalAmmo).toBe(34);
});

test('the weapon.dat clip is available before rendering and a superseded grant cannot overwrite it',async()=>{
 const {host,ped,armedWith}=fixture();
 host.catalog.weaponInfo=()=>weapon(22,17).info;
 let finish!:(gun:NonNullable<Pedestrian['weapon']>)=>void;
 const load=new Promise<NonNullable<Pedestrian['weapon']>>(resolve=>{finish=resolve;});
 armedWith.mockReturnValue(load);
 host.giveWeapon(ped,22,26);
 expect(ped.gunState).toMatchObject({rounds:17,reload:0});
 host.giveWeapon(ped,22,24,{rounds:0,reload:.3});
 expect(ped.gunState).toMatchObject({rounds:0,reload:.3});
 finish(weapon(22,17));await load;
 expect(ped.gunState).toMatchObject({rounds:0,reload:.3});
 expect(ped.view.installReactions).toHaveBeenCalledOnce();
});

test('a skill upgrade keeps the same weapon visible until its replacement animation arrives',async()=>{
 const {host,ped,armedWith}=fixture();
 const old=weapon(29,30,0),dispose=vi.fn();
 Object.assign(ped,{weapon:old,weaponType:29,weaponSkill:0,totalAmmo:27,gunState:{rounds:6,reload:0},gun:{dispose}});
 host.setWeaponSkill(ped,1);
 expect(armedWith).toHaveBeenCalledWith(29,false,1);
 expect(ped.weapon).toBe(old);
 expect(dispose).not.toHaveBeenCalled();
 await Promise.resolve();
 expect(ped.weapon?.info.skill).toBe(1);
 expect(dispose).toHaveBeenCalledOnce();
 expect(ped.gunState?.rounds).toBe(6);
});

test.each([
 {total:5,infinite:false,rounds:5},
 {total:5,infinite:true,rounds:5},
 {total:67,infinite:false,rounds:50},
 {total:undefined,infinite:false,rounds:50},
])('a reload started in the car finishes on foot with $rounds rounds (total=$total, infiniteAmmo=$infinite)',async({total,infinite,rounds})=>{
 const {host,ped,board,exit}=fixture();
 const info=nativeWeaponInfo(readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')),28,1)!;
 const held={...weapon(28,info.clip),info};
 Object.assign(ped,{weapon:held,weaponType:28,totalAmmo:total===undefined?undefined:total+1,gunState:{rounds:1,reload:0}});
 const keep=board();
 // The final round in the magazine was fired before the passenger got out.
 keep.totalAmmo=total;keep.rounds=0;keep.reload=.25;
 const restored=await exit(keep),at={x:0,y:1,z:0};
 Object.assign(restored,{actor:{player:{position:at,crouched:false}}});
 Object.assign(restored.view,{setWeaponAim:vi.fn()});
 const tick=()=>host.stepPedGun(restored,held,at,at,[],.125,false);
 try{
  if(infinite)CHEATS.enable('infiniteAmmo');
  tick();
  expect(restored.gunState).toMatchObject({rounds:0,reload:.125});
  tick();
  expect(restored.gunState).toMatchObject({rounds,reload:0});
  expect(restored.totalAmmo).toBe(total);
 }finally{CHEATS.reset();}
});

test.each([true,false])('a recruit firing on foot after a ride respects infiniteAmmo=%s',async infinite=>{
 const {host,ped,board,exit}=fixture();
 const info=nativeWeaponInfo(readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')),22,1)!;
 const held={...weapon(22,info.clip),info};
 Object.assign(ped,{weapon:held,weaponType:22,totalAmmo:9,gunState:{rounds:3,reload:0}});
 const restored=await exit(board());
 const at={x:0,y:1,z:0};
 Object.assign(restored,{actor:{player:{position:at,crouched:false}},gunAccuracy:100});
 Object.assign(restored.view,{playReaction:vi.fn(),update:vi.fn(),hand:()=>undefined,hasReaction:()=>false});
 Object.assign(host,{onShot:vi.fn(),gunShot:vi.fn(),bulletLine:()=>null,sim:{playerCollider:{handle:0}}});
 try{
  if(infinite)CHEATS.enable('infiniteAmmo');
  for(let i=0;i<60&&!host.onShot.mock.calls.length;i++)
   host.stepPedGun(restored,held,at,{x:0,y:1,z:-10},[],1/30,true,undefined,false,'ped');
  expect(host.onShot).toHaveBeenCalledOnce();
  expect(restored.totalAmmo).toBe(infinite?9:8);
  expect(restored.gunState?.rounds).toBe(infinite?3:2);
 }finally{CHEATS.reset();}
});
