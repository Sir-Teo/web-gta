import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('speech checks startup timers, camera, widescreen and water before reserving a phrase',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const handles=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),at=m.runtime.world.pedPosition(1);
  // Give the models time to stream even on slow hosts before the earliest 3 s deadline.
  m.runtime.world.setTimeScale(.25);
  return {man:m.peds.create(4,'MALE01',{...at,x:at.x+3}),clerk:m.peds.create(4,'WMYAMMO',{...at,x:at.x-3})};
 });
 await page.waitForFunction(({man,clerk})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.peds.entity(man)?.actor&&m.peds.entity(clerk)?.actor&&g.pedestrians().pendingPopulationModels()<=5
   &&g.state().audio.native?.banks?.slots?.length>0&&!m.runtime.game.widescreenOn;
 },handles);
 const early=await page.evaluate(({clerk})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setTimeScale(1);
  // The same clerk can already speak a pain line. Only global contexts have a startup delay.
  return {time:g.gameTimeMs(),phrase:w.pedSayContext(clerk,333),talking:w.pedIsTalking(clerk),pain:w.pedSayContext(clerk,344)};
 },handles);
 expect(early.time).toBeLessThan(3000);
 expect(early).toMatchObject({phrase:-1,talking:false});
 expect(early.pain).toBeGreaterThanOrEqual(0);
 await page.waitForFunction(({clerk})=>{
  const g=(window as any).__game;
  return g.gameTimeMs()>=7000&&!g.missionForProfiling().runtime.world.pedIsTalking(clerk);
 },handles,{timeout:45000});
 const result=await page.evaluate(({man,clerk})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,world:w}=m.runtime;
  const render=g.render(),camera=render.camera.position,peds=g.pedestrians(),at=w.pedPosition(1);
  const type=(h:number)=>peds.pedAudioType(m.peds.entity(h).modelRef);
  const distance=()=>{
   const p=w.pedPosition(man);
   return Math.hypot(p.x-camera.x,p.y+camera.z,p.z-camera.y);
  };
  const {painCries,clerkComments}=g.state().audio.native;
  const water=render.lighting.cameraWater.underwaterness;
  const drown=w.pedSayContext(1,357),cjTalking=w.pedIsTalking(1);
  // Warp the same actor twice, with ground lookup. No game time elapses
  // between the rejected requests and the successful retry of 344.
  w.warpPedFromCarToCoord(man,at.x-55,at.y,-100);
  const farDistance=distance(),far=w.pedSayContext(man,344);
  w.warpPedFromCarToCoord(man,at.x+3,at.y,-100);
  const closeDistance=distance();
  game.widescreenOn=true;
  const wide=w.pedSayContext(man,344),forced=w.pedSayContextImportant(man,344,true,true,false);
  const rejectedTalking=w.pedIsTalking(man);
  const comment=w.pedSayContext(clerk,333),player=w.pedSayContext(1,344);
  game.widescreenOn=false;
  const close=w.pedSayContext(man,344);
  return {types:[type(man),type(clerk)],water,drown,cjTalking,farDistance,far,closeDistance,wide,forced,rejectedTalking,
   comment,player,close,queued:[man,clerk,1].map(h=>w.pedIsTalking(h)),painCries,clerkComments};
 },handles);
 expect(result.types).toEqual(['PED_TYPE_GEN','PED_TYPE_GFD']);
 expect(result.water).toBeLessThan(.5);
 expect(result.farDistance).toBeGreaterThan(40);
 expect(result.closeDistance).toBeLessThan(40);
 expect(result).toMatchObject({drown:-1,cjTalking:false,far:-1,wide:-1,forced:-1,rejectedTalking:false,queued:[true,true,true]});
 // Offsets into WMYAMMO 60–74, CJ 87–100 and male PAIN_A 46–87.
 for(const [offset,count] of [[result.comment,15],[result.player,14],[result.close,42]]){
  expect(offset).toBeGreaterThanOrEqual(0);
  expect(offset).toBeLessThan(count);
 }
 await expect.poll(()=>page.evaluate(()=>{
  const {painCries,clerkComments}=(window as any).__game.state().audio.native;
  return {painCries,clerkComments};
 }),{timeout:12000}).toEqual({painCries:result.painCries+2,clerkComments:result.clerkComments+1});
});
