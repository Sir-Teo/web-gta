import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('CJ gets up directly after a pullout and a separate fall can still lead to arrest',async({page})=>{
 test.setTimeout(150000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 await expect.poll(async()=>(await state()).pedestrians?.ready,{timeout:30000}).toBe(true);
 // The Greenwood streams in after CJ lands; F does nothing until it is there.
 await expect.poll(async()=>(await state()).nativeCar!=null,{timeout:30000}).toBe(true);
 await page.keyboard.press('KeyF');
 await expect.poll(async()=>(await state()).nativeCar?.occupied,{timeout:15000}).toBe(true);
 await page.waitForTimeout(800);
 // INTRO2 protects the seated player until the end of the return drive.
 const protectedAttempt=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setPedCantBeDraggedOut(1,true);
  const started=g.dragPlayerOut(),s=g.state();
  w.setPedCantBeDraggedOut(1,false);
  return {started,phase:s.carEntry.phase,occupied:s.nativeCar.occupied};
 });
 expect(protectedAttempt).toEqual({started:false,phase:'seated',occupied:true});
 // Observe the actual handoff before a nearby officer can cause a separate fall.
 const recovery=await page.evaluate(async()=>{
  const g=(window as any).__game,car=g.carEntry(),frame=()=>new Promise(requestAnimationFrame);
  if(!g.dragPlayerOut()||car.phase!=='draggedOut')throw Error('Expected a driver pullout');
  const end=g.gameTimeMs()+7000;
  while(car.phase==='draggedOut'&&g.gameTimeMs()<end)await frame();
  const first={occupied:g.state().nativeCar.occupied,down:g.sim.knockdown,lie:g.sim.knockdownLie,
   fall:g.sim.playerSimpleFall,arrested:g.state().wanted.arrested};
  while(g.sim.knockdown>0&&g.gameTimeMs()<end)await frame();
  return {...first,recovered:g.sim.knockdown===0};
 });
 console.log('driver recovery',JSON.stringify(recovery));
 expect(recovery).toMatchObject({occupied:false,fall:false,lie:0,arrested:false,recovered:true});
 expect(recovery.down).toBeGreaterThan(0);
 // TASK_FALL_AND_GET_UP now gives the officer a real SimpleFall to act on.
 expect(await page.evaluate(async()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const {x,y,z}=g.sim.player.position;
  g.setWantedLevel(2);
  if(!await g.placeCop(x-1.5,y+.05,z))return false;
  w.givePedScriptedTask(1,{kind:'fallAndGetUp',direction:2,time:1000},0x05bb);
  return true;
 })).toBe(true);
 await expect.poll(async()=>(await state()).wanted.arrested,{timeout:8000}).toBe(true);
 await expect(page.locator('.white-middle-message')).toHaveText('busted');
 expect(errors).toEqual([]);
});
