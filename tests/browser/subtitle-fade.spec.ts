import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('STEAL5 changes the live subtitle layer without changing the message or covering streaming notices',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 // Unmarked instructions still draw outside widescreen when spoken subtitles are disabled.
 await page.addInitScript(()=>localStorage.setItem('grove-display-v1',JSON.stringify({subtitles:false})));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 const fade=page.locator('.screen-fade'),prompt=page.locator('.prompt');
 await expect(fade).toHaveCSS('opacity','0',{timeout:30000});
 const switches=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const path='/src/assets/gxt.ts',{loadedText}=await import(/* @vite-ignore */ path);
  const script=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  loadedText().loadMissionText('INTRO1');
  r.game.messages.clearSmallMessagesOnly();
  r.game.messages.addMessageJump('INTRO2J',60000,1,true,g.gameTimeMs());
  r.world.fade(1,0,g.gameTimeMs());
  return [1802785,1803049].map(at=>Array.from(script.subarray(at,at+4)));
 });
 expect(switches).toEqual([[0x2c,10,4,0],[0x2c,10,4,1]]);
 const run=(code:number[],mission=false)=>page.evaluate(({code,mission})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.start(0,[],{space:Uint8Array.of(...code,0x4e,0),mission});
 },{code,mission});
 await expect(prompt).toContainText('Ryder');
 await expect(fade).toHaveCSS('opacity','1');await expect(fade).toHaveCSS('z-index','1');
 await expect(prompt).toHaveCSS('z-index','0');
 const deadline=()=>page.evaluate(()=>(window as any).__game.hud().messageUntil as number);
 const until=await deadline();
 const notice=await page.evaluate(()=>{
  const hud=(window as any).__game.hud(),el=document.querySelector('.prompt')!;
  hud.setLoadingNotice('Loading');
  const z=getComputedStyle(el).zIndex;
  hud.setLoadingNotice('');
  return z;
 });
 expect(notice).toBe('2');
 await run(switches[0]);
 await expect(prompt).toHaveCSS('z-index','2');await expect(prompt).toBeVisible();
 await expect(fade).toHaveCSS('opacity','1');
 const wide=(value:boolean)=>page.evaluate(value=>{(window as any).__game.missionForProfiling().runtime.game.widescreenOn=value;},value);
 await wide(true);await expect(prompt).toHaveCSS('visibility','hidden');
 await wide(false);await expect(prompt).toBeVisible();
 const white=(text:string)=>page.evaluate(text=>(window as any).__game.hud().whiteMiddleMessage(text,10000),text);
 await white('Busted');await expect(prompt).toHaveCSS('visibility','hidden');
 await white('');await expect(prompt).toBeVisible();
 await run(switches[1]);
 await expect(prompt).toHaveCSS('z-index','0');await expect(prompt).toContainText('Ryder');
 expect(await deadline()).toBe(until);
 await run(switches[0]);await expect(prompt).toHaveCSS('z-index','2');
 // TERMINATE_THIS_SCRIPT on a mission resets the shared switch even without STEAL5's explicit restore.
 await run([],true);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.drawSubtitlesBeforeFade)).toBe(true);
 expect(errors).toEqual([]);
});
