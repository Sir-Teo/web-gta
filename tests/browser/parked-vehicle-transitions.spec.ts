import {test,expect} from '@playwright/test';

for(const transition of ['cutscene','interior'])test('a pending Hydra waits until '+transition+' ends',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async transition=>{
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
  let outside=true;
  fleet.outside=()=>outside;
  try{
   await fleet.catalogReady;
   fleet.setGenerators([spot]);
   const settle=async()=>{while(fleet.busy)await new Promise(r=>setTimeout(r,5));};
   fleet.tickFrame(1,33);
   const pending=fleet.pendingGenerators.has(spot.id);
   outside=transition!=='interior';
   // On the next frame the model is still pending and the next full
   // generator scan isn't due yet.
   fleet.tickFrame(2,66,undefined,transition==='cutscene');
   await settle();
   const during=fleet.planes.size;
   outside=true;
   for(let i=3;i<10;i++)fleet.tickFrame(i,Math.floor(i*1000/30));
   await settle();
   return {pending,during,models:Array.from(fleet.planes,(p:any)=>p.modelId),faults:[...fleet.failures.entries()]};
  }finally{fleet.dispose();sim.dispose();}
 },transition);
 console.log('pending',JSON.stringify(result));
 expect(result).toEqual({pending:true,during:0,models:[520],faults:[]});
});
