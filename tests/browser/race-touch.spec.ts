import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {visitTournament} from './visitTournament';
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('touch tournament picker',async({page},info)=>{
 test.setTimeout(90000);

 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 const {pt}=await visitTournament(page,0);
 const button=(name:string)=>page.locator('[data-code="Menu'+name+'"]');
 const selection=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.globals.getInt32(1408,true));
 await expect(button('Select')).toBeVisible({timeout:15000});
 await expect(page.locator('.rhythm-up')).toBeHidden();
 await expect(button('Up')).toBeHidden();
 await button('Left').tap();
 await expect.poll(selection).toBe(8);
 await button('Right').tap();
 await expect.poll(selection).toBe(0);
 await page.screenshot({path:info.outputPath('mobile.png')});
 await button('Back').tap();
 await expect(button('Select')).toBeHidden();
 await expect(button('Right')).toBeHidden();
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling();
  return m.playerControl&&!m.runtime.game.alreadyRunningAMissionScript&&!m.runtime.world.isFading();
 });
 const pos=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedPosition(1));
 expect(pos.y).toBeCloseTo(pt[1]+4,0);
 await page.evaluate(pt=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,...pt),pt);
 await button('Right').tap();
 await expect.poll(selection).toBe(1);
 await button('Select').tap();
 await expect(button('Back')).toBeHidden();
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,v=w.pedVehicle(1);
  return v&&w.vehicleDriver(v)===1&&m.playerControl&&m.runtime.game.checkpoints.all.length;
 },undefined,{timeout:25000});
 await expect(button('Select')).toBeHidden();
 const health=await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  return w.vehicleHealth(w.pedVehicle(1));
 });
 expect(health).toBe(2200);
 expect(await selection()).toBe(1);
});
