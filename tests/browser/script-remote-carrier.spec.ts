import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a distant carrier with an explicit height starts driving when its collision wait is cancelled',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.vehicles.create(443,{x:2711.326,y:1567.045,z:6.2},175.138);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 const driver=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.createInCar(24,117,h,'driver');
 },car);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),driver);
 const initial=await page.evaluate(({car,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const before=w.vehicleIsWaitingForWorldCollision(car);
  const start=w.vehiclePosition(car);
  w.setVehicleLoadCollisionFlag(car,false);
  w.givePedScriptedTask(driver,{kind:'carDriveToCoord',vehicle:car,x:2710.623,y:1397.883,z:6,speed:15,driveStyle:0,model:0,drivingStyle:1},0x05d1);
  return {ms:g.gameTimeMs(),before,after:w.vehicleIsWaitingForWorldCollision(car),start};
 },{car,driver});
 expect(initial.before).toBe(true);
 expect(initial.after).toBe(false);
 const read=()=>page.evaluate(({car,start})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,e=m.vehicles.entity(car),p=w.vehiclePosition(car);
  return {ms:g.gameTimeMs(),distance:Math.hypot(p.x-start.x,p.y-start.y),along:start.y-p.y,above:p.z>4,wait:e.waitingForCollision,link:e.scriptGhostRoad!==undefined,
   speed:w.vehicleSpeed(car),driver:w.vehicleDriver(car),faults:g.state().subsystemFaults};
 },{car,start:initial.start});
 await expect.poll(async()=>(await read()).along,{timeout:12000}).toBeGreaterThan(8);
 const moved=await read();
 expect(moved).toMatchObject({above:true,wait:false,link:true,driver,faults:[]});
 expect(moved.speed).toBeGreaterThan(1);
 // Reject an instant jump to the next waypoint, allowing for a delayed browser poll.
 expect(moved.distance).toBeLessThan(2+20*(moved.ms-initial.ms)/1000);
});
