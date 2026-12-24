import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a bike generator parks its bike, and the fleet invents none of its own',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/models.html');const result=await page.evaluate(async()=>{
  const [{loadWorldRoadMaterials},{WorldFleet},{Simulation},{THREE,RAPIER}]=await Promise.all(['/src/assets/worldRoadMaterials.ts','/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href;
  const sim=new Simulation(),scene=new THREE.Scene();
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,200).setTranslation(0,-.5,0));
  sim.respawn={x:0,y:.55,z:0};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
  const fleet=new WorldFleet(sim,scene,await loadWorldRoadMaterials(base),undefined,base);
  const out:Record<string,unknown>={};
  try{
   // With no generator near, no bike appears however long the fleet runs.
   fleet.generateEvenIfClose();
   for(let i=0;i<60;i++){fleet.update(i*100);await new Promise(r=>setTimeout(r,20));}
   out.invented=fleet.bikes.size;
   // A BMX generator 20 units north of the player: CCarGenerator::DoInternalProcessing parks it on the ground.
   fleet.setGenerators([{id:'test:bmx',source:'test.ipl',sourceIndex:0,position:[0,20,0],angle:Math.PI/2,modelId:481,primaryColor:-1,secondaryColor:-1,flags:0,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0}]);
   fleet.generateEvenIfClose();
   let bike:any;
   for(let i=0;i<300&&!bike;i++){fleet.update(6000+i*100);await new Promise(r=>setTimeout(r,20));bike=[...fleet.bikes][0];}
   out.spawned=!!bike;
   if(bike){
    const p=bike.body.translation();out.position={x:+p.x.toFixed(2),z:+p.z.toFixed(2)};
    for(let i=0;i<60;i++){bike.beforeStep(1/60);sim.world.step();bike.afterStep();}
    out.settled=bike.body.translation().y;
    out.nearest=fleet.nearestBike()===bike;
    // It was made on its side stand, and leans on it: 15 degrees to the left, drawn (the body itself stays level).
    for(let i=0;i<180;i++){bike.beforeStep(1/60);sim.world.step();bike.afterStep();}
    out.standLean=+bike.lean.toFixed(3);out.onStand=bike.onSideStand;
    // A rider takes it off the stand; got off at a standstill, it goes back on.
    bike.occupied=true;bike.beforeStep(1/60);sim.world.step();bike.afterStep();out.ridden=bike.onSideStand;
    bike.occupied=false;bike.body.setLinvel({x:0,y:0,z:0},true);bike.beforeStep(1/60);sim.world.step();bike.afterStep();out.leftOn=bike.onSideStand;
   }
   out.snapshot=fleet.snapshot().bikes.map((b:any)=>b.modelId);
   out.failures=fleet.snapshot().failures;
   return out;
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(result.invented).toBe(0);
 expect(result.spawned,JSON.stringify(result.failures)).toBe(true);
 expect(result.position).toEqual({x:0,z:-20});
 expect(result.settled).toBeGreaterThan(0);
 expect(result.settled).toBeLessThan(1);
 expect(result.nearest).toBe(true);
 expect(result.onStand).toBe(true);expect(result.standLean).toBeCloseTo(-.262,2);
 expect(result.ridden).toBe(false);expect(result.leftOn).toBe(true);
 expect(result.snapshot).toEqual([481]);
 expect(errors).toEqual([]);
});

/** CBike::ProcessControl's fake physics: an abandoned bike at rest skips its physics, at once when CREATE_CAR has left it
 * idle. TWAR7 makes the Ballas rider's PCJ-600 in the yard behind his house, on a slope; with no rest it rolled back
 * three units and nosed down past a ledge, out of his reach, and the mission waited on him for good. */
test('a script bike made on a slope stays where it was made',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2469,-1279,30));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold;},undefined,{timeout:90000});
 await page.waitForTimeout(2000);
 // CREATE_CAR at heading nought, then SET_CAR_HEADING once it rests, as the script does it.
 const bike=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.createCar(461,2488.2,-1279.9,30));
 await page.waitForFunction(b=>!!(window as any).__game.missionForProfiling().vehicles.entity(b),bike,{timeout:60000});
 await page.waitForTimeout(500);
 await page.evaluate(b=>(window as any).__game.missionForProfiling().runtime.world.setVehicleHeading(b,286.4),bike);
 const at=()=>page.evaluate(b=>(window as any).__game.missionForProfiling().runtime.world.vehiclePosition(b),bike);
 const first=await at();await page.waitForTimeout(6000);const later=await at();
 expect(Math.hypot(later.x-first.x,later.y-first.y)).toBeLessThan(.3);
 // A mission spawn uses the supplied height plus the model base. A later
 // SET_CAR_COORDINATES probes both ends of the bike within five metres.
 const placed=await page.evaluate(({bike,p})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const {min,max}=m.vehicles.entity(bike).assets.collision.bounds;
  const yaw=w.vehicleHeading(bike)*Math.PI/180;
  const floor=(d:number)=>g.groundAt(p.x-Math.sin(yaw)*d,-p.y-Math.cos(yaw)*d,p.z+5);
  const front=floor(max[1]),rear=floor(min[1]);
  w.setVehicleCoordinates(bike,p.x,p.y,p.z+1);
  return {front,rear,position:w.vehiclePosition(bike),slope:w.vehicleMatrix(bike).forward.z};
 },{bike,p:later});
 expect(placed.front).toBeGreaterThan(placed.rear+.4);
 // The PCJ-600's front suspension puts the origin 0.583 m above the road.
 expect(placed.position.z).toBeCloseTo((placed.front+placed.rear)/2+.583,2);
 expect(placed.slope).toBeGreaterThan(.2);
 // Above both probes the bike really is airborne. It must fall instead of
 // keeping its parked state at the new height.
 const high=await page.evaluate(({bike,p})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleCoordinates(bike,p.x,p.y,p.z+7);
  return w.vehiclePosition(bike);
 },{bike,p:later});
 expect(high.z).toBeGreaterThan(later.z+6);
 await expect.poll(async()=>(await at()).z,{timeout:6000}).toBeLessThan(placed.position.z+.3);
 expect(errors).toEqual([]);
});
