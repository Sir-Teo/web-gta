import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

beforeAll(async()=>{
 await RAPIER.init();
 vi.stubGlobal('fetch',async(url:URL)=>new Response(new Uint8Array(await readFile(url))));
 return ()=>vi.unstubAllGlobals();
});

for(const mode of ['open','wall','frozen'] as const)test(`a scripted fighter shuffles left while facing CJ (${mode})`,async()=>{
 const sim=new Simulation();
 const crowd=new WorldPedestrians(sim,new Scene(),pathToFileURL('public/play/world/').href,()=>undefined);
 onTestFinished(()=>{crowd.dispose();sim.dispose();});
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(5,.5,5).setTranslation(0,-.5,0));
 const wallX=.41;
 if(mode==='wall')sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.05,2,2).setTranslation(wallX+.05,1,0));
 sim.placePlayerFeet(0,.025,.95);
 const ped=(await crowd.spawnScripted('MALE01',{x:0,y:.025,z:0},0))!;
 sim.world.step();
 const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();};
 tick();
 const p=ped.actor.player;
 expect(ped.collisionWait).toBeUndefined();
 const start={...p.position};
 ped.frozen=mode==='frozen';
 crowd.resolveScriptPed=()=>'player';
 // At .95 m, a non-guard roll with low six bits clear chooses command 8.
 // With heading zero the character's left is positive world X.
 crowd['meleeControlRandom']=()=>.5;
 crowd.giveOrder(ped,{kind:'killPed',target:1,seconds:5});
 for(let i=0;i<16;i++)tick();
 expect(ped.meleeControl?.target).toBe(sim.playerBody);
 expect(ped.meleeControl?.command).toBe(8);
 expect(ped.view.reactionName).toBe('fightsh_left');
 expect(ped.gait).toBe(0);
 if(mode==='open'){
  expect(p.position.x-start.x).toBeGreaterThan(.45);
  expect(Math.abs(p.position.z-start.z)).toBeLessThan(.25);
  expect(p.heading).toBeLessThan(-.4);
 }else if(mode==='wall'){
  expect(p.position.x-start.x).toBeGreaterThan(.05);
  const gap=wallX-ped.collider.translation().x-ped.collider.radius();
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(.04);
 }else{
  expect(p.position).toEqual(start);
 }
 const stopped={...p.position};
 crowd.clearTasks(ped,'immediate');
 expect(ped.meleeControl).toBeUndefined();
 expect(ped.view.fightShuffle).toBe(false);
 expect(ped.view.fightIdleName).toBeUndefined();
 for(let i=0;i<12;i++)tick();
 expect(Math.hypot(p.position.x-stopped.x,p.position.z-stopped.z)).toBeLessThan(.005);
});
