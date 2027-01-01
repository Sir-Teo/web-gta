import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

test('the PC completion reward halves gunfire only on the current player vehicle',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async stat=>{
  const m=(window as any).__game.missionForProfiling(),{world:w,game}=m.runtime,p=w.pedPosition(1);
  const id=w.createCar(492,p.x+8,p.y,p.z+5);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  const shot=()=>{
   car.damage(20,undefined,false,undefined,{weapon:28,by:null,byPlayer:false});
   return w.vehicleHealth(id);
  };
  game.stats.set(stat,187);
  const empty=shot();
  w.warpPedIntoCar(1,id);
  game.stats.set(stat,186);
  const driving=shot();
  game.stats.set(stat,187);
  const completed=shot();
  return {empty,driving,completed};
 },STAT_PROGRESS_MADE);
 expect(result).toEqual({empty:980,driving:960,completed:950});
});

test('script damage flags and attacker queries reach live car, bike, boat and aircraft shots',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 // Hold an isolated arena above the streamed terrain so every shot has a clear ray and no traffic victim.
 const base=await page.evaluate(()=>{const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1),base={x:p.x,y:p.y,z:p.z+20};w.setPedCoordinates(1,base.x,base.y,base.z);w.freezePedPosition(1,true);w.givePedWeapon(1,31,1000);w.setPedCurrentWeapon(1,31);return base;});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.weapons().ready),{timeout:30000}).toBe(true);
 for(const model of[400,481,454,487,511]){
  const h=await page.evaluate(({model,base})=>{const m=(window as any).__game.missionForProfiling();return m.vehicles.create(model,{x:base.x+15,y:base.y,z:base.z+1},0);},{model,base});
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h,{timeout:60000});
  await page.evaluate(h=>{const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;w.freezeVehiclePosition(h,true);w.setVehicleCanBeDamaged(h,false);},h);
  await page.waitForTimeout(600);await expect.poll(()=>page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).car.body.isEnabled(),h),{timeout:10000}).toBe(true);
  // The M4 skill (stat 78) must also remain unchanged during both protected shots.
  const read=()=>page.evaluate(h=>{
   const {world:w,game}=(window as any).__game.missionForProfiling().runtime;
   return {health:w.vehicleHealth(h),weapon:w.vehicleLastWeaponDamage(h),player:w.vehicleWasDamagedByPed(h,1),skill:game.stats.get(78)};
  },h);
  const shoot=async()=>{await page.waitForTimeout(250);return page.evaluate(h=>{const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(h),p=v.car.body.collider(0).translation();return g.fireAt(p.x,p.y,p.z);},h);};
  const initial=await read();expect(initial.weapon).toBe(-1);expect(initial.player).toBe(false);
  expect(await shoot()).toBe(true);expect(await read()).toEqual(initial);
  await page.evaluate(h=>{const w=(window as any).__game.missionForProfiling().runtime.world;w.setVehicleCanBeDamaged(h,true);w.setVehicleProofs(h,{bullet:true,fire:false,explosion:false,collision:false,melee:false});},h);
  expect(await shoot()).toBe(true);expect(await read()).toEqual(initial);
  await page.evaluate(h=>{const w=(window as any).__game.missionForProfiling().runtime.world;w.setVehicleProofs(h,{bullet:false,fire:false,explosion:false,collision:false,melee:false});w.setVehicleOnlyDamagedByPlayer(h,true);},h);
  await expect.poll(async()=>{expect(await shoot()).toBe(true);return(await read()).health;},{timeout:8000,message:`model ${model} accepts a live round after its proofs clear`}).toBeLessThan(initial.health);const hit=await read();expect(hit.weapon).toBe(31);expect(hit.player).toBe(true);expect(hit.skill).toBeGreaterThan(initial.skill);
  await page.evaluate(h=>{const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;w.clearVehicleLastDamageEntity(h);w.clearCarLastWeaponDamage(h);m.vehicles.delete(h);},h);
 }
 await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.world.freezePedPosition(1,false);});expect(errors).toEqual([]);
});

test('FIX_CAR restores health and tyre status on cars, motorcycles and quads',async({page})=>{
 test.setTimeout(70000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const rows=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1),rows=[];
  for(const model of [400,461,471,481]){
   const id=w.createCar(model,p.x+8,p.y,p.z+5);
   await m.vehicles.whenSettled(id);
   w.freezeVehiclePosition(id,true);
   const read=()=>({health:w.vehicleHealth(id),tyres:[0,1,2,3,4].map(i=>w.vehicleTyreIsBurst(id,i))});
   w.setVehicleHealth(id,410);
   w.burstVehicleTyre(id,3);
   const damaged=read();
   w.fixCar(id);
   rows.push({model,damaged,repaired:read()});
   w.deleteVehicle(id);
  }
  return rows;
 });
 console.log('repairs',JSON.stringify(rows));
 expect(rows.map(row=>row.damaged.tyres)).toEqual([
  [false,false,false,true,true],[false,true,false,true,true],
  [false,false,false,true,true],[false,false,false,false,false]
 ]);
 for(const row of rows)expect(row.repaired).toEqual({health:1000,tyres:[false,false,false,false,false]});
 expect(errors).toEqual([]);
});
