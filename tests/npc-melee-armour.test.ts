import {expect,test,vi} from 'vitest';
import reference from './fixtures/ped-armour-reference.json';
import {spendPedArmourFloat32} from '../src/ped/damage';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {CHEATS} from '../src/simulation/nativeCheats';

for(const row of reference.cases)test(`native armour capture weapon=${row.weapon} factor=${row.damage} armour=${row.armour}`,()=>{
 expect(spendPedArmourFloat32(row.damage,row.armour,row.weapon)).toEqual({armour:row.remainingArmour,damageHealth:row.damageHealth,damageArmour:row.damageArmour});
});

function fixture(health:number,armour:number){
 const source={id:11,pedType:'CIVMALE',attackMult:1,actor:{player:{position:{x:0,y:0,z:-1}}}},victim={id:7,pedType:'CIVFEMALE',health,armour,defendMult:1.1,actor:{player:{position:{x:0,y:0,z:0},heading:0}},view:{hasReaction:()=>false},down:0,retaliate:0};
 const host=Object.assign(Object.create(WorldPedestrians.prototype),{people:[source,victim],sameScriptGroup:()=>false,onKill:vi.fn(),onMeleeHit:vi.fn(),damageReaction:vi.fn(()=>({})),applyReaction:vi.fn(()=>false)});
 return {source,victim,host,hit:(damage=25,weapon=0)=>host.strikeFoe(source,victim,{combo:'UNARMED_4',move:2},damage,weapon)};
}
test.each([
 {mode:'one',health:28.5,armour:0,expectedHealth:1,expectedArmour:0,healthResponse:27.5,armourResponse:0},
 {mode:'absorbed',health:100,armour:40,expectedHealth:100,expectedArmour:12.5,healthResponse:0,armourResponse:27.5},
 {mode:'partial',health:1.5,armour:27,expectedHealth:1,expectedArmour:0,healthResponse:.5,armourResponse:27},
 {mode:'below',health:28,armour:0,expectedHealth:0,expectedArmour:0,healthResponse:28,armourResponse:0},
])('NPC fist $mode preserves native armour/health and passes calculator response to animation',row=>{
 const f=fixture(row.health,row.armour);f.hit();expect(f.victim.health).toBe(row.expectedHealth);expect(f.victim.armour).toBe(row.expectedArmour);expect(f.host.onKill).toHaveBeenCalledTimes(row.expectedHealth?0:1);
 expect(f.host.damageReaction.mock.calls[0][2]).toBe(row.healthResponse);expect(f.host.damageReaction.mock.calls[0][9]).toBe(row.armourResponse);expect(f.victim).toHaveProperty('lastWeaponDamage',0);
});
test.each(['proof','only player'])('NPC fist rejection for %s spends neither armour nor health',mode=>{
 const f=fixture(100,40);Object.assign(f.victim,mode==='proof'?{proofs:{melee:true}}:{onlyDamagedByPlayer:true});f.hit();expect(f.victim.health).toBe(100);expect(f.victim.armour).toBe(40);expect(f.host.damageReaction).not.toHaveBeenCalled();expect(f.host.onKill).not.toHaveBeenCalled();
 expect(f.victim).not.toHaveProperty('highestEvent');
});
test('an NPC blow registers damage even when armour absorbs it and the script cleared the response',()=>{
 const {host,victim,hit}=fixture(100,40);
 Object.assign(victim,{mission:true});
 host.scriptDecisionMaker=()=>new Map();
 // FightHitPed (Android 0x612ce8) goes through GenerateDamageEvent like a bullet.
 host.noteEvent(victim,15);
 hit();
 expect(victim).toMatchObject({health:100,armour:12.5,highestEvent:{type:9,priority:65}});
 expect(host.isRespondingToEvent(victim,9)).toBe(false);
 host.clearMissionEvents();
 host.sameScriptGroup=()=>true;
 hit();
 expect(victim).toHaveProperty('highestEvent',undefined);
 expect(victim.armour).toBe(12.5);
});
test('NPC fist strength is truncated before weakness and partial armour',()=>{
 const f=fixture(100,1);f.source.attackMult=1.3;f.hit(6);
 const damage=Math.fround(7*Math.fround(1.1)),remaining=Math.fround(damage-1);
 expect(f.victim.health).toBe(Math.fround(100-remaining));expect(f.victim.armour).toBe(0);
 expect(f.host.damageReaction.mock.calls[0][2]).toBe(remaining);expect(f.host.damageReaction.mock.calls[0][9]).toBe(1);
});
test('NPC fist reads the native attack-strength float and rounds the product before truncation',()=>{
 const f=fixture(100,0);f.source.attackMult=Math.fround(1.3);f.victim.defendMult=1;
 // The binary64 product is just below 13. FMUL S rounds it to exactly 13.
 f.hit(10);expect(f.host.damageReaction.mock.calls[0][2]).toBe(13);
});
test.each([
 {weapon:0,base:6,factor:7},
 {weapon:1,base:9,factor:13},
 {weapon:3,base:18,factor:18},
 {weapon:5,base:25,factor:25},
])('NPC weapon $weapon spends its integer factor on armour before the one-HP check',({weapon,base,factor})=>{
 const f=fixture(2,factor-1);
 f.source.attackMult=1.3;f.victim.defendMult=1;
 f.hit(base,weapon);
 expect(f.victim.health).toBe(1);expect(f.victim.armour).toBe(0);
 expect(f.host.onKill).not.toHaveBeenCalled();
 expect(f.host.damageReaction.mock.calls[0][2]).toBe(1);
 expect(f.host.damageReaction.mock.calls[0][9]).toBe(factor-1);
 expect(f.victim).toHaveProperty('lastWeaponDamage',weapon);
});
test.each(['street','script'])('NPC fist on a protected %s groupmate is rejected before armour',kind=>{
 const f=fixture(100,40);if(kind==='street'){Object.assign(f.source,{follow:true});Object.assign(f.victim,{follow:true});}else f.host.sameScriptGroup=()=>true;
 f.hit();expect(f.victim.health).toBe(100);expect(f.victim.armour).toBe(40);expect(f.host.damageReaction).not.toHaveBeenCalled();expect(f.host.onMeleeHit).not.toHaveBeenCalled();
});
test.each([0,1])('native player source type %s retains its group-damage exception',scriptPedType=>{
 const f=fixture(100,40);f.host.sameScriptGroup=()=>true;Object.assign(f.source,{scriptPedType});f.hit();expect(f.victim.health).toBe(100);expect(f.victim.armour).toBe(12.5);
});
test('equal noncivilian types can land a fist blow outside a shared group',()=>{
 const f=fixture(100,40);f.source.pedType=f.victim.pedType='COP';f.hit();expect(f.victim.health).toBe(100);expect(f.victim.armour).toBe(12.5);
});
test('mega punch spends the ordinary armour factor before forcing the whole health response',()=>{
 const f=fixture(100,40);CHEATS.enable('megaPunch');try{f.hit();expect(f.victim.health).toBe(0);expect(f.victim.armour).toBe(12.5);expect(f.host.onKill).toHaveBeenCalledOnce();expect(f.host.damageReaction.mock.calls[0][2]).toBe(100);expect(f.host.damageReaction.mock.calls[0][9]).toBe(27.5);}finally{CHEATS.disable('megaPunch');}
});
test('a sub-ULP fist retains a positive response when stored native HP does not change',()=>{
 const f=fixture(100,0);f.victim.defendMult=1e-8;f.hit(6);expect(f.victim.health).toBe(100);expect(f.host.damageReaction.mock.calls[0][2]).toBe(Math.fround(6*Math.fround(1e-8)));expect(f.host.onKill).not.toHaveBeenCalled();
});
test('a zero-response fist still triggers a reaction and only the next damaging blow changes the attacker',()=>{
 const f=fixture(100,40),prior={player:true};
 const victim=Object.assign(f.victim,{lastDamagedBy:prior,lastWeaponDamage:22});
 f.hit(0);
 expect(f.host.onMeleeHit).toHaveBeenCalledOnce();expect(f.host.applyReaction).toHaveBeenCalledOnce();
 expect(victim.lastDamagedBy).toBe(prior);expect(victim.lastWeaponDamage).toBe(22);
 f.hit(5);
 expect(victim.health).toBe(100);expect(victim.armour).toBeLessThan(40);
 expect(victim.lastDamagedBy).toEqual({ped:f.source});expect(victim.lastWeaponDamage).toBe(0);
});
