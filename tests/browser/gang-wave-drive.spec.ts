import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('an attack wave crew takes the wheel of its freshly spawned car',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.driveby()?.snapshot().ready);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  g.sim.playerCanBeDamaged=false;
  // Use the wave's script car factory. An ambient drive-by instead starts with
  // a traffic car that already has a driver.
  const car=await g.fleet().spawnScriptCar(492,{x:2470,y:-100,z:1664},-Math.PI/2);
  const until=g.gameTimeMs()+8000;
  while(!car.body.isEnabled()||car.wheelsOnGround!==4){
   if(g.gameTimeMs()>until)throw Error('Wave car failed to settle');
   await new Promise(requestAnimationFrame);
  }
  car.missionCar=false;
  const status=car.scriptStatus,origin=car.body.translation();
  if(!g.driveby().adoptAttackCar(car,0))throw Error('No native attack crew');
  const issued=car.scriptStatus,deadline=g.gameTimeMs()+3000;
  let distance=0,gas=0,demand=0;
  while(g.gameTimeMs()<deadline&&distance<2){
   await new Promise(requestAnimationFrame);
   const p=car.body.translation();
   distance=Math.hypot(p.x-origin.x,p.z-origin.z);
   gas=Math.max(gas,car.gasPedal);
   demand=Math.max(demand,car.autopilot?.native?.gas??0);
  }
  return {status,issued,distance,gas,demand,mission:g.scriptCars().mission(car),
   physics:car.input.tires.vehicleGrip.physicsStatus,occupied:car.occupied,abandoned:car.abandoned,
   faults:[...g.state().subsystemFaults,...m.gaveUp]};
 });
 console.log('Wave drive',result);
 expect(result).toMatchObject({status:4,issued:3,physics:true,occupied:false,abandoned:false,faults:[]});
 expect(result.mission).toMatch(/^driveBy(Close|Far)$/);
 expect(result.demand).toBeGreaterThan(0);
 expect(result.gas).toBeGreaterThan(0);
 expect(result.distance).toBeGreaterThanOrEqual(2);
});
