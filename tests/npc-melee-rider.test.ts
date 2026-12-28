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

test('an exposed rider uses fighting control for the first blow and subsequent chain requests',async()=>{
 const sim=new Simulation();
 const crowd=new WorldPedestrians(sim,new Scene(),pathToFileURL('public/play/world/').href,()=>undefined);
 onTestFinished(()=>{crowd.dispose();sim.dispose();});
 const ped=(await crowd.spawnScripted('MALE01',{x:0,y:0,z:0},0))!;
 sim.placePlayerFeet(0,0,.95);
 sim.playerCollider.setEnabled(false);
 sim.playerBody.setEnabled(false);
 // The ride intersects the strike ray. It is the target's collision
 // body, so it must not block contact with the rider.
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,.9,.95));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.6,.3,.24),body);
 sim.world.step();
 crowd.playerRide=()=>({body,bike:true});
 crowd['meleeRandom']=()=>.25;
 crowd['meleeControlRandom']=()=>.03;
 ped.shootingRate=40;
 let frame=0;
 crowd.gameTimeMs=()=>Math.trunc(frame*1000/30);
 const step=()=>{
  ped.view.stepReaction(1/30);
  expect(crowd['controlBrawl'](ped,undefined,1/30)).toBe(true);
  frame++;
 };
 // First request at 560 ms. The five-frame hit lands before the
 // second request, so the ten-frame chain point is not automatic.
 for(let i=0;i<17;i++)step();
 expect(ped.fight).toBeUndefined();
 expect(sim.damageEvents).toHaveLength(0);
 step();
 expect(ped.fight?.targetBody).toBe(body);
 expect(ped.view.reactionName).toBe('fighta_1');
 for(let i=0;i<4;i++)step();
 expect(sim.damageEvents).toMatchObject([{fight:{combo:'UNARMED',move:0}}]);
 for(let i=0;i<6;i++)step();
 expect(ped.fight?.stage).toBe(0);
 crowd['stopFightingControl'](ped);
 expect(ped.fight).toBeUndefined();
 expect(ped.view.meleeReaction).toBeUndefined();
 expect(ped.meleeControl).toBeUndefined();
});
