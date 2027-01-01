import {expect,test,vi} from 'vitest';
import {meleeColliderContact,meleeStrikeProbes} from '../src/combat/meleeContact';
import {applyCollisionComponents,COLLISION_COMPONENT,createCarDamage} from '../src/simulation/nativeCarDamage';
import {NATIVE_MELEE_COMBOS} from '../src/simulation/nativeMelee';
import {parkedCarEntry} from './carEntryFixture';

// The published Greenwood's left-front door, COL piece 5. Feed the contact
// that the opening strike finds, not a fabricated damage component.
async function greenwood(combo='UNARMED'){
 const {sim,car}=await parkedCarEntry(492,5),stage=NATIVE_MELEE_COMBOS[combo].stages[0];
 const feet={x:-1.62,y:4.35,z:-.25};
 Object.assign(sim.player.position,feet);
 sim.world.step();
 const probe=meleeStrikeProbes(feet,Math.PI/2,stage)[0];
 const hit=meleeColliderContact(sim.world,probe,stage.radius,sim.playerBody,()=>true)!;
 expect(hit.collider.parent()?.handle).toBe(car.body.handle);
 expect(car['pieceOf'](hit.collider.handle)).toBe(5);
 const weaponEvent=vi.fn(),collisionEvent=vi.fn();
 car.onWeaponDamage=weaponEvent;
 car.onCollisionDamage=collisionEvent;
 const hitDoor=(attack=stage.damage,weapon=0,ped?:object)=>{
  car.fightHit(hit.collider.handle,hit.point,{x:-1,y:0,z:0},attack,weapon,ped?{ped}:{player:true});
 };
 return {car,hitDoor,weaponEvent,collisionEvent,stage};
}

test.each([
 ['UNARMED',0,997.6061401367188],
 ['BBALLBAT',5,991.1326293945312],
 ['CHAINSAW',9,998.8199462890625],
] as const)('Greenwood takes the %s opener as direct collision intensity',async(combo,weapon,hp)=>{
 const {car,hitDoor,weaponEvent,collisionEvent,stage}=await greenwood(combo);
 hitDoor(stage.damage,weapon);
 expect(car.health).toBe(hp);
 expect(car.damageState.doors).toEqual([0,0,2,0,0,0]);
 expect(car.lastWeaponDamage).toBe(weapon);
 expect(car.lastDamagedBy).toEqual({player:true});
 expect(weaponEvent.mock.calls).toEqual([['player',{weapon,source:{player:true}}]]);
 expect(collisionEvent).not.toHaveBeenCalled();
});

test('a direct hit needs intensity strictly above 25, even when mass is 1600',async()=>{
 const {car,hitDoor,weaponEvent}=await greenwood();
 hitDoor(25/16);
 expect(car.health).toBe(1000);
 expect(car.lastWeaponDamage).toBe(-1);
 expect(car.damageState.doors[2]).toBe(0);
 hitDoor(26/16);
 expect(car.health).toBe(999.96630859375);
 expect(car.damageState.doors[2]).toBe(2);
 expect(weaponEvent).toHaveBeenCalledTimes(2);
});

test('a strong car divides by twelve, invisible dents do not suppress NPC damage',async()=>{
 const {car,hitDoor,weaponEvent}=await greenwood(),ped={};
 car.takeLessDamage=true;car.canBeVisiblyDamaged=false;
 hitDoor(6,0,ped);
 expect(car.health).toBe(999.2020263671875);
 expect(car.damageState.doors[2]).toBe(0);
 expect(car.lastDamagedBy?.ped).toBe(ped);
 expect(weaponEvent.mock.calls).toEqual([['ped',{weapon:0,source:{ped}}]]);
});

test('the player driver takes full intensity before the player share of an NPC hit',async()=>{
 const {car,hitDoor}=await greenwood();
 car.occupied=true;
 hitDoor(6,0,{});
 expect(car.health).toBe(995.2122802734375);
});

test('a front strike uses the struck side and checks bonnet and glass separately',()=>{
 const hit=(localDir:number,dirDotRight:number,intensity:number,roll:number,bumper=0)=>{
  const state=createCarDamage();
  state.panels[5]=bumper;
  applyCollisionComponents(state,COLLISION_COMPONENT.bumpFront,intensity,1600,{localDir,dirDotRight,fightWeapon:5},()=>roll);
  return state;
 };
 expect(hit(0,0,96,.25).panels).toEqual([0,0,0,0,0,1,0]);
 expect(hit(-.8,0,96,.25).panels).toEqual([1,0,0,0,0,1,0]);
 expect(hit(.6,-.6,561,.25).panels).toEqual([0,1,0,0,0,1,0]);
 expect(hit(0,0,96,0).doors[0]).toBe(2);
 expect(hit(0,0,480,.25).doors[0]).toBe(0);
 expect(hit(0,0,481,.25).doors[0]).toBe(2);
 expect(hit(0,0,320,.25,1).panels[4]).toBe(0);
 expect(hit(0,0,321,.25,1).panels[4]).toBe(1);
});

test('a formerly positive car burns at one HP and an equal-HP hit preserves prior attribution',async()=>{
 const {car,hitDoor,weaponEvent}=await greenwood(),ped={};
 car.health=2;
 hitDoor(6,0,ped);
 expect(car.health).toBe(1);
 hitDoor(18,5);
 expect(car.health).toBe(1);
 expect(car.wrecked).toBe(false);
 expect(car.onFire).toBe(true);
 expect(car.lastWeaponDamage).toBe(0);
 expect(car.lastDamagedBy?.ped).toBe(ped);
 expect(weaponEvent.mock.calls).toEqual([['ped',{weapon:0,source:{ped}}],['player',{weapon:5,source:{player:true}}]]);
});

test('only the selected weapon proof applies, including the pistol used to whip',async()=>{
 const {car,hitDoor,weaponEvent}=await greenwood();
 car.proofs={melee:true,bullet:false,fire:false,explosion:false,collision:true};
 hitDoor();
 expect(car.health).toBe(1000);
 expect(car.lastWeaponDamage).toBe(-1);
 expect(car.damageState.doors[2]).toBe(0);
 hitDoor(10,22);
 expect(car.health).toBe(995.4483032226562);
 expect(car.lastWeaponDamage).toBe(22);
 expect(car.damageState.doors[2]).toBe(2);
 car.proofs.bullet=true;car.proofs.melee=false;
 hitDoor(10,22);
 expect(car.health).toBe(995.4483032226562);
 expect(weaponEvent).toHaveBeenCalledTimes(3);
});

test('protected contacts still offer the occupant event without assigning a damager',async()=>{
 const {car,hitDoor,weaponEvent}=await greenwood();
 car.canBeDamaged=false;hitDoor();
 car.canBeDamaged=true;car.onlyDamagedByPlayer=true;hitDoor(6,0,{});
 expect(car.health).toBe(1000);
 expect(car.lastWeaponDamage).toBe(-1);
 expect(car.lastDamagedBy).toBeUndefined();
 expect(weaponEvent.mock.calls).toEqual([['player',{weapon:0,source:{player:true}}],['ped',{weapon:0,source:{ped:{}}}]]);
 hitDoor();
 expect(car.health).toBe(997.6061401367188);
});
