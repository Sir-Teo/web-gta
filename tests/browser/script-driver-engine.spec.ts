import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const mode of ['start','broken','override','random override'] as const)test('script driver engine at seat assignment and publication – '+mode,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const handle=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(492,{x:2470,y:-1664,z:-100},0) as number);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.wheelsOnGround===4,handle);
 const initial=await page.evaluate(({handle,mode})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(handle);
  w.setVehicleEngineOn(handle,false);
  if(mode==='broken')w.setVehicleEngineBroken(handle,true);
  const state=()=>({running:c.engineRunning,status:c.scriptStatus,broken:c.engineBroken});
  const empty=state();
  const driver:number=mode==='random override'?w.createRandomCharInCar(handle,'driver'):w.createCharInsideCar(handle,4,7,'driver');
  const assigned=state(),pending=!m.peds.entity(driver),ownsSeat=m.peds.driverOf(handle)===driver;
  // These commands run in the same SCM slice, before the rider model is ready.
  if(mode==='override'||mode==='random override'){
   w.setVehicleEngineOn(handle,false);
   w.setVehicleStatus(handle,4);
  }
  return {driver,empty,assigned,pending,ownsSeat,requested:state()};
 },{handle,mode});
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.seat==='driver',initial.driver);
 const published=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(h),driver=m.runtime.world.vehicleDriver(h);
  return {driver,sameCar:m.peds.entity(driver)?.car===c,running:c.engineRunning,on:c.engineOn,status:c.scriptStatus,broken:c.engineBroken,
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },handle);
 console.log('Script driver',mode,{initial,published});
 const broken=mode==='broken',off={running:false,status:4,broken},assigned={running:!broken,status:3,broken};
 const expected=mode==='override'||mode==='random override'?off:assigned;
 expect(initial).toMatchObject({empty:off,assigned,pending:true,ownsSeat:true,requested:expected});
 expect(published).toEqual({driver:initial.driver,sameCar:true,...expected,on:expected.running,faults:[]});
});
