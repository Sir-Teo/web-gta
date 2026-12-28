import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldCar} from '../src/simulation/WorldCar';
import {objectBulletImpacts,objectTrainsSkill} from '../src/simulation/nativeObjectDamage';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>RAPIER.init());
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const origin={x:0,y:1.7,z:0},direction={x:0,y:0,z:-1};
let dispose:(()=>void)|undefined;
afterEach(()=>{dispose?.();dispose=undefined;vi.restoreAllMocks();});

function setup(id:number,impact:'wall'|'ped'|'rider'|'seat'|'miss'){
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,impact==='miss'||impact==='rider'?5:-5));
 const box=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.8,1,.4),body);sim.world.step();
 const damage=vi.fn((_handle:number)=>impact==='ped'?{id:81,officer:false}:false);
 const crowd={targets:()=>[],frighten(){},trainsSkill:()=>impact==='ped',damageCollider:damage,
  bulletImpact:()=>impact==='ped'?{head:false,dead:false,pedType:undefined}:undefined};
 const cars=new Set<WorldCar>(),gun=new WeaponSystem(sim,()=>crowd,()=>({cars,boats:new Set()}));
 dispose=()=>{gun.dispose();sim.dispose();};
 gun.installNative(data);gun.inventory.refill();gun.inventory.select(id);gun.aiming=true;
 gun.muzzle=()=>origin;
 vi.spyOn(Math,'random').mockReturnValue(.1);
 const practice=vi.fn(),crime=vi.fn(),impactNotice=vi.fn(),seated=vi.fn(()=>'hit' as const);
 gun.onHit=practice;gun.onCrime=crime;gun.onPlayerBulletImpact=impactNotice;
 if(impact==='rider'||impact==='seat'){
  const car={car:{body}};
  gun.seatedPeds=()=>[{kind:'script',car,seat:0,local:{x:0,y:0,z:0},crew:true,crimeVictim:'passenger',
   head:{x:0,y:1.6,z:-5},bike:impact==='rider',hitSpheres:()=>[{center:{...origin,z:-5},radius:.2,piece:3}]}];
  gun.onSeatedShot=seated;
 }
 const fire=()=>{expect(gun.fire({origin,direction})).toBe(true);gun.inventory.tick(2);};
 return {gun,box,cars,damage,practice,crime,seated,impactNotice,fire};
}

test('practice follows the live lock at impact, while damage and crime identify the struck pedestrian',()=>{
 const f=setup(22,'ped'),lock=vi.fn<()=>boolean|undefined>().mockReturnValueOnce(false).mockReturnValueOnce(true);
 f.gun.lockedTargetTrains=lock;
 f.fire();expect(f.practice).not.toHaveBeenCalled();
 f.fire();expect(f.practice).toHaveBeenCalledExactlyOnceWith(22);
 // No lock on the next shot. The original eligible victim now supplies practice again.
 f.fire();expect(f.practice).toHaveBeenCalledTimes(2);
 expect(lock).toHaveBeenCalledTimes(3);expect(lock).toHaveBeenCalledWith(f.box.handle);
 expect(f.damage).toHaveBeenCalledTimes(3);expect(f.damage.mock.calls.every(([h])=>h===f.box.handle)).toBe(true);
 expect(f.crime.mock.calls.filter(([,victim])=>victim==='ped:81')).toHaveLength(9);
});

test.each(['rider','seat'] as const)('a valid lock on someone else trains the contacting pellets through a crew %s',impact=>{
 const f=setup(25,impact),lock=vi.fn(()=>true);
 f.gun.lockedTargetTrains=lock;f.fire();
 expect(lock).toHaveBeenCalledExactlyOnceWith(undefined);
 expect(f.practice).toHaveBeenCalledTimes(15);expect(f.seated).toHaveBeenCalledOnce();
 expect(f.damage).not.toHaveBeenCalled();expect(f.crime.mock.calls.some(([,victim])=>victim==='passenger')).toBe(true);
});

test('a lock and a living pedestrian still train just once for each pellet',()=>{
 const f=setup(25,'ped');
 f.gun.lockedTargetTrains=()=>true;f.fire();
 expect(f.practice).toHaveBeenCalledTimes(15);expect(f.damage).toHaveBeenCalledOnce();
});

test.each([true,false])('a tyre still bursts when practice uses a different lock (%s)',eligible=>{
 const f=setup(25,'wall'),burstTyre=vi.fn(()=>true);
 f.cars.add({car:{body:f.box.parent()},canBeDamaged:true,health:1000,proofs:{bullet:eligible},burstTyre,shootWindscreen:vi.fn(),
  wheelSpheres:()=>[{center:{...origin,z:-2},radius:.4,wheel:0}]} as unknown as WorldCar);
 f.gun.lockedTargetTrains=()=>eligible;f.fire();
 expect(burstTyre).toHaveBeenCalledExactlyOnceWith(0,true,'player');
 expect(f.practice).toHaveBeenCalledTimes(eligible?1:0);expect(f.damage).not.toHaveBeenCalled();
});

test('a clean miss never evaluates the registered target',()=>{
 const f=setup(22,'miss'),lock=vi.fn(()=>true);
 f.gun.lockedTargetTrains=lock;f.fire();
 expect(lock).not.toHaveBeenCalled();expect(f.practice).not.toHaveBeenCalled();expect(f.impactNotice).not.toHaveBeenCalled();
});

test.each([[22,1],[25,16]])('weapon %i can train on wall impacts until a lock is released',(id,contacts)=>{
 const f=setup(id,'wall');
 f.gun.lockedTargetTrains=vi.fn<()=>boolean|undefined>().mockReturnValueOnce(true);
 f.fire();expect(f.practice).toHaveBeenCalledTimes(contacts);
 f.fire();expect(f.practice).toHaveBeenCalledTimes(contacts);
 expect(f.impactNotice).toHaveBeenCalledTimes(2);
});

test.each([true,false])('a different locked prop supplies eligibility only for contacts before destruction (%s)',eligible=>{
 const f=setup(25,'wall'),prop={health:100,destroyed:false},info={effect:eligible?0:1,colDamageMultiplier:1};
 f.gun.lockedTargetTrains=()=>objectTrainsSkill(500,1,eligible?.5:.49);
 f.gun.onObjectShot=(_hit,_point,_incremental,_sniper,_weapon,_byPlayer,pellets,lock)=>
  objectBulletImpacts(prop,info,pellets?.length,()=>{prop.health-=50;prop.destroyed=prop.health<=0;},lock);
 f.fire();expect(prop.health).toBe(0);expect(f.practice).toHaveBeenCalledTimes(eligible?2:0);
});
