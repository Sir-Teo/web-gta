import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {WeaponInventory} from '../src/weapons/Inventory';
import {readWeaponData,nativeWeaponInfo,nativeWeaponReloadMs} from '../src/weapons/weaponData';
const data=readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
const inventory=()=>{const i=new WeaponInventory();i.installNative(data);i.refill();i.select(22);return i;};
const empty=(i:WeaponInventory)=>{while(i.ammo.get(22)!.clip>0){i.cooldown=0;i.fire();}};

test('the pickup clock samples firing state after Update, independently of gun animation cooldowns',()=>{
 const i=inventory();
 i.fire();
 i.tick(1/30);
 expect(i.cooldown).toBeGreaterThan(0);
 expect(i.firingAfterUpdate).toBe(false); // on-foot Colt sets nextShot to now
 i.select(26);
 expect(i.fireAtMarker()).toBe(true);
 expect(i.cooldown).toBe(0);
 i.tick(.264);
 expect(i.firingAfterUpdate).toBe(true);
 i.tick(.001);
 expect(i.firingAfterUpdate).toBe(false);
 expect(i.fireAtMarker()).toBe(true);
 expect(i.reloading).toBeGreaterThan(0);
 i.tick(1/30);
 expect(i.firingAfterUpdate).toBe(false);
});

test.each([37,41,42])('area weapon %i clears its firing state on the next update',id=>{
 const i=inventory();i.select(id);
 expect(i.fireAtMarker()).toBe(true);
 i.tick(1/30);
 expect(i.firingAfterUpdate).toBe(false);
});

test('transferring shells preserves the firing deadline and the ongoing reload',()=>{
 const i=new WeaponInventory();i.installNative(data);i.give(26,6);
 i.fireAtMarker();i.grantAmmo(25,4);i.reloadPickupWeapon(26);
 expect(i.ammo.get(26)).toEqual({clip:2,reserve:7});
 i.tick(.1);expect(i.firingAfterUpdate).toBe(true);
 i.fireAtMarker();i.fireAtMarker();
 const delay=i.reloading;expect(delay).toBeGreaterThan(0);
 i.grantAmmo(25,2);i.reloadPickupWeapon(26);
 expect(i.reloading).toBe(delay);
 expect(i.ammo.get(26)).toEqual({clip:2,reserve:7});
});

test('firing deadlines follow the selected weapon and end when its slot is replaced',()=>{
 const i=new WeaponInventory();i.installNative(data);
 i.give(26,6);i.fireAtMarker();i.select(0);i.tick(.05);
 expect(i.firingAfterUpdate).toBe(false);
 i.select(26);i.tick(.05);
 expect(i.firingAfterUpdate).toBe(true);
 i.give(25,1);i.give(26,1);i.tick(.05);
 expect(i.firingAfterUpdate).toBe(false);
});

test('a reload left running while the weapon is put away finishes by its own clock (CWeapon::m_TimeForNextShotMs)',()=>{
 const i=inventory();empty(i);
 expect(i.reloading).toBeGreaterThan(0);
 const total=i.reloading;
 i.select(0);i.tick(total/2);i.select(22);
 // Half of it is still to run, not a fresh reload.
 expect(i.reloading).toBeCloseTo(total/2,5);
 i.select(0);i.tick(total);i.select(22);
 expect(i.reloading).toBe(0);expect(i.ammo.get(22)!.clip).toBe(i.magazine());
});

test('firing with an empty clip fills it from the total and fires on the same press (CWeapon::Fire)',()=>{
 const i=inventory();const a=i.ammo.get(22)!;a.clip=0;
 const before=a.reserve;
 expect(i.fire()).toBe(true);
 expect(a.clip+a.reserve).toBe(before-1);
});

test('the player\'s fast reload takes a quarter of the reload time and does not wait on the animation',()=>{
 const i=inventory();i.reloadClipSeconds=()=>10;
 const slow=i.reloadDuration;
 i.fastReload=()=>true;
 expect(i.reloadDuration).toBeCloseTo(nativeWeaponReloadMs(data,nativeWeaponInfo(data,22,i.skill())!)/4000,6);
 expect(i.reloadDuration).toBeLessThan(slow);
});

test('after Busted only fists are held; GiveWeapon fills slots, carries shotgun ammo and reloads a held weapon at once',()=>{
 const i=new WeaponInventory();i.installNative(data);
 i.strip();i.cycle(1);expect(i.selected).toBe(0);i.cycle(-1);expect(i.selected).toBe(0);
 // A pump shotgun (25, slot 3) with 20 shells, then a sawn-off (26, same slot) with 10: the pump is dropped and its 20 carry over.
 i.give(25,20);expect([...i.owned].sort((a,b)=>a-b)).toEqual([0,25]);expect(i.selected).toBe(25);
 i.give(26,10);expect(i.owned.has(25)).toBe(false);expect(i.selected).toBe(26);
 const sawn=i.ammo.get(26)!;expect(sawn.clip+sawn.reserve).toBe(30);expect(i.ammo.get(25)).toEqual({clip:0,reserve:0});
 // A pistol (22, slot 2) takes its own slot beside it; cycling walks the held weapons in slot order.
 i.give(22,34);i.select(0);i.cycle(1);expect(i.selected).toBe(22);i.cycle(1);expect(i.selected).toBe(26);i.cycle(1);expect(i.selected).toBe(0);
 // Topping up the held pistol reloads its clip straight away (CWeapon::Reload).
 i.select(22);i.cooldown=0;i.fire();i.cooldown=0;i.fire();const before=i.ammo.get(22)!.clip;
 i.give(22,5);const after=i.ammo.get(22)!;expect(after.clip).toBe(i.magazine(22));expect(after.clip).toBeGreaterThan(before);expect(after.clip+after.reserve).toBe(34-2+5);
});
test('CPed::GetWeaponInSlot names the weapon held in a slot, fists never',()=>{
 const i=inventory();i.strip();i.give(27,20);
 expect(i.inSlot(i.slotOf(25))).toBe(27);
 expect(i.inSlot(i.slotOf(2))).toBeUndefined();
 expect(i.inSlot(i.slotOf(0))).toBeUndefined();
});
test('at 100% completion a shot empties the clip but not the total (CWeapon::Fire)',()=>{
 const i=inventory();i.select(30);const a=i.ammo.get(30)!,total=a.clip+a.reserve;
 i.fullCompletion=()=>true;i.fire();
 expect(a.clip+a.reserve).toBe(total);expect(a.clip).toBe(i.magazine(30)-1);
 i.fullCompletion=()=>false;(i as any).cooldown=0;i.fire();
 expect(a.clip+a.reserve).toBe(total-1);
});
test('at 100% completion the camera still uses up its film (isPlayerFiring excludes WEAPON_CAMERA)',()=>{
 const i=inventory();i.give(43,36);i.select(43);const a=i.ammo.get(43)!,total=a.clip+a.reserve;
 i.fullCompletion=()=>true;i.fire();
 expect(a.clip+a.reserve).toBe(total-1);
});
test('brass knuckles take the fists\' slot: the cycle stops on one or the other, not both',()=>{
 const i=inventory();i.strip();i.give(1,1);i.give(22,17);i.select(22);
 const seen=new Set<number>();for(let n=0;n<4;n++){i.cycle(1);seen.add(i.selected);}
 expect([...seen].sort((a,b)=>a-b)).toEqual([1,22]);
});
test('an emptied clip reloads for GetWeaponReloadTime alone; a thrown weapon\'s clip of one takes its 400 ms (CWeapon::Fire)',()=>{
 const i=inventory();i.select(25);i.fire();
 // The shotgun's B marker supplies its reload time, while the fire loop keeps its own cooldown.
 expect(i.reloading).toBeCloseTo(nativeWeaponReloadMs(data,nativeWeaponInfo(data,25,i.skill())!)/1000,6);expect(i.cooldown).toBeCloseTo(i.interval,6);
 i.select(16);expect(i.interval).toBeCloseTo(.4,6);i.select(18);expect(i.interval).toBeCloseTo(.4,6);
});

test('GetWeaponReloadTime uses the first marker above 300 ms in native probe order',()=>{
 const camera=nativeWeaponInfo(data,43)!;
 const reload=(reloadA:number,crouchReloadA:number,reloadB:number,crouchReloadB:number)=>{
  const rifle={...data.aim.get('rifle')!,reloadA,crouchReloadA,reloadB,crouchReloadB};
  return nativeWeaponReloadMs({...data,aim:new Map([['rifle',rifle]])},camera);
 };
 expect(nativeWeaponReloadMs(data,camera)).toBe(480);
 expect(reload(301,450,600,900)).toBe(401);
 expect(reload(300,450,600,900)).toBe(550);
 expect(reload(300,0,600,900)).toBe(700);
 expect(reload(300,0,300,900)).toBe(1000);
 expect(reload(300,0,300,300)).toBe(400);
});

test.each([33,34,35,36])('scope %i refills only past the deadline, after that tick’s trigger check',id=>{
 const i=inventory();i.select(id);i.setTotalAmmo(id,2);
 expect(i.fireAtMarker()).toBe(true);
 expect(i.reloading).toBe(1);
 for(let n=0;n<60;n++)i.tick(1/60);
 expect(i.ammo.get(id)).toEqual({clip:0,reserve:1});
 expect(i.scopeReloadEnded).toBe(false);
 expect(i.fireAtMarker()).toBe(false);
 i.tick(1/60);
 expect(i.ammo.get(id)).toEqual({clip:1,reserve:0});
 expect(i.scopeReloadEnded).toBe(true);
 i.tick(1/60);
 expect(i.scopeReloadEnded).toBe(false);
 expect(i.fireAtMarker()).toBe(true);
 expect(i.reloading).toBe(0);
});

test('a scoped fast reload keeps its strict millisecond deadline across weapon switches',()=>{
 const i=inventory();i.select(34);i.fastReload=()=>true;
 i.tick(1/60);i.fireAtMarker();expect(i.reloading).toBe(.25);
 i.select(22);i.tick(.25);i.select(34);
 expect(i.reloading).toBeGreaterThan(0);
 expect(i.ammo.get(34)!.clip).toBe(0);
 i.tick(.001);expect(i.ammo.get(34)!.clip).toBe(1);
 expect(i.scopeReloadEnded).toBe(true);
 i.select(22);expect(i.scopeReloadEnded).toBe(false);
});

test('camera shutter is strict through 1100 ms, persists through top-up, and resets on replacement',()=>{
 const i=inventory();i.select(43);expect(i.fire()).toBe(true);
 i.tick(.5);i.give(43,1);i.select(22);i.tick(.6);i.select(43);
 expect(i.fire()).toBe(false);
 i.tick(.001);expect(i.fire()).toBe(true);
 i.clearWeapon(43);i.give(43,36);i.select(43);
 expect(i.fire()).toBe(true);
});

test.each([false,true])('last camera exposure with reserve uses the film reload deadline (fast %s)',fast=>{
 const i=inventory();i.select(43);i.fastReload=()=>fast;
 i.ammo.set(43,{clip:1,reserve:3});
 expect(i.fire()).toBe(true);
 const duration=fast?.12:.48;
 expect(i.reloading).toBe(duration);expect(i.cooldown).toBe(duration);
 i.tick(duration);expect(i.fire()).toBe(false);
 i.tick(.001);expect(i.scopeReloadEnded).toBe(true);
 expect(i.ammo.get(43)).toEqual({clip:3,reserve:0});
 i.tick(.001);expect(i.fire()).toBe(true);
 expect(i.cooldown).toBe(1.1);
});

test('an empty SMG searches lower slots, skipping an empty shotgun without dropping it',()=>{
 const i=inventory();i.strip();
 i.give(22,24);i.give(25,0);i.give(28,1);i.give(31,90);i.select(28);
 expect(i.emptyWeaponReplacement(false)).toBeUndefined();
 expect(i.fireAtMarker()).toBe(true);
 expect(i.emptyWeaponReplacement(false)).toBe(22);
 expect(i.inSlot(3)).toBe(25);
 i.select(22);i.cycle(1);expect(i.selected).toBe(31);
 i.cycle(-1);expect(i.selected).toBe(22);
 i.setTotalAmmo(22,0);expect(i.emptyWeaponReplacement(false)).toBe(0);
 i.give(1,1);i.select(22);expect(i.emptyWeaponReplacement(false)).toBe(1);
});

test('the minigun stays in hand while held and the empty detonator first checks the satchels',()=>{
 const i=inventory();i.strip();
 i.give(28,32);i.give(38,0);i.select(38);
 expect(i.emptyWeaponReplacement(true)).toBeUndefined();
 expect(i.emptyWeaponReplacement(false)).toBe(28);
 i.give(39,2);i.give(40,0);i.give(43,12);i.select(40);
 expect(i.emptyWeaponReplacement(false)).toBe(39);
 i.setTotalAmmo(39,0);expect(i.emptyWeaponReplacement(false)).toBe(28);
 i.give(5,0);i.select(5);expect(i.emptyWeaponReplacement(false)).toBeUndefined();
 i.cycle(1);expect(i.selected).toBe(28);
 i.cycle(-1);expect(i.selected).toBe(5);
});

test('manual cycling uses the ammo-free list while fallback reads melee totals',()=>{
 const i=inventory();i.strip();
 i.give(5,0);i.give(22,0);i.select(22);
 expect(i.emptyWeaponReplacement(false)).toBe(0);
 i.cycle(-1);expect(i.selected).toBe(5);
 i.give(6,0);i.select(22);i.cycle(-1);expect(i.selected).toBe(0);
 i.give(6,1);i.select(22);
 expect(i.emptyWeaponReplacement(false)).toBe(6);
 i.cycle(-1);expect(i.selected).toBe(6);
});

test('a deferred cycle is based on the held slot until UseGun finishes',()=>{
 const i=inventory();i.strip();i.give(22,30);i.give(25,5);i.give(28,40);
 i.cycle(1,true);
 i.cycle(1,true);
 expect(i.selected).toBe(22);
 i.finishCycle();expect(i.selected).toBe(25);
 i.cycle(1,true);i.cycle(-1,true);
 i.finishCycle();expect(i.selected).toBe(22);
});

test('a script selection or slot removal cancels a deferred cycle',()=>{
 const i=inventory();i.strip();i.give(22,30);i.give(25,5);
 i.cycle(1,true);i.select(0);i.finishCycle();
 expect(i.selected).toBe(0);
 i.select(22);i.cycle(1,true);i.clearWeapon(25);i.finishCycle();
 expect(i.selected).toBe(22);expect(i.owned.has(25)).toBe(false);
 i.give(25,5);i.cycle(1,true);i.strip();i.finishCycle();
 expect([...i.owned]).toEqual([0]);expect(i.selected).toBe(0);
});
