import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// 0x637b54–bc8 requires an empty driver pointer for the timer's warp.
// An occupied seat cannot be taken just because CJ's walk timed out.
// The same approach stays active until the driver's slot becomes free.
for(const scenario of ['zero timeout with a scripted driver','zero timeout with a vacant seat','timeout during entry'] as const)
test(`05CB Greenwood driver • ${scenario}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const occupied=scenario==='zero timeout with a scripted driver',animated=scenario==='timeout during entry';
 const result=await page.evaluate(async({occupied,animated})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),driver=occupied?m.peds.createInCar(4,'MALE01',id,'driver'):undefined;
  g.placePlayer(2507,g.groundAt(2507,1680,25)+.025,1680);
  const ready=g.gameTimeMs()+8000;
  while(!car.car.body.isEnabled()||!g.sim.player.grounded||occupied&&!m.peds.entity(driver)){
   if(g.gameTimeMs()>ready)throw Error('Car, driver and player did not settle');
   await new Promise(requestAnimationFrame);
  }
  const original=occupied?m.peds.entity(driver):undefined;
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,false);
  const entry=g.carEntry(),time=animated?350:0;
  if(animated){
   await entry.clips.load(car.animGroup);
   const door=car.worldPoint(entry.doorPoint(car,'left'));
   g.placePlayer(door.x,g.groundAt(door.x,door.z,door.y+4)+.025,door.z);
   await new Promise(requestAnimationFrame);
  }
  const before=w.vehicleDriver(id),start=g.gameTimeMs();
  w.givePedScriptedTask(1,{kind:'enterCarAsDriver',vehicle:id,time},0x05cb);
  let boarded=false,passed=false;
  const phases:string[]=[];
  while(g.gameTimeMs()-start<(animated?7000:500)){
   await new Promise(requestAnimationFrame);
   boarded||=car.occupied||w.pedVehicle(1)===id;
   if(entry.phase&&entry.phase!==phases.at(-1))phases.push(entry.phase);
   passed||=g.gameTimeMs()-start>time&&!boarded&&entry.pinned&&w.scriptTaskStatus(1,0x05cb)===1;
   if(animated&&boarded&&w.scriptTaskStatus(1,0x05cb)===7)break;
  }
  const observed={phases,passed,initial:before===(driver??-1),boarded,driver:w.vehicleDriver(id)===(driver??1),
   retained:!occupied||m.peds.driverOf(id)===driver&&m.peds.entity(driver)===original&&w.pedVehicle(driver)===id,
   seated:g.carEntry().seated,collider:g.sim.playerCollider.isEnabled(),status:w.scriptTaskStatus(1,0x05cb),
   faults:g.state().subsystemFaults};
  if(!occupied)return {observed};
  const left=g.gameTimeMs();
  w.deletePed(driver);
  while(g.gameTimeMs()-left<500&&w.scriptTaskStatus(1,0x05cb)!==7)await new Promise(requestAnimationFrame);
  return {observed,after:{elapsed:g.gameTimeMs()-left,driver:w.vehicleDriver(id),seated:entry.seated,
   status:w.scriptTaskStatus(1,0x05cb),faults:g.state().subsystemFaults}};
 },{occupied,animated});
 expect(errors).toEqual([]);
 expect(result.observed).toMatchObject({initial:true,boarded:!occupied,driver:true,retained:true,
  seated:!occupied,collider:occupied,status:occupied?1:7,faults:[]});
 if(occupied){
  expect(result.observed.phases).toEqual(['approach']);
  expect(result.after).toMatchObject({driver:1,seated:true,status:7,faults:[]});
  expect(result.after!.elapsed).toBeLessThan(250);
 }
 if(animated){
  expect(result.observed.passed).toBe(true);
  expect(result.observed.phases.slice(-4)).toEqual(['open','getIn','closeInside','seated']);
 }
});
