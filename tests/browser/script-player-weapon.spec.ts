import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const exit of ['on foot','immediate warp','driver warp','dismount','dismount without SMG'] as const){
 test('script weapon choice on grant and exit • '+exit,async({page})=>{
  test.setTimeout(100000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await page.waitForFunction(()=>(window as any).__game?.state().player.grounded);
  await endStoryMission(page);
  const car=await page.evaluate(exit=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
   if(exit!=='dismount without SMG')w.givePedWeapon(1,32,60);
   w.givePedWeapon(1,22,45);
   w.setPedCurrentWeapon(1,22);
   if(exit!=='on foot')return m.vehicles.create(400,{x:p.x+6,y:-p.z,z:p.y},0);
  },exit);
  const held=()=>page.evaluate(()=>(window as any).__game.weapons().inventory.selected);
  expect(await held()).toBe(22);
  if(exit==='immediate warp'){
   await page.waitForFunction(car=>!!(window as any).__game.missionForProfiling().vehicles.entity(car),car);
   const inside=await page.evaluate(car=>{
    const g=(window as any).__game,m=g.missionForProfiling(),p=m.vehicles.positionOf(car),w=m.runtime.world;
    w.warpPedIntoCar(1,car);
    w.givePedWeapon(1,39,1);
    const held=g.weapons().inventory.selected;
    w.warpPedFromCarToCoord(1,p.x+4,p.y,p.z);
    return held;
   },car);
   expect(inside).toBe(32);
  }else{
   const driving=exit!=='on foot',driveWeapon=exit==='dismount without SMG'?22:32;
   if(driving){
    await page.waitForFunction(car=>!!(window as any).__game.missionForProfiling().vehicles.entity(car),car);
    await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,car),car);
    await expect.poll(held).toBe(driveWeapon);
   }
   await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.givePedWeapon(1,39,1));
   if(driving){
    expect(await held()).toBe(driveWeapon);
    if(exit==='driver warp')await page.evaluate(car=>{
     const m=(window as any).__game.missionForProfiling(),p=m.vehicles.positionOf(car);
     m.runtime.world.warpPedFromCarToCoord(1,p.x+4,p.y,p.z);
    },car);
    else await page.keyboard.press('KeyF',{delay:140});
    await page.waitForFunction(()=>!(window as any).__game.fleet().occupied,undefined,{timeout:10000});
   }
  }
  // SetPedOut calls ReplaceWeaponWhenExitingVehicle after driver
  // removal too (0x646814, 0x646998), including both warp paths.
  await expect.poll(held,{timeout:3000}).toBe(exit==='on foot'||exit==='dismount without SMG'?39:22);
  expect(await page.evaluate(()=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   return [w.pedHasWeapon(1,22),w.pedWeaponAmmo(1,39)];
  })).toEqual([true,1]);
 });
}
