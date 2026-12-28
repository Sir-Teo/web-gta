import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function showroom(page:Page,weapon:number){
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 await page.keyboard.press('Backquote');await page.locator(`[data-weapon="${weapon}"]`).click();
 await expect.poll(async()=>(await state()).weapons.ready).toBe(true);
 // Request the showroom terrain through the same placement command used by missions.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1650,1215,8));
 await expect.poll(async()=>{
  const s=await state(),p=s.player.position;
  return !s.terrainHold&&s.player.grounded&&s.player.health>0&&Math.hypot(p.x+1650,p.z+1215)<10;
 },{timeout:90000}).toBe(true);
 await expect.poll(async()=>(await page.evaluate(()=>(window as any).__game.glassNear(40).length)),{timeout:30000}).toBeGreaterThan(0);
 // Pick a ground-floor pane and a street-level stand 6 units away whose line of sight reaches that pane's collider first.
 const stand=await page.evaluate(()=>{
  const g=(window as any).__game,world=g.sim.world,RAPIER=g.RAPIER;
  const windows=g.glassNear(40).filter((w:any)=>w.position[2]<10);
  for(const w of windows){
   const c=world.getCollider(w.handle);if(!c)continue;const t=c.translation();
   // At x - 6 CJ stands on a desk. The eye ray clears the monitor but the
   // animated shotgun muzzle can hit ottos_bits before it reaches the pane.
   for(const [dx,dz] of [[6,0],[0,-6],[0,6],[-4,-4],[4,4],[-4,4],[4,-4]]){
    const x=t.x+dx,z=t.z+dz,y=g.groundAt(x,z,t.y+4);
    if(!(y>t.y-3&&y<t.y+3))continue;
    const from={x,y:y+1.2,z},dir={x:t.x-x,y:t.y-(y+1.2),z:t.z-z},l=Math.hypot(dir.x,dir.y,dir.z);
    const hit=world.castRay(new RAPIER.Ray(from,{x:dir.x/l,y:dir.y/l,z:dir.z/l}),l+1,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
    if(hit&&hit.collider.handle===w.handle)return {x,y,z,target:[t.x,t.y,t.z],handle:w.handle,model:w.model};
   }
  }
  return null;
 });
 expect(stand).not.toBeNull();
 await page.evaluate(({x,y,z,target})=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,-z,y+.05);
  g.turnPlayer(Math.atan2(target[0]-x,target[2]-z));
 },stand!);
 await expect.poll(async()=>{const s=await state();return !s.terrainHold&&s.player.grounded&&s.weapons.id===weapon;},{timeout:10000}).toBe(true);
 return {errors,stand:stand!};
}

test("bullets crack and then shatter the showroom windows of Otto's Autos into falling panes",async({page})=>{
 const {errors,stand}=await showroom(page,22);
 let cracked=0,broken=0,panes=0;
 for(let i=0;i<24&&!broken;i++){
  await page.evaluate(([x,y,z])=>(window as any).__game.fireAt(x,y,z),stand!.target);
  await page.waitForTimeout(400);
  const g=await page.evaluate(()=>(window as any).__game.glass());cracked=Math.max(cracked,g.cracked);broken=g.broken;panes=Math.max(panes,g.panes);
 }
 expect(cracked).toBeGreaterThanOrEqual(1);
 expect(broken).toBeGreaterThanOrEqual(1);
 expect(panes).toBeGreaterThan(0);
 // The broken window no longer collides or shows: its placement is gone from the glass list as an unbroken pane.
 const after=await page.evaluate(()=>(window as any).__game.glassNear(40));
 expect(after.some((w:any)=>w.state?.brokenAltogether)).toBe(true);
 await page.screenshot({path:test.info().outputPath('showroom-window.png')});
 // Panes fall and land within a few seconds.
 await expect.poll(async()=>(await page.evaluate(()=>(window as any).__game.glass().panes)),{timeout:20000}).toBe(0);
 expect(errors).toEqual([]);
});

test('a single shell breaks fresh glass at the winning pellet and plays the break at the window origin',async({page})=>{
 const {errors,stand}=await showroom(page,25);
 const shot=await page.evaluate(async({target,handle})=>{
  const g=(window as any).__game,w=g.weapons(),pane=g.glassNear(40).find((v:any)=>v.handle===handle);
  const audio='/src/audio/native/NativeCollisionAudio.ts',glass='/src/simulation/nativeGlass.ts';
  const events:any[]=[],centres:number[][]=[];
  const collision=(await import(/* @vite-ignore */ audio)).NativeCollisionAudio.prototype,report=collision.reportGlassCollisionEvent;
  const panes=(await import(/* @vite-ignore */ glass)).GlassPanes.prototype,generate=panes.generatePanesForWindow;
  const original=w.onObjectShot,spread=w.aimSpread,before={...pane.state};
  let points:any[]=[],rolls=0;
  try{
   collision.reportGlassCollisionEvent=function(...args:any[]){events.push(args);return report.apply(this,args);};
   panes.generatePanesForWindow=function(...args:any[]){centres.push(args[5]);return generate.apply(this,args);};
   w.aimSpread=(direction:any)=>direction;
   w.onObjectShot=function(...args:any[]){
    if(args[0].collider.handle!==handle)return original.apply(this,args);
    points=args[6].map((hit:any)=>hit.point);
    // The first pellet cracks it. Fail the second and break on the third.
    const draw=Math.random;
    try{
     Math.random=()=>++rolls===1?0:.6;
     return original.apply(this,args);
    }finally{Math.random=draw;}
   };
   const fired=g.fireAt(...target);
   return {before,fired,points,centres,events,origin:pane.position,glass:g.glass()};
  }finally{
   w.aimSpread=spread;w.onObjectShot=original;
   collision.reportGlassCollisionEvent=report;panes.generatePanesForWindow=generate;
  }
 },stand);
 expect(shot.fired).toBe(true);
 expect(shot.before).toEqual({hasBrokenGlass:false,brokenAltogether:false});
 expect(shot.points.length).toBeGreaterThanOrEqual(3);
 const p=shot.points[2],[x,y,z]=shot.origin;
 expect(shot.centres).toEqual([[p.x,-p.z,p.y]]);
 expect(shot.events).toEqual([['breakFast',{x,y,z}]]);
 expect(shot.glass).toEqual({cracked:0,broken:1,panes:45});
 expect(errors).toEqual([]);
});
