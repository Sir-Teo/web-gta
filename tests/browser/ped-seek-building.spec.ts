import {expect,test} from '@playwright/test';

// HEIST5 asks for a walk within 1.3 m of CJ. RIOT2 uses a point 1.5 m forward.
for(const offset of [false,true])test('a guard walks around a wall to reach '+(offset?'a point ahead of CJ':'CJ'),async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async offset=>{
  const crowdPath='/src/simulation/WorldPedestrians.ts',simPath='/src/simulation/Simulation.ts',
   taskPath='/src/simulation/nativeScriptedPedTasks.ts',renderPath='/tests/fixtures/native-render-dependencies.ts';
  const [{WorldPedestrians},{Simulation},{scriptedPedOrder},{THREE,RAPIER}]=await Promise.all([
   import(/* @vite-ignore */crowdPath) as Promise<typeof import('../../src/simulation/WorldPedestrians')>,
   import(/* @vite-ignore */simPath) as Promise<typeof import('../../src/simulation/Simulation')>,
   import(/* @vite-ignore */taskPath) as Promise<typeof import('../../src/simulation/nativeScriptedPedTasks')>,
   import(/* @vite-ignore */renderPath) as Promise<typeof import('../fixtures/native-render-dependencies')>,
  ]);
  await RAPIER.init();
  const sim=new Simulation(),scene=new THREE.Scene();
  const crowd=new WorldPedestrians(sim,scene,new URL('/play/world/',location.href).href,()=>undefined);
  try{
   const x=2490,z=1680,feet=12.55;
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(32,.5,15).setTranslation(x+20,12,z));
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,1.5,2.2).setTranslation(x+3,14,z));
   sim.respawn={x:x+10,y:feet,z};sim.resetPlayer();sim.player.heading=-Math.PI/2;sim.world.step();
   const walker=await crowd.spawnScripted('MALE01',{x,y:feet,z},Math.PI/2);
   if(!walker)throw new Error('Could not spawn walker');
   const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();};
   for(let i=0;i<20;i++)tick();
   crowd.resolveScriptPed=h=>h===1?'player':undefined;
   const goal={x:x+10,y:-z,z:feet};
   const order=scriptedPedOrder(offset?{kind:'gotoPedOffset',target:1,offsetX:1.5,offsetY:0,time:-1}:
    {kind:'gotoPed',target:1,radius:1.3,time:-1},{self:()=>({x,y:-z,z:feet}),ped:()=>goal});
   if(!order)throw new Error('Could not create seek task');
   crowd.giveOrder(walker,order);
   let detour=false,maxSide=0;
   for(let i=0;i<800&&walker.order?.kind==='gotoPed';i++){
    tick();
    if(walker.walkRound?.target==='player')detour=true;
    maxSide=Math.max(maxSide,Math.abs(walker.actor.player.position.z-z));
   }
   const end=walker.actor.player.position;
   return {detour,maxSide,distance:Math.hypot(end.x-(x+10-(offset?1.5:0)),end.z-z),done:walker.order?.kind!=='gotoPed'};
  }finally{crowd.dispose();sim.dispose();}
 },offset);
 expect(result.detour).toBe(true);
 expect(result.maxSide).toBeGreaterThan(2.2);
 expect(result.distance).toBeLessThan(offset ? .6 : 1.4);
 expect(result.done).toBe(true);
});
