import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>RAPIER.init());
const data=readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
let sim:Simulation,weapons:WeaponSystem;
afterEach(()=>{weapons.dispose();sim.dispose();});

function attack(victims:number,accept=true,blocked:number[]=[]){
 sim=new Simulation();sim.placePlayerFeet(2,3,-7);sim.world.step();
 const damageCollider=vi.fn(()=>accept),sounds=vi.fn();
 const tryPedMeleeBlock=vi.fn((handle:number)=>blocked.includes(handle));
 const crowd={damageCollider,tryPedMeleeBlock,targets:()=>[],frighten(){},
  meleePedContacts:()=>Array.from({length:victims},(_,i)=>({handle:i+12,point:{x:4,y:4,z:-7}}))};
 weapons=new WeaponSystem(sim,()=>crowd,()=>undefined);
 weapons.installNative(data);
 weapons.onMeleeNoise=sounds;
 expect(weapons.fire({origin:{x:2,y:4,z:-7},direction:{x:0,y:0,z:1}})).toBe(true);
 weapons.tick(4/30);
 expect(sounds).not.toHaveBeenCalled();
 sim.placePlayerFeet(2.25,3,-7);
 return {damageCollider,sounds,tryPedMeleeBlock};
}

for(const [victims,accept] of [[0,true],[1,true],[2,false]] as const)
 test('FightStrike emits at frame five from the attacker with '+victims+' ped contacts',()=>{
  const {damageCollider,sounds}=attack(victims,accept);
  weapons.tick(1.01/30);
  weapons.tick(.25);
  expect(damageCollider).toHaveBeenCalledTimes(victims);
  expect(sounds.mock.calls).toEqual(Array.from({length:victims||1},()=>[victims?55:40,{x:2.25,y:7,z:4}]));
 });

test('a blocked strike on a single ped is neither a miss nor a damaging contact',()=>{
 const {tryPedMeleeBlock,damageCollider,sounds}=attack(1,true,[12]);
 weapons.tick(1.01/30);
 expect(tryPedMeleeBlock).toHaveBeenCalledWith(12,'UNARMED',0,0);
 expect(damageCollider).not.toHaveBeenCalled();
 expect(sounds).not.toHaveBeenCalled();
});

test('an NPC guard only intercepts its own contact in a multi-victim swing',()=>{
 const {tryPedMeleeBlock,damageCollider,sounds}=attack(2,true,[12]);
 weapons.tick(1.01/30);
 expect(tryPedMeleeBlock).toHaveBeenCalledTimes(2);
 expect(damageCollider).toHaveBeenCalledOnce();
 expect(damageCollider.mock.calls[0]).toMatchObject([13,expect.anything(),expect.anything(),'melee',expect.anything()]);
 expect(sounds.mock.calls).toEqual([[55,{x:2.25,y:7,z:4}]]);
});

test('interrupting a swing before contact cannot post a miss',()=>{
 const {sounds}=attack(0);
 sim.knockdown=1;weapons.tick(.25);
 expect(sounds).not.toHaveBeenCalled();
});
