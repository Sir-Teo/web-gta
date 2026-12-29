import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('garage parole keeps the former stars flashing on the mobile game clock until expiry',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const panel=page.locator('.wanted-status'),on=panel.locator('b'),dim=panel.locator('em');
 expect(await page.evaluate(()=>(window as any).__game.setWantedLevel(3))).toBe(3);
 await expect(on).toHaveText('★★★');
 await expect(dim).toHaveText('');
 const samples=await page.evaluate(async()=>{
  const g=(window as any).__game,active=document.querySelector('.wanted-stars b')!,previous=document.querySelector('.wanted-stars em')!;
  const rows=[];
  for(const parole of [false,true]){
   if(parole)g.missionForProfiling().runtime.world.clearWantedLevelInGarage();
   const start=g.gameTimeMs();
   while(g.gameTimeMs()-start<800){
    await new Promise(requestAnimationFrame);
    const time=g.gameTimeMs();if(time===start)continue;
    const lit=parole?previous.classList.contains('lit'):getComputedStyle(active).visibility==='visible';
    rows.push({parole,time,lit});
   }
  }
  return rows;
 });
 for(const phase of [false,true]){
  const readings=samples.filter(r=>r.parole===phase);
  expect(new Set(readings.map(r=>r.lit)).size).toBe(2);
  expect(readings.find(r=>r.lit!==(r.time%350>=151))).toBeUndefined();
 }
 await expect(panel).toBeVisible();
 await expect(on).toHaveText('');
 await expect(dim).toHaveText('★★★');
 await expect(panel.locator('i')).toHaveText('★★★');
 await expect(panel).toBeHidden({timeout:45000});
});
