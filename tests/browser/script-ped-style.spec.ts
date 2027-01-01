import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** SET_ANIM_GROUP_FOR_CHAR gives a script ped another walkcycle (its moves and their speeds), and
 * SET_NEXT_DESIRED_MOVE_STATE's walk is how the next enter-car task goes to the door. */
test('a script ped walks with the gang walkcycle and walks, not runs, to a car when told',async({page})=>{
 test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await expect.poll(async()=>await page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),p=game.state().player.position;
  const ped=m.peds.create(4,'MALE01',{x:p.x+4,y:-p.z,z:p.y}),car=m.vehicles.create(400,{x:p.x+14,y:-p.z,z:p.y},90);
  const plain=m.peds.create(4,'MALE01',{x:p.x-4,y:-p.z,z:p.y});
  // Said before the ped is built, as the scripts do on the line after CREATE_CHAR.
  m.runtime.world.setPedAnimGroup(ped,'GANG1');
  return {ped,car,plain};
 });
 await page.waitForFunction(({ped,car,plain}:{ped:number;car:number;plain:number})=>{const m=(window as any).__game.missionForProfiling();return !!(m.peds.entity(ped)&&m.vehicles.entity(car)&&m.peds.entity(plain));},made,{timeout:45000});
 const speeds=await page.evaluate(({ped,plain})=>{const m=(window as any).__game.missionForProfiling(),e=m.peds.entity(ped),q=m.peds.entity(plain);return {walk:e.walkSpeed,run:e.runSpeed,plainWalk:q.walkSpeed,plainRun:q.runSpeed};},made);
 // walk_gang1 and run_gang1 carry their own root speeds, not MALE01's own walkcycle's.
 expect(speeds.walk).toBeGreaterThan(.5);expect(Math.abs(speeds.walk-speeds.plainWalk)+Math.abs(speeds.run-speeds.plainRun)).toBeGreaterThan(.01);
 // SET_NEXT_DESIRED_MOVE_STATE 4 (walk), then TASK_ENTER_CAR_AS_PASSENGER: the ped walks the ten units.
 await page.evaluate(({ped,car})=>{
  const m=(window as any).__game.missionForProfiling();m.runtime.game.nextDesiredMoveState=4;
  m.runtime.world.givePedScriptedTask(ped,{kind:'enterCarAsPassenger',vehicle:car,time:-1,seat:0,moveState:m.runtime.game.nextDesiredMoveState},0x05ca);
 },made);
 const order=await page.evaluate(({ped})=>{const e=(window as any).__game.missionForProfiling().peds.entity(ped);return {kind:e.order?.kind,moveState:e.order?.moveState};},made);
 expect(order).toEqual({kind:'enterCar',moveState:4});
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedIsPlayingAnim(h,'WALK_gang1'),made.ped,{timeout:10000});
 const walking=await page.evaluate(({ped})=>{const e=(window as any).__game.missionForProfiling().peds.entity(ped);return e?{speed:e.actor.player.speed,walk:e.walkSpeed,run:e.runSpeed}:null;},made);
 expect(walking?.speed).toBeLessThan((speeds.walk+speeds.run)/2);
 expect(errors).toEqual([]);
});

test('Running Dog changes the active LSV1 run stride without switching to sprint',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.state().player.position;
  return m.peds.create(25,'LSV1',{x:p.x+4,y:-p.z,z:p.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),h,{timeout:45000});
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(h);
  w.givePedScriptedTask(h,{kind:'goStraightToCoord',x:p.x+30,y:p.y,z:-100,speed:6,time:-1},0x05d3);
 },h);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedIsPlayingAnim(h,'RUN_GANG1'),h,{timeout:10000});
 // Run both packaged speed branches, ending just before the getaway
 // check. Local 175 changes at nested sequence step (1,4).
 for(const [late,speed] of [[0,1.5],[1,Math.fround(1.2)]]){
  const start=await page.evaluate(({h,late})=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const base=884085,space=r.scriptArchive.slice(base,888224);
   space.set([0x4e,0],888222-base);
   const t=r.start(887997-base,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.locals.setInt32(41*4,h,true);
   t.locals.setInt32(175*4,late,true);
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('SMOKE2 did not reach the getaway check');
   return g.gameTimeMs();
  },{h,late});
  await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>=start+300,start);
  const sample=await page.evaluate(h=>{
   const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(h),w=m.runtime.world;
   return {rate:p.view.snapshot().playbackSpeed,stride:p.actor.player.speed/p.gait,
    run:w.pedIsPlayingAnim(h,'RUN_GANG1'),sprint:w.pedIsPlayingAnim(h,'SPRINT_CIVI')};
  },h);
  expect(sample).toMatchObject({run:true,sprint:false,rate:speed});
  expect(sample.stride).toBeCloseTo(speed,4);
 }
});
