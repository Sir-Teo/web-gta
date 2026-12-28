import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// CWeapon::PickTargetForHeatSeekingMissile walks downward through one
// CVehicle pool and only replaces a strictly worse rating (0x700210–298).
test('a heat-seeker tie follows the higher vehicle slot when a replacement car takes a lower slot',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,f=g.fleet();
  world.givePedWeapon(1,36,4);world.setPedCurrentWeapon(1,36);
  g.turnPlayer(-Math.PI);
  for(const {vehicle} of f.nativeVehicles())vehicle.hsTargetable=false;
  const at={x:2510,y:g.sim.player.position.y+1.5,z:1666};
  const spawn=async(model:number,x:number,target:boolean)=>{
   const id=world.createCar(model,x,-1680,14),vehicle=await m.vehicles.whenSettled(id);
   world.freezeVehiclePosition(id,true);
   world.vehicleCanBeTargettedByHomingMissile(id,target);
   if(target){
    // Equal origins give exactly equal scores even as the head camera
    // moves. SET_CAR_COLLISION prevents mutual sight obstruction.
    world.setVehicleCollision(id,false);
    vehicle.car.body.setTranslation(at,true);
    vehicle.car.body.setNextKinematicTranslation(at);
   }
   return {id,vehicle,key:vehicle.car.body.handle,slot:f.vehicleSlot(vehicle)};
  };
  const spare=await spawn(400,2484,false);
  const lower=await spawn(400,2490,false);
  const bike=await spawn(461,2496,true);
  const car=await spawn(400,2502,true);
  g.launcherTie={spawn,spare,lower,bike,car};
 });
 await page.waitForFunction(()=>{
  const w=(window as any).__game.weapons();
  return w.ready&&w.inventory.selected===36;
 });
 const acquire=async()=>{
  await page.mouse.down({button:'right'});
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.render().firstPerson==='rocketHs'&&g.weapons().snapshot().heatSeek.locked;
  },undefined,{timeout:10000});
  return page.evaluate(()=>{
   const g=(window as any).__game,{bike,car}=g.launcherTie,w=g.weapons(),f=g.fleet();
   const eligible=w.heatSeekCandidates().filter((v:any)=>v.targetable!==false&&v.health>0);
   const position=(key:number)=>eligible.find((v:any)=>v.key===key)?.position;
   return {bike:position(bike.key),car:position(car.key),bikeSlot:f.vehicleSlot(bike.vehicle),
    carSlot:f.vehicleSlot(car.vehicle),winner:w.hsLock.marked===car.key?'car':w.hsLock.marked===bike.key?'bike':'other'};
  });
 };
 const first=await acquire();
 await page.mouse.up({button:'right'});
 await page.waitForFunction(()=>(window as any).__game.weapons().hsLock.marked===undefined);
 const recycled=await page.evaluate(async()=>{
  const g=(window as any).__game,t=g.launcherTie,world=g.missionForProfiling().runtime.world;
  const old=t.car;
  // Delete moves the cursor to the lower vacancy. Allocation increments
  // before probing, so the new car takes the vacancy below the bike.
  world.deleteVehicle(old.id);world.deleteVehicle(t.lower.id);world.deleteVehicle(t.spare.id);
  t.car=await t.spawn(400,2502,true);
  return {oldGone:g.fleet().vehicleSlot(old.vehicle)===undefined&&!g.weapons().heatSeekBody(old.key),
   reused:t.car.slot===t.lower.slot,fresh:t.car.id!==old.id&&t.car.key!==old.key};
 });
 const second=await acquire();
 await page.mouse.up({button:'right'});
 await info.attach('target-order.json',{body:JSON.stringify({first,recycled,second}),contentType:'application/json'});
 expect(recycled).toEqual({oldGone:true,fresh:true,reused:true});
 expect(second.bikeSlot).toBe(first.bikeSlot);
 expect(first.bikeSlot).toBeLessThan(first.carSlot);
 expect(second.bikeSlot).toBeGreaterThan(second.carSlot);
 for(const tie of [first,second]){
  expect(tie.bike).toBeDefined();
  expect(tie.bike).toEqual(tie.car);
 }
 expect([first.winner,second.winner]).toEqual(['car','bike']);
});
