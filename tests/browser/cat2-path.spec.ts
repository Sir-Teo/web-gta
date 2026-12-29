import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

async function alley(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(city=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.pedestrians().ambientCreationBlocked=()=>true;
  r.game.stats.set(city,1);
  g.placePlayer(2320,25.6,-11);
 },STAT_CITY_UNLOCKED);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.sim.player.grounded&&!g.state().terrainHold&&Math.hypot(p.x-2320,p.z+11)<3&&g.pedestrians().catalog?.hasArea(p.x,p.z);
 },undefined,{timeout:30000});
}

for(const start of [2325.53,2326.416])test('CAT2 reaches the alley waypoint with ambient spawning blocked from x='+start,async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await alley(page);
 // Reproduce Catalina's position after the second fight. Use a neutral actor to isolate
 // the route from decisions in combat. The mission uses -2 so no timeout can move the actor.
 const handle=await page.evaluate(x=>(window as any).__game.missionForProfiling().peds.create(4,'MALE01',{x,y:9.75,z:25.477}),start);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),handle);
 const task={handle,opcode:0x05f5,x:2318.281,y:18.54,z:25.477};
 await page.evaluate(({handle,opcode,x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(handle,{kind:'followPathNodesToCoord',x,y,z,speed:6,time:-2},opcode);
 },task);
 await expect.poll(()=>page.evaluate(({handle,opcode,x,y})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(handle);
  return w.scriptTaskStatus(handle,opcode)===7&&Math.hypot(p.x-x,p.y-y)<1;
 },task),{timeout:22000,intervals:[250]}).toBe(true);
 expect(errors).toEqual([]);
});

test('CAT2 keeps standing officers solid and steps over a fallen officer on the eighth alley leg',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await alley(page);
 // Model, walkcycle, approach and officer position from the bank replay. Start
 // with the same officer standing to check the controller still sees live peds.
 const pair=await page.evaluate(()=>{
  const {peds}=(window as any).__game.missionForProfiling();
  const walker=peds.create(5,294,{x:2319.055,y:33.242,z:25.51});
  const officer=peds.create(6,283,{x:2319.138,y:40.189,z:25.51});
  return {walker,officer};
 });
 await page.waitForFunction(({walker,officer})=>{
  const {peds}=(window as any).__game.missionForProfiling();
  return !!peds.entity(walker)&&!!peds.entity(officer);
 },pair);
 await page.evaluate(({walker,officer})=>{
  const g=(window as any).__game,{peds,runtime}=g.missionForProfiling(),w=runtime.world;
  w.freezePedPosition(officer,true);
  w.setPedAnimGroup(walker,'WOMAN');
  // Exercise capsule contact with the officer. Without this the walker
  // responds to event 13 and safely passes him before the bodies touch.
  const dm=runtime.game.decisionMakers.load(1,false);
  w.clearPedDecisionMakerEventResponse(dm,13);w.setPedDecisionMaker(walker,dm);
  const controller=peds.entity(walker).controller,other=peds.entity(officer).collider;
  const move=controller.computeColliderMovement.bind(controller);
  // Read the actual contacts. A sidestep can eventually reach the goal even if
  // the body blocks the walker for minutes. Never alter the requested movement.
  controller.computeColliderMovement=(...args:unknown[])=>{
   move(...args);
   for(let i=0;i<controller.numComputedCollisions();i++)
    if(controller.computedCollision(i)?.collider?.handle===other.handle)g.alleyHits++;
  };
  g.startAlleyLeg=()=>{
   g.alleyHits=0;
   w.setPedCoordinates(walker,2319.055,33.242,25.51);
   peds.setHeading(walker,2.319);
   w.givePedScriptedTask(walker,{kind:'followPathNodesToCoord',x:2318.622,y:45.029,z:25.476,speed:6,time:-2},0x05f5);
  };
  g.startAlleyLeg();
 },pair);
 await page.waitForFunction(()=>(window as any).__game.alleyHits>0,undefined,{timeout:14000});
 await page.evaluate(({walker,officer})=>{
  const {peds,runtime}=(window as any).__game.missionForProfiling();
  runtime.world.freezePedPosition(walker,true);
  peds.setHealth(officer,0);
 },pair);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.deathState==='dead',pair.officer);
 await page.evaluate(h=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.freezePedPosition(h,false);
  g.startAlleyLeg();
 },pair.walker);
 await page.waitForFunction(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(h);
  return w.scriptTaskStatus(h,0x05f5)===7&&Math.hypot(p.x-2318.622,p.y-45.029)<1;
 },pair.walker,{timeout:16000});
 expect(await page.evaluate(h=>{
  const g=(window as any).__game,body=g.missionForProfiling().peds.entity(h);
  return {hits:g.alleyHits,enabled:body.collider.isEnabled(),dead:body.deathState==='dead'};
 },pair.officer)).toEqual({hits:0,enabled:true,dead:true});
 expect(errors).toEqual([]);
});
