import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** CWorld::ClearExcitingStuffFromArea (the script's CLEAR_AREA) calls CFireManager::ExtinguishPoint at the script's
 * point: a molotov's fire burning there goes out. */
test('clearing an area puts out the fires burning in it',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 // A world fire (native axes) ten units from CJ.
 const at=await page.evaluate(()=>{const g=(window as any).__game,w=g.weapons(),p=g.sim.player.position,n={x:p.x+10,y:-p.z,z:p.y};
  w.fires.startFire(n,60000,0,{nowMs:w.nowMs,random:Math.random});return n;});
 expect(await page.evaluate(()=>(window as any).__game.weapons().fires.active.length)).toBeGreaterThan(0);
 // The host's clear-area at that script point (native axes, as the script gives it).
 await page.evaluate(n=>(window as any).__game.missionForProfiling().world.clearArea(n,5),at);
 expect(await page.evaluate(n=>(window as any).__game.weapons().fires.active.filter((f:any)=>Math.hypot(f.position.x-n.x,f.position.y-n.y)<5).length,at)).toBe(0);
 expect(errors).toEqual([]);
});

test('a flamethrower shot ignites dry ground once per cell and updates fires started',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),p=g.sim.playerBody.translation();
  const stats=g.missionForProfiling().runtime.game.stats,before=stats.get(216);
  const random=Math.random;
  try{
   // Select the Android flame branch and place both shots 5 m ahead.
   Math.random=()=>.6;
   for(let i=0;i<2;i++)w.pedAreaShot(37,p,{x:p.x+8,y:p.y,z:p.z},-1);
  }finally{Math.random=random;}
  const flames=w.fires.active.filter((f:any)=>!f.firstGeneration&&!f.script&&Math.abs(f.position.x-p.x-5)<.01);
  return {count:flames.length,firesStarted:stats.get(216)-before,generations:flames[0]?.generations,drop:p.y-flames[0]?.position.z};
 });
 expect(result).toMatchObject({count:1,firesStarted:1,generations:0});
 expect(result.drop).toBeGreaterThan(0);expect(result.drop).toBeLessThan(1.8);
});

test('CLEAR_AREA and player protection cancel active explosions with independent radii',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),r=g.missionForProfiling().runtime,p=r.world.pedPosition(1);
  const near={...p,x:p.x+12},far={...p,x:p.x+32};
  const molotov=(at:any)=>g.explodeAt(at.x,at.z,-at.y,1);
  const query=(at:any)=>r.world.explosionInArea(1,{x:at.x-1,y:at.y-1,z:at.z-1},{x:at.x+1,y:at.y+1,z:at.z+1});
  molotov(near);molotov(far);
  const before=[query(near),query(far)];
  r.world.clearExcitingStuffFromArea(near,6,false);
  const cleared=[query(near),query(far)];
  w.fires.startFire(far,30000,0,{nowMs:w.nowMs,random:()=>0});
  r.world.makePlayerSafe(0,true,10);
  const safe=[query(near),query(far)],distantFire=w.fires.numFiresInRange(far,1)>0;
  r.world.makePlayerSafe(0,false,10);
  return {before,cleared,safe,distantFire};
 });
 expect(result).toEqual({before:[true,true],cleared:[false,true],safe:[false,false],distantFire:true});
});
