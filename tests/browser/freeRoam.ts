import type {ConsoleMessage,Page} from '@playwright/test';
/** The game opens on INITIAL (the world's setup) and then INTRO, which takes CJ into the police car a few seconds in.
 * A spec about something else waits for INTRO itself, so INITIAL finishes its setup, then ends it and plays on in
 * free roam, with the screen faded back in. */
export async function endStoryMission(page:Page){
 await page.waitForFunction(()=>(window as any).__game?.missionForProfiling()?.runtime.active.some((a:any)=>a.thread.base>0&&a.thread.name==='INTRO'),undefined,{timeout:60000}).catch(()=>{});
 // Let the host observe INTRO before this test-only termination, so its opening transition is released normally.
 await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  for(const slot of [...r.active])if(slot.thread.base>0)r.terminateAllWithName(slot.thread.name);
  r.game.alreadyRunningAMissionScript=false;
  // The mission's own end clears the global DECLARE_MISSION_FLAG names; ended from here, it is cleared by hand, or
  // everything that asks "is the player on a mission" (the gyms, the shops' triggers) would still hear yes.
  if(r.game.onAMissionFlag)new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength).setUint32(r.game.onAMissionFlag,0,true);
  // The story faded the screen out (MAIN's opening DO_FADE 0 0) and turned zone names off until INTRO's end; free
  // roam comes back in at once with names on.
  // (A 0 ms fade-in never ends in CCamera::ProcessFade, so the shortest that does.)
  r.world.fade(1,1,performance.now());r.game.displayAreaName=true;
 });
}

/** An open part of Grove Street for tests that need room around the actors or car. */
export async function stageGroveStreet(page:Page){
 await page.waitForFunction(()=>(window as any).__game?.fleet());
 await page.evaluate(()=>{
  const g=(window as any).__game,fleet=g.fleet(),game=g.missionForProfiling().runtime.game;
  game.carDensityMultiplier=0;game.pedDensityMultiplier=0;
  for(const car of fleet.cars)if(!car.missionCar&&!car.occupied)fleet.removeTrafficCar(car);
  g.pedestrians().removeAllRandomPeds();
  const x=2510,z=1680,y=g.groundAt(x,z,20);
  if(y===null)throw new Error('The Grove Street fixture has no support.');
  g.placePlayer(x,y+.025,z);
 });
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
}

/** Load exterior collision at a distant doorway before the normal entry transition runs. */
export async function enterShop(page:Page,name:string){
 const warnings:string[]=[];
 const observe=(message:ConsoleMessage)=>{
  if(message.text().includes('Terrain window installed without support confirmation'))warnings.push(message.text());
 };
 page.on('console',observe);
 try{
  await page.evaluate(name=>{
   const g=(window as any).__game,door=g.entryExits().pool.find((e:any)=>e.name===name&&e.area===0);
   if(!door)throw new Error(`Missing exterior entrance for ${name}`);
   const [left,bottom,right,top]=door.rect;
   g.missionForProfiling().runtime.world.setPedCoordinates(1,(left+right)/2,(bottom+top)/2,door.entranceZ);
  },name);
  await page.waitForFunction(()=>{
   const s=(window as any).__game.state();
   return s.lighting.area!==0&&!s.entryExits.loading&&s.player.grounded;
  },undefined,{timeout:120000});
  if(warnings.length)throw new Error(warnings.join('\n'));
 }finally{page.off('console',observe);}
}
