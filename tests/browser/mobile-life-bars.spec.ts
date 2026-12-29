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
 await expect(page.locator('.armour-bar i')).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(page.locator('.armour-bar')).toHaveCSS('background-color','rgb(127, 127, 127)');
});

test('surface swimming shows a full breath bar below armour without covering the radar',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const breath=page.getByRole('progressbar',{name:'Breath',exact:true});
 await expect(breath).toBeHidden();
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(24,1000);r.game.playerInfo.maxArmour=150;
  g.sim.player.armour=150;
  g.placePlayer(2600,2,2600);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return !g.state().terrainHold&&p.swimming&&p.swimState<3&&p.breath>=g.sim.playerLungCapacity();
 },undefined,{timeout:60000});
 await expect(breath).toBeVisible({timeout:4000});
 await expect(breath.locator('i')).toHaveCSS('width','131px');
 await expect(breath.locator('i')).toHaveCSS('background-color','rgb(137, 162, 192)');
 await expect(breath).toHaveCSS('background-color','rgb(68, 81, 96)');
 for(const [width,height] of [[568,320],[390,844],[844,390]]){
  await page.setViewportSize({width,height});
  await expect.poll(()=>page.evaluate(()=>{
   const rect=(name:string)=>document.querySelector(name)!.getBoundingClientRect();
   const health=rect('.health-bar'),armour=rect('.armour-bar'),air=rect('.breath-bar');
   return health.bottom<=armour.top&&armour.bottom<=air.top&&health.right===air.right
    &&armour.right===air.right&&air.width===137&&air.left>rect('.minimap-button').right;
  })).toBe(true);
 }
});
