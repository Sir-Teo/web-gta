import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene,Vector3} from 'three';
import {expect,onTestFinished,test,vi} from 'vitest';
import type {WorldCar} from '../src/simulation/WorldCar';
import {Simulation} from '../src/simulation/Simulation';
import {aircraftAssets} from './impactAircraft';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';
import {parkedCarEntry} from './carEntryFixture';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));

// Android 6ffa58..6ffbbc applies force independently of InflictDamage.
// A 06BC round uses FireOneInstantHitRound and bypasses DoBulletImpact.
test.each([
 ['Hunter',38,20,false],
 ['Hunter',38,20,true],
 ['Tiger',38,20,false],
 ['Baron',31,10,false],
 ['06BC',28,0,false],
] as const)('%s on a Greenwood, weapon %i, force %i, bullet proof %s',async(source,weapon,k,proof)=>{
 const {sim,car}=await parkedCarEntry(492,5);
 sim.playerCollider.setEnabled(false);
 const body=car.body;
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);body.setGravityScale(0,true);
 car.proofs={bullet:proof,fire:false,explosion:false,collision:false,melee:false};
 const x=.33,y=5,z=15;
 const shooter=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,y,z));
 sim.world.step();
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:new Set([car]),boats:new Set()}));
 onTestFinished(()=>weapons.dispose());
 weapons.installNative(data);weapons.vehicleGunRandom=()=>.5;weapons.tick(.2);
 const hit=vi.fn();weapons.onBulletHit=hit;
 const health=car.health,panels=[...car.damageState.panels],doors=[...car.damageState.doors];
 if(source==='Hunter'){
  fireHunter(weapons,shooter,x,y,z);
 }else if(source==='Tiger'){
  const tiger={modelId:564,remoteControlled:true,health:1000,car:{body:shooter},assets:{}} as unknown as WorldCar;
  expect(weapons.fireTigerGun(tiger,61,1/30)).toBe(true);
  expect(car.lastDamagedBy?.car).toBe(tiger);
 }else if(source==='Baron'){
  const plane={modelId:464,remoteControlled:true,health:1000,armed:true,body:shooter,assets:{collision:{bounds:{radius:1}}}} as unknown as WorldPlane;
  expect(weapons.fireAircraft(plane)).toBe(true);
  expect(car.lastDamagedBy?.car).toBe(plane);
 }else weapons.fireInstantHitRound({x,y,z},{x,y,z:-5},50);
 expect(hit).toHaveBeenCalledOnce();
 const [{normal,collider},point]=hit.mock.calls[0];
 expect(collider.parent().handle).toBe(body.handle);
 expect(car.health).toBe(proof?health:health-(source==='06BC'?50:weapons.inventory.info(weapon)!.damage));
 expect(car.damageState.panels).toEqual(panels);
 expect(car.damageState.doors).toEqual(doors);
 checkImpulse(car,normal,point,k);
});

test('an enemy 0541 hit on an occupied Rustler scales health damage but keeps the full impulse',async()=>{
 const sim=new Simulation(),plane=new WorldPlane(sim,new Scene(),await aircraftAssets(476),{x:0,y:5,z:0});
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:new Set(),boats:new Set(),planes:new Set([plane])}));
 onTestFinished(()=>{weapons.dispose();plane.dispose();sim.dispose();});
 plane.occupied=true;sim.playerCollider.setEnabled(false);plane.body.setGravityScale(0,true);
 const shooter=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(.33,6.3,15));
 sim.world.step();
 weapons.installNative(data);weapons.vehicleGunRandom=()=>.5;
 const hit=vi.fn();weapons.onBulletHit=hit;
 const health=plane.health;
 const hunter=fireHunter(weapons,shooter,.33,5,15);
 expect(plane.lastDamagedBy?.car).toBe(hunter);
 expect(hit).toHaveBeenCalledOnce();
 const [{normal,collider},point]=hit.mock.calls[0];
 expect(collider.parent().handle).toBe(plane.body.handle);
 expect(plane.health).toBeCloseTo(health-140*.95*.4,4);
 checkImpulse(plane,normal,point,20);
});

// InflictDamage checks the creator's type separately from player credit.
test.each(['vehicle','remote','ped'] as const)('a %s shot at the Tampa petrol cap respects creator type',async creator=>{
 const {sim,car}=await parkedCarEntry(549,5);
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:new Set([car]),boats:new Set()}));
 onTestFinished(()=>weapons.dispose());
 const cap=car.worldPoint(car.car.nativeFramePosition('petrolcap')!),handle=car.body.collider(0).handle;
 const sourceVehicle=creator==='ped'?undefined:{};
 const damage=()=>weapons['damage'](handle,30,{x:1,y:0,z:0},false,'bullet',{weapon:31,byPlayer:true,creator,sourceVehicle,point:cap});
 const notify=vi.fn();car.onWeaponDamage=notify;car.setScriptDriverPresent(true);
 car.autopilot={throttle:0,brake:0,steering:0,handbrake:false};
 car.health=1500;
 expect(damage()).toBe(true);
 expect(car.lastWeaponDamage).toBe(31);
 expect(car.lastDamagedBy).toEqual(sourceVehicle?{car:sourceVehicle}:{player:true});
 expect(car.health).toBe(creator==='ped'?400:1470);
 expect(notify).toHaveBeenCalledTimes(creator==='ped'?1:0);
});

function fireHunter(weapons:WeaponSystem,shooter:RAPIER.RigidBody,x:number,y:number,z:number){
 const matrix={position:{x,y:-z,z:y+1.3},right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}};
 const hunter={};
 expect(weapons.fireHunterGun(hunter,shooter,matrix,151,1,false)).toBe(true);
 return hunter;
}

function checkImpulse(target:WorldCar|WorldPlane,normal:RAPIER.Vector,point:RAPIER.Vector,k:number){
 const body=target.body,com=body.worldCom();
 const {mass,turnMass}=target.nativeBody;
 const impulse=new Vector3().copy(normal).multiplyScalar(-k*Math.min(1,mass/1000)*50);
 const linear=impulse.clone().divideScalar(mass);
 const angular=new Vector3().copy(point).sub(com).cross(impulse).divideScalar(turnMass);
 if(k)expect(angular.length()).toBeGreaterThan(.001);
 expect(linear.distanceTo(body.linvel())).toBeLessThan(1e-5);
 expect(angular.distanceTo(body.angvel())).toBeLessThan(1e-5);
}
