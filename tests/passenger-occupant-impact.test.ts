import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Matrix4} from 'three';
import {beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldCar} from '../src/simulation/WorldCar';
import {WeaponSystem,type SeatedTarget,type SeatedVehicle} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>{await RAPIER.init();});
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));

// The camera ray meets the car at z=.4 and the occupant's head at .2.
// Its projected start is always .6 m away, but the muzzle is 1 m from
// the ped origin at x=.8. A head critical masks the underlying damage.
test.each([
 [.799,true,false,true],[.8,true,false,false],[.801,true,false,false],
 [.799,false,false,true],[.799,true,true,false],
] as const)('passenger shell handoff x=%f posed=%s protected=%s', (offset,posed,protectedHead,close)=>{
 const sim=new Simulation(),gun=new WeaponSystem(sim,()=>undefined,()=>undefined);
 try{
  sim.playerCollider.setEnabled(false);
  const own=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,0,2));
  const car={car:{body:own},assets:{},playerPassengerSeat:1} as WorldCar;
  const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(-.45,1,0));
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.8,.5,.4),body);
  sim.world.step();
  gun.installNative(data);gun.inventory.give(28,10);gun.inventory.select(28);
  const row=gun.inventory.info()!,[x,y,z]=row.fireOffset;
  gun.passengerFirePose=()=>({face:'right',matrix:new Matrix4().makeTranslation(offset-x,1-y,.6-z)});
  const target:SeatedTarget<SeatedVehicle>={car:{car:{body}},kind:'script',seat:0,head:{x:0,y:.9,z:0},
   hitOrigin:()=>posed?{x:0,y:1,z:0}:undefined,local:{x:posed?0:.45,y:0,z:0},noCriticalHits:protectedHead};
  // Only publish the passenger after a real shell hit, never as a direct rider.
  gun.seatedPeds=(direct,handle)=>!direct&&handle===body.handle?[target]:[];
  const shot=vi.fn(()=>'hit' as const);
  gun.onSeatedShot=shot;
  expect(gun.firePassengerDriveby(car,{origin:{x:0,y:1,z:5},direction:{x:0,y:0,z:-1}})).toBe(true);
  expect(shot).toHaveBeenCalledExactlyOnceWith(target,protectedHead?row.damage:1000,28,9,'ped',close?150:row.damage);
 }finally{gun.dispose();sim.dispose();}
});
