import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** In the water the touch controls are the mobile ports' swimming set: Dive (the fire button, under the surface), Swim
 * (the fast stroke) and Jump; Aim, Crouch and the rest go, and Enter does too with no vehicle beside CJ. */
test.use({hasTouch:true});
test('a phone swims with Dive and Swim, and Enter shows only beside a vehicle',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded,{timeout:90000}).toBe(true);
 await endStoryMission(page);
 const controls=page.locator('.touch-controls'),enter=page.locator('.touch-button.enter');
 // Grove Street starts beside the Greenwood.
 await expect(enter).toBeVisible({timeout:10000});
 await page.evaluate(()=>(window as any).__game.placePlayer(2600,2,2600));
 await expect.poll(async()=>(await state()).player.swimming,{timeout:60000}).toBe(true);
 await expect(controls).toHaveAttribute('data-mode','swim');
 await expect(page.getByRole('button',{name:'Dive',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Swim',exact:true})).toBeVisible();
 await expect(page.locator('.touch-button.aim')).toBeHidden();await expect(page.locator('.touch-button.crouch:not([hidden])')).toHaveCount(0);
 await expect(enter).toBeHidden();
 // The swimming lesson and Amphibious Assault show the widgets the player can actually press.
 const help=page.locator('.help-box');
 for(const [key,label,art] of [['WZI2_A1','Swim','hud_swim'],['WZI2_A5','Dive','hud_dive'],['WZI2_A6','Swim','hud_swim']]){
  await page.evaluate(key=>{const game=(window as any).__game.missionForProfiling().runtime.game;game.help.set(key,false,true,false,game.messages);},key);
  await expect(page.getByRole('button',{name:label,exact:true}).locator('.widget-art')).toHaveAttribute('data-art',art);
  await expect(help.locator('.help-key')).toHaveText(label.toUpperCase());
  await expect(help.locator('.widget-art')).toHaveAttribute('data-art',art);
 }
 // Dive takes CJ under.
 const dive=page.getByRole('button',{name:'Dive',exact:true}),box=(await dive.boundingBox())!;
 const send=(type:string)=>page.evaluate(({type,x,y})=>[...document.querySelectorAll<HTMLButtonElement>('.touch-buttons button')].find(b=>b.getAttribute('aria-label')==='Dive'&&!b.hidden)!.dispatchEvent(new PointerEvent(type,{pointerId:41,pointerType:'touch',clientX:x,clientY:y,bubbles:true,cancelable:true})),{type,x:box.x+box.width/2,y:box.y+box.height/2});
 const surface=(await state()).player.position.y;
 await send('pointerdown');await page.waitForTimeout(400);await send('pointerup');
 await expect.poll(async()=>(await state()).player.position.y,{timeout:10000}).toBeLessThan(surface-.5);
 expect(errors).toEqual([]);
});

test('a paired tablet mouse dives while the touch buttons are hidden',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.placePlayer(2600,2,2600));
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.fadeAlpha===0&&!s.terrainHold&&s.following.pending===null&&s.player.swimming&&s.player.swimState===0;
 });
 const controls=page.locator('.touch-controls');
 await expect(controls).toHaveAttribute('data-mode','swim');
 await page.keyboard.press('KeyA');
 await expect(controls).toHaveClass(/keys/);
 const viewport=page.viewportSize()!;
 await page.mouse.click(viewport.width/2,viewport.height/2);
 // Amphibious Assault recognizes the dive when GET_CHAR_SWIM_STATE reaches 4.
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().player.swimState),{timeout:10000}).toBe(4);
});
