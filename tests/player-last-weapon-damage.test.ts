import {expect,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';

const player=(extra:object={})=>({player:{health:100,armour:0,speed:0},playerCanBeDamaged:true,damageEvents:[],deathRemaining:0,lastWeaponDamage:-1,...extra} as any);
const hurt=(sim:any,amount:number,event?:object)=>(Simulation.prototype as any).damagePlayer.call(sim,amount,false,event);

test('the player keeps the weapon of a hit that took health, a knockdown blow its own weapon',()=>{
 const sim=player();
 hurt(sim,10,{weapon:22});expect(sim.lastWeaponDamage).toBe(22);
 hurt(sim,10,{weapon:54});expect(sim.lastWeaponDamage).toBe(54);
 // CEventDamage keeps the weapon type whatever m_bFallDown says: a knockdown punch is fists, a car's is RAMMEDBYCAR.
 hurt(sim,10,{weapon:0,fall:true});expect(sim.lastWeaponDamage).toBe(0);
 hurt(sim,10,{weapon:49,fall:true});expect(sim.lastWeaponDamage).toBe(49);
 // Damage with no event (a hazard the port has no weapon for) leaves it as it was.
 hurt(sim,5);expect(sim.lastWeaponDamage).toBe(49);
});

// CEventDamage::AffectsPed: CanPhysicalBeDamaged by the weapon type alone, so a melee-proof player shrugs off a
// knockdown punch too, and a collision-proof one does not.
test('proofs judge a knockdown blow by its weapon',()=>{
 const melee=player({playerProofs:{melee:true}});
 hurt(melee,10,{weapon:0,fall:true});expect(melee.player.health).toBe(100);
 const collision=player({playerProofs:{collision:true}});
 hurt(collision,10,{weapon:0,fall:true});expect(collision.player.health).toBeLessThan(100);
});

test('an armour-only hit replaces both weapon and attacker even at full health',()=>{
 const sim=player({player:{health:100,armour:100,speed:0},lastWeaponDamage:22,lastDamageSource:{car:{}}});
 const ped={};
 Simulation.prototype.damagePlayer.call(sim,10,false,{weapon:31},{ped});
 expect(sim.lastWeaponDamage).toBe(31);
 expect(sim.lastDamageSource?.ped).toBe(ped);
 expect(sim.player.health).toBe(100);
 expect(sim.player.armour).toBeLessThan(100);
 Simulation.prototype.damagePlayer.call(sim,0,false,{weapon:29},{car:{}});
 expect(sim.lastWeaponDamage).toBe(31);
 expect(sim.lastDamageSource?.ped).toBe(ped);
});

test('a source-free hit keeps the attacker while a fall onto a physical surface replaces it',()=>{
 const sim=player(),ped={},car={};
 const damage=Simulation.prototype.damagePlayer;
 damage.call(sim,10,false,{weapon:22},{ped});
 sim.damageEvents.length=0;
 expect(sim.lastDamageSource?.ped).toBe(ped);
 sim.playerCanBeDamaged=false;
 expect(damage.call(sim,10,false,{weapon:49},{car})).toBe(false);
 expect(sim.lastDamageSource?.ped).toBe(ped);
 sim.playerCanBeDamaged=true;
 damage.call(sim,10,false,{weapon:49},{car});
 expect(sim.lastDamageSource?.car).toBe(car);
 hurt(sim,10,{weapon:37,burning:true});
 expect(sim.lastWeaponDamage).toBe(37);
 expect(sim.lastDamageSource?.car).toBe(car);
 damage.call(sim,10,true,{weapon:54},{});
 expect(sim.lastWeaponDamage).toBe(54);
 expect(sim.lastDamageSource).toEqual({});
});

test('a fatal response below one HP records the remaining health even for a zero factor',()=>{
 const sim=player({player:{health:.5,armour:0,speed:0}}),ped={};
 Simulation.prototype.damagePlayer.call(sim,0,false,{weapon:22},{ped});
 expect(sim.player.health).toBe(0);
 expect(sim.damageEvents[0].health).toBe(.5);
 expect(sim.lastWeaponDamage).toBe(22);
 expect(sim.lastDamageSource?.ped).toBe(ped);
});

test.each([53,54])('weapon %i bypasses armour and records the supplied physical source',weapon=>{
 const sim=player({player:{health:100,armour:100,speed:0}});
 const source=weapon===53?{player:true as const}:{car:{}};
 Simulation.prototype.damagePlayer.call(sim,10,false,{weapon},source);
 expect(sim.lastWeaponDamage).toBe(weapon);
 expect(sim.lastDamageSource).toBe(source);
 expect(sim.player.health).toBeLessThan(100);
 expect(sim.player.armour).toBe(100);
});
