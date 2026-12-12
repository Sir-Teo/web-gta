import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
test.use({viewport:{width:800,height:500}});
test('occupied BMX settles safely at both tutorial rendezvous after streaming',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.vehicles.create(481,{x:2490,y:-1673,z:g.groundAt(2490,1673,40)+.55},0);
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.body.isEnabled(),h);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,h),h);
 for(const [x,y,z] of [[1644.773,-1051.334,22.898],[2493.820,-1669.910,12.800]]){
  const before=await page.evaluate(({h,x,y,z})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),s=g.state().following;
   m.runtime.world.setVehicleCoordinates(h,x,y,z);
   return {overrides:s.supportOverrides,failures:s.failures,placed:m.vehicles.entity(h).body.translation().y,clearance:m.vehicles.entity(h).roadClearance};
  },{h,x,y,z});
  await page.waitForFunction(({x,y})=>{
   const g=(window as any).__game,s=g.state();
   return !s.terrainHold&&!s.following.pending&&Math.hypot(s.following.region.x-x,s.following.region.y-y)<100;
  },{x,y},{timeout:45000});
  const after=await page.evaluate(({h,x,y,z})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),s=g.state().following;
   return {overrides:s.supportOverrides,failures:s.failures,ground:g.groundAt(x,-y,z+3),
    at:m.vehicles.entity(h).body.translation(),mounted:m.runtime.world.pedVehicle(1)===h};
  },{h,x,y,z});
  expect(before.placed-z).toBeCloseTo(before.clearance,3);
  expect(after.ground).not.toBeNull();
  expect(after.mounted).toBe(true);
  expect(after.failures).toBe(before.failures);
  expect.soft(after.overrides).toBe(before.overrides);
 }
});
