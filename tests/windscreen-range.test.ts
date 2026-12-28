import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldCar} from '../src/simulation/WorldCar';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>RAPIER.init());
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const camera={origin:{x:0,y:1.3,z:0},direction:{x:0,y:0,z:-1}};

test.each([
 {gun:22,range:110,screen:false,impact:true},
 {gun:25,range:110,screen:true,impact:false},
 {gun:25,range:121,screen:false,impact:false},
 {gun:25,range:110,wall:true,screen:false,impact:false},
 {gun:25,range:10,mode:'m16',screen:false,impact:true},
 {gun:25,range:10,mode:'heliCannon',screen:false,impact:true},
] as const)('weapon $gun against a car at $range m, mode $mode, wall $wall',row=>{
 const sim=new Simulation();
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1.3,-row.range-.5));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.5),body);
 // This wall lies beyond the ordinary shotgun reach and blocks the extended glass check.
 if('wall' in row)sim.world.createCollider(RAPIER.ColliderDesc.cuboid(3,3,.5).setTranslation(0,1.3,-75));
 sim.world.step();
 const shootWindscreen=vi.fn(),impact=vi.fn();
 const car={car:{body},nativeBody:{mass:1000,turnMass:2000},health:1000,canBeDamaged:true,modelId:492,
  damage:()=>false,shootWindscreen,wheelSpheres:()=>[]} as unknown as WorldCar;
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:new Set([car]),boats:new Set()}));
 try{
  weapons.installNative(data);weapons.inventory.refill();weapons.inventory.select(row.gun);
  weapons.aiming=true;weapons.onPlayerBulletImpact=impact;
  if('mode' in row)weapons.firstPerson=row.mode;
  expect(weapons.fire(camera)).toBe(true);
  expect(impact).toHaveBeenCalledTimes(Number(row.impact));
  expect(shootWindscreen).toHaveBeenCalledTimes(Number(row.screen));
  if(row.screen)expect(shootWindscreen).toHaveBeenCalledWith(camera.origin,camera.direction,120);
 }finally{weapons.dispose();sim.dispose();}
});
