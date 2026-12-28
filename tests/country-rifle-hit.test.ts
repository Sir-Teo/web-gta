import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldBike} from '../src/simulation/WorldBike';
import type {WorldCar} from '../src/simulation/WorldCar';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>{await RAPIER.init();});
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
type Mode='m16'|'heliCannon';
type Target='ped'|'car'|'bike';

// The near face of the collider, not its body origin, is at the specified
// horizontal distance. Keep the camera deliberately clear of the muzzle.
function fixture(mode:Mode,target:Target,range:number,rise=0){
 const sim=new Simulation();
 const origin={x:2,y:1.5,z:3},length=Math.hypot(range,rise);
 const camera={origin,direction:{x:0,y:rise/length,z:-range/length}};
 const position={x:origin.x,y:origin.y+rise,z:origin.z-range-.5};
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(position.x,position.y,position.z));
 const collider=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.35,.9,.5),body);
 sim.world.step();
 const damage=vi.fn((_amount:number)=>false),gunShot=vi.fn(),trace=vi.fn(),recoil=vi.fn(),impact=vi.fn();
 const muzzle=vi.fn(()=>({x:0,y:1,z:0})),hand=vi.fn(()=>({x:.1,y:1,z:0}));
 const crowd={
  targets:()=>target==='ped'?[{id:1,handle:collider.handle,position,fireProof:false,inAir:false,officer:false,
   armed:false,attacking:false,down:false,noCriticalHits:false,crew:false}]:[],
  damageCollider:(handle:number,amount:number)=>{
   if(target!=='ped'||handle!==collider.handle)return false;
   damage(amount);return true;
  },
  frighten(){},gunShot,
 };
 const vehicle={body,car:{body},nativeBody:{mass:1000,turnMass:2000},health:1000,canBeDamaged:true,
  modelId:target==='car'?492:522,motorbike:target==='bike',damage,shootWindscreen:vi.fn(),wheelSpheres:()=>[]};
 const fleet={cars:new Set(target==='car'?[vehicle as unknown as WorldCar]:[]),
  bikes:new Set(target==='bike'?[vehicle as unknown as WorldBike]:[]),boats:new Set<never>()};
 const weapons=new WeaponSystem(sim,()=>crowd,()=>fleet);
 weapons.installNative(data);weapons.inventory.refill();weapons.inventory.select(33);
 weapons.aiming=true;weapons.firstPerson=mode;weapons.muzzle=muzzle;weapons.handPosition=hand;
 weapons.onTrace=trace;weapons.onMountedRecoil=recoil;weapons.onPlayerBulletImpact=impact;
 return {sim,weapons,camera,damage,gunShot,trace,recoil,impact,collider,muzzle,hand,
  dispose(){weapons.dispose();sim.dispose();}};
}

// FireM16_1stPerson traces 3x range but filters the impact by XY distance
// and target type (Android 0x6fbfe4–6fc0d8). Mode 45 uses 3x for every target.
test.each([
 ['m16','ped',99,0,true],['m16','ped',100,0,true],['m16','ped',101,0,false],
 ['m16','ped',99,60,true],
 ['m16','car',299,0,true],['m16','car',301,0,false],
 ['m16','bike',99,0,true],['m16','bike',101,0,false],
 ['heliCannon','ped',101,0,true],['heliCannon','ped',299,0,true],['heliCannon','ped',301,0,false],
 ['heliCannon','bike',101,0,true],
] as const)('%s country rifle hits %s at %i m with rise %i m = %s',(mode,target,range,rise,hit)=>{
 const f=fixture(mode,target,range,rise);
 try{
  expect(f.weapons.fire(f.camera)).toBe(true);
  expect(f.weapons.inventory.shots).toBe(1);
  expect(f.damage).toHaveBeenCalledTimes(Number(hit));
  expect(f.impact).toHaveBeenCalledTimes(Number(hit));
  if(hit){
   expect(f.damage.mock.calls[0][0]).toBe(75);
   expect(f.impact).toHaveBeenCalledWith(f.collider.handle);
   expect(f.trace).toHaveBeenCalledExactlyOnceWith(f.camera.origin,expect.objectContaining({
    x:f.camera.origin.x,y:expect.closeTo(f.camera.origin.y+rise,3),z:expect.closeTo(f.camera.origin.z-range,3),
   }),'player');
  }
  expect(f.gunShot).not.toHaveBeenCalled();
  expect(f.muzzle).not.toHaveBeenCalled();
  expect(f.hand).not.toHaveBeenCalled();
  expect(f.recoil).toHaveBeenCalledOnce();
 }finally{f.dispose();}
});

test.each([
 ['m16',false,1],['m16',true,.3],['heliCannon',false,.3],
] as const)('%s country rifle recoil with crouch=%s scales by %s',(mode,crouched,scale)=>{
 const f=fixture(mode,'ped',20),random=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  f.sim.player.crouched=crouched;
  expect(f.weapons.fire(f.camera)).toBe(true);
  // FireM16_1stPerson 0x6fc104–1b8 adds (rand & 127) - 64 on each axis.
  const kick=expect.closeTo(-64*.0002*scale,7);
  expect(f.recoil).toHaveBeenCalledExactlyOnceWith(kick,kick);
 }finally{random.mockRestore();f.dispose();}
});
