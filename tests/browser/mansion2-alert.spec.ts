import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('MANSIO2 seated guard gets up and runs around the obstruction to his alert post',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.pedestrians().ambientCreationBlocked=()=>true;
  g.missionForProfiling().runtime.world.setPedCoordinates(1,-1352,501,10.203);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return Math.abs(s.player.position.x+1352)<3&&s.player.grounded&&!s.terrainHold&&g.pedestrians().catalog?.hasArea(-1346,-494);
 });
 // The mechanic can park his forklift across the final approach. Keep it
 // at the pose from the failed flight so this test also covers that corner.
 const truck=await page.evaluate(()=> (window as any).__game.missionForProfiling().vehicles.create(
  530,{x:-1326.489,y:507.769,z:10.195},234.285));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),truck);
 // PC 2500324, Android 2552151. Start where the guard ended his approach to the chair in the replay.
 const guard=await page.evaluate(()=> (window as any).__game.missionForProfiling().peds.create(25,287,{x:-1346.237,y:493.654,z:10.203}));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 const sit=()=>page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,180);
  w.givePedScriptedTask(h,{kind:'sitDown',time:99999999},1712);
 },guard);
 const seated=()=>page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h).view.reactionName==='seat_idle',guard);
 // Ordinary CLEAR_CHAR_TASKS posts a stand-still task. A subsequent immediate
 // clear during the stand-up must discard the pending command as well as the pose.
 await sit();await seated();
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(h),guard);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h).view.reactionName==='seat_up',guard,{timeout:3500});
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(h,{kind:'followPathNodesToCoord',x:-1324.158,y:508.457,z:10.195,speed:6,time:-2},0x05f5);
  w.clearPedTasksImmediately(h);
 },guard);
 const cleared=await page.evaluate(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return {clip:p.view.reactionName??'',order:p.order?.kind,queued:!!p.sequence};
 },guard);
 expect(cleared.clip).not.toMatch(/^seat_/);
 expect(cleared).toMatchObject({order:'standStill',queued:false});
 await sit();await seated();
 const parked=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.vehiclePosition(h),truck);
 const before=await parked();
 expect(before.z).toBeGreaterThan(10);
 expect(before.z).toBeLessThan(12);
 // PC 2502486, Android 2554313. No timeout warp. A new task lets the old one stand up first.
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(h,{kind:'followPathNodesToCoord',x:-1324.158,y:508.457,z:10.195,speed:6,time:-2},0x05f5);
 },guard);
 const result={up:false,ran:false,seatedWhileRunning:false,arrived:false};
 await expect.poll(async()=>{
  const state=await page.evaluate(h=>{
   const p=(window as any).__game.missionForProfiling().peds.entity(h),q=p.actor.player.position;
   return {clip:p.view.reactionName,order:p.order?.kind,x:q.x,y:-q.z,z:q.y};
  },guard);
  if(state.clip==='seat_up')result.up=true;
  if(state.order==='followNodeRoute'){
   result.ran=true;
   if(state.clip?.startsWith('seat_'))result.seatedWhileRunning=true;
  }
  result.arrived=Math.hypot(state.x+1324.158,state.y-508.457)<1.5&&Math.abs(state.z-10.195)<1;
  return {...result};
 },{intervals:[90],timeout:19000}).toEqual({up:true,ran:true,seatedWhileRunning:false,arrived:true});
 const after=await parked();
 expect(Math.hypot(after.x-before.x,after.y-before.y,after.z-before.z)).toBeLessThan(.25);
});
