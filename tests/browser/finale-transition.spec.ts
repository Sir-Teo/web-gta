import {test,expect} from '@playwright/test';
import {playFinaleEscape} from './finaleEscape';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

for(const retry of [false,true])test(`RIOT starts the timed escape and continues to the chase after a ${retry?'legacy retry':'campaign reload'}`,async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_FINALEB!=='1');
 test.setTimeout(170000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await playFinaleEscape(page,info,retry,errors);
});

test('FINALEB lets CJ douse the catwalk fire with the factory extinguisher',async({page})=>{
 test.skip(process.env.SWEEP_VERIFY_FINALEB!=='1');
 test.setTimeout(150000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.game.setIplGroup('crack',false);r.game.setIplGroup('carter',true);
  r.loadAndLaunchMission(111);
 },STAT_CITY_UNLOCKED);
 // Stage the two landings and stand at the actual pickup (2662584).
 const phase=(n:number)=>page.waitForFunction(n=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  if(m.runtime.game.cutscene.running)g.skipCutscene();
  return m.playerControl&&!g.state().terrainHold&&m.runtime.missionLocals.getInt32(132*4,true)===n;
 },n,{timeout:65000});
 const move=(...at:number[])=>page.evaluate(at=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,...at),at);
 await phase(1);await move(2578,-1285,1054);
 await phase(2);await move(2522,-1302,1047.5);
 await phase(3);await move(2530.228,-1302.986,1047.3);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,inv=g.weapons().inventory;
  const out=(n:number)=>r.game.fires.isExtinguished(r.missionLocals.getInt32(n*4,true)),a=inv.ammo.get(42);
  return {ammo:a.clip+a.reserve,weapon:inv.selected,near:out(62),far:out(61),grounded:g.sim.player.grounded,
   time:r.globals.getInt32(8007*4,true),health:g.sim.player.health};
 });
 await expect.poll(read).toMatchObject({ammo:99999,weapon:44,near:false,far:false,grounded:true});
 const before=await read();
 await page.mouse.wheel(0,-100);
 await expect.poll(async()=>(await read()).weapon).toBe(42);
 // Aim at the base of the nearer flame at 2529.497, -1304.791, 1048.
 // Leave the pickup, ammunition, stream, heat and script handles live.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setActiveCameraAngles(-.45,9.392-Math.PI/2));
 await page.mouse.move(400,240);
 await page.mouse.down({button:'right'});
 await page.keyboard.down('ControlLeft');
 try{
  await expect.poll(read,{timeout:10000,intervals:[150]}).toMatchObject({near:true,far:false});
 }finally{
  await page.keyboard.up('ControlLeft');await page.mouse.up({button:'right'});
 }
 const after=await read();
 expect(after.ammo).toBeLessThan(before.ammo);
 expect(after.time).toBeLessThan(before.time);
 expect(after.health).toBe(before.health);
});
