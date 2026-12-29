import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('MUSIC1 dancers stow their weapon before it loads and can draw it later',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(24,22,{x:p.x+5,y:-p.z,z:p.y});
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.view!==undefined,h);
 const state=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.givePedWeapon(h,22,15);
  await g.pedestrians().loadHeldWeapon(22);
  w.givePedWeapon(h,29,99999);
  w.setPedCurrentWeapon(h,0);
  await g.pedestrians().loadHeldWeapon(29);
  w.setPedAmmo(h,29,33);
  w.addAmmoToPed(h,29,4);
  // A request for an unowned type in the pistol slot leaves the fists selected.
  w.setPedCurrentWeapon(h,24);
  return [w.pedActiveWeapon(h).type,w.pedHasWeapon(h,29),w.pedWeaponAmmo(h,29),!!m.peds.entity(h).gun];
 },h);
 expect(state).toEqual([0,true,37,false]);
 // The original pistol is still in its own slot after the SMG grant.
 expect(await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedCurrentWeapon(h,22);
  return [w.pedActiveWeapon(h).type,w.pedWeaponAmmo(h,22),w.pedWeaponAmmo(h,29)];
 },h)).toEqual([22,15,37]);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setPedCurrentWeapon(h,29),h);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.gun?.root.visible,h);
 const after=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const drawn=[w.pedActiveWeapon(h).type,w.pedWeaponAmmo(h,29)];
  w.setPedCurrentWeapon(h,0);
  w.removeWeaponFromPed(h,29);
  w.setPedCurrentWeapon(h,29);
  return [...drawn,w.pedActiveWeapon(h).type,w.pedHasWeapon(h,29),!!m.peds.entity(h).gun];
 },h);
 expect(after).toEqual([29,37,0,false,false]);
});

test('script ammo writes preserve the magazine and address the held weapon in the requested slot',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(24,22,{x:p.x+5,y:-p.z,z:p.y});
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.view!==undefined,h);
 const result=await page.evaluate(h=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,inv=g.weapons().inventory;
  inv.strip();inv.give(24,3);
  const read=()=>({...inv.ammo.get(24)});
  w.setPedAmmo(1,24,40);const partial=read();
  w.setPedAmmo(1,22,20);w.addAmmoToPed(1,23,5);
  w.setPedAmmo(1,31,17);const shared=read();
  w.setPedAmmo(1,24,1);const reduced=read();
  w.givePedWeapon(h,29,33);w.setPedCurrentWeapon(h,0);
  w.setPedAmmo(h,28,20);w.addAmmoToPed(h,32,4);
  const stowed=w.pedWeaponAmmo(h,29);
  w.setPedCurrentWeapon(h,29);w.setPedAmmo(h,28,99998);w.addAmmoToPed(h,32,4);
  return {partial,shared,reduced,stowed,drawn:w.pedWeaponAmmo(h,29),other:w.pedWeaponAmmo(1,22),active:inv.selected};
 },h);
 expect(result).toEqual({partial:{clip:3,reserve:37},shared:{clip:3,reserve:22},reduced:{clip:1,reserve:0},
  stowed:24,drawn:99999,other:0,active:24});
});

test('an empty launcher still occupies the heavy slot when ZERO1 borrows it',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,inv=g.weapons().inventory;
  inv.strip();
  return [35,36].map(id=>{
   inv.give(id,1);
   w.setPedAmmo(1,id,0);
   const saved=w.pedWeaponInSlot(1,7);
   w.removeWeaponFromPed(1,id);
   return {saved,empty:w.pedWeaponInSlot(1,7).type};
  });
 });
 expect(result).toEqual([
  {saved:{type:35,model:359,ammo:0},empty:0},
  {saved:{type:36,model:360,ammo:0},empty:0},
 ]);
});

test('mission refills can distinguish an empty extinguisher or pistol from a missing one',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const cases=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  g.weapons().inventory.strip();
  return [42,22].map(id=>{
   const read=()=>[w.pedHasWeapon(1,id),w.pedWeaponAmmo(1,id)];
   const missing=read();
   w.givePedWeapon(1,id,1);w.setPedAmmo(1,id,0);
   const empty=read();
   w.removeWeaponFromPed(1,id);
   return [missing,empty,read()];
  });
 });
 for(const states of cases)expect(states).toEqual([[false,0],[true,0],[false,0]]);
});
