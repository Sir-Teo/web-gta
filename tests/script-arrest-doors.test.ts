import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readDff} from '../src/assets/dff';
import {readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {readSurfaceAdhesion} from '../src/assets/surfaceAdhesion';
import {readSurfaceAudio} from '../src/assets/surfaceAudio';
import {indexNativeSurfaceInfo} from '../src/assets/surfaceIds';
import {readSurfaceInfo} from '../src/assets/surfaceInfo';
import {readVehicleAnimGroups} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {CarEntry} from '../src/simulation/CarEntry';
import {DOOR} from '../src/simulation/nativeDoor';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
const data=(name:string)=>readFileSync('public/play/world/files/'+name,'utf8');
const {records,supplements}=readHandling(data('vehicles/handling.cfg'));
const road={
 records:indexNativeSurfaceInfo(readSurfaceInfo(data('surfinfo.dat')).records).byId,
 rows:readSurfaceAdhesion(data('surface.dat')).rows,
 audio:readSurfaceAudio(data('surfaud.dat')).byId,
};

const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
const weapons=readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
const clips=new VehicleAnimationLibrary('');
clips['blocks'].set('ped',new Map(pack.animations.map(c=>[c.name.toLowerCase(),c])));

// Stream one scripted actor and the published PED block without ambient spawns.
vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>{
 const model=readDff(await publishedArchiveEntry('male01.dff'));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('man')!);
 return {
  character:()=>({model,textures:[],convention:'san-andreas-ped',clip:loco.walk.clip,track:loco.walk.track!,...loco}),
  characterSpeeds:()=>({walk:1,run:3,sprint:5}),
  characterStats:()=>({attack:1,defend:1,pedType:'CIVMALE'}),
  weaponInfo:(type:number,cop:boolean)=>nativeWeaponInfo(weapons,type,cop?3:1),
  pedModelStats:()=>({pedType:'CIVMALE'}),
  animations:Object.fromEntries(pack.animations.map(c=>[c.name.toLowerCase(),c])),
  areas:new Map(),stealth:{},decisionMakers:[],acquaintances:new Map(),
 };
}}));

async function setup(seat:'driver'|number='driver'){
 const sim=new Simulation(),scene=new Scene(),crowd=new WorldPedestrians(sim,scene,'',()=>undefined);
 sim.placePlayerFeet(30,0,0);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(64,.5,25).setTranslation(0,-.525,0));
 const assets=await aircraftAssets(492),row=assets.handling;
 const handling=prepareHandling(row,records.findIndex(r=>r.name===row.name));
 const animGroup=readVehicleAnimGroups(supplements).get(handling.values.animationGroup)!;
 const cars=[0,8].map(x=>{
  const car=new WorldCar(sim,scene,{...assets,handling,animGroup},{x,y:.65,z:0},road);
  car.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  return car;
 });
 onTestFinished(()=>{crowd.dispose();for(const car of cars)car.dispose();sim.dispose();});
 const entry=crowd.playerCarEntry=new CarEntry(sim,clips);
 entry.crowd=crowd;
 const [first,second]=cars;
 const doorPoint=(car:WorldCar,side:'left'|'right'='left')=>{
  const {x,z}=car.worldPoint(entry.doorPoint(car,side)!);
  return {x,y:0,z};
 };
 const cop=(await crowd.spawnScripted('MALE01',doorPoint(first),0,false,6))!;
 cop.collisionWait=undefined;
 const rider={car:first,seat,health:100,gone:false,arrested:false,exitingSeat:false};
 crowd.resolveScriptArrestRider=handle=>handle===7?rider:undefined;
 const arrest=()=>crowd.giveOrder(cop,{kind:'arrestPed',target:7});
 const changeCar=(car:WorldCar)=>{
  rider.car=car;
  crowd.placeScriptedPed(cop,doorPoint(car));
  sim.world.step();
 };
 // Transfer the original handle from its seat to a nearby SimpleFall.
 const restoreOnFoot=async()=>{
  const q=cop.actor.player.position;
  const suspect=(await crowd.spawnScripted('MALE01',{x:q.x,y:0,z:q.z+2},0))!;
  suspect.collisionWait=undefined;
  crowd.resolveScriptArrestRider=()=>undefined;
  crowd.resolveScriptPed=handle=>handle===7?suspect:undefined;
  crowd.giveOrder(suspect,{kind:'fallAndGetUp',clip:'ko_skid_back',lieMs:1000});
  return suspect;
 };
 const tick=(count=1)=>{
  for(let i=0;i<count;i++){
   crowd.beforeStep(1/60,cars);sim.world.step();crowd.afterStep();
  }
 };
 const waitFor=(clip:string)=>{
  for(let i=0;i<120&&cop.view.reactionName!==clip;i++)tick();
  expect(cop.view.reactionName).toBe(clip);
 };
 const blockDoor=(side:'left'|'right')=>{
  const {x,z}=doorPoint(first,side);
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.3,4,.3).setTranslation(x,4,z));
  sim.world.step();
  expect(entry.room(first,side)).toBe(false);
 };
 const useRightDoor=()=>{
  blockDoor('left');
  crowd.placeScriptedPed(cop,doorPoint(first,'right'));
  sim.world.step();
  expect(entry.room(first,'right',false,c=>c!==cop.collider)).toBe(true);
 };
 // Keep the car parked until the final animation tick. Give it real
 // Rapier velocity just for that tick without moving the cop out of reach.
 const finishAtSpeed=(clip:string,speed:number)=>{
  waitFor(clip);
  const door=cop.order?.kind==='arrestPed'?cop.order.door:undefined;
  if(!door?.clip)throw new Error('Missing arrest door animation');
  const duration=door.clip.clip.duration;
  for(let i=0;i<120&&door.time+1/60<duration;i++)tick();
  expect(door.clip?.key).toBe(clip);
  expect(door.time+1/60).toBeGreaterThanOrEqual(duration);
  first.body.setBodyType(RAPIER.RigidBodyType.KinematicVelocityBased,true);
  first.body.setLinvel({x:0,y:0,z:speed},true);
  expect(first.speed2D()).toBeCloseTo(speed/50,6);
  tick();
  first.body.setLinvel({x:0,y:0,z:0},true);
 };
 sim.world.step();arrest();
 return {sim,first,second,rider,cop,crowd,arrest,changeCar,restoreOnFoot,tick,waitFor,blockDoor,useRightDoor,finishAtSpeed};
}

test('a refusal follows the car through a vehicle change, until a new arrest task',async()=>{
 const {first,second,rider,cop,arrest,changeCar,tick,waitFor}=await setup();
 first.locked=true;
 waitFor('car_doorlocked_lhs');
 tick(120);
 expect(first.doors[DOOR.leftFront].closed).toBe(true);
 expect(rider.arrested).toBe(false);
 first.locked=false;
 tick(120);
 expect(rider.arrested).toBe(false);
 // The refusal belongs to the arrest task, not its current door subtask.
 changeCar(second);
 waitFor('car_align_lhs');
 changeCar(first);
 tick(120);
 expect(cop.order?.kind).toBe('arrestPed');
 expect(first.doors[DOOR.leftFront].closed).toBe(true);
 expect(rider.arrested).toBe(false);
 arrest();
 waitFor('arrestgun');
 expect(first.scriptArrestedDriver===rider).toBe(true);
});

test('a returning passenger cannot make a refused officer drag out the uninvolved driver',async()=>{
 const {first,second,rider,cop,crowd,changeCar,tick,waitFor}=await setup(0);
 const entry=crowd.playerCarEntry!;
 entry.warpIn(first);
 const drag=vi.spyOn(entry,'dragOut');
 first.locked=true;
 waitFor('car_doorlocked_lhs');
 tick(120);
 const order=cop.order;
 if(order?.kind!=='arrestPed')throw new Error('Missing arrest order');
 expect(order.refusedCar===first).toBe(true);
 // Return to the unlocked car before the officer finishes at the other
 // door. CJ is still driving, but the suspect occupies the front right.
 changeCar(second);
 waitFor('car_align_lhs');
 first.locked=false;
 changeCar(first);
 tick(150);
 expect(drag).not.toHaveBeenCalled();
 expect(entry.seated&&first.occupied).toBe(true);
 expect(order.attack?.car===first).toBe(true);
 expect(rider.arrested).toBe(false);
});

test.each(['driver',0] as const)('a locked door does not prevent arrest at a different car, seat %s',async seat=>{
 const {first,second,rider,changeCar,tick,waitFor}=await setup(seat);
 first.locked=true;
 waitFor('car_doorlocked_lhs');
 tick(120);
 changeCar(second);
 waitFor('car_open_lhs');
 waitFor('arrestgun');
 expect(first.doors[DOOR.leftFront].closed).toBe(true);
 expect(second.doorFullyOpen(DOOR.leftFront)).toBe(true);
 expect(first.scriptArrestedDriver).toBeUndefined();
 expect(second.scriptArrestedDriver===rider).toBe(seat==='driver');
 expect(rider.arrested).toBe(true);
});

test.each(['protected passenger','no seats','ordinary passenger'] as const)(
 'a blocked driver door tests the passenger side with %s',async condition=>{
  const {first,rider,cop,crowd,tick,useRightDoor}=await setup();
  useRightDoor();
  // Preserve the same clear approach, door geometry and clips while
  // isolating the capacity check from the passenger's protection flag.
  if(condition==='no seats')vi.spyOn(first,'maximumPassengers','get').mockReturnValue(0);
  else crowd.playerCarEntry!.frontPassengerOf=car=>car===first?{
   model:'MALE01',cantBeDraggedOut:condition==='protected passenger',
  }:undefined;
  tick(120);
  const allowed=condition==='ordinary passenger';
  expect(first.doors[DOOR.leftFront].closed).toBe(true);
  expect(first.doors[DOOR.rightFront].ratio).toBeCloseTo(allowed?1:0);
  expect(cop.view.reactionName==='arrestgun').toBe(allowed);
  expect(rider.arrested).toBe(allowed);
  expect(first.scriptArrestedDriver===rider).toBe(allowed);
 });

test.each([2,3,4,5,7])('the arresting officer uses the NPC rule for lock mode %i',async mode=>{
 const {first,crowd,rider,tick,waitFor}=await setup();
 // ScmMission marks all five modes locked for CJ. Only 3 lets the cop in.
 first.locked=true;
 crowd.playerCarEntry!.npcDoorLock=()=>mode;
 if(mode===3){
  waitFor('car_open_lhs');
  waitFor('arrestgun');
 }else{
  waitFor('car_doorlocked_lhs');
  tick(120);
 }
 expect(rider.arrested).toBe(mode===3);
 expect(first.doors[DOOR.leftFront].closed).toBe(mode!==3);
});

test('unlocking during the rattle allows another attempt on the same task',async()=>{
 const {first,crowd,rider,waitFor}=await setup();
 let mode=2;
 first.locked=true;
 crowd.playerCarEntry!.npcDoorLock=()=>mode;
 waitFor('car_doorlocked_lhs');
 mode=1;
 first.locked=false;
 waitFor('car_open_lhs');
 waitFor('arrestgun');
 expect(rider.arrested).toBe(true);
});

test('a second refused car replaces the first remembered lock',async()=>{
 const {first,second,rider,changeCar,tick,waitFor}=await setup();
 first.locked=second.locked=true;
 waitFor('car_doorlocked_lhs');
 tick(120);
 changeCar(second);
 waitFor('car_doorlocked_lhs');
 tick(120);
 expect(rider.arrested).toBe(false);
 first.locked=false;
 changeCar(first);
 waitFor('arrestgun');
 expect(first.scriptArrestedDriver===rider).toBe(true);
 expect(second.doors[DOOR.leftFront].closed).toBe(true);
});

test.each([true,false])('switching cars during the rattle checks the current lock (locked = %s)',async locked=>{
 const {first,second,cop,rider,changeCar,tick,waitFor}=await setup();
 first.locked=true;
 second.locked=locked;
 const play=vi.spyOn(cop.view,'playReaction');
 waitFor('car_doorlocked_lhs');
 const order=cop.order;
 if(order?.kind!=='arrestPed')throw new Error('Missing arrest order');
 const original=order.door;
 changeCar(second);
 tick();
 expect(order.door===original).toBe(true);
 expect(cop.view.reactionName).toBe('car_doorlocked_lhs');
 for(let i=0;i<120&&order.door===original;i++)tick();
 expect(order.door===original).toBe(false);
 // 0x68f2f0–324 uses the suspect's current vehicle after the failed
 // attempt, even though the old door owned the entire rattle.
 expect(order.refusedCar===(locked?second:undefined)).toBe(true);
 expect(first.doors[DOOR.leftFront].closed).toBe(true);
 expect(first.scriptArrestedDriver).toBeUndefined();
 if(locked){
  tick(2);
  expect(order.attack?.car===second).toBe(true);
  expect(second.doors[DOOR.leftFront].closed).toBe(true);
  expect(rider.arrested).toBe(false);
 }else{
  waitFor('arrestgun');
  expect(second.scriptArrestedDriver===rider).toBe(true);
 }
 expect(play.mock.calls.filter(([clip])=>clip==='car_doorlocked_lhs')).toHaveLength(1);
});

test('exactly 5 m/s at alignment and opening still allows arrest',async()=>{
 const {first,rider,cop,finishAtSpeed}=await setup();
 finishAtSpeed('car_align_lhs',5);
 expect(cop.view.reactionName).toBe('car_open_lhs');
 finishAtSpeed('car_open_lhs',5);
 expect(first.doorFullyOpen(DOOR.leftFront)).toBe(true);
 expect(cop.down).toBe(0);
 expect(rider.arrested).toBe(true);
});

test.each([
 {phase:'align',side:'l',door:'closed'},
 {phase:'align',side:'l',door:'missing'},
 {phase:'align',side:'r',door:'open'},
 {phase:'open',side:'l',door:'closed'},
 {phase:'open',side:'r',door:'closed'},
] as const)('moving off at the end of $phase knocks the officer down on side $side ($door)',async({phase,side,door})=>{
 const {first,rider,cop,finishAtSpeed,useRightDoor,tick,waitFor}=await setup();
 const index=side==='l'?DOOR.leftFront:DOOR.rightFront;
 if(side==='r')useRightDoor();
 if(door==='missing')first.popDoor(index,false);
 if(door==='open')first.openDoor(index,1);
 finishAtSpeed(`car_${phase}_${side}hs`,5.1);
 expect(first.doors[index].ratio).toBeCloseTo(phase==='open'||door==='open'?1:0);
 expect(rider.arrested).toBe(false);
 expect(first.scriptArrestedDriver).toBeUndefined();
 const fall='ko_spin_'+side;
 expect(cop.view.reactionName).toBe(fall);
 const seconds=cop.view.reactionDuration(fall)!+2+cop.view.reactionDuration('getup')!;
 expect(Math.abs(cop.down-seconds)).toBeLessThan(.02);
 // A speed failure cannot mark this car as refused. The cop retries once upright.
 for(let i=0;i<Math.ceil(seconds*60)+2&&cop.down>0;i++)tick();
 expect(cop.down).toBe(0);
 waitFor('arrestgun');
 expect(first.scriptArrestedDriver===rider).toBe(true);
});

test.each(['exit clip','script task'] as const)('LeaveCar during approach waits for actual unseating via %s',async source=>{
 const {first,rider,cop,crowd,tick,waitFor,restoreOnFoot}=await setup();
 let leaving=false;
 crowd.scriptOccupantLeaving=handle=>handle===7&&leaving;
 const {x,z}=cop.actor.player.position;
 crowd.placeScriptedPed(cop,{x:x-3,y:0,z});
 tick();
 expect(cop.order?.kind==='arrestPed'&&cop.order.door?.phase).toBe('approach');
 const seat=first.worldPoint(first.seatPose('driver').local),p=cop.actor.player.position;
 expect(Math.hypot(p.x-seat.x,p.y+1-seat.y,p.z-seat.z)).toBeLessThan(5);
 rider.exitingSeat=source==='exit clip';
 leaving=source==='script task';
 tick(2);
 // A same-seat warp can end LeaveCar while the suspect remains seated.
 // WaitUntilPedIsOutCar (829) must continue to wait.
 rider.exitingSeat=leaving=false;
 tick(120);
 expect(cop.order?.kind==='arrestPed'&&cop.order.waitingForExit).toBe(true);
 expect(cop.view.reactionName).not.toBe('arrestgun');
 expect(rider.arrested).toBe(false);
 expect(first.scriptArrestedDriver===rider).toBe(false);
 const suspect=await restoreOnFoot();
 waitFor('arrestgun');
 expect(suspect.arrested).toBe(true);
 expect(rider.arrested).toBe(false);
 expect(first.scriptArrestedDriver).toBeUndefined();
});

test.each([
 {phase:'align',cancel:true},
 {phase:'align',cancel:false},
 {phase:'open',cancel:true},
 {phase:'open',cancel:false},
] as const)('LeaveCar during $phase cannot interrupt the door clip (cancel = $cancel)',async({phase,cancel})=>{
 const {first,crowd,cop,rider,tick,waitFor}=await setup();
 let leaving=true;
 waitFor('car_'+phase+'_lhs');
 // Priority 1 cannot switch Align/Open to WaitUntilPedIsOutCar. The
 // completed door task still checks for an active LeaveCar (704).
 crowd.scriptOccupantLeaving=handle=>handle===7&&leaving;
 tick(2);
 if(cancel)leaving=false;
 tick(120);
 expect(first.doors[DOOR.leftFront].ratio).toBeCloseTo(1);
 expect(cop.order?.kind).toBe('arrestPed');
 expect(cop.order?.kind==='arrestPed'&&!!cop.order.waitingForExit).toBe(false);
 expect(cop.view.reactionName==='arrestgun').toBe(cancel);
 expect(rider.arrested).toBe(cancel);
 expect(first.scriptArrestedDriver===rider).toBe(cancel);
});

test.each([0,3])('unseating during Open finishes the original door before arrest (restore delay %i ticks)',async delay=>{
 const {first,rider,cop,crowd,tick,waitFor,restoreOnFoot}=await setup();
 waitFor('car_open_lhs');
 rider.exitingSeat=true;
 tick(2);
 // While ScmPedPool rebuilds the body the same handle temporarily
 // resolves to neither the former rider nor a fully loaded pedestrian.
 let pending=true;
 crowd.scriptArrestTargetPending=handle=>handle===7&&pending;
 crowd.resolveScriptArrestRider=()=>undefined;
 tick(delay);
 expect(cop.order?.kind).toBe('arrestPed');
 const suspect=await restoreOnFoot();
 pending=false;
 tick();
 expect(cop.view.reactionName).toBe('car_open_lhs');
 expect(first.doorFullyOpen(DOOR.leftFront)).toBe(false);
 expect(!!suspect.arrested).toBe(false);
 waitFor('arrestgun');
 expect(first.doorFullyOpen(DOOR.leftFront)).toBe(true);
 expect(suspect.arrested).toBe(true);
 expect(rider.arrested).toBe(false);
 expect(first.scriptArrestedDriver).toBeUndefined();
});

test('a deleted suspect ends a pending transfer without any later arrest',async()=>{
 const {first,rider,cop,crowd,tick,waitFor}=await setup();
 waitFor('car_open_lhs');
 let pending=true;
 crowd.scriptArrestTargetPending=handle=>handle===7&&pending;
 crowd.resolveScriptArrestRider=()=>undefined;
 tick(3);
 expect(cop.order?.kind).toBe('arrestPed');
 pending=false;
 tick(2);
 expect(cop.order?.kind).not.toBe('arrestPed');
 expect(cop.view.reactionName).not.toBe('car_open_lhs');
 tick(60);
 expect(rider.arrested).toBe(false);
 expect(first.scriptArrestedDriver).toBeUndefined();
});

test.each([
 {seat:'driver',x:-4.9,y:0,wait:true},
 {seat:'driver',x:5,y:0,wait:false},
 {seat:0,x:4.9,y:0,wait:true},
 {seat:0,x:-5,y:0,wait:false},
 {seat:'driver',x:3.9,y:3.2,wait:false},
 {seat:'driver',x:1,y:5.1,wait:false},
] as const)('waiting measures 3D distance to seat $seat from ($x,$y)',async({seat,x,y,wait})=>{
 const {sim,first,rider,cop,crowd,tick}=await setup(seat);
 // Centre the authentic seat at (0,1,0), putting the vehicle centre
 // on the opposite side of 5 m for each level-ground comparison.
 const center=first.body.translation();
 const offset=first.worldPoint(first.seatPose(seat).local);
 first.body.setTranslation({x:center.x-offset.x,y:center.y-offset.y+1,z:center.z-offset.z},true);
 if(y)sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,.5,1).setTranslation(x,y-.525,0));
 sim.world.step();
 crowd.placeScriptedPed(cop,{x,y,z:0});
 const origin={x,y:y+1,z:0};
 const target=first.worldPoint(first.seatPose(seat).local);
 expect(target.distanceTo(origin)).toBeCloseTo(Math.hypot(x,y),5);
 if(!y)expect(first.worldPoint({x:0,y:0,z:0}).distanceTo(origin)<5).toBe(!wait);
 rider.exitingSeat=true;
 tick();
 expect(cop.order?.kind==='arrestPed'&&!!cop.order.waitingForExit).toBe(wait);
 expect(rider.arrested).toBe(false);
});

test('a distant car can enter approach range on the same order',async()=>{
 const {first,cop,crowd,tick,changeCar,waitFor}=await setup();
 const approach=()=>cop.order?.kind==='arrestPed'&&cop.order.door?.phase;
 crowd.placeScriptedPed(cop,{x:-50.1,y:0,z:0});
 tick();
 expect(approach()).toBeUndefined();
 crowd.placeScriptedPed(cop,{x:-49.9,y:0,z:0});
 tick();
 expect(approach()).toBe('approach');
 changeCar(first);
 waitFor('arrestgun');
});

test.each([0,31])('an overturned car gets a DestroyCar subtask with the current weapon %i',async weapon=>{
 const {sim,first,rider,cop,crowd,tick}=await setup();
 first.body.setRotation({x:0,y:0,z:1,w:0},true);
 sim.world.step();
 if(weapon)crowd.giveWeapon(cop,weapon,42);
 const ammo=cop.totalAmmo;
 tick(2);
 // 0x68fbe8–fc2c requests 1003 without a pistol grant.
 expect(cop.weaponType??0).toBe(weapon);
 expect(cop.totalAmmo).toBe(ammo);
 expect(cop.order?.kind).toBe('arrestPed');
 expect(cop.order?.kind==='arrestPed'&&cop.order.attack?.car===first).toBe(true);
 expect(cop.order?.kind==='arrestPed'&&cop.order.attack?.melee).toBe(!weapon);
 expect(first.doors[DOOR.leftFront].closed).toBe(true);
 expect(rider.arrested).toBe(false);
});

test.each([25,22,undefined])('both sides blocked during the alternate approach selects only an existing gun (%s)',async type=>{
 const {rider,cop,crowd,tick,blockDoor}=await setup();
 // weapon.dat allows one shell in the shotgun. The cop's 17-round
 // pistol keeps a partial magazine instead of refilling from reserve.
 const selected=type===undefined?undefined:{type,ammo:6,rounds:type===25?1:3,reload:0};
 const select=vi.fn(()=>selected);
 crowd.selectArrestWeapon=select;
 const {x,z}=cop.actor.player.position;
 crowd.placeScriptedPed(cop,{x:x-2,y:0,z});
 blockDoor('left');
 tick(2);
 const door=cop.order?.kind==='arrestPed'?cop.order.door:undefined;
 expect(door?.phase).toBe('approach');
 expect(door?.side).toBe('right');
 expect(select).not.toHaveBeenCalled();
 expect(cop.weaponType??0).toBe(0);
 blockDoor('right');
 tick(3);
 expect(select).toHaveBeenCalledTimes(1);
 expect(select).toHaveBeenCalledWith(cop);
 expect(cop.weaponType??0).toBe(type??0);
 expect(cop.totalAmmo??0).toBe(selected?.ammo??0);
 if(selected)expect(cop.gunState).toMatchObject({rounds:selected.rounds,reload:0});
 expect(rider.arrested).toBe(false);
});

test('an arrest approach keeps its corner route to the opposite door until the path clears',async()=>{
 const {cop,crowd,tick,blockDoor}=await setup();
 const {x,z}=cop.actor.player.position;
 crowd.placeScriptedPed(cop,{x:x-2,y:0,z});
 blockDoor('left');
 const plan=vi.spyOn(crowd,'carDoorRoute');
 tick(4);
 const task=cop.order?.kind==='arrestPed'&&cop.order.door;
 expect(task).toMatchObject({phase:'approach',side:'right'});
 const route=plan.mock.results[0]?.value;
 expect(route?.points.length).toBeGreaterThan(1);
 expect(plan.mock.calls[1]?.[3]===route).toBe(true);
 expect(plan.mock.results[1]?.value===route).toBe(true);
});

test('starting with both approaches obstructed does not select a weapon',async()=>{
 const {cop,crowd,tick,blockDoor}=await setup();
 const select=vi.fn(()=>({type:25,ammo:6,rounds:1,reload:0}));
 crowd.selectArrestWeapon=select;
 const {x,z}=cop.actor.player.position;
 crowd.placeScriptedPed(cop,{x:x-2,y:0,z});
 blockDoor('left');blockDoor('right');
 tick(3);
 expect(select).not.toHaveBeenCalled();
 expect(cop.weaponType??0).toBe(0);
 expect(cop.totalAmmo??0).toBe(0);
});

test('a crew exit holds WaitForDoor through a temporary LeaveCar signal',async()=>{
 const {first,cop,rider,crowd,tick,waitFor}=await setup();
 let busy=true;
 crowd.playerCarEntry!.crewExitDoorInUse=(car,door)=>busy&&car===first&&door===DOOR.leftFront;
 const phase=()=>cop.order?.kind==='arrestPed'&&cop.order.door?.phase;
 tick(2);
 expect(phase()).toBe('waitForDoor');
 const before=cop.actor.player.position;
 rider.exitingSeat=true;
 tick(30);
 expect(phase()).toBe('waitForDoor');
 expect(cop.actor.player.position.x).toBeCloseTo(before.x,2);
 expect(cop.actor.player.position.z).toBeCloseTo(before.z,2);
 expect(first.doors[DOOR.leftFront].closed).toBe(true);
 expect(cop.view.reactionName).toBeUndefined();
 rider.exitingSeat=busy=false;
 waitFor('car_align_lhs');
 waitFor('car_open_lhs');
 waitFor('arrestgun');
 expect(rider.arrested).toBe(true);
});

test.each([
 {phase:'align',release:'clear'},
 {phase:'open',release:'clear'},
 {phase:'open',release:'knockdown'},
] as const)('another officer takes the door after $release during $phase',async({phase,release})=>{
 const {first,cop,rider,crowd,tick,waitFor}=await setup();
 waitFor('car_'+phase+'_lhs');
 const q=cop.actor.player.position;
 const second=(await crowd.spawnScripted('MALE01',{x:q.x,y:0,z:q.z+.3},0,false,6))!;
 second.collisionWait=undefined;
 const passenger={...rider,seat:0};
 crowd.resolveScriptArrestRider=handle=>handle===7?rider:handle===8?passenger:undefined;
 crowd.giveOrder(second,{kind:'arrestPed',target:8});
 tick(2);
 expect(cop.view.reactionName).toBe('car_'+phase+'_lhs');
 expect(second.order?.kind==='arrestPed'&&second.order.door?.phase).toBe('waitForDoor');
 expect(second.view.reactionName).toBeUndefined();
 expect(passenger.arrested).toBe(false);
 expect(first.scriptArrestedDriver).toBeUndefined();
 const busy=()=>crowd.playerCarEntry!.isDoorInUse(first,DOOR.leftFront);
 expect(busy()).toBe(true);
 if(release==='clear'){
  crowd.clearTasks(cop,'immediate');
  expect(busy()).toBe(false);
  expect(cop.view.reactionName).toBeUndefined();
 }else{
  // A nonfatal blast interrupts the owner's clip without explicitly
  // replacing its script order. The waiter must not have to wait for GetUp.
  crowd.damageCollider(cop.collider.handle,10,{x:-1,z:0},'explosion',{weapon:51,byPlayer:false});
  expect(cop.health).toBeGreaterThan(0);
  expect(cop.down).toBeGreaterThan(0);
 }
 tick(2);
 expect(cop.order?.kind==='arrestPed'&&!!cop.order.door).toBe(false);
 expect(second.order?.kind==='arrestPed'&&second.order.door?.phase).toBe('align');
 expect(second.view.reactionName).toBe('car_align_lhs');
 expect(busy()).toBe(true);
 let opening=false;
 for(let i=0;i<120&&!passenger.arrested;i++){
  tick();
  if(second.view.reactionName==='car_open_lhs')opening=true;
 }
 expect(opening).toBe(true);
 expect(second.view.reactionName).toBe('arrestgun');
 expect(first.doorFullyOpen(DOOR.leftFront)).toBe(true);
 expect(passenger.arrested).toBe(true);
 expect(rider.arrested).toBe(false);
 expect(busy()).toBe(false);
 if(release==='knockdown')expect(cop.down).toBeGreaterThan(0);
});

test.each([false,true])('loading the door clips preserves the first decision (LeaveCar = %s)',async leaving=>{
 const {first,crowd,rider,cop,tick,waitFor}=await setup();
 let loaded=false;
 const ready=vi.spyOn(clips,'loaded').mockImplementation(()=>loaded);
 let finish!:()=>void;
 const pending=new Promise<void>(resolve=>{finish=resolve;});
 const load=vi.spyOn(clips,'load').mockReturnValue(pending);
 onTestFinished(()=>{finish();ready.mockRestore();load.mockRestore();});
 crowd.scriptOccupantLeaving=handle=>handle===7&&leaving;
 tick(6);
 expect(cop.order?.kind).toBe('arrestPed');
 expect(cop.order?.kind==='arrestPed'&&!!cop.order.waitingForExit).toBe(false);
 expect(cop.view.reactionName).toBeUndefined();
 expect(cop.weaponType??0).toBe(0);
 expect(first.doors[DOOR.leftFront].closed).toBe(true);
 expect(rider.arrested).toBe(false);
 loaded=true;
 finish();await pending;
 if(leaving){
  tick(2);
  expect(cop.order?.kind==='arrestPed'&&cop.order.waitingForExit).toBe(true);
  expect(rider.arrested).toBe(false);
 }else{
  waitFor('car_open_lhs');
  waitFor('arrestgun');
  expect(rider.arrested).toBe(true);
 }
});

test('a failed door load retries once after one wall-clock second and the same arrest proceeds',async()=>{
 const {first,cop,rider,tick,waitFor}=await setup();
 let now=Date.now(),loaded=false;
 const clock=vi.spyOn(Date,'now').mockImplementation(()=>now);
 const ready=vi.spyOn(clips,'loaded').mockImplementation(()=>loaded);
 let fail!:(error:Error)=>void,finish!:()=>void;
 const initial=new Promise<void>((_,reject)=>{fail=reject;});
 const retry=new Promise<void>(resolve=>{finish=resolve;});
 const load=vi.spyOn(clips,'load').mockReturnValueOnce(initial).mockReturnValue(retry);
 onTestFinished(()=>{finish();load.mockRestore();ready.mockRestore();clock.mockRestore();});
 tick(15);
 expect(load).toHaveBeenCalledTimes(1);
 fail(new Error('clip request failed'));
 await expect(initial).rejects.toThrow('clip request failed');
 // Several physics frames without any additional wall time cannot issue retries.
 tick(15);
 expect(load).toHaveBeenCalledTimes(1);
 now+=1000;
 tick(15);
 expect(load).toHaveBeenCalledTimes(2);
 now+=1000;
 tick(15);
 expect(load).toHaveBeenCalledTimes(2);
 expect(cop.order?.kind).toBe('arrestPed');
 expect(cop.view.reactionName).toBeUndefined();
 expect(first.doors[DOOR.leftFront].closed).toBe(true);
 expect(rider.arrested).toBe(false);
 loaded=true;
 finish();await retry;
 waitFor('car_open_lhs');
 waitFor('arrestgun');
 expect(rider.arrested).toBe(true);
 expect(load).toHaveBeenCalledTimes(2);
});

// The seat is a real physical door. The script owns the occupant until
// the victim clip hands it to the foot controller.
async function refusedRider(seat:'driver'|number='driver'){
 const f=await setup(seat);
 const {first,cop,crowd,rider,waitFor,tick}=f;
 const entry=crowd.playerCarEntry!;
 const begin=vi.fn(()=>{rider.exitingSeat=true;});
 const place=vi.fn(()=>true);
 const who={model:'MALE01',soundSource:rider,cantBeDraggedOut:false,
  stillSeated:()=>!rider.gone,scriptExit:{begin,place}};
 entry.dragTarget=(car,s)=>car===first&&s===seat?who:undefined;
 first.locked=true;
 waitFor('car_doorlocked_lhs');
 tick(105);
 const order=cop.order;
 if(order?.kind!=='arrestPed'||order.attack?.car!==first)throw Error('Expected locked-car fallback');
 first.locked=false;
 return {...f,entry,who,order};
}

test.each(['protected','stay','soft'] as const)('a locked-car attack rechecks the actor and occupant flags on unlock (%s)',async flag=>{
 const {cop,who,order,tick,first,waitFor}=await refusedRider();
 who.cantBeDraggedOut=flag==='protected';
 cop.flags={stayInSamePlace:flag==='stay',kindaStayInSamePlace:flag==='soft'};
 tick(2);
 if(flag!=='soft'){
  expect(order.attack?.car===first).toBe(true);
  expect(order.door).toBeUndefined();
  who.cantBeDraggedOut=false;
  cop.flags.stayInSamePlace=false;
 }
 waitFor('car_open_lhs');
 expect(order.door?.drag?.seat).toBe('driver');
 expect(order.attack).toBeUndefined();
 expect(who.scriptExit.begin).not.toHaveBeenCalled();
});

test('a blocked pullout retries the same physical door after two seconds',async()=>{
 const {first,sim,tick,entry,order}=await refusedRider();
 const point=first.worldPoint(entry.seatDoorPoint(first,'driver')!);
 const obstacle=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,3,.2).setTranslation(point.x,3,point.z));
 sim.world.step();
 tick();
 expect(order.attack?.car===first).toBe(true);
 expect(order.door).toBeUndefined();
 sim.world.removeCollider(obstacle,true);
 sim.world.step();
 tick(119);
 expect(order.door).toBeUndefined();
 expect(first.doors[DOOR.rightFront].closed).toBe(true);
 tick(3);
 expect(order.door?.drag?.door).toBe(DOOR.leftFront);
 expect(order.attack).toBeUndefined();
});

test('a deleted victim cannot be placed on the street by a late pullout callback',async()=>{
 const {entry,first,crowd,cop,order,rider,who,waitFor,tick}=await refusedRider();
 waitFor('car_pullout_lhs');
 expect(who.scriptExit.begin).toHaveBeenCalledTimes(1);
 expect(entry.isDoorInUse(first,DOOR.leftFront)).toBe(true);
 expect(first.holdForEntry).toBe(true);
 rider.gone=true;
 crowd.resolveScriptArrestRider=()=>undefined;
 tick();
 entry.step(1/60,{moving:false,pedal:false});
 expect(cop.order?.kind).not.toBe('arrestPed');
 expect(order.arrest).toBeUndefined();
 expect(first.holdForEntry).toBe(false);
 expect(entry.isDoorInUse(first,DOOR.leftFront)).toBe(false);
 expect(entry.npcPoses()).toEqual([]);
 entry.step(5,{moving:false,pedal:false});
 expect(who.scriptExit.place).not.toHaveBeenCalled();
});

test('a trip skip in progress prevents a player pullout without changing driver controls',async()=>{
 const {first,crowd,cop}=await setup();
 const entry=crowd.playerCarEntry!;
 entry.warpIn(first);
 const opener={ped:cop,car:first,position:()=>cop.actor.player.position};
 entry.playerInTripSkip=()=>true;
 const before={input:first.driverInput,brake:first.exitHandbrake};
 expect(entry.dragOccupant(first,'driver',opener)).toBeUndefined();
 expect(entry.seated&&first.occupied).toBe(true);
 expect({input:first.driverInput,brake:first.exitHandbrake}).toEqual(before);
 entry.playerInTripSkip=()=>false;
 expect(entry.dragOccupant(first,'driver',opener)?.()).toBe(true);
 expect(entry.phase).toBe('draggedOut');
});

test('armed pullout eligibility counts the two nearest pursuit slots in 3D and resolves ties in roster order',async()=>{
 const {crowd,sim,cop}=await setup();
 const other=async()=>{
  const ped=await crowd.spawnScripted('MALE01',{x:22,y:0,z:0},0,false,6);
  if(!ped)throw Error('Missing pursuit actor');
  return ped;
 };
 const a=await other(),b=await other(),roster=crowd['pursuers'];
 const target=sim.player.position;
 for(const p of [a,b,cop])Object.assign(p.actor.player.position,{...target,x:target.x+3});
 const eligible=()=>crowd['canPullOccupant'](cop);
 expect(eligible()).toBe(true);
 crowd.giveWeapon(cop,22,12);
 expect(eligible()).toBe(false);
 roster.add(a);roster.add(b);roster.add(cop);
 expect(eligible()).toBe(false);
 b.actor.player.position.y+=2;
 expect(eligible()).toBe(true);
 b.actor.player.position.y=target.y;
 roster.delete(a);roster.add(a);
 expect(eligible()).toBe(true);
});

test.each([0,31])('an officer with weapon %i targets the suspect’s boat until the suspect disembarks',async weapon=>{
 const {crowd,cop,first,tick,restoreOnFoot}=await setup();
 crowd.resolveScriptArrestRider=()=>undefined;
 crowd.resolveArrestCraft=h=>h===7?first:undefined;
 if(weapon)crowd.giveWeapon(cop,weapon,42);
 const select=vi.fn(()=>({type:22,ammo:10}));
 crowd.selectArrestWeapon=select;
 tick(3);
 const order=cop.order;
 if(order?.kind!=='arrestPed')throw Error('Lost seated suspect');
 expect(order.attack?.car===first).toBe(true);
 expect(order.attack?.melee).toBe(false);
 expect(order.door).toBeUndefined();
 expect(cop.weaponType).toBe(weapon||22);
 expect(select).toHaveBeenCalledTimes(weapon?0:1);
 if(!weapon)expect(select).toHaveBeenCalledWith(cop,true);
 crowd.resolveArrestCraft=()=>undefined;
 await restoreOnFoot();
 tick(3);
 expect(order.attack).toBeUndefined();
 expect(cop.order===order).toBe(true);
});

test('a suspect boarding during foot combat only requests a stored weapon',async()=>{
 const {crowd,cop,first,tick}=await setup();
 crowd.resolveScriptArrestRider=()=>undefined;
 crowd.resolveScriptPed=()=> 'player';
 tick();
 const select=vi.fn(()=>({type:25,ammo:8}));
 crowd.selectArrestWeapon=select;
 crowd.resolveArrestCraft=()=>first;
 tick(2);
 expect(select).toHaveBeenCalledWith(cop,false);
 expect(cop.order?.kind==='arrestPed'&&cop.order.attack?.car===first).toBe(true);
});

test.each([true,false])('a rifle officer outside the pursuit roster sees a driver already seated: %s',async seated=>{
 const {crowd,cop,first,tick}=await setup();
 const seatedRider=crowd.resolveScriptArrestRider;
 crowd.giveWeapon(cop,31,45);
 if(!seated){
  crowd.resolveScriptArrestRider=()=>undefined;
  crowd.resolveScriptPed=()=> 'player';
  tick();
  crowd.resolveScriptPed=()=>undefined;
  crowd.resolveScriptArrestRider=seatedRider;
 }
 tick(3);
 const o=cop.order;
 if(o?.kind!=='arrestPed')throw Error('Lost driver');
 expect(o.attack?.car===first).toBe(!seated);
 expect(o.door?.car===first).toBe(seated);
 expect(cop.weaponType).toBe(31);
});
