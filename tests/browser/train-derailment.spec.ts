import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});

test('a streamed station supports the engine on rails and CJ on foot after dismounting',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const start=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const engine=w.createMissionTrain(10,1725.55,-1953.278,12.5,true);
  await m.vehicles.whenSettled(engine);
  const {requests,supportOverrides}=g.state().following;
  w.setTrainSpeed(engine,0);w.setTrainCruiseSpeed(engine,0);
  w.warpPedIntoCar(1,engine);
  return {engine,requests,supportOverrides};
 });
 await page.waitForFunction(n=>{
  const s=(window as any).__game.state();
  return s.following.requests>n&&!s.following.pending&&Math.abs(s.following.region.x-1725.55)<50&&!s.terrainHold;
 },start.requests,{timeout:30000});
 const read=()=>page.evaluate(h=>{
  const g=(window as any).__game,s=g.state();
  return {overrides:s.following.supportOverrides,riding:g.fleet().occupiedTrain===g.missionForProfiling().vehicles.entity(h),
   enabled:g.sim.playerCollider.isEnabled(),grounded:g.sim.player.grounded,hp:g.sim.player.health};
 },start.engine);
 const boarded=await read();
 expect(boarded).toMatchObject({riding:true,enabled:false});
 await page.keyboard.press('KeyF');
 await expect.poll(read,{timeout:10000}).toMatchObject({riding:false,enabled:true,grounded:true,hp:boarded.hp});
 const dismounted=await read();
 console.log('Unity Station',JSON.stringify({start,boarded,dismounted}));
 expect(boarded.overrides).toBe(start.supportOverrides);
 expect(dismounted.overrides).toBe(start.supportOverrides);
});

test('a speeding freight train leaves the bend despite an overhead sensor, failing the job for both carriages',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const handles=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // Bend east of Unity Station. Type 10 includes an engine and a flatcar.
  m.runtime.game.stats.set(181,2);
  const engine=w.createMissionTrain(10,2188.4,-1933.25,12.75,true);
  await m.vehicles.whenSettled(engine);
  w.setTrainSpeed(engine,0);w.setTrainCruiseSpeed(engine,0);
  w.warpPedIntoCar(1,engine);
  return [engine,w.trainCarriage(engine,1)] as number[];
 });
 const button=page.locator('.touch-context button[data-code=Digit2]');
 await expect(button).toHaveText('Mission',{timeout:15000});
 await button.tap();
 await expect(button).toHaveText('Cancel',{timeout:15000});
 const sensor=await page.evaluateHandle(async h=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */path);
  const g=(window as any).__game,world=g.sim.world,train=g.missionForProfiling().vehicles.entity(h),p=train.body.translation();
  const trigger=world.createCollider(RAPIER.ColliderDesc.cuboid(5,.25,5).setTranslation(p.x,p.y+10,p.z).setSensor(true));
  return {ready:()=>world.castRay(new RAPIER.Ray(p,{x:0,y:1,z:0}),100,true,RAPIER.QueryFilterFlags.ONLY_FIXED)?.collider.handle===trigger.handle,
   remove:()=>world.removeCollider(trigger,false)};
 },handles[0]);
 await page.waitForFunction(s=>s.ready(),sensor,{timeout:10000});
 const result=await page.evaluate(handles=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,train=m.vehicles.entity(handles[0]);
  const heading=()=>Math.atan2(-train.carriage.forward[0],train.carriage.forward[1]);
  const sample=()=>handles.map(h=>({offRail:w.hasTrainDerailed(h),dynamic:m.vehicles.entity(h).body.isDynamic()}));
  const before=sample(),initial=heading(),index=train.carriage.nodeIndex;
  // Observe the exact handoff before the next Rapier step can add a contact impulse.
  w.setTrainSpeed(handles[0],60);
  g.fleet().stepTrains(50/60,g.gameTimeMs(),2,{accelerate:0,brake:0});
  const turn=heading()-initial;
  return {before,index,after:sample(),expected:Math.atan2(Math.sin(turn),Math.cos(turn))*60,yaw:train.body.angvel().y};
 },handles);
 await sensor.evaluate(s=>s.remove());
 console.log('Freight bend',JSON.stringify(result));
 expect(result.before).toEqual(Array(2).fill({offRail:false,dynamic:false}));
 expect(result.after).toEqual(Array(2).fill({offRail:true,dynamic:true}));
 expect(Math.abs(result.expected)).toBeGreaterThan(.1);
 expect(result.yaw).toBeCloseTo(result.expected,4);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.game.messages.briefs[0]?.key==='FREI_06',undefined,{timeout:10000});
 await expect(button).toBeHidden();
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
