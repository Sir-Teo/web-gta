import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('the touch HUD counts towards the balance once per game frame and shows debt with its sign',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const rolling=await page.evaluate(async()=>{
  const g=(window as any).__game,sim=g.sim,el=document.querySelector('.cash')!;
  sim.displayMoney=0;sim.money=1000000;
  const start=g.gameFrame();
  while(g.gameFrame()===start)await new Promise(requestAnimationFrame);
  return {frames:g.gameFrame()-start,shown:el.textContent,cash:sim.money};
 });
 expect(rolling.cash).toBe(1000000);
 expect(rolling.shown).toBe('$'+(12345*rolling.frames));
 const readout=page.locator('.cash');
 await expect(page.locator('.game-time')).toHaveCSS('color','rgb(255, 255, 255)');
 await page.evaluate(()=>{const s=(window as any).__game.sim;s.displayMoney=2;s.money=-5;});
 await expect(readout).toHaveText('$-5');
 await expect(readout).toHaveClass(/negative/);
 await expect(readout).toHaveCSS('color','rgb(180, 25, 29)');
 await page.evaluate(()=>(window as any).__game.sim.money=350);
 await expect(readout).toHaveText('$350');
 await expect(readout).not.toHaveClass(/negative/);
 await expect(readout).toHaveCSS('color','rgb(54, 104, 44)');
});
