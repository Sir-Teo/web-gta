import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** CStats::DisplayScriptStatUpdateMessage: a stat rising by more than 1 shows its GXT name, "+" and a bar. */
test('a stamina rise shows the stat box with its GXT name',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.missionForProfiling()?.snapshot()?.started===true,undefined,{timeout:90000});
 await endStoryMission(page);
 // Let the GXT load, then raise stamina by 5 as UpdateStatsWhenRunning's AR_STATS row would.
 await page.waitForTimeout(3000);
 // A stat box the opening script raised holds CHud's help slot (HelpMessageDisplayed) until it closes.
 await expect(page.locator('.stat-update')).toBeHidden({timeout:15000});
 await page.evaluate(()=>{const game=(window as any).__game.missionForProfiling().runtime.game;game.stats.increment(22,5);game.stats.onUpdateMessage(true,22,5);});
 const box=page.locator('.stat-update');
 await expect(box).toBeVisible();await expect(box.locator('.stat-name')).toHaveText('Stamina');await expect(box.locator('.stat-sign')).toHaveText('+');
 await page.screenshot({path:'test-results/stat-update.png'});
 await expect(box).toBeHidden({timeout:6000});
 expect(errors).toEqual([]);
});

test.describe('touch stat messages',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('keeps both gym awards, including repeated signs, until tapped or timed out',async({page})=>{
  test.setTimeout(180000);
  await page.goto('/?touch=1');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await page.waitForFunction(()=>(window as any).__game?.missionForProfiling()?.snapshot()?.started,undefined,{timeout:90000});
  await endStoryMission(page);
  await page.waitForTimeout(3000);
  const box=page.locator('.stat-update'),name=box.locator('.stat-name'),sign=box.locator('.stat-sign');
  await page.evaluate(()=>{(window as any).__game.hud().help('');});
  await page.waitForFunction(()=>{const h=(window as any).__game.hud();return h.allowHelpTap&&!h.helpShowing();});
  await page.evaluate(()=>{
   const g=(window as any).__game,stats=g.missionForProfiling().runtime.game.stats;
   g.hud().messageClock=()=>10000;
   // Every fourth qualifying GYMTREAD pulse spends fat and awards stamina in the same frame.
   stats.set(21,200);stats.set(22,180);stats.onUpdateMessage(false,21,8);stats.onUpdateMessage(true,22,4);
  });
  await expect(box).toBeVisible();await expect(name).toHaveText('Fat');await expect(sign).toHaveText('-');
  await page.waitForFunction(()=>(window as any).__game.hud().helpShowing());
  await page.evaluate(()=>{
   const stats=(window as any).__game.missionForProfiling().runtime.game.stats;
   stats.set(22,400);stats.onUpdateMessage(true,22,4);
  });
  const b=(await box.boundingBox())!;
  await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  await expect(name).toHaveText('Stamina');await expect(sign).toHaveText('+');
  expect(await box.locator('.stat-bar i').evaluate(el=>(el as HTMLElement).style.width)).toBe('40%');
  const advance=async(now:number)=>page.evaluate(async now=>{
   (window as any).__game.hud().messageClock=()=>now;
   await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
  },now);
  await advance(15000);await expect(box).toBeVisible();await expect(name).toHaveText('Stamina');
  await advance(19999);await expect(box).toBeVisible();
  await advance(20000);await expect(box).toBeHidden();
  // The displayed entry is part of the ten-slot limit. Dropping an eleventh
  // update must also leave the script's last accepted stat untouched.
  expect(await page.evaluate(()=>{
   const g=(window as any).__game,game=g.missionForProfiling().runtime.game;
   for(let i=0;i<10;i++)game.stats.onUpdateMessage(false,21,8);
   game.stats.onUpdateMessage(true,22,4);
   return game.help.statId;
  })).toBe(21);
  await expect(box).toBeVisible();
  await page.evaluate(()=>(window as any).__game.hud().help('Next instruction'));
  await expect(box).toBeHidden();await advance(26000);await expect(box).toBeHidden();
 });
});
