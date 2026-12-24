import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a taut dock crane rope lets the hook swing back underneath the stationary arm',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1551,120,3));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const arm=m.runtime.globals.getInt32(2729*4,true),hook=m.ropes.find(arm)?.hook;
  return !g.state().terrainHold&&hook&&g.scriptObjectViews().views.get(hook.handle)?.physical?.body.isEnabled();
 });
 const start=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const arm=r.globals.getInt32(2729*4,true),rope=m.ropes.find(arm),top=rope.segments[0];
  const hook=r.game.objects.at(rope.hook.handle),reach=(31-rope.wound)*rope.spacing;
  // Start at the side of the swing. A float32 position can round just outside the rope radius.
  for(let dx=7;dx<9;dx+=.01){
   const x=Math.fround(top.x+dx),z=Math.fround(top.z-Math.sqrt(reach**2-(x-top.x)**2));
   if(Math.hypot(x-top.x,z-top.z)<=reach)continue;
   hook.position={x,y:top.y,z};hook.velocity={x:-.04,y:0,z:0};
   return {arm,handle:hook.handle,x,y:top.y};
  }
  throw new Error('No taut position found');
 });
 const read=()=>page.evaluate(({arm,handle})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.ropes.find(arm);
  const hook=m.runtime.game.objects.at(handle),top=r.segments[0],p=hook.position;
  return {offset:Math.hypot(p.x-top.x,p.y-top.y),x:p.x,speed:hook.velocity.x,faults:g.state().subsystemFaults};
 },start);
 const initial=await read();
 expect(initial.offset).toBeGreaterThan(5);
 await expect.poll(async()=>(await read()).offset,{timeout:4000,intervals:[80]}).toBeLessThan(3);
 expect((await read()).faults).toEqual([]);
});
