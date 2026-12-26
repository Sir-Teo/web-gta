import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a frozen burning boat still counts down to its explosion while its hull stays held',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 const handle=await page.evaluate(()=>{const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;return m.vehicles.create(452,{x:p.x+30,y:-p.z,z:p.y+5},0);});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),handle,{timeout:60000});
 const held=await page.evaluate(h=>{const g=(window as any).__game,m=g.missionForProfiling();m.runtime.world.freezeVehiclePosition(h,true);m.runtime.world.setVehicleHealth(h,200);const boat=m.vehicles.entity(h);return {position:{...boat.body.translation()},start:g.gameTimeMs()};},handle);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).burnTimer>.2,handle,{timeout:10000});
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).wrecked,handle,{timeout:15000});
 const result=await page.evaluate(h=>{const g=(window as any).__game,m=g.missionForProfiling(),boat=m.vehicles.entity(h);return {health:boat.health,frozen:boat.frozen,position:{...boat.body.translation()},enabled:boat.body.isEnabled(),scorched:boat.ambient.enabled.value,now:g.gameTimeMs(),skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};},handle);
 expect(result.health).toBe(0);expect(result.frozen).toBe(true);expect(result.enabled).toBe(true);expect(result.scorched).toBe(true);expect(result.now-held.start).toBeGreaterThan(4900);for(const axis of ['x','y','z'] as const)expect(result.position[axis]).toBeCloseTo(held.position[axis],4);expect(result.skipped).toEqual([]);expect(result.gaveUp).toEqual([]);expect(errors).toEqual([]);
});

test('Hydra missiles hit frozen mission boats beyond draw range',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{WorldPlane},{WorldBoat},{Simulation},{WeaponSystem},{THREE,RAPIER}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/simulation/WorldPlane.ts',
   '/src/simulation/WorldBoat.ts','/src/simulation/Simulation.ts','/src/weapons/WeaponSystem.ts',
   '/tests/fixtures/native-render-dependencies.ts',
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const assets=await openStaticWorldVehicles(await openStaticWorld(new URL('/play/world/',location.href).href));
  const sim=new Simulation(),scene=new THREE.Scene();
  // One MANSIO2 target, level with the Hydra's starboard missile pod.
  const plane=new WorldPlane(sim,scene,await assets.load(520),{x:0,y:100,z:0});
  const boat=new WorldBoat(sim,scene,await assets.load(454),{x:3.7,y:99,z:-350});
  sim.player.position={x:0,y:100,z:0};plane.interact();
  boat.missionCar=true;boat.frozen=true;boat.health=500;
  const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],planes:new Set([plane]),boats:new Set([boat])}));
  try{
   for(let i=0;i<85;i++){
    boat.beforeStep(.02);sim.world.step();weapons.tick(.02);weapons.updateAircraftLock(plane);
   }
   const locked=weapons.aircraftLock?.locked&&weapons.aircraftLock.target===boat.body.handle;
   weapons.fireAircraft(plane,true);
   const guided=weapons.projectiles[0]?.weapon===36;
   for(let i=0;i<400&&weapons.projectiles.length;i++){boat.beforeStep(.02);weapons.tick(.02);}
   const health=boat.health;
   boat.frozen=false;boat.beforeStep(.02);
   return {locked,guided,health,released:boat.body.isEnabled()};
  }finally{weapons.dispose();boat.dispose();plane.dispose();sim.dispose();}
 });
 expect(result).toEqual({locked:true,guided:true,health:0,released:false});
});
