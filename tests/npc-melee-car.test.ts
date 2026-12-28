import {expect,test,vi} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {parkedCarEntry} from './carEntryFixture';

async function fixture(model=492){
 const {sim,car}=await parkedCarEntry(model,5);
 const position={x:-1.62,y:4.35,z:-.25};
 const attacker={
  actor:{player:{position,heading:Math.PI/2}},attackMult:1.25,
  stagger:0,meleeCooldown:0,headingChange:10,health:100,walkSpeed:1.1,
  view:{playMeleeReaction:vi.fn(),reactionDuration:()=>1,hasReaction:()=>false},
 };
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim,meleeRandom:()=>.25,onMeleeHit:vi.fn(),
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
