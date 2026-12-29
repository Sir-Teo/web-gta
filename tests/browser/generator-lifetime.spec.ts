import {test,expect} from '@playwright/test';

test('loading indoors keeps the initial nearby parking window for the first exterior',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts'
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,50).setTranslation(350,15,-2540));
  sim.respawn={x:429.157,y:15.55,z:-2535.52};sim.resetPlayer();sim.world.step();
  const fleet=new WorldFleet(sim,new THREE.Scene(),await loadWorldRoadMaterials(base),undefined,base);
  // The Verdant Meadows door is 137 m from the reward, too close
  // for the normal 140–160 m approach band.
  const spot={id:'hangar',source:'script',sourceIndex:129,position:[292,2542,16],angle:-Math.PI,modelId:520,
   primaryColor:-1,secondaryColor:-1,flags:0,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:10000};
  let outside=false,frame=0;
  fleet.outside=()=>outside;
  const run=(frames:number)=>{for(let i=0;i<frames;i++)fleet.tickFrame(++frame,Math.floor(frame*1000/30));};
  try{
   await fleet.catalogReady;
   fleet.setGenerators([spot]);
   run(60);
   const inside=fleet.planes.size;
   outside=true;run(1);
   const first=fleet.closeCounter;
   run(1);
   const second=fleet.closeCounter;
   run(24);
   while(fleet.busy)await new Promise(r=>setTimeout(r,5));
   const models=Array.from(fleet.planes,(p:any)=>p.modelId);
   // Walking through the door a second time must not reset the timer.
   outside=false;run(10);outside=true;run(5);
   return {inside,first,second,models,reentry:fleet.closeCounter};
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(result).toEqual({inside:0,first:0,second:20,models:[520],reentry:0});
});

test('a parked car survives the opening alley approach band, then retires off screen',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts'
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(300,.5,300).setTranslation(2200,23.5,1200));
  sim.respawn={x:2239.367,y:24.05,z:1261.939};sim.resetPlayer();sim.world.step();
  const fleet=new WorldFleet(sim,new THREE.Scene(),await loadWorldRoadMaterials(base),undefined,base);
  let now=0;
  const id='alley';
  fleet.setGenerators([{id,source:'alley.ipl',sourceIndex:0,position:[2134.79,-1140.93,24],angle:0,modelId:549,
   primaryColor:-1,secondaryColor:-1,flags:0,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0}]);
  const update=async()=>{
   fleet.update(now+=134);
   while(fleet.busy)await new Promise(r=>setTimeout(r,1));
   return fleet.carById(id);
  };
  try{
   await fleet.catalogReady;
   const original=await update();
   if(!original)throw Error('Missing original car');
   // Keep the player still through several passes after the start window.
   fleet.closeCounter=0;
   let replaced=0;
   for(let i=0;i<12;i++)if(await update()!==original)replaced++;
   const inBand={replaced,disposed:original.disposed};
   // Approach, back out across the edge, then leave the area.
   sim.player.position.x-=18;
   await update();
   sim.player.position.x+=20;
   const edge=await update()===original;
   sim.player.position.x+=60;
   fleet.canChangePopulation=()=>false;
   const visible=await update()===original;
   fleet.canChangePopulation=()=>true;
   const retired=await update()===undefined&&original.disposed;
   sim.player.position.x=2239.367;
   const next=await update();
   return {inBand,edge,visible,retired,recreated:!!next&&next!==original};
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(result).toEqual({inBand:{replaced:0,disposed:false},edge:true,visible:true,retired:true,recreated:true});
});

test('a late BMX respects the driveway clear and every parked vehicle uses one slot',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts'
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(120,.5,120).setTranslation(0,-.5,0));
  sim.respawn={x:0,y:.05,z:0};sim.resetPlayer();sim.world.step();
  sim.timeMinutes=12*60;
  const fleet=new WorldFleet(sim,new THREE.Scene(),await loadWorldRoadMaterials(base),undefined,base);
  const record=(modelId:number,x:number)=>({id:'spot'+x,source:'test.ipl',sourceIndex:x,position:[x,0,0],angle:0,
   modelId,primaryColor:-1,secondaryColor:-1,flags:0,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0});
  const settle=async()=>{
   for(let i=0;i<500&&fleet.busy;i++)await new Promise(r=>setTimeout(r,5));
  };
  try{
   await fleet.catalogReady;
   let remaining=1;
   const timing={nextGenTime:104,waitUntilFarFromPlayer:false};
   const oldSlot={...record(481,36),timing:{...timing}};
   const restored={...oldSlot,timing:{...timing,nextGenTime:8550}};
   fleet.setGenerators([record(481,12),{...record(481,18),position:[18,22,0]},
    {...record(481,24),generateCount:()=>remaining,timing},oldSlot]);
   fleet.update(200);
   const pending=fleet.busy;
   fleet.clearCarsInArea({x:12,z:0},5);
   // A box clear uses renderer coordinates. A separate spot shuts off
   // while the same model is in flight.
   fleet.clearCarsInBox({x:20,y:3,z:-20},{x:16,y:-2,z:-24});
   remaining=0;
   // A restore replaces the record while a model for its previous occupant loads.
   fleet.setGenerators([...fleet.records.slice(0,3),restored]);
   await settle();
   const afterClear=fleet.bikes.size;
   // A visible boat can be generated out to 240 m.
   fleet.waterLevel=()=>0;fleet.sphereVisible=()=>true;
   const first=[record(430,200),record(476,32),record(481,55)];
   fleet.setGenerators(first);fleet.update(400);
   await settle();
   const loaded={boats:fleet.boats.size,planes:fleet.planes.size,bikes:fleet.bikes.size,busy:fleet.busy};
   // The plane must not count as both pending and parked. Of the three
   // new spots only two fit under the daytime cap of five.
   fleet.setGenerators([...first,record(549,65),record(549,75),{...record(549,85),flags:1}]);
   fleet.update(600);
   await settle();
   const cars=fleet.cars.size;
   const bike=Array.from<any>(fleet.bikes).find(b=>Math.round(b.body.translation().x)===55);
   if(!bike)throw Error('Missing parked bike');
   // Take the bike after the close-spawn window. The high priority spot remains eligible.
   fleet.closeCounter=0;bike.occupied=true;fleet.update(800);await settle();
   return {pending,afterClear,timing,restored:restored.timing.nextGenTime,loaded,cars,afterMount:fleet.cars.size,bikes:fleet.bikes.size};
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(result).toEqual({pending:true,afterClear:0,timing:{nextGenTime:104,waitUntilFarFromPlayer:false},restored:8550,
  loaded:{boats:1,planes:1,bikes:1,busy:false},cars:2,afterMount:3,bikes:1});
});

test('taking a script car carries its delay and distance check through a save and a fresh fleet binding',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER},{ScmCarGenerators},{ScmMission},saves]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts',
   '/src/engine/ScmCarGenerators.ts','/src/simulation/ScmMission.ts','/src/simulation/parkedCarCheckpoint.ts'
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(300,.5,300).setTranslation(0,-.5,0));
  sim.respawn={x:0,y:.05,z:0};sim.resetPlayer();sim.world.step();
  const fleet=new WorldFleet(sim,new THREE.Scene(),await loadWorldRoadMaterials(base),undefined,base);
  const pool=new ScmCarGenerators();
  const slot=pool.create({modelId:549,position:[150,0,0],angle:0,primaryColour:-1,secondaryColour:-1,
   forceSpawn:false,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0},0);
  const bind=()=>fleet.setGenerators(ScmMission.prototype.scriptCarGenerators.call({runtime:{game:{carGenerators:pool}}}));
  const step=async(now:number,x=0)=>{
   sim.player.position.x=x;sim.player.previous.x=x;
   fleet.update(now);
   while(fleet.busy)await new Promise(resolve=>setTimeout(resolve,5));
   return fleet.carById('script:'+slot);
  };
  try{
   await fleet.catalogReady;
   pool.switch(slot,101,0);bind();fleet.closeCounter=0;
   const car=await step(200);
   if(!car)throw Error('No initial script vehicle');
   car.occupied=true;await step(700);
   car.occupied=false;fleet.removeVehicle(car);
   const taken=pool.at(slot).nextGenTime;
   const saved=saves.captureParkedCars(pool,1200);
   saves.prepareParkedCars(JSON.parse(JSON.stringify(saved)))(pool,2000);bind();
   const restored=pool.at(slot);
   // A far visit while the timer still runs cannot clear the distance check.
   const early=!!await step(60000,-20);
   const waiting=restored.waitUntilFarFromPlayer;
   const nearby=!!await step(61004);
   await step(61200,-20);
   const cleared=!restored.waitUntilFarFromPlayer;
   const replacement=await step(61400);
   bind();
   const unchanged=fleet.carById('script:'+slot)===replacement;
   // Reloading a different table can also leave a fully spawned car in the bay.
   pool.switch(slot,0,61500);
   saves.prepareParkedCars(saves.captureParkedCars(pool,61500))(pool,62000);bind();
   const stale=!!fleet.carById('script:'+slot);
   return {taken,remaining:saved.rows[0][17],early,waiting,nearby,cleared,model:replacement?.modelId,next:restored.nextGenTime,unchanged,stale};
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(result).toEqual({taken:60204,remaining:59004,early:false,waiting:true,nearby:false,cleared:true,model:549,next:61404,unchanged:true,stale:false});
});

test('stadium rewards spawn the Monster and Dune only after their script generators switch on',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER},{ScmCarGenerators},{ScmMission},{isBuildableCar}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts',
   '/src/engine/ScmCarGenerators.ts','/src/simulation/ScmMission.ts','/src/assets/fixedWorldCar.ts'
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(160,.5,160).setTranslation(0,-.5,0));
  sim.respawn={x:0,y:.05,z:0};sim.resetPlayer();sim.world.step();
  const fleet=new WorldFleet(sim,new THREE.Scene(),await loadWorldRoadMaterials(base),undefined,base);
  const pool=new ScmCarGenerators();
  const ids=[556,573].map((modelId,i)=>pool.create({modelId,position:[25+25*i,0,0],angle:0,primaryColour:-1,secondaryColour:-1,
   forceSpawn:true,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:10000},0));
  pool.at(ids[0]).playerHasAlreadyOwnedCar=true;
  const step=async(now:number)=>{
   fleet.update(now);
   while(fleet.busy)await new Promise(resolve=>setTimeout(resolve,5));
   return ids.map(i=>fleet.carById('script:'+i));
  };
  try{
   const catalog=await fleet.catalogReady;
   const traffic=ids.map(i=>isBuildableCar(catalog,catalog.definitions.find((v:any)=>v.id===pool.at(i).modelId)));
   fleet.setGenerators(ScmMission.prototype.scriptCarGenerators.call({runtime:{game:{carGenerators:pool}}}));
   const before=(await step(200)).filter(Boolean).length;
   for(const id of ids)pool.switch(id,101,200);
   const after=(await step(500)).map(v=>({model:v?.modelId,unowned:!!v?.onFirstPlayerEntry}));
   return {before,after,traffic};
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(result).toEqual({before:0,after:[{model:556,unowned:false},{model:573,unowned:true}],traffic:[false,false]});
});
