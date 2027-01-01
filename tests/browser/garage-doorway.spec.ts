import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a bike across the Johnson doorway holds it open and a slight bumper overhang lets it close',async({page})=>{
 test.setTimeout(80000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.state().player.grounded&&g.fleet()&&g.groundAt(2505.5,1695,15)!==null;});
 const stand=(distance:number)=>page.evaluate(d=>{
  const g=(window as any).__game,z=1691.01-d;
  g.placePlayer(2505.5,g.groundAt(2505.5,z,20)+.05,z);
 },distance);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime.game.garages,door=r.garages.find((v:any)=>v.name==='cjsafe');
  return {door:door.doorState,inside:r.hideouts.carsInside(door),blocked:r.hideouts.carBlockingDoor(door),
   scriptBlocked:r.doors.anyCarBlockingDoor(door),time:g.gameTimeMs()};
 });
 await stand(3);
 await expect.poll(read,{timeout:15000}).toMatchObject({door:1,inside:0,blocked:false});
 const spawn=(model:number,y:number)=>page.evaluate(async({model,y})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,id=w.createCar(model,2505.5,y,12.55);
  await m.vehicles.whenSettled(id);
  w.setVehicleHeading(id,0);w.freezeVehiclePosition(id,true);
  return id;
 },{model,y});
 const remove=(id:number)=>page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.deleteVehicle(id),id);
 const bike=await spawn(461,-1691.12);
 const across=await read();console.log('across',across);
 await stand(12);
 await expect.poll(async()=>(await read()).time,{timeout:10000}).toBeGreaterThan(across.time+2500);
 const away=await read();console.log('away',away);
 expect(across).toMatchObject({door:1,inside:1,blocked:true,scriptBlocked:true});
 expect(away).toMatchObject({door:1,inside:1,blocked:true});
 await remove(bike);await stand(3);
 await expect.poll(read).toMatchObject({door:1,inside:0,blocked:false});
 const car=await spawn(402,-1693.1);
 const edge=await read();console.log('edge',edge);
 expect(edge).toMatchObject({door:1,inside:1,blocked:false,scriptBlocked:false});
 await stand(12);
 await expect.poll(read,{timeout:10000}).toMatchObject({door:0});
 await remove(car);
 expect(errors).toEqual([]);
});

test('a distant forced close clears only the last eligible bike across the Johnson doorway',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.traffic().noSpawn=()=>true;g.police().canSpawn=()=>false;
  g.placePlayer(2505.5,13,1688);
 });
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime.game.garages;
  const door=r.garages.find((v:any)=>v.name==='cjsafe');
  return {door:door.doorState,inside:r.hideouts.carsInside(door),blocked:r.hideouts.carBlockingDoor(door)};
 });
 await expect.poll(read,{timeout:18000}).toEqual({door:1,inside:0,blocked:false});
 const slots=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const bikes=[];
  for(const x of [2503.5,2505.5,2507.5]){
   const id=w.createCar(461,x,-1690.85,12.55);
   await m.vehicles.whenSettled(id);
   w.setVehicleHeading(id,0);w.freezeVehiclePosition(id,true);
   bikes.push(m.vehicles.entity(id));
  }
  bikes.sort((a,b)=>g.fleet().vehicleSlot(a)-g.fleet().vehicleSlot(b));
  // Keep the last slot mission-owned. The preceding two are ambient vehicles.
  bikes[0].missionCar=bikes[1].missionCar=false;
  (window as any).__blockers=bikes;
  return bikes.map(b=>g.fleet().vehicleSlot(b));
 });
 expect(new Set(slots).size).toBe(3);
 expect(await read()).toEqual({door:1,inside:0,blocked:true});
 await page.evaluate(()=>(window as any).__game.placePlayer(2425,14,1693));
 await expect.poll(async()=>(await read()).door,{timeout:15000}).toBe(0);
 expect(await page.evaluate(()=>(window as any).__blockers.map((b:any)=>b.disposed))).toEqual([false,true,false]);
});
