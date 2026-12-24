import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a Speeder driver follows successive drive orders and releases the boat on cancellation',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  g.sim.playerCanBeDamaged=false;
  w.setPedCoordinatesNoOffset(1,2600,-2600,-.5);
  const boat=w.createCar(452,2600,-2608,0);
  await m.vehicles.whenSettled(boat);
  w.setVehicleHeading(boat,0);
  return {boat,driver:m.peds.createInCar(4,24,boat,'driver')};
 });
 await page.waitForFunction(({driver})=>!!(window as any).__game.missionForProfiling().peds.entity(driver),ids,{timeout:30000});
 await page.evaluate(({boat,driver})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const drive=(y:number,speed:number)=>({kind:'carDriveToCoord',vehicle:boat,x:2600,y,z:0,speed,driveStyle:2,drivingStyle:0,model:0});
  w.givePedSequence(driver,[drive(-2596,15),drive(-2470,30)],false,0x0618);
 },ids);
 const read=()=>page.evaluate(({boat})=>{
  const m=(window as any).__game.missionForProfiling(),b=m.vehicles.entity(boat);
  return {y:m.runtime.world.vehiclePosition(boat).y,pilot:b.pilot};
 },ids);
 await expect.poll(read,{timeout:30000}).toMatchObject({pilot:{target:{y:-2470},cruiseSpeed:30,engineOn:true}});
 expect((await read()).y).toBeGreaterThan(-2601);
 await page.evaluate(({driver})=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(driver),ids);
 await expect.poll(read).toMatchObject({pilot:{mission:0,cruiseSpeed:0,engineOn:false}});
});

test('Vertical Bird clears the patrol boat driver before moving him onto the carrier',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const ids=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.setPedCoordinates(1,-1450,501,1.732);
  const boat=m.vehicles.create(595,{x:-1446.218,y:491.928,z:0},270);
  await m.vehicles.whenSettled(boat);
  return {boat,guard:m.peds.createInCar(25,287,boat,'driver')};
 });
 await page.waitForFunction(({boat,guard})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return !!m.peds.entity(guard)&&m.runtime.world.vehicleDriver(boat)===guard&&g.sim.player.grounded&&!g.state().terrainHold;
 },ids);
 const result=await page.evaluate(({boat,guard})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.clearPedTasks(guard);
  const before=w.vehiclePosition(boat),stayed=w.pedVehicle(guard)===boat;
  // MANSIO2 2498740 and 2498749 run together. The second command moves
  // the vehicle if the first one leaves the actor in a seat.
  w.clearPedTasksImmediately(guard);
  const freed=w.pedVehicle(guard)===undefined&&w.vehicleDriver(boat)!==guard;
  w.setPedCoordinates(guard,-1423.138,493.928,2.039);
  w.setCharHeading(guard,355.681);
  const after=w.vehiclePosition(boat);
  return {stayed,freed,moved:Math.hypot(after.x-before.x,after.y-before.y)};
 },ids);
 expect(result).toEqual({stayed:true,freed:true,moved:0});
 await page.waitForFunction(({guard})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(guard)?.actor?.player;
  return p?.grounded&&Math.hypot(p.position.x+1423.138,p.position.z+493.928)<.5;
 },ids,{timeout:10000});
});
