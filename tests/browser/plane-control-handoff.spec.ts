import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('03A2 hands a seated Hydra between CJ, flight AI and abandoned controls',async({page})=>{
 test.setTimeout(90000);
 const main=readFileSync('public/play/world/files/scripts/main.scm');
 const {start}=readScmHeader(main).missions[103];
 // Reuse MANSIO2's status 3, forward speed, throttle, starts-in-air and direction commands.
 const fly=[...main.subarray(start+46410,start+46482)];
 const status=(n:number)=>[0xa2,3,3,142,0,4,n]; // SET_CAR_STATUS 142@, n
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const id=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(520,{x:2510,y:-1680,z:140},0);
  await m.vehicles.whenSettled(h);
  w.freezeVehiclePosition(h,true);
  w.warpPedIntoCar(1,h);
  return h as number;
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.fleet().occupiedPlane?.modelId===520&&!g.state().terrainHold;
 });
 const run=(code:number[])=>page.evaluate(({id,code})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const {thread}=r.start(0,[],{mission:true,space:Uint8Array.from([...code,0x4e,0])});
  thread.usesMissionCleanup=false;
  thread.locals.setInt32(142*4,id,true);
  thread.locals.setInt32(50*4,1,true);
  if(thread.run(g.gameTimeMs(),20,1)!=='terminated')throw Error('Pending handoff');
 },{id,code});
 const sample=()=>page.evaluate(async id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),f=g.fleet(),p=m.vehicles.entity(id),w=m.runtime.world;
  const begin=g.gameTimeMs();
  while(g.gameTimeMs()-begin<200)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  return {driver:w.vehicleDriver(id),occupied:p.occupied,seat:f.occupiedPlane===p,pad:f.controlledPlane===p,
   status:p.scriptStatus,engine:p.engineOn,throttle:p.throttle,prop:p.propSpeed,controls:{...p.inputs},
   vtol:p.vtol,auto:p.autopilot,mission:p.planePilot?.mission,faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },id);

 // Keep applying real throttle and right bank through all four transitions.
 await page.keyboard.down('KeyW');
 await page.keyboard.down('KeyD');
 await page.keyboard.press('KeyT');
 await page.evaluate(id=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezeVehiclePosition(id,false);
  w.planeStartsInAir(id);
  w.setVehicleForwardSpeed(id,40);
 },id);
 const player=await sample();
 await run(fly);
 await page.keyboard.press('KeyT');
 const ai=await sample();
 await run(status(4));
 await page.keyboard.press('KeyT');
 const abandoned=await sample();
 await run(status(0));
 const restored=await sample();
 await run(status(4));
 // Wait for the actual engine shutdown. A short status-4 pause keeps
 // the engine running and would conceal a missing restart on 036A.
 await page.waitForFunction(id=>{
  const jet=(window as any).__game.missionForProfiling().vehicles.entity(id);
  return !jet.engineRunning&&jet.propSpeed===0;
 },id,{timeout:12000});
 const stopped=await sample();
 await run([0x6a,3,4,1,3,142,0]); // WARP_CHAR_INTO_CAR CJ, 142@
 const warped=await sample();
 await page.keyboard.up('KeyD');
 await page.keyboard.up('KeyW');

 console.log('Hydra handoff',JSON.stringify({player,ai,abandoned,restored,stopped,warped}));
 const seat={driver:1,occupied:true,seat:true,vtol:false,faults:[]};
 expect(stopped).toMatchObject({...seat,status:4,pad:false,engine:false,prop:0,throttle:0});
 for(const state of [player,restored,warped]){
  expect(state).toMatchObject({...seat,status:0,pad:true,engine:true,throttle:1,controls:{roll:1}});
  expect(state.prop).toBeGreaterThan(0);
 }
 expect(ai).toMatchObject({...seat,status:3,pad:false,engine:true,mission:36,throttle:1.5});
 expect(ai.controls.roll).toBe(ai.auto.roll);
 expect(ai.controls.roll).not.toBe(1);
 expect(ai.prop).toBeGreaterThan(player.prop);
 expect(abandoned).toMatchObject({...seat,status:4,pad:false,throttle:0,controls:{throttle:0,pitch:0,roll:0,rudder:0}});
 expect(abandoned.prop).toBeLessThan(ai.prop);
 expect(restored.prop).toBeGreaterThan(abandoned.prop);
});

test('036A puts out the previous pilot when CJ and an NPC swap control of a Hydra',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,f=g.fleet();
  const h=m.vehicles.create(520,{x:2480,y:-1664,z:-100},0);
  const jet=await m.vehicles.whenSettled(h);
  w.freezeVehiclePosition(h,true);
  const npc=m.peds.create(4,18,{x:2492,y:-1664,z:-100});
  const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  while(!m.peds.entity(npc))await frame();
  const read=()=>({driver:w.vehicleDriver(h),occupied:jet.occupied,pad:f.controlledPlane===jet,
   playerAboard:w.pedVehicle(1)===h,npcAboard:w.pedVehicle(npc)===h,status:jet.scriptStatus,engine:jet.engineOn});
  w.warpPedIntoCar(1,h);
  const before=read();
  w.warpPedIntoCar(npc,h);
  const assigned=read();
  while(!m.peds.entity(npc)?.rider)await frame();
  const published=read(),seat=m.peds.entity(npc).seat,collider=g.sim.playerCollider.isEnabled();
  w.warpPedIntoCar(1,h);
  const reclaimed=read();
  while(!m.peds.entity(npc)?.actor)await frame();
  return {npc,before,assigned,published,seat,collider,reclaimed,after:read(),playerSeated:!g.sim.playerCollider.isEnabled(),
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 });
 console.log('Hydra replacement',JSON.stringify(result));
 const replacement={driver:result.npc,occupied:false,pad:false,playerAboard:false,npcAboard:true,status:3,engine:true};
 const player={driver:1,occupied:true,pad:true,playerAboard:true,npcAboard:false,status:0,engine:true};
 expect(result).toMatchObject({before:player,assigned:replacement,published:replacement,seat:'driver',collider:true,
  reclaimed:player,after:player,playerSeated:true,faults:[]});
});
