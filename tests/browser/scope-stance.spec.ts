import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const touch of [false,true])test.describe(touch?'Touch':'Desktop',()=>{
 test.use({hasTouch:touch,viewport:{width:1024,height:768}});
 test('scope entry rechecks a crouch for the sniper, camera and country rifle',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  page.setDefaultTimeout(10000);
  const crouch=page.getByRole('button',{name:'Crouch',exact:true}),aim=page.getByRole('button',{name:'Aim',exact:true});
  const crouched=()=>page.evaluate(()=>(window as any).__game.sim.player.crouched as boolean);
  const advance=async()=>{
   const until=await page.evaluate(()=>(window as any).__game.gameTimeMs()+100);
   await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t,until);
  };
  const cases:[number,string,boolean][]=[[34,'sniper',touch],[43,'camera',touch],[33,'m16',touch]];
  // A paired keyboard is a HID even on a touch-capable tablet.
  if(touch)cases.push([34,'sniper',false]);
  for(const [id,mode,finger] of cases){
   const toggle=()=>finger?crouch.tap():page.keyboard.press('KeyC');
   await page.keyboard.press('Backquote');
   const weapon=page.locator(`[data-weapon="${id}"]`);
   if(finger)await weapon.tap();
   else await weapon.click();
   await page.waitForFunction(id=>{
    const g=(window as any).__game;
    return g.weapons().ready&&g.weapons().inventory.selected===id&&g.sim.player.grounded&&!g.state().terrainHold;
   },id);
   await toggle();
   await expect.poll(crouched).toBe(true);
   if(finger)await aim.tap();
   else{
    await page.mouse.move(640,350);
    await page.mouse.down({button:'right'});
   }
   await page.waitForFunction(mode=>{
    const r=(window as any).__game.render();
    return r.firstPerson===mode&&r.firstPersonReady;
   },mode);
   await advance();
   const keep=!finger||id===33;
   expect(await crouched(),mode).toBe(keep);
   if(finger)await expect(crouch).toHaveAttribute('aria-pressed',String(keep));
   // A new duck request in the same view obeys the same eligibility check.
   await toggle();
   await advance();
   expect(await crouched(),mode).toBe(false);
   if(touch&&!finger){
    // The play area is covered by two touch surfaces. Zoom over the look
    // region and click over the stick while the right button stays down.
    await page.mouse.wheel(0,-120);
    await page.waitForFunction(()=>(window as any).__game.render().fov<70);
    await advance();
    const shots=await page.evaluate(()=>(window as any).__game.weapons().inventory.shots);
    await page.mouse.click(120,620);
    await page.waitForFunction(n=>(window as any).__game.weapons().inventory.shots===n+1,shots);
   }
   if(finger)await aim.tap();
   else await page.mouse.up({button:'right'});
   await page.waitForFunction(()=>!(window as any).__game.render().firstPerson);
  }
 });
});
