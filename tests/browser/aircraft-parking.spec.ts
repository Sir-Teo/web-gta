import {test,expect} from '@playwright/test';

test('aircraft generators select the hangar floor below their own elevation',async({page})=>{
 await page.goto('/models.html');
 const placements=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{THREE,RAPIER}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts',
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.respawn={x:310,y:15.9,z:-2502};sim.resetPlayer();
  // Cover the two Verdant Meadows generator sites with a single flat roof.
  for(const height of [15.8,24.5])sim.world.createCollider(RAPIER.ColliderDesc.cuboid(64,.25,20).setTranslation(310,height-.25,-2540));
  sim.world.step();
  const fleet=new WorldFleet(sim,new THREE.Scene(),{records:new Map(),rows:[],audio:{byId:new Map(),warnings:[]}},undefined,base);
  const spot=(modelId:number,x:number,y:number,z:number)=>({id:'test:'+x,source:'test.ipl',sourceIndex:x,position:[x,y,z],
   angle:Math.PI,modelId,primaryColor:-1,secondaryColor:-1,flags:1,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0});
  try{
   await fleet.catalogReady;
   fleet.setGenerators([spot(476,325.12,2537.1,17.52),spot(520,292,2542,16),
    spot(487,351,2542,25),spot(447,378,2542,16)]);
   fleet.generateEvenIfClose();fleet.update(200);
   for(let i=0;i<500&&fleet.busy;i++)await new Promise(r=>setTimeout(r,10));
   return [...fleet.planes].map(p=>({model:p.modelId,base:p.body.translation().y-p.baseOffset})).sort((a,b)=>a.model-b.model);
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(placements).toEqual([
  {model:447,base:expect.closeTo(16,3)},
  {model:476,base:expect.closeTo(15.8,3)},
  {model:487,base:expect.closeTo(24.5,3)},
  {model:520,base:expect.closeTo(15.8,3)},
 ]);
});

test('the landed Shamal stays on the Las Venturas runway when the airport reloads',async({page})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,cityUnlocked:3,savedLocation:{x:1500,y:1640,z:10.85,heading:0,timeMinutes:720},
 })));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 const ready=()=>page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state();
  return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0;
 });
 await ready();
 // CASIN10 starts the return flight in mid-air. Drop the last half metre
 // onto the runway and park a second, ordinary Shamal beside the first.
 const handles=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling();
  const landed=m.vehicles.create(519,{x:1477,y:1648,z:10.3},180);
  const parked=m.vehicles.create(519,{x:1477,y:1608,z:-100},180);
  await Promise.all([landed,parked].map(h=>m.vehicles.whenSettled(h)));
  m.runtime.world.planeStartsInAir(landed);
  return [landed,parked] as number[];
 });
 const planes=()=>page.evaluate(hs=>hs.map(h=>{
  const g=(window as any).__game,a=g.missionForProfiling().vehicles.entity(h),body=a.car.body,p=body.translation();
  return {height:p.y,speed:body.linvel().y,enabled:body.isEnabled(),floor:g.groundAt(p.x,p.z,20)};
 }),handles);
 const settled=async()=>(await planes()).every(a=>a.enabled&&a.floor!==null&&a.height>11&&a.height<12&&Math.abs(a.speed)<.03);
 await expect.poll(settled,{timeout:15000}).toBe(true);
 const start=await planes();
 const move=async(x:number,y:number)=>{
  await page.evaluate(({x,y})=>(window as any).__game.placePlayer(x,10,-y),{x,y});
  await ready();
 };
 // The airport gate is outside the collision window but still within the
 // 250 m radius that normally lets nearby aircraft run their physics.
 await move(1707,1606);
 await expect.poll(async()=>(await planes()).every(a=>a.floor===null),{timeout:15000}).toBe(true);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+1600,await page.evaluate(()=>(window as any).__game.gameTimeMs()));
 const away=await planes();
 await move(1500,1640);
 for(const [i,a] of away.entries()){
  expect(Math.abs(a.height-start[i].height),JSON.stringify(away)).toBeLessThan(.1);
  expect(a.enabled).toBe(false);
 }
 await expect.poll(settled,{timeout:15000}).toBe(true);
 for(const [i,a] of (await planes()).entries())expect(Math.abs(a.height-start[i].height)).toBeLessThan(.1);
});
