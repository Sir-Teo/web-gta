import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('the mobile HUD grows both bars with their own stats without healing the player',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const hp=document.querySelector<HTMLElement>('.health-bar')!,armour=document.querySelector<HTMLElement>('.armour-bar')!;
  return {hp:g.sim.player.health,max:r.game.playerInfo.maxHealth,stat:r.game.stats.get(24),
   value:hp.getAttribute('aria-valuenow'),limit:hp.getAttribute('aria-valuemax'),
   width:hp.style.width,armour:armour.style.width,fill:parseFloat(hp.querySelector('i')!.style.width)};
 });
 await expect.poll(read).toMatchObject({stat:569,max:125,width:'78px',armour:'91px',limit:'125'});
 const before=await read();
 expect(before.hp).toBeGreaterThanOrEqual(125);
 expect(before.value).toBe('125');
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.sim.player.health=110;g.sim.player.armour=75;
  r.game.stats.set(24,1000);r.game.playerInfo.maxArmour=150;
 });
 await expect.poll(read).toMatchObject({hp:110,stat:1000,max:220,width:'137px',armour:'137px',fill:50,limit:'220',value:'110'});
 await expect(page.locator('.armour-bar')).toBeVisible();
 expect(await page.locator('.armour-bar i').evaluate(e=>e.style.width)).toBe('50%');
});
