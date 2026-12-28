import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('saving a photo briefly covers a mission instruction without restarting its clock',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0');
 await page.evaluate(async()=>{
  const path='/src/assets/gxt.ts',{loadedText}=await import(/* @vite-ignore */ path);
  loadedText().loadMissionText('INTRO1');
  const g=(window as any).__game,game=g.missionForProfiling().runtime.game;
  game.messageFormatting={on:true,margin:355,width:370};
  game.messages.clearSmallMessagesOnly();
  game.messages.addMessageJump('INTRO2J',6500,1,true,g.gameTimeMs());
 });
 const prompt=page.locator('.prompt');
 await expect(prompt).toContainText('Ryder');
 const brief=()=>prompt.evaluate(el=>{
  const g=(window as any).__game,entry=g.missionForProfiling().runtime.game.messages.briefs[0];
  return {text:el.textContent,width:el.style.width,script:el.classList.contains('script-subtitle'),
   until:g.hud().messageUntil,createdAt:entry.createdAt,visibleTime:entry.visibleTime};
 });
 const before=await brief();
 expect(before).toMatchObject({script:true,width:'57.8125%',visibleTime:6500});
 const downloaded=page.waitForEvent('download');
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  // TAKE_PHOTO 1, TERMINATE_THIS_SCRIPT
  r.start(0,[],{space:Uint8Array.of(0x1e,0x0a,4,1,0x4e,0)}).thread.run(g.gameTimeMs(),100,0);
 });
 expect((await downloaded).suggestedFilename()).toMatch(/^San-Andreas-.*\.png$/);
 await expect(prompt).toHaveText('Photo saved');
 expect(await brief()).toMatchObject({script:false,width:''});
 await expect(prompt).toHaveText(before.text!,{timeout:15000});
 expect(await brief()).toEqual(before);
 await page.waitForFunction(until=>(window as any).__game.gameTimeMs()>until+100,before.createdAt+before.visibleTime);
 await expect(prompt).not.toContainText('Ryder');
});
