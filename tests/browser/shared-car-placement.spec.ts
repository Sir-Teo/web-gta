import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a script can measure offsets from a second car at CJ’s origin and move it clear',async({page})=>{
 test.setTimeout(80000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const first=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.createCar(567,2494,-1680,-100));
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.car.body.isEnabled(),first);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,h),first);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)===h,first);
 const second=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.createCar(517,2494,-1680,-100));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),second);
 const state=()=>page.evaluate(({first,second})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const one=m.vehicles.entity(first).car.body,two=m.vehicles.entity(second).car.body;
  return {occupied:w.pedVehicle(1),one:one.translation(),two:two.translation(),active:two.isEnabled(),
   waiting:w.vehicleIsWaitingForWorldCollision(second),heading:w.vehicleHeading(second),errors:m.gaveUp};
 },{first,second});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setVehicleHeading(h,90),second);
 await page.waitForTimeout(850);
 const held=await state();
 console.log('held',JSON.stringify(held));
 expect(held).toMatchObject({occupied:first,waiting:false,active:false,errors:[]});
 expect(held.heading).toBeCloseTo(90,1);
 expect(Math.hypot(held.one.x-held.two.x,held.one.z-held.two.z)).toBeLessThan(.25);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setVehicleCoordinates(h,2501,-1680,-100),second);
 await expect.poll(state).toMatchObject({occupied:first,waiting:false,active:true,errors:[]});
 const clear=await state();
 expect(clear.two.x).toBeCloseTo(2501,0);
});
