import {expect,test} from '@playwright/test';
import type {PathNode,PathArea} from '../../src/assets/pathNodes';

for(const wander of [false,true])
test(wander?'a wanderer passes a wall on its way to the next node':
 'a long node walk takes a wall detour to the intermediate node and resumes the original route',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async wander=>{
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
   sim.respawn={x,y:feet,z:z-8};sim.resetPlayer();sim.world.step();
   const walker=await crowd.spawnScripted('MALE01',{x,y:feet,z},Math.PI/2);
   if(!walker)throw new Error('Could not spawn walker');
   const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();};
   for(let i=0;i<20;i++)tick();
   // Nodes along a level path, linked through a wall. The destination is still
   // more than 30 m away, so the short local route fallback cannot take over.
   const links:PathArea['links']=[];
   const nodes:PathNode[]=[-10,0,10,20,30,40,50].map((dx,i)=>{
    const baseLink=links.length;
    if(i>0)links.push({area:0,node:i-1});if(i<6)links.push({area:0,node:i+1});
    return {address:{area:0,node:i},position:[x+dx,-z,12.5],kind:'pedestrian',baseLink,linkCount:links.length-baseLink,
     width:0,floodFill:1,flags:0,deadEnd:false,switchedOff:false,switchedOffOriginal:false,water:false,dontWander:false,spawnProbability:0,behaviour:0};
   });
   const area:PathArea={area:0,vehicleCount:0,pedestrianCount:nodes.length,linkCount:links.length,nodes,navigation:[],links,
    navigationLinks:links.map(()=>null),lengths:new Uint8Array(links.length).fill(10),intersections:new Uint8Array(links.length),bytesRead:0};
   const paths=crowd['catalog']!.areas;
   paths.clear();paths.set(0,area);
   const order=scriptedPedOrder(wander?{kind:'wanderStandard'}:{kind:'followPathNodesToCoord',x:x+40,y:-z,z:12.5,speed:6,time:-2},{self:()=>({x,y:-z,z:feet}),ped:()=>undefined});
   if(!order)throw new Error('Could not create node route');
   crowd.giveOrder(walker,order);
   if(wander){
    walker.target=nodes[2];walker.previousNode=nodes[1];walker.wanderDir=2;
    walker.standardScanAt=Infinity;walker.attractScan=Infinity;
   }
   const task=walker.order;
   const points=task?.kind==='followNodeRoute'?task.points.map(pt=>pt.x-x):[];
   let detour:number|undefined,maxSide=0;
   const finished=()=>wander?walker.target!==nodes[2]:walker.order!==task;
   for(let i=0;i<1100&&!finished();i++){
    tick();
    if(walker.walkRound&&detour===undefined)detour=walker.walkRound.point.x-x;
    maxSide=Math.max(maxSide,Math.abs(walker.actor.player.position.z-z));
   }
   return {points,detour,maxSide,distance:walker.actor.player.position.x-x,done:finished(),wandering:walker.scriptWanders};
  }finally{crowd.dispose();sim.dispose();}
 },wander);
 if(wander)expect(result.wandering).toBe(true);else expect(result.points).toContain(10);
 expect(result.detour).toBe(10);
 expect(result.maxSide).toBeGreaterThan(2.2);
 expect(result.distance).toBeGreaterThan(wander?9:39);
 expect(result.done).toBe(true);
});
