import {expect,test} from '@playwright/test';

test('a full fleet preserves the spawn site, garage retry and whole train until slots are free',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{loadWorldRoadMaterials},{WorldFleet},{Simulation},{storeVehicle},{THREE,RAPIER}]=await Promise.all([
   '/src/assets/worldRoadMaterials.ts','/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts',
   '/src/simulation/storedVehicles.ts','/tests/fixtures/native-render-dependencies.ts',
  ].map(path=>import(path)));
  await RAPIER.init();
  const sim=new Simulation(),scene=new THREE.Scene(),base=new URL('/play/world/',location.href).href;
  const fleet=new WorldFleet(sim,scene,await loadWorldRoadMaterials(base),undefined,base);
  const slots=fleet.slots,at={x:18,y:0,z:0};
  const snapshot=()=>({used:slots.count,bodies:sim.world.bodies.len(),children:scene.children.length,
   cars:fleet.cars.size,bikes:fleet.bikes.size,trains:fleet.trains.size});
  try{
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(100,.5,100).setTranslation(0,-.5,0));
   const parked=await fleet.spawnScriptVehicle(400,at,0);
   parked.missionCar=false;
   sim.world.step();
   const stored=storeVehicle(parked),previousClear=fleet.lastClear;
   const restore=()=>fleet.restoreStoredVehicle(stored,{x:28,y:1,z:0},{x:0,y:0,z:0,w:1});
   // Reserve the remaining slots as incoming vehicles. Only the car
   // at the test site needs an actual body and clearance geometry.
   const reservations=Array.from({length:109},(_,i)=>slots.reserve(i+1));
   const full=snapshot();
   const blocked=await fleet.spawnScriptVehicle(400,at,0);
   // A saved slot already occupied by the parked car cannot displace it.
   const collision=await fleet.spawnScriptVehicle(400,{...at,vehicleSlot:0},0);
   // A request can start with space and lose it before the model arrives.
   reservations.pop().cancel();
   const incoming=fleet.spawnScriptVehicle(461,at,0);
   reservations.push(slots.reserve(109));
   const bike=await incoming;
   const refusal=await restore().then(()=>'resolved',(e:Error)=>e.message);
   const rejected={car:!blocked,collision:!collision,bike:!bike,refusal,untouched:previousClear===fleet.lastClear,
    preserved:fleet.cars.has(parked)&&!parked.disposed&&fleet.vehicleSlot(parked)===0,after:snapshot()};

   reservations.pop().cancel();
   const loading=fleet.spawnScriptVehicle(400,{...at,vehicleSlot:109},0);
   const reserved=slots.count;
   const replacement=await loading;
   const retry=await restore();
   const recovered={reserved,slot:fleet.vehicleSlot(replacement),cleared:fleet.lastClear?.cars,
    removed:parked.disposed,retry:fleet.vehicleSlot(retry),used:slots.count};

   const train=()=>fleet.spawnMissionTrain(11,{x:1725.55,y:-1953.278,z:12.5},false,0);
   reservations.pop().cancel();reservations.pop().cancel();
   const twoFree=snapshot(),refusedTrain=!(await train()),afterTrain=snapshot();
   reservations.pop().cancel();
   const engine=await train();
   const consist=[...fleet.trains].map(car=>({model:car.modelId,slot:fleet.vehicleSlot(car)}));
   const trainFull=slots.count;
   if(engine)fleet.removeMissionTrain(engine);
   return {full,rejected,recovered,twoFree,refusedTrain,afterTrain,consist,trainFull,released:slots.count};
  }finally{fleet.dispose();sim.dispose();}
 });
 await info.attach('vehicle-pool.json',{body:JSON.stringify(result),contentType:'application/json'});
 expect(result.full).toMatchObject({used:110,cars:1});
 expect(result.rejected).toEqual({car:true,collision:true,bike:true,refusal:'Vehicle pool full.',untouched:true,preserved:true,after:result.full});
 expect(result.recovered).toEqual({reserved:110,slot:109,cleared:1,removed:true,retry:0,used:110});
 expect(result.twoFree).toMatchObject({used:108,trains:0});
 expect(result.refusedTrain).toBe(true);
 expect(result.afterTrain).toEqual(result.twoFree);
 expect(result.consist.map(v=>v.model)).toEqual([538,570,570]);
 expect(result.consist.map(v=>v.slot).sort((a,b)=>a-b)).toEqual([106,107,108]);
 expect(result.trainFull).toBe(110);
 expect(result.released).toBe(107);
});
