import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const named of [true,false])test('a passenger 0603 sequence '+(named?'directs the named car before getting out':'leaves an unnamed car before walking'),async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const car=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(400,{x:2485,y:-1732.25,z:-100},90) as number);
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling(),v=m.vehicles.entity(h);
  return v?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(v);
 },car);
 const driver=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.setPlayerControl(0,false);
  w.setVehicleCruiseSpeed(h,4);w.setVehicleDrivingStyle(h,2);
  w.warpPedIntoCarAsPassenger(1,h,0);
  return m.peds.createInCar(4,18,h,'driver') as number;
 },car);
 await page.waitForFunction(({car,driver})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return m.peds.entity(driver)&&w.pedVehicle(1)===car&&w.vehicleDriver(car)===driver;
 },{car,driver});
 const goal={x:named?2467:2476,y:-1732.25,z:13};
 await page.evaluate(({car,goal,named})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedSequence(1,[{kind:'goToCoordAnyMeans',...goal,speed:4,vehicle:named?car:-1},{kind:'standStill',time:1200}],false,0x0618);
 },{car,goal,named});
 let moved=false,walk=false,second=false,previous='';
 await expect.poll(async()=>{
  const state=await page.evaluate(({car,goal})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car);
   const p=w.pedPosition(1),a=g.scriptCars().missions.get(v);
   return {ms:g.gameTimeMs(),status:w.scriptTaskStatus(1,0x0618),index:w.pedSequenceProgress(1),riding:w.pedVehicle(1)===car,
    driver:w.vehicleDriver(car),x:w.vehiclePosition(car).x,style:a?.style,target:a?.goal.x,blend:g.sim.player.moveBlend,
    remaining:Math.hypot(goal.x-p.x,goal.y-p.y),errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
  },{car,goal});
  const key=[state.index,state.riding,state.style,state.status].join('-');
  if(previous!==key){console.log('CJ passenger',JSON.stringify(state));previous=key;}
  if(state.index===0&&state.riding&&state.style===0&&state.target===goal.x&&state.x<2483)moved=true;
  if(state.index===0&&!state.riding&&state.blend===1)walk=true;
  if(state.index===1&&!state.riding&&state.remaining<.6)second=true;
  return {moved,walk,second,status:state.status,driver:state.driver,stationary:Math.abs(state.x-2485)<.5,errors:state.errors};
 },{intervals:[125],timeout:30000}).toEqual({moved:named,walk:true,second:true,status:7,driver,stationary:!named,errors:[]});
});
