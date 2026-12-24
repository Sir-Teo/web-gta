import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// STEAL4 creates a car inside each open container. Both the chassis and the
// wheel lines must ignore that container while still colliding with the dock.
test('cars unloaded into open containers settle on the dock without damage',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1624,67,3));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return !s.terrainHold&&s.player.grounded;});
 const cases=await page.evaluate(()=>{
  const o=(window as any).__game.missionForProfiling().runtime.game.objects;
  return [[404,-1632.786,61.289,2.289,6.685],[559,-1644.017,50.962,3.035,39.458]].map(([model,x,y,z,heading])=>{
   const box=o.create('KMB_CONTAINER_OPEN',{x,y,z:4.1},{external:false,missionCleanup:false}).handle;
   o.setHeading(box,heading);
   return {box,model,x,y,z,heading};
  });
 });
 await page.waitForFunction(cs=>cs.every(c=>(window as any).__game.scriptObjectViews()?.bodyOf(c.box)),cases,{timeout:60000});
 const readings=await page.evaluate(async cs=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return Promise.all(cs.map(async({box,model,x,y,z,heading})=>{
   const id=w.createCar(model,x,y,z);
   w.setVehicleHeading(id,heading+180);
   // Issue the command before streaming finishes, like the script. Its next
   // opportunity to retry can be after the car's first physics step.
   let pending=false;
   try{w.sortOutObjectCollisionWithVehicle(box,id);}
   catch(e){
    if((e as {command?:string}).command!=='AN_ENTITY_THE_BROWSER_IS_STILL_BUILDING')throw e;
    pending=true;
   }
   const car=await m.vehicles.whenSettled(id),start=g.gameTimeMs();
   let peak=0;
   while(g.gameTimeMs()-start<2200){
    await new Promise(requestAnimationFrame);
    if(pending&&g.gameTimeMs()>start){w.sortOutObjectCollisionWithVehicle(box,id);pending=false;}
    peak=Math.max(peak,w.vehiclePosition(id).z);
   }
   const p=w.vehiclePosition(id);
   return {model,peak,health:car.health,wheels:car.wheelsOnGround,z:p.z,drift:Math.hypot(p.x-x,p.y-y),ignored:g.sortedOutCollisions().includes(box)};
  }));
 },cases);
 for(const car of readings){
  expect(car).toMatchObject({health:1000,wheels:4,ignored:true});
  expect(car.peak).toBeLessThan(3.7);
  expect(car.z).toBeGreaterThan(3);
  expect(car.z).toBeLessThan(3.5);
  expect(car.drift).toBeLessThan(.15);
 }
 expect(errors).toEqual([]);
});
