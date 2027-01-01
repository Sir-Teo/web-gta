import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a frozen burning boat still counts down to its explosion while its hull stays held',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 const handle=await page.evaluate(()=>{const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;return m.vehicles.create(452,{x:p.x+30,y:-p.z,z:p.y+5},0);});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),handle,{timeout:60000});
 const held=await page.evaluate(h=>{const g=(window as any).__game,m=g.missionForProfiling();m.runtime.world.freezeVehiclePosition(h,true);m.runtime.world.setVehicleHealth(h,200);const boat=m.vehicles.entity(h);return {position:{...boat.body.translation()},start:g.gameTimeMs(),buoyancy:boat.water.buoyancy};},handle);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).burnTimer>.2,handle,{timeout:10000});
 const burning=await page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).burnTimer,handle);
 expect(Math.round(burning*1000)%33).toBe(0);
 await page.waitForFunction(({handle,held})=>{
  const boat=(window as any).__game.missionForProfiling().vehicles.entity(handle);
  return boat.wrecked&&boat.water.buoyancy<held.buoyancy;
 },{handle,held},{timeout:15000});
 const result=await page.evaluate(h=>{const g=(window as any).__game,m=g.missionForProfiling(),boat=m.vehicles.entity(h);return {health:boat.health,frozen:boat.frozen,position:{...boat.body.translation()},enabled:boat.body.isEnabled(),scorched:boat.ambient.enabled.value,now:g.gameTimeMs(),skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};},handle);
 expect(result.health).toBe(0);expect(result.frozen).toBe(true);expect(result.enabled).toBe(true);expect(result.scorched).toBe(true);expect(result.now-held.start).toBeGreaterThan(4900);for(const axis of ['x','y','z'] as const)expect(result.position[axis]).toBeCloseTo(held.position[axis],4);expect(result.skipped).toEqual([]);expect(result.gaveUp).toEqual([]);expect(errors).toEqual([]);
});

test('Hydra missiles hit frozen mission boats beyond draw range',async({page},testInfo)=>{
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
  // Vertical Bird sets each boat to 500 health (mainv1.scm 2540545,
  // main.scm 2488707). Line it up with the Hydra's starboard pod.
  const plane=new WorldPlane(sim,scene,await assets.load(520),{x:0,y:100,z:0});
  const boat=new WorldBoat(sim,scene,await assets.load(454),{x:3.7,y:99,z:-350});
  sim.player.position={x:0,y:100,z:0};plane.interact();
  boat.missionCar=true;boat.frozen=true;boat.health=500;
  const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],planes:new Set([plane]),boats:new Set([boat])}));
  try{
   // The first sight check is gated on game time, then the lock needs 1501 ms.
   weapons.tick(1);
   for(let i=0;i<85;i++){
    boat.beforeStep(.02);sim.world.step();weapons.tick(.02);weapons.updateAircraftLock(plane);
   }
   const hits:{distance:number;radius:number;force:number;percentage:number;health:number;byPlayer:boolean}[]=[];
   weapons.onExplosion=(point:{x:number;y:number;z:number},params:{radius:number;force:number;damagePercentage:number},byPlayer:boolean)=>{
    const at=boat.body.translation();
    hits.push({distance:Math.hypot(point.x-at.x,point.y-at.y,point.z-at.z),radius:params.radius,
     force:params.force,percentage:params.damagePercentage,health:boat.health,byPlayer});
   };
   const launches=[];
   for(let shot=0;shot<3;shot++){
    const locked=weapons.aircraftLock?.locked&&weapons.aircraftLock.target===boat.body.handle;
    weapons.fireAircraft(plane,true);
    const [missile]=weapons.projectiles;
    launches.push({locked,count:weapons.projectiles.length,guided:missile?.weapon===36&&missile.target===boat.body.handle,
     pod:Math.sign(missile?.position.x),enabled:boat.body.isEnabled(),visible:boat.root.visible});
    for(let i=0;i<400&&weapons.projectiles.length;i++){
     boat.beforeStep(.02);weapons.tick(.02);weapons.updateAircraftLock(plane);
    }
   }
   const health=boat.health,armed=boat.bombTimerMs>0;
   boat.frozen=false;boat.beforeStep(.02);
   return {launches,hits,health,armed,released:boat.body.isEnabled()};
  }finally{weapons.dispose();boat.dispose();plane.dispose();sim.dispose();}
 });
 await testInfo.attach('Hydra impacts',{body:JSON.stringify(result,null,2),contentType:'application/json'});
 expect(result.launches).toEqual([1,-1,1].map(pod=>({locked:true,count:1,guided:true,pod,enabled:true,visible:false})));
 // A vehicle-owned guided missile gives a type 3 blast (Android 0x6f7f68–a8).
 // Even a central hit can only take 220 of the anchored boat's 500 health.
 // The hull intercepts these shots in the outer half (0x4cc1b0–e0, 0x4cc314–1c).
 expect(result.hits).toHaveLength(3);
 let health=500;
 for(const hit of result.hits){
  expect(hit).toMatchObject({radius:10,force:200,percentage:.2,byPlayer:true});
  expect(hit.distance).toBeGreaterThan(5);
  expect(hit.distance).toBeLessThan(10);
  const falloff=2*(10-hit.distance)/10;
  health=Math.max(0,health-1100*.2*falloff);
  expect(hit.health).toBeCloseTo(health,3);
 }
 expect(result).toMatchObject({health:0,armed:true,released:false});
});
