import { expect, test } from 'vitest';
import { playerMeleeModifier, playerMeleeDamage, playerMeleeObjectDamage, npcMeleeDamage, pedDamageFactor, spendPedArmour } from '../src/ped/damage';

test.each([
 [0,0,8],[200,50,10],[200,144,10],[200,145,11],[136,278,11],[264,12,9],[200,1000,20],[1000,1000,20],
])('a gun butt with fat %i and muscle %i deals %i before defence',(fat,muscle,damage)=>{
 expect(playerMeleeDamage(10,playerMeleeModifier(fat,muscle),false)).toBe(damage);
 expect(playerMeleeDamage(10,playerMeleeModifier(fat,muscle),true)).toBe(50);
});

test.each([22,38,51,0])('armour absorbs stat-scaled weapon %s damage before health',weapon=>{
 expect(spendPedArmour(25,50,weapon)).toEqual({armour:25,damageHealth:0,damageArmour:25});
 expect(spendPedArmour(60,50,weapon)).toEqual({armour:0,damageHealth:10,damageArmour:50});
 expect(spendPedArmour(50,50,weapon)).toEqual({armour:0,damageHealth:0,damageArmour:50});
});
test.each([53,54])('weapon %s bypasses armour',weapon=>{
 expect(spendPedArmour(25,50,weapon)).toEqual({armour:50,damageHealth:25,damageArmour:0});
});

test.each([
 [0,0,[4,7,12,20,4]],
 [200,50,[6,9,15,25,5]],
 [200,1000,[12,18,30,50,10]],
] as const)('CJ with fat %i and muscle %i strikes with combo, ground and moving damage',(fat,muscle,expected)=>{
 const strength=playerMeleeModifier(fat,muscle);
 expect([6,9,15,25,5].map(base=>playerMeleeDamage(base,strength,false))).toEqual(expected);
 expect(playerMeleeDamage(6,strength,true)).toBe(50);
});

test('NPC fists truncate before victim defence, knuckles use 1.5 and other weapons use the move byte',()=>{
 const fist=npcMeleeDamage(6,0,1.25);
 expect(fist).toBe(7);
 expect(pedDamageFactor(fist,1.1)).toBe(7.700000286102295);
 expect(npcMeleeDamage(10,0,1.19999999)).toBe(12);
 expect(npcMeleeDamage(6,1,2)).toBe(9);
 expect(npcMeleeDamage(18,5,2)).toBe(18);
});

test('ComputeWillKillPed kills a ped left under 1 HP',async()=>{
 const {healthAfter}=await import('../src/simulation/WorldPedestrians');
 expect(healthAfter(100,99.5)).toBe(0);expect(healthAfter(100,99)).toBe(1);expect(healthAfter(10,25)).toBe(0);expect(healthAfter(50,20)).toBe(30);
});

test('FightHitObj keeps fractional attack and the adrenaline override through the tenfold multiplier',()=>{
 const weak=playerMeleeModifier(0,0);
 expect(playerMeleeObjectDamage(18,weak,false)).toBe(148.0263214111328);
 expect(playerMeleeObjectDamage(6,playerMeleeModifier(201,50),false)).toBe(60.037498474121094);
 expect(playerMeleeObjectDamage(6,weak,true)).toBe(500);
});
