import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const command of ['vehicleGotoCoordinates','vehicleGotoCoordinatesAccurate','vehicleGotoCoordinatesRacing'] as const){
 test(command+' activates the parked car without filling its driver seat',async({page})=>{
  test.setTimeout(90000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  const result=await page.evaluate(async command=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const id=m.vehicles.create(400,{x:2485,y:-1732.25,z:-100},90);
   await m.vehicles.whenSettled(id);
   const car=m.vehicles.entity(id),frame=()=>new Promise(requestAnimationFrame);
   const deadline=g.gameTimeMs()+8000;
   while(car.wheelsOnGround!==4||!car.body.isEnabled()){
    if(g.gameTimeMs()>deadline)throw Error('Landstalker did not settle');
    await frame();
   }
   const read=()=>({driver:w.vehicleDriver(id),status:car.scriptStatus,abandoned:car.abandoned,
    engine:car.engineRunning,x:car.body.translation().x,gas:car.gasPedal,physics:car.input.tires.vehicleGrip.physicsStatus});
   const parked=read();
   w.setVehicleCruiseSpeed(id,35);
   w[command](id,2450,-1732.25,13);
   const issued=read(),until=g.gameTimeMs()+3500;
   while(g.gameTimeMs()<until&&car.body.translation().x>parked.x-2)await frame();
   return {parked,issued,driving:read(),faults:[...g.state().subsystemFaults,...m.gaveUp]};
  },command);
  console.log(command,JSON.stringify(result));
  expect(result.parked).toMatchObject({driver:-1,status:4,abandoned:true});
  for(const state of [result.issued,result.driving])expect(state).toMatchObject({driver:-1,status:3,abandoned:false,engine:true});
  expect(result.driving.physics).toBe(true);
  expect(result.parked.x-result.driving.x).toBeGreaterThan(1.9);
  expect(result.faults).toEqual([]);
  expect(errors).toEqual([]);
 });
}
