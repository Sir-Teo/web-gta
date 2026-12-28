import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function setup(page:Page) {
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true);
 await endStoryMission(page);
 await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0');
 return page.evaluateHandle(async()=>{
  const path='/src/assets/scm.ts',{readScmHeader,decodeScmInstructions}=await import(/* @vite-ignore */ path);
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const find=(mission:number,opcode:number,arg:number)=>{
   const {start,end}=readScmHeader(bytes).missions[mission];
   const site=decodeScmInstructions(bytes,start,end).find((i:any)=>i.opcode===opcode&&i.parameters[0].value===arg);
   if(!site)throw Error('Missing HUD command');
   const space=Uint8Array.of(...bytes.subarray(site.offset,site.end),0x4e,0);
   return ()=>r.start(0,[],{space}).thread.run(g.gameTimeMs(),100,0);
  };
  return {race:find(35,0x912,1),reset:find(35,0x912,0),force:find(122,0x9ee,1)};
 });
}

for(const touch of [false,true])test.describe(touch?'phone':'desktop',()=>{
 test.use({hasTouch:touch,viewport:touch?{width:844,height:390}:{width:1280,height:720}});
 test('CPRACE moves the current brief and restores it after a widescreen or loading interruption',async({page})=>{
  const commands=await setup(page),prompt=page.locator('.prompt');
  await page.evaluate(async()=>{
   const path='/src/assets/gxt.ts',{loadedText}=await import(/* @vite-ignore */ path);
   loadedText().loadMissionText('INTRO1');
   const g=(window as any).__game,m=g.missionForProfiling().runtime.game.messages;
   m.clearSmallMessagesOnly();m.addMessageJump('INTRO2J',60000,1,true,g.gameTimeMs());
  });
  await expect(prompt).toContainText('Ryder');
  const geometry=()=>prompt.evaluate(p=>{
   const rect=p.getBoundingClientRect(),ui=p.parentElement!.getBoundingClientRect();
   return [Math.round((rect.x-ui.x+rect.width/2)*640/ui.width),Math.round(rect.width*640/ui.width),Math.round((rect.y-ui.y)*448/ui.height)];
  });
  const original=await geometry(),formatted=[355,370,341];
  expect(original).not.toEqual(formatted);
  await commands.evaluate(c=>{c.race();});
  await expect.poll(geometry).toEqual(formatted);
  const wide=(v:boolean)=>page.evaluate(v=>{(window as any).__game.missionForProfiling().runtime.game.widescreenOn=v;},v);
  await wide(true);await expect.poll(geometry).not.toEqual(formatted);
  await wide(false);await expect.poll(geometry).toEqual(formatted);
  // The game recomputes loading state every frame. Observe the interruption in the same turn.
  const notices=await prompt.evaluate(p=>{
   const hud=(window as any).__game.hud();
   return ['setLoadingNotice','setTerrainNotice'].map(set=>{
    hud[set]('Loading');
    const state=[p.textContent,p.classList.contains('script-subtitle'),p.style.left,p.style.top,p.style.width];
    hud[set]('');
    return state;
   });
  });
  expect(notices).toEqual(Array(2).fill(['Loading',false,'','','']));
  await expect.poll(geometry).toEqual(formatted);
  await commands.evaluate(c=>{c.reset();});await expect.poll(geometry).toEqual(original);
  await commands.evaluate(c=>{c.race();});
  await page.setViewportSize(touch?{width:390,height:844}:{width:1024,height:768});
  await expect.poll(geometry).toEqual(formatted);await expect(prompt).toContainText('Ryder');
 });

 test('AMBULAN keeps a live clock and counter alongside the odd-job title but still yields to garage messages',async({page})=>{
  const commands=await setup(page),timers=page.locator('.mission-timers');
  await page.evaluate(()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime,game=r.game,t=game.onscreenTimer;
   const vars=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.length);
   // Private space at the end of the idle mission block.
   const at=vars.byteLength-8;
   game.messages.clearMessages(false);game.forceBigMessageAndCounter=false;
   vars.setInt32(at,90000,true);vars.setInt32(at+4,723,true);
   t.addClock(at,'BB_19',1);t.addCounter(at+4,0,'',0);
  });
  await expect(timers).toContainText('723');
  await expect(timers).toHaveCSS('opacity','1');
  const clock=()=>page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.length).getInt32(r.game.onscreenTimer.clock.varId,true);
  });
  const faded=await timers.evaluateHandle(box=>{
   const g=(window as any).__game;
   let partial=false;
   const observer=new MutationObserver(()=>{
    const opacity=Number(getComputedStyle(box).opacity);
    if(opacity>0&&opacity<1)partial=true;
   });
   observer.observe(box,{attributes:true,attributeFilter:['style']});
   g.missionForProfiling().runtime.game.messages.addBigMessage2('SKIP',60000,4,true,g.gameTimeMs());
   return ()=>{observer.disconnect();return partial;};
  });
  await expect(page.locator('.oddjob-title')).toBeVisible();
  await expect(timers).toBeHidden();
  expect(await faded.evaluate(stop=>stop())).toBe(touch);
  const remaining=await clock();
  await expect.poll(clock).toBeLessThan(remaining);
  await commands.evaluate(c=>{c.force();});
  await expect(timers).toBeVisible();await expect(timers).toContainText('723');
  await expect(page.locator('.oddjob-title')).toBeVisible();
  await page.evaluate(()=>{
   const g=(window as any).__game;
   g.missionForProfiling().runtime.game.garageMessage.trigger('GA_12',-1,60000,-1,g.gameTimeMs());
  });
  await expect(timers).toBeHidden();
  await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.garageMessage.end=0;});
  await expect(timers).toBeVisible();await expect(timers).toContainText('723');
  await expect(timers).toHaveCSS('opacity','1');
  await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.widescreenOn=true;});
  await expect(timers).toBeHidden();
 });
});
