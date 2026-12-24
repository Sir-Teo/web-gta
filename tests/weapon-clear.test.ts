import {expect,test} from 'vitest';
import {WeaponInventory} from '../src/weapons/Inventory';

test('CPed::ClearWeapon takes one weapon and leaves a held one unarmed; ClearWeapons takes them all',()=>{
 const inventory=new WeaponInventory();inventory.strip();
 inventory.give(22,50);inventory.give(25,20);inventory.select(22);
 // Not carried: nothing happens.
 expect(inventory.clearWeapon(31)).toBe(false);
 // Carried but not held: it goes, the pistol stays in hand.
 expect(inventory.clearWeapon(25)).toBe(true);expect(inventory.selected).toBe(22);expect(inventory.ammo.get(25)).toEqual({clip:0,reserve:0});
 // Held: the ped is unarmed.
 expect(inventory.clearWeapon(22)).toBe(true);expect(inventory.selected).toBe(0);
 // Fists never go.
 expect(inventory.clearWeapon(0)).toBe(false);
});

test('CPed::SetAmmo and GrantAmmo on the weapons the player holds',()=>{
 const inventory=new WeaponInventory();inventory.strip();
 inventory.give(22,50);
 const magazine=inventory.magazine(22);
 expect(inventory.setScriptAmmo(22,100)).toBe(true);
 expect(inventory.ammo.get(22)).toEqual({clip:magazine,reserve:100-magazine});
 expect(inventory.grantAmmo(22,5)).toBe(true);
 const a=inventory.ammo.get(22)!;expect(a.clip+a.reserve).toBe(105);
 // Less than a clip: all of it loaded.
 inventory.setScriptAmmo(22,3);expect(inventory.ammo.get(22)).toEqual({clip:3,reserve:0});
 // A weapon he does not have, and fists, are left alone.
 expect(inventory.setScriptAmmo(31,100)).toBe(false);expect(inventory.grantAmmo(31,10)).toBe(false);expect(inventory.setScriptAmmo(0,5)).toBe(false);
});

test('a fresh weapon has no shot delay inherited from a removed one',()=>{
 const inv=new WeaponInventory();
 inv.strip();inv.give(22,10);
 expect(inv.fire()).toBe(true);
 inv.clearWeapon(22);inv.give(22,10);
 expect(inv.fire()).toBe(true);
});

test('SET_CHAR_AMMO caps the loaded rounds without replacing an empty or partly spent magazine',()=>{
 const inventory=new WeaponInventory();inventory.strip();inventory.give(22,4);
 expect(inventory.fire()).toBe(true);
 inventory.setScriptAmmo(22,250000);
 expect(inventory.ammo.get(22)).toEqual({clip:3,reserve:99996});
 inventory.setScriptAmmo(22,1);
 expect(inventory.ammo.get(22)).toEqual({clip:1,reserve:0});
 inventory.setScriptAmmo(22,0);inventory.setScriptAmmo(22,20);
 expect(inventory.ammo.get(22)).toEqual({clip:0,reserve:20});
 inventory.tick(1);
 expect(inventory.fire()).toBe(true);
 const {clip,reserve}=inventory.ammo.get(22)!;
 expect(clip+reserve).toBe(19);
});
