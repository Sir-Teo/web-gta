import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('script radio preference uses the listening history from before a page reload',async({page})=>{
 test.setTimeout(120000);
 const play=async()=>{
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling()?.world.radioListenTimes()?.length===14);
 };
 await page.goto('/');
 await play();
 const start=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setRadioChannel(8);
  return {id:w.getRadioChannel(),at:g.gameTimeMs()};
 });
 expect(start.id).toBe(8);
 await page.waitForFunction(at=>(window as any).__game.gameTimeMs()>at+700,start.at);
 const elapsed=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.world.setRadioChannel(13);
  return m.world.radioListenTimes()[8];
 });
 expect(elapsed).toBeGreaterThan(0);
 await page.reload();
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).radioListenTimes);
 expect(stored[8]).toBe(elapsed);
 await play();
 const picked=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.setRadioToPlayersFavouriteStation();
  return {id:w.getRadioChannel(),times:m.world.radioListenTimes()};
 });
 expect(picked).toEqual({id:8,times:stored});
});
