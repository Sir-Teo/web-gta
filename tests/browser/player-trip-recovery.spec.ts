import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('0603 releases a riderless motorbike through recovery and resumes the drive after CJ remounts',async({page})=>{
 test.setTimeout(75000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const bike=await page.evaluate(()=>{
  const g=(window as any).__game;
  return g.missionForProfiling().vehicles.create(522,{x:2481,y:-1732.25,z:-100},90) as number;
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),b=m.vehicles.entity(h);
  return b?.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(b)&&g.bikeMount().ready(b);
 },bike,{timeout:15000});
 const result=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,b=m.vehicles.entity(h),ai=g.scriptCars();
  const goal={x:2451,y:-1732.25,z:13},x=():number=>b.body.translation().x,startX=x(),start=g.gameTimeMs();
  w.setPlayerControl(0,false);
  w.warpPedIntoCar(1,h);
  w.setVehicleCruiseSpeed(h,8);
  w.givePedScriptedTask(1,{kind:'goToCoordAnyMeans',...goal,speed:4,vehicle:-1},0x0603);
  const driving=()=>b.occupied&&b.scriptDriven&&b.autopilot&&ai.missions.get(b)?.goal.x===goal.x&&w.vehicleDriver(h)===1;
  while(!(driving()&&x()<startX-.5)&&g.gameTimeMs()-start<6000)await new Promise(requestAnimationFrame);
  if(!driving()||x()>=startX-.5)throw Error('CJ did not start the ride');
  // Use the actual type-55 ejection without a cop, so no arrest task replaces 0603.
  const lost=b.pulledOff(),at=g.gameTimeMs();
  let downMs=0,stale=false,early=false,mounted=false,resumedX:number|undefined;
  while(g.gameTimeMs()-at<20000){
   await new Promise(requestAnimationFrame);
   if(g.gameTimeMs()===at)continue;
   if(g.sim.knockdown>0){
    downMs=g.gameTimeMs()-at;
    stale||=!!(b.scriptDriven||b.autopilot||ai.carTaskRunning(b));
    early||=!!(b.occupied||g.bikeMount().active||g.bikeApproach());
   }
   mounted||=g.bikeMount().phase==='mount';
   if(driving()){
    resumedX??=x();
    if(x()<resumedX-1)break;
   }
  }
  return {lost,downMs,stale,early,mounted,resumed:!!driving(),moved:resumedX!==undefined&&x()<resumedX-1,
   elapsed:g.gameTimeMs()-at,x:x(),at:w.pedPosition(1),driver:w.vehicleDriver(h),ride:w.pedVehicle(1),
   status:w.scriptTaskStatus(1,0x0603),errors:[...m.gaveUp,...g.state().subsystemFaults]};
 },bike);
 console.log('0603 bike recovery',result);
 expect(result.downMs).toBeGreaterThan(500);
 expect(result).toMatchObject({lost:true,stale:false,early:false,mounted:true,resumed:true,moved:true,driver:1,ride:bike,status:1,errors:[]});
});
