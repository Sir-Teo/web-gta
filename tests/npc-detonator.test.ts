import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {CHEATS} from '../src/simulation/nativeCheats';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {nativeWeaponInfo,nativeWeaponReloadMs,readWeaponData} from '../src/weapons/weaponData';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','latin1'));
const info=nativeWeaponInfo(data,40)!;
const at={x:0,y:2,z:0};

function setup(totalAmmo:number){
 const detonate=vi.fn(),shot=vi.fn();
 const host=Object.assign(Object.create(WorldPedestrians.prototype),{
  clock:5,onDetonator:detonate,onProjectileShot:shot,onShot:shot,gunShot:shot,onAreaShot:shot,
 });
 const weapon={info,reloadSeconds:nativeWeaponReloadMs(data,info)/1000};
 const view={hasReaction:()=>true,playReaction:vi.fn(),update:shot,clearReaction:vi.fn()};
 const ped={weapon,totalAmmo,actor:{player:{position:at,crouched:false}},view,firingWeapon:false,
  gunState:{active:false,time:0,rounds:info.clip,reload:0},gunFight:{lastAttack:-1}};
 const tick=(dt:number,engaged=true)=>host.stepPedGun(ped,weapon,at,at,[],dt,engaged);
 return {ped,detonate,shot,tick};
}

test.each([1,8,25000])('the NPC detonator spends all %i charges in one press without firing a bullet',total=>{
 const {ped,detonate,shot,tick}=setup(total);
 expect(info).toMatchObject({fire:'use',clip:1,flags:0,loop:{fire:Math.fround(.1)}});
 tick(.105);
 expect(ped.view.playReaction).toHaveBeenCalledWith('police_fire',info.loop.end,false,0);
 expect(ped.totalAmmo).toBe(total);
 expect(ped.firingWeapon).toBe(false);
 expect(detonate).not.toHaveBeenCalled();
 tick(.006);
 expect(detonate).toHaveBeenCalledOnce();
 expect(ped).toMatchObject({totalAmmo:0,firingWeapon:true,gunState:{rounds:0,reload:0},gunFight:{lastAttack:5}});
 for(let i=0;i<180;i++)tick(1/60);
 expect(detonate).toHaveBeenCalledOnce();
 expect(shot).not.toHaveBeenCalled();
});

test('an idle or depleted detonator never activates',()=>{
 for(const ammo of [0,1]){
  const {ped,detonate,tick}=setup(ammo);
  for(let i=0;i<60;i++)tick(1/60,ammo===0);
  expect(ped.view.playReaction).not.toHaveBeenCalled();
  expect(detonate).not.toHaveBeenCalled();
 }
});

test('infinite ammunition preserves the one charge written by CWeapon::Fire',()=>{
 const {ped,detonate,tick}=setup(8);
 CHEATS.enable('infiniteAmmo');
 try{
  for(let i=0;i<7;i++)tick(1/60);
  expect(detonate).toHaveBeenCalledOnce();
  expect(ped).toMatchObject({totalAmmo:1,gunState:{rounds:1,reload:0}});
 }finally{CHEATS.disable('infiniteAmmo');}
});
