import {expect,test,vi} from 'vitest';
import {meleeCarContact,meleeStrikeProbes} from '../src/combat/meleeContact';
import {NATIVE_MELEE_COMBOS} from '../src/simulation/nativeMelee';
import {NativeEntityScanner} from '../src/ped/nativePedScanner';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {parkedCarEntry} from './carEntryFixture';

async function fixture(model=492){
 const {sim,car}=await parkedCarEntry(model,5);
 const position={x:-1.62,y:4.35,z:-.25};
 const vehicleScanner=new NativeEntityScanner<typeof car>();
 vehicleScanner.scan(()=>({x:0,y:0,z:5}),20,()=>[car],v=>v.body.translation());
 const attacker={
  vehicleScanner,collider:{handle:43},down:0,
  actor:{player:{position,heading:Math.PI/2}},attackMult:1.25,
  stagger:0,meleeCooldown:0,headingChange:10,health:100,walkSpeed:1.1,
  view:{setWeaponAim:vi.fn(),setWeaponPose:vi.fn(),playMeleeReaction:vi.fn(),reactionDuration:()=>1,hasReaction:()=>false},
 };
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim,meleeRandom:()=>.25,onMeleeHit:vi.fn(),onMeleeCarImpact:vi.fn(),fightingStyleHits:new Map(),
  resolveScriptVehicle:(id:number)=>id===22?{entity:()=>car}:undefined,
 });
 const order={kind:'destroyCar',vehicle:22,melee:true,phase:'first',remaining:0,face:undefined};
 const approach=()=>crowd.stepDestroyCar(attacker,order,car,1/60,[car]);
 const swing=(seconds:number)=>crowd.stepCarBrawl(attacker,order,order.face,seconds);
 sim.world.step();
 return {sim,car,attacker,crowd,position,order,approach,swing};
}

test.each([
 [0,5,7.5,'fighta_1'], // The attack stat stays fractional for cars.
 [1,5,9,'fighta_1'],
 [5,11,18,'wpn_melee_1'],
] as const)('DestroyCar hits the Greenwood left door once on the hit frame with weapon %i',async(weapon,frame,power,clip)=>{
 const {car,attacker,crowd,approach,swing}=await fixture();
 Object.assign(attacker,{weaponType:weapon});
 if(weapon===5)Object.assign(attacker,{weapon:{info:{type:5,fire:'melee',baseCombo:'BBALLBAT'},melee:{}}});
 const hit=vi.spyOn(car,'fightHit');
 expect(approach().speed).toBe(0);
 swing((frame-.5)/30);
 expect(attacker.view.playMeleeReaction).toHaveBeenCalledWith(clip,false);
 expect(hit).not.toHaveBeenCalled();
 swing(1/30);swing(1/30);
 expect(hit).toHaveBeenCalledOnce();
 const [handle,point,normal,attack,id,source]=hit.mock.calls[0];
 expect(car['pieceOf'](handle)).toBe(5);
 expect(normal.x).toBeLessThan(0);
 expect([attack,id]).toEqual([power,weapon]);
 expect('ped' in source&&source.ped).toBe(attacker);
 expect(car.lastDamagedBy?.ped).toBe(attacker);
 expect(car.lastWeaponDamage).toBe(weapon);
 expect(car.damageState.doors[2]).toBe(2);
 expect(crowd.onMeleeHit.mock.calls).toEqual([[point,false,weapon]]);
});

test('DestroyCar closes a gap inside control range where the strike cannot overlap the body',async()=>{
 const {position,order,approach,attacker}=await fixture();
 position.x=-2.16;
 expect(approach()).toMatchObject({speed:attacker.walkSpeed,dx:expect.any(Number)});
 expect(order.face).toBeUndefined();
 position.x=-1.62;
 expect(approach().speed).toBe(0);
 expect(order.face).toBeDefined();
});

test('a car moving vertically clear after the swing begins takes no damage or impact effect',async()=>{
 const {sim,car,crowd,approach,swing,attacker}=await fixture();
 approach();swing(4/30);
 expect(attacker.view.playMeleeReaction).toHaveBeenCalledOnce();
 car.body.setTranslation({x:0,y:8,z:0},true);
 sim.world.step();
 swing(2/30);
 expect(car.health).toBe(1000);
 expect(car.lastWeaponDamage).toBe(-1);
 expect(crowd.onMeleeHit).not.toHaveBeenCalled();
});

test.each([
 [-1.4641,2.4989,.663], // Grove Street rear corner, piece 4 below the jab
 [0,3.27,.74757],
 [0,-2.84,.74757],
])('a low bumper at x=%f z=%f sends the attacker around to a reachable side',async(x,z,height)=>{
 const {position,order,attacker,approach,car}=await fixture(596);
 Object.assign(position,{x,y:5-height,z});
 const command=approach();
 expect(command.speed).toBe(attacker.walkSpeed);
 expect(order.face).toBeUndefined();
 expect(car.health).toBe(1000);
 if(x===0)expect(Math.abs(command.dx)).toBeGreaterThan(.5);
 else expect(command.dz).toBeLessThan(0);
 Object.assign(position,{x:-1.6,z:0});
 expect(approach().speed).toBe(0);
 expect(order.face).toBeDefined();
});

test.each([
 ['fist',0,5,7.5],
 ['knuckle strike',1,5,9],
 ['nightstick',3,11,18],
 ['pistol whip',22,7,10],
] as const)('a blocked %s still strikes a scanned car exactly once at contact',async(kind,weapon,frame,power)=>{
 const {sim,car,crowd,position,attacker}=await fixture();
 sim.player.position={...position,x:-1.2};
 const guard=vi.fn(()=>true),contact=vi.spyOn(car,'fightHit'),event=vi.fn();
 car.onWeaponDamage=event;
 crowd.tryPlayerMeleeBlock=guard;
 if(kind==='nightstick')Object.assign(attacker,{copWeapon:'nightstick',weaponType:22});
 if(kind==='knuckle strike')Object.assign(attacker,{weaponType:1});
 if(kind==='pistol whip')Object.assign(attacker,{weapon:{info:{type:22}},pistolWhip:{time:0,duration:.7,struck:false}});
 const step=(dt:number)=>{
  if(kind==='nightstick')crowd.stepNightstick(attacker,true,dt);
  else if(kind==='pistol whip')crowd.stepNpcPistolWhip(attacker,dt);
  else crowd.stepBrawl(attacker,undefined,dt);
 };
 step((frame-.5)/30);
 expect(contact).not.toHaveBeenCalled();
 step(1/30);step(1/30);
 expect(guard).toHaveBeenCalledOnce();
 expect(sim.damageEvents).toHaveLength(0);
 expect(crowd.soundEvents.events).toHaveLength(0);
 expect(contact).toHaveBeenCalledOnce();
 const [handle,point,,attack,id]=contact.mock.calls[0];
 expect([car['pieceOf'](handle),attack,id]).toEqual([5,power,weapon]);
 expect(car.lastDamagedBy?.ped).toBe(attacker);
 expect(car.lastWeaponDamage).toBe(weapon);
 expect(event.mock.calls).toEqual([['ped',{weapon,source:{ped:attacker}}]]);
 expect(crowd.onMeleeHit.mock.calls).toEqual([[point,false,weapon]]);
 expect(crowd.onMeleeCarImpact.mock.calls).toEqual([[point,contact.mock.calls[0][2]]]);
});

test.each(['fist','gun butt'] as const)('a %s can hit a car after CJ steps out of reach',async(kind)=>{
 const {sim,car,crowd,attacker,position}=await fixture();
 sim.player.position={...position,x:-1.2};
 const event=vi.fn();
 car.onWeaponDamage=event;
 if(kind==='gun butt'){
  Object.assign(attacker,{weapon:{info:{type:24}},pistolWhip:{time:0,duration:.7,struck:false}});
  car.proofs={melee:false,bullet:true,fire:false,explosion:false,collision:false};
 }
 const step=(dt:number)=>kind==='fist'?crowd.stepBrawl(attacker,undefined,dt):crowd.stepNpcPistolWhip(attacker,dt);
 step(.1);
 sim.player.position.x+=4;
 step(.15);
 expect(event.mock.calls).toEqual([['ped',{weapon:kind==='fist'?0:24,source:{ped:attacker}}]]);
 expect(crowd.onMeleeCarImpact).toHaveBeenCalledOnce();
 expect(sim.damageEvents).toHaveLength(0);
 expect(crowd.soundEvents.events).toHaveLength(0);
 expect(crowd.onMeleeHit).toHaveBeenCalledWith(expect.any(Object),false,kind==='fist'?0:24);
 if(kind==='fist')expect(car.health).toBeLessThan(1000);
 else expect([car.health,car.lastWeaponDamage]).toEqual([1000,-1]);
});

test('DestroyCar respects a deleted scanner reference between windup and contact',async()=>{
 const {car,attacker,approach,swing,crowd}=await fixture();
 approach();swing(4/30);
 attacker.vehicleScanner.forget(car);
 swing(2/30);
 expect(attacker.vehicleScanner.entities).toEqual([undefined]);
 expect(car.health).toBe(1000);
 expect(crowd.onMeleeHit).not.toHaveBeenCalled();
});

test('the first probe reaches each scanned body once past an empty slot, including the order target',async()=>{
 const {car,attacker,crowd,approach,swing}=await fixture();
 // Identical overlapping COLs in isolated fixtures avoid physical separation.
 const {car:second}=await parkedCarEntry(492,5);
 const firstHit=vi.spyOn(car,'fightHit'),secondHit=vi.spyOn(second,'fightHit');
 Object.assign(attacker,{vehicleScanner:{entities:[undefined,second,car]}});
 approach();swing(.2);swing(.03);
 expect(firstHit).toHaveBeenCalledOnce();
 expect(secondHit).toHaveBeenCalledOnce();
 expect(secondHit.mock.invocationCallOrder[0]).toBeLessThan(firstHit.mock.invocationCallOrder[0]);
 expect(crowd.onMeleeCarImpact).toHaveBeenCalledTimes(2);
 expect(second.health).toBe(car.health);
});

test('chainsaw extension reaches a ped farther away but cannot extend a car contact',async()=>{
 const {sim,car,crowd,attacker,position}=await fixture();
 position.x=-2.4;
 sim.player.position={...position,x:-1.2};
 const stage=NATIVE_MELEE_COMBOS.CHAINSAW.stages[0];
 const [first,extended]=meleeStrikeProbes(position,Math.PI/2,stage);
 expect(meleeCarContact(car.body,first,stage.radius)).toBeUndefined();
 expect(meleeCarContact(car.body,extended,stage.radius)).toBeDefined();
 const sphere={center:{...extended,x:-1.2,y:extended.y+.38},radius:.1};
 expect(Math.hypot(sphere.center.x-first.x,sphere.center.y-first.y)).toBeGreaterThan(stage.radius+sphere.radius);
 crowd.playerView=()=>({update:vi.fn(),hitSpheres:()=>[sphere]});
 Object.assign(attacker,{weapon:{info:{type:9,fire:'melee',baseCombo:'CHAINSAW'},melee:{}}});
 crowd.tryPlayerMeleeBlock=vi.fn(()=>true);
 crowd.stepBrawl(attacker,undefined,stage.hit);
 expect(attacker.view.playMeleeReaction).toHaveBeenCalledWith('wpn_melee_1',false);
 expect(crowd.tryPlayerMeleeBlock).toHaveBeenCalledOnce();
 expect(car.health).toBe(1000);
 expect(crowd.onMeleeCarImpact).not.toHaveBeenCalled();
});

test('a non-automobile mission target supplies aim without bypassing the scanner for raw melee damage',async()=>{
 const {car,crowd,attacker}=await fixture();
 attacker.vehicleScanner.forget(car);
 const bike={car:{body:car.body},isBike:true,health:1000,damage:vi.fn()};
 crowd.stepCarBrawl(attacker,{car:bike},{x:-1.1,z:-.25},.2);
 expect(attacker.view.playMeleeReaction).toHaveBeenCalledOnce();
 expect(bike.damage).not.toHaveBeenCalled();
 expect(crowd.onMeleeHit).not.toHaveBeenCalled();
});
