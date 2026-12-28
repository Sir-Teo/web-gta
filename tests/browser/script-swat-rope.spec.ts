import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** CREATE_SWAT_ROPE (Android 0x427b40) assigns its own task to the rider.
 * DRUGS4 checks that task's status before sending each officer on. */
test('a scripted SWAT officer speaks on the rope and finishes his task near the ground',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 // Let the initial global context timer expire before requesting the short descent.
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.gameTimeMs()>=7000&&g.state().audio.native?.banks?.slots?.length>0;
 },undefined,{timeout:45000});
 const made=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,p=g.state().player.position;
  const ground=g.groundAt(p.x+4,p.z,p.y+5);
  const top={x:p.x+4,y:-p.z,z:ground+9};
  const handle=w.createSwatRope(6,285,top.x,top.y,top.z);
  return {handle,top,ground,initial:w.scriptTaskStatus(handle,0x0503)};
 });
 expect(made.initial).toBe(1);
 const status=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.scriptTaskStatus(h,0x0503),made.handle);
 const z=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.pedPosition(h).z,made.handle);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),made.handle,{timeout:45000});
 // On the rope: running, high up and coming down.
 await expect.poll(z,{timeout:5000}).toBeGreaterThan(made.ground+4);
 expect(await status()).not.toBe(7);
 const first=await z();await page.waitForTimeout(600);
 expect(await z()).toBeLessThan(first-.5);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().audio.native.swatComments)).toBe(1);
 expect(await status()).not.toBe(7);
 // Down and finished, standing on the ground under the rope.
 await expect.poll(status,{timeout:15000}).toBe(7);
 await expect.poll(async()=>Math.abs(await z()-(made.ground+1)),{timeout:10000}).toBeLessThan(.5);
 const p=await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.pedPosition(h),made.handle);
 expect(Math.hypot(p.x-made.top.x,p.y-made.top.y)).toBeLessThan(1);
 expect(errors).toEqual([]);
});

test('a normal command waits for the SWAT rider, while an immediate clear releases him in midair',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true);
 await endStoryMission(page);
 const riders=await page.evaluateHandle(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.state().player.position;
  return [4,6].map(offset=>{
   const x=p.x+offset,ground=g.groundAt(x,p.z,p.y+5);
   const h=w.createSwatRope(27,285,x,-p.z,ground+10);
   return {ground,ped:()=>m.peds.entity(h),status:(opcode=0x503)=>w.scriptTaskStatus(h,opcode),
    queue:()=>w.givePedScriptedTask(h,{kind:'standStill',time:30000},0x5ba),
    clear:()=>w.clearPedTasks(h),detach:()=>w.clearPedTasksImmediately(h)};
  });
 });
 await page.waitForFunction(rs=>rs.every(r=>r.ped()?.order?.kind==='abseil'),riders);
 const commands=await riders.evaluate(([a,b])=>{
  a.queue();b.clear();
  const afterClear=b.status();
  b.detach();
  return {descending:a.status(),queued:a.status(0x5ba),afterClear,detached:b.status(),
   height:b.ped().actor.player.position.y-b.ground,collision:b.ped().collider.isEnabled()};
 });
 expect(commands).toMatchObject({descending:1,queued:0,afterClear:1,detached:7,collision:true});
 expect(commands.height).toBeGreaterThan(4);
 await page.waitForFunction(([a,b])=>a.status()===7&&a.ped().order?.kind==='standStill'&&
  [a,b].every(r=>Math.abs(r.ped().actor.player.position.y-r.ground)<.5),riders,{timeout:20000});
 expect(await riders.evaluate(([a])=>a.status(0x5ba))).toBe(1);
 expect(errors).toEqual([]);
});
