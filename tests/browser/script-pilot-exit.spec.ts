import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const [model,kind] of [[417,'helicopter'],[511,'plane'],[473,'boat']] as const){
 test('a scripted '+kind+' driver leaves the correct vehicle at the airstrip',async({page})=>{
  test.setTimeout(120000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:80000});
  await endStoryMission(page);
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,370.364,2538.753,15.643));
  await page.waitForFunction(()=>{const g=(window as any).__game;return !g.state().terrainHold&&g.sim.player.grounded&&g.sim.player.position.z< -2500;});
  const h=await page.evaluate(model=>(window as any).__game.missionForProfiling().vehicles.create(model,{x:365.87,y:2537.868,z:15.712},214),model);
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h);
  const entered=await page.evaluate(h=>{
   const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
   w.warpPedIntoCar(1,h);w.setVehicleForwardSpeed(h,0);
   return w.pedVehicle(1);
  },h);
  expect(entered).toBe(h);
  const read=()=>page.evaluate(h=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,e=m.vehicles.entity(h);
   return {seated:w.pedVehicle(1)===h,occupied:e.occupied,clip:e.entry?.phase,control:m.playerControl,
    collider:g.sim.playerCollider.isEnabled(),ground:g.sim.player.grounded,p:w.pedPosition(1),faults:g.state().subsystemFaults};
  },h);
  await page.evaluate(h=>{
   const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
   w.setPlayerControl(0,false);
   w.givePedScriptedTask(1,{kind:'leaveCar',vehicle:h},0x0622);
  },h);
  await expect.poll(read,{timeout:11000}).toMatchObject({seated:false,occupied:false,control:false,collider:true,ground:true,faults:[]});
  const {p}=await read();
  expect(Math.hypot(p.x-365.87,p.y-2537.868)).toBeLessThan(22);
  expect(p.z).toBeGreaterThan(15);
  expect(errors).toEqual([]);
 });
}
