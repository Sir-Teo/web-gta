import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {suspend} from './suspendCampaign';

test('Green Goo airstrip jetpack keeps its regeneration timer and distance gate across Resume',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 const click=(name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:45000});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await click(name);
 await endStoryMission(page);
 const ready=()=>page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state();
  return g?.missionForProfiling()?.playerControl&&s.player.grounded&&!s.terrainHold&&!s.fadeAlpha&&!s.paused;
 },undefined,{timeout:45000});
 await ready();
 const pack=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  // DES10's permanent CREATE_PICKUP, including the original local result.
  const scm=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const code=new Uint8Array([...scm.subarray(2039109,2039134),0x4e,0]);
  const t=r.start(0,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.run(g.gameTimeMs(),100,1);
  const row=r.game.pickups.at(t.locals.getInt32(112*4,true));
  if(row?.model!==370)throw Error('Missing DES10 jetpack');
  const {x,y,z}=row.position;
  g.placePlayer(x,z+1,-y+14);
  return {handle:row.handle as number,type:row.type,position:row.position};
 });
 expect(pack).toMatchObject({type:15,position:{x:431,y:2537.75,z:16.125}});
 const {handle,position}=pack;
 const drawn=()=>page.evaluate(h=>(window as any).__game.state().pickups.scripted.find((p:any)=>p.id==='script:'+h)?.drawn,handle);
 const move=async(distance:number)=>{
  await page.evaluate(({position:{x,y,z},distance})=>{
   const g=(window as any).__game,floor=g.groundAt(x,-y+distance,z+4);
   if(floor===null)throw Error('No support at the airstrip');
   g.placePlayer(x,floor+.025,-y+distance);
  },{position,distance});
 };
 const collect=async()=>{
  await move(0);
  await page.waitForFunction(()=>(window as any).__game.state().jetPack?.worn,undefined,{timeout:10000});
  expect(await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.game.pickups.hasBeenCollected(h),handle)).toBe(true);
  expect(await drawn()).toBe(false);
 };
 // Game time skips advance pickup lifetimes by one second per skipped minute.
 const skip=(minutes:number)=>page.evaluate(n=>(window as any).__game.missionForProfiling().world.passTime(n),minutes);
 const blocked=async(distance:number)=>{
  // Allow the full 32-frame visibility pass plus the six-frame collection pass.
  const now=await page.evaluate(()=>(window as any).__game.gameTimeMs());
  await page.waitForFunction(t=>(window as any).__game.gameTimeMs()-t>1500,now);
  expect(await drawn()).toBe(false);
  const state=await page.evaluate(h=>{
   const g=(window as any).__game,pool=g.missionForProfiling().runtime.game.pickups,p=g.sim.player.position;
   const position=pool.at(h).position;
   return {worn:!!g.sim.jetPack,collected:pool.hasBeenCollected(h),position,distance:Math.hypot(p.x-position.x,p.z+position.y)};
  },handle);
  expect(state).toMatchObject({worn:false,collected:false,position});
  // Wearing the pack briefly can shift CJ slightly from the pickup center.
  if(distance===0)expect(state.distance**2).toBeLessThan(1.8);
  else expect(Math.abs(state.distance-distance)).toBeLessThan(.15);
 };
 await ready();
 await expect.poll(drawn,{timeout:15000}).toBe(true);
 await collect();
 // Abort the task without generating a second, dropped jetpack.
 await page.evaluate(()=>(window as any).__game.sim.abortJetPack());
 await ready();
 await skip(180);
 const saved=JSON.parse(await suspend(page)??'null');
 expect(saved?.quick).toMatchObject({script:'SUSPEND',kind:2,silent:true});
 await page.reload();
 await click('Resume');
 await ready();
 await blocked(0);
 // 180 + 140 seconds remain short of the type 15 jetpack's 360-second delay,
 // even though CJ is outside the exclusion radius. Crossing 360 inside
 // the radius still cannot rearm the pickup until he leaves again.
 await skip(140);
 await move(10.25);
 await blocked(10.25);
 await move(9.75);
 await skip(50);
 await blocked(9.75);
 await move(10.25);
 await expect.poll(drawn,{timeout:10000}).toBe(true);
 await collect();
 expect(errors).toEqual([]);
});
