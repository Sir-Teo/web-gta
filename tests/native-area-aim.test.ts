import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {areaAimElevation,areaWeaponAim} from '../src/weapons/nativeAreaAim';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const muzzle={x:10,y:2,z:5};
const mouseFollow={origin:{x:9,y:3,z:10},direction:{x:0,y:0,z:-1}};

test.each([[37,5.1],[41,6.1],[42,10.1]])('mouse follow gives weapon %i a full-range endpoint and parallel FX', (type,range)=>{
 const info=nativeWeaponInfo(data,type)!;
 expect(info.fire).toBe('area');
 const {target,direction}=areaWeaponAim(info,muzzle,0,{mouseFollow});
 expect(target.x).toBe(9);
 expect(target.y).toBe(3);
 expect(target.z).toBeCloseTo(5-range,5);
 expect(direction).toEqual(mouseFollow.direction);
});

test('the camera projection is signed even when the muzzle is behind the camera',()=>{
 const {target}=areaWeaponAim(nativeWeaponInfo(data,41)!,muzzle,0,{
  mouseFollow:{origin:{x:9,y:3,z:3},direction:{x:0,y:0,z:-1}},
 });
 expect(target.z).toBeCloseTo(5-6.1,5);
});

test('unassisted hip fire follows the ped horizontally except for the 20 degree downward extinguisher angle',()=>{
 for(const id of [37,41]){
  const {target,direction}=areaWeaponAim(nativeWeaponInfo(data,id)!,muzzle,0);
  expect(direction).toEqual({x:0,y:0,z:1});
  expect(target).toEqual({x:10,y:2,z:6});
 }
 const {target,direction}=areaWeaponAim(nativeWeaponInfo(data,42)!,muzzle,Math.PI/2);
 expect(direction.x).toBeCloseTo(Math.cos(Math.PI/9),6);
 expect(direction.y).toBeCloseTo(-Math.sin(Math.PI/9),6);
 expect(target.y).toBeCloseTo(2-Math.sin(Math.PI/9),6);
 expect(target.z).toBeCloseTo(5,6);
});

test('aim mode uses the vertical crosshair correction and a one-unit endpoint along the ped heading',()=>{
 const elevation=areaAimElevation(.2,90,2,.2);
 expect(elevation).toBeCloseTo(Math.atan(.1)-.2,8);
 const info=nativeWeaponInfo(data,42)!;
 const {target,direction}=areaWeaponAim(info,muzzle,-Math.PI/2,{elevation});
 expect(direction.x).toBeCloseTo(-Math.cos(elevation),7);
 expect(direction.y).toBeCloseTo(Math.sin(elevation),7);
 expect(Math.hypot(target.x-10,target.y-2,target.z-5)).toBeCloseTo(1,7);
 expect(areaWeaponAim(info,muzzle,0,{elevation:0}).direction.y).toBe(0);
});

test('the assigned entity or coordinate supplies the exact endpoint even with an active camera',()=>{
 const info=nativeWeaponInfo(data,37)!,target={x:13,y:6,z:5};
 expect(areaWeaponAim(info,muzzle,0,{target,mouseFollow})).toEqual({target,direction:{x:.6,y:.8,z:0}});
 expect(areaWeaponAim(info,muzzle,0,{target:muzzle}).direction).toEqual({x:1,y:0,z:0});
});
