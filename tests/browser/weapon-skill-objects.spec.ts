import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.beforeEach(async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
});

test('CAT2 ATM uses live collision damage flags and awards only impacts before destruction',async({page})=>{
 const atm=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position,r=g.missionForProfiling().runtime;
  const point={x:p.x,y:p.y+.78,z:p.z-3.4};
  const o=r.game.objects.create('KMB_ATM3',{x:point.x,y:-point.z,z:point.y-.12},{external:false,missionCleanup:false});
  r.world.givePedWeapon(1,22,5);r.world.setPedCurrentWeapon(1,22);
  r.game.stats.set(69,0);r.game.stats.set(72,0);
  return {handle:o.handle,point,effect:o.colDamageEffect,multiplier:o.colDamageMultiplier};
 });
 expect(atm).toMatchObject({effect:20,multiplier:1});
 await page.waitForFunction(({handle,point})=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.rayBetween({...p,y:p.y+1.3},{...point,z:point.z-1})?.scriptObject===handle;
 },atm);
 const shoot=async(enabled:boolean)=>{
  await expect.poll(()=>page.evaluate(({atm:{handle,point},enabled})=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   r.game.objects.setCollisionDamageEnabled(handle,enabled);
   return g.fireAt(point.x,point.y,point.z);
  },{atm,enabled}),{timeout:8000}).toBe(true);
  return page.evaluate(handle=>{
   const {objects,stats}=(window as any).__game.missionForProfiling().runtime.game,o=objects.at(handle);
   return {health:o.health,collision:o.usesCollision,last:o.lastWeaponDamage,pistol:stats.get(69),shotgun:stats.get(72)};
  },atm.handle);
 };
 // 07F7 switches off the effect byte. Health still goes down by 50.
 expect(await shoot(false)).toMatchObject({health:950,pistol:0});
 const normal=await shoot(true);
 expect(normal).toMatchObject({health:900,last:22});
 expect(normal.pistol).toBeCloseTo(.8);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.world.givePedWeapon(1,25,2);r.world.setPedCurrentWeapon(1,25);
 });
 const first=await shoot(true);
 const count=(900-first.health)/50;
 expect(first).toMatchObject({collision:true,last:25});
 expect(count).toBeGreaterThan(1);expect(count).toBeLessThanOrEqual(16);
 expect(first.shotgun).toBeCloseTo(count*.6,4);
 const last=await shoot(true);
 expect(last).toMatchObject({health:0,collision:false,last:25});
 expect(last.shotgun).toBeCloseTo(18*.6,4);
});

test('a live street prop trains the weapon on the same shot that knocks it loose',async({page})=>{
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.placePlayer(2492.3,12.6,1658);
  r.world.givePedWeapon(1,22,5);r.world.setPedCurrentWeapon(1,22);r.game.stats.set(69,0);
 });
 const box={x:2492.27,y:13.15,z:1653.99};
 await page.waitForFunction(box=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.sim.player.grounded&&g.rayBetween({...p,y:p.y+1.3},box)?.model==='cardboardbox';
 },box);
 await expect.poll(()=>page.evaluate(box=>{
  const g=(window as any).__game;
  const pushed=()=>g.movedProps().some((p:any)=>p.key.startsWith('cardboardbox:2492.27')&&p.dynamic);
  if(!pushed())g.fireAt(box.x,box.y,box.z);
  return pushed();
 },box),{timeout:6000}).toBe(true);
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.stats.get(69))).toBeCloseTo(.8);
});
