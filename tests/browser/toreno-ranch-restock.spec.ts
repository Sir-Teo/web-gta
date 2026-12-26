import {expect,test} from '@playwright/test';
import {saveAtDisc} from './angelPine';
import {endStoryMission,stopDrawing} from './freeRoam';

test.use({hasTouch:true});
test('Toreno’s ranch exchanges the launcher for a minigun and restocks it after a disc save',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 const play=()=>page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await play();
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game?.sim.player.grounded);
 await stopDrawing(page);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,g=r.globals;
  // Stage the full save format and let PSAVE1 create its ranch disc.
  g.setInt32(448*4,2,true);g.setInt32(493*4,2,true);
  g.setInt32(885*4,17,true);g.setInt32(884*4,0,true);
  r.game.stats.set(181,3);
  // Use the four CREATE_PICKUP commands in Vertical Bird's success branch.
  for(const {name,parameters} of r.readMissionInstructions(103,2524040,2524140)){
   if(name!=='CREATE_PICKUP')throw Error('Unexpected ranch reward command');
   const [model,type,x,y,z,out]=parameters.map(({value}:{value:number})=>value);
   g.setInt32(out,r.game.pickups.createPickup(model,type,{x,y,z}),true);
  }
 });
 const pickup=(index:number)=>page.evaluate(i=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.game.pickups.at(r.globals.getInt32(i*4,true))?.position;
 },index);
 const moveTo=async(index:number)=>{
  const at=await pickup(index);
  await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),at);
  await page.waitForFunction(({x,y})=>{
   const g=(window as any).__game,p=g.sim.player;
   return p.grounded&&Math.hypot(p.position.x-x,p.position.z+y)<1&&g.missionForProfiling().playerControl;
  },at,{timeout:15000});
 };
 const ammo=()=>page.evaluate(()=>{
  const inventory=(window as any).__game.weapons().inventory;
  return [36,38].map(id=>{const a=inventory.ammo.get(id);return (a?.clip??0)+(a?.reserve??0);});
 });
 expect(await pickup(2875)).toEqual({x:-690,y:939,z:13.5});
 await moveTo(2874);
 await expect.poll(ammo).toEqual([3,0]);
 await moveTo(2875);
 // Both use the heavy weapon slot. Confirm the swap on foot.
 await page.keyboard.press('Tab',{delay:90});
 await expect.poll(ammo).toEqual([0,500]);
 const disc=await pickup(881);
 await saveAtDisc(page,disc);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return g.missionForProfiling().playerControl&&p.grounded&&Math.hypot(p.position.x+690,p.position.z+939)>10;
 });
 // Saving passes six hours and puts CJ beyond the regeneration radius.
 // The already-running game must provide the second pickup before a reload.
 await moveTo(2875);
 await expect.poll(ammo).toEqual([0,1000]);
 await saveAtDisc(page,disc);
 await page.reload();
 await play();
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state(),m=g?.missionForProfiling();
  return m?.snapshot().started&&m.playerControl&&s.player.grounded&&!s.terrainHold&&s.fadeAlpha===0;
 });
 await expect.poll(ammo).toEqual([0,1000]);
 expect(await pickup(2875)).toEqual({x:-690,y:939,z:13.5});
 await moveTo(2875);
 await expect.poll(ammo).toEqual([0,1500]);
});
