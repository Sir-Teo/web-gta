import {readFileSync} from 'node:fs';
import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import {hudAmmoText} from '../src/ui/nativeAmmoText';
import {WeaponInventory} from '../src/weapons/Inventory';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

const data=readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
beforeAll(async()=>{await RAPIER.init();});

test.each([44,45,46])('equipment %i keeps its total without a clip or HUD counter',id=>{
 const inv=new WeaponInventory();
 inv.installNative(data);
 expect(inv.slotOf(id)).toBe(11);
 inv.give(id,1);
 expect(inv.ammo.get(id)).toEqual({clip:0,reserve:1});
 inv.give(id,299);
 const {clip,reserve}=inv.ammo.get(id)!;
 expect({clip,reserve}).toEqual({clip:0,reserve:300});
 expect(inv.reload()).toBe(false);
 expect(hudAmmoText({type:id,clipSize:inv.magazine(id),inClip:clip,total:clip+reserve,
  fire:inv.info(id)?.fire,slot:inv.slotOf(id)})).toBeUndefined();
 inv.give(id,99999);
 expect(inv.ammo.get(id)).toEqual({clip:0,reserve:99999});
});

test('slot 11 replacements discard the old total and the new amount survives a save before weapon data loads',()=>{
 const inv=new WeaponInventory();
 inv.installNative(data);
 inv.give(44,300);
 inv.give(45,12);
 expect(inv.ammo.get(44)).toEqual({clip:0,reserve:0});
 expect(inv.ammo.get(45)).toEqual({clip:0,reserve:12});
 inv.give(46,1);
 expect([...inv.owned]).toEqual([0,46]);
 const restored=new WeaponInventory();
 restored.restoreAmmo(inv.ammoRows());
 restored.installNative(data);
 expect(restored.ammo.get(45)).toEqual({clip:0,reserve:0});
 expect(restored.ammo.get(46)).toEqual({clip:0,reserve:1});
});

const camera={origin:{x:0,y:1,z:0},direction:{x:0,y:0,z:-1}};
test.each([44,45])('replacing worn goggles %i removes their effect, but a repeat grant leaves them on',id=>{
 const sim=new Simulation(),w=new WeaponSystem(sim,()=>undefined,()=>undefined);
 try{
  w.installNative(data);w.inventory.give(id,1);
  expect(w.fire(camera)).toBe(true);
  w.tick(w.gogglesClipSeconds+.01);
  w.inventory.give(id,1);
  expect(w.vision).toBe(id===44?'nightvision':'infrared');
  w.inventory.give(46,1);
  expect(w.vision).toBeNull();
 }finally{w.dispose();sim.dispose();}
});

test('replacing goggles cancels pending use and preserves vision set by script alone',()=>{
 const sim=new Simulation(),w=new WeaponSystem(sim,()=>undefined,()=>undefined);
 try{
  w.installNative(data);w.inventory.give(45,1);
  expect(w.fire(camera)).toBe(true);
  expect(w.goggles?.putOn).toBe(true);
  w.inventory.give(44,1);
  expect(w.goggles).toBeUndefined();
  w.tick(w.gogglesClipSeconds+.01);
  expect(w.vision).toBeNull();
  w.setVisionEffect('nightvision',true);
  w.inventory.give(46,1);
  expect(w.vision).toBe('nightvision');
 }finally{w.dispose();sim.dispose();}
});

test('a slot swap during removal preserves the other vision effect enabled by a script',()=>{
 const sim=new Simulation(),w=new WeaponSystem(sim,()=>undefined,()=>undefined);
 try{
  w.installNative(data);w.inventory.give(44,1);
  expect(w.fire(camera)).toBe(true);
  w.tick(w.gogglesClipSeconds+.01);
  w.takeOffGoggles(true);
  expect(w.goggles?.putOn).toBe(false);
  w.setVisionEffect('infrared',true);
  w.inventory.give(46,1);
  expect(w.goggles).toBeUndefined();
  expect(w.vision).toBe('infrared');
 }finally{w.dispose();sim.dispose();}
});
