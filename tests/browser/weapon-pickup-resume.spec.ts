import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {suspend} from './suspendCampaign';

test('Resume keeps an emptied sawn-off pickup available for exchange without awarding the shells twice',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 const click=(name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:45000});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await click(name);
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ready=()=>page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state();
  return g?.missionForProfiling()?.playerControl&&g.gameTimeMs()>2000&&s.player.grounded&&!s.terrainHold&&!s.fadeAlpha&&!s.paused;
 },undefined,{timeout:45000});
 await ready();
 const handle=await page.evaluate(()=>{
  const {world:w,game}=(window as any).__game.missionForProfiling().runtime;
  w.givePedWeapon(1,25,4);
  return game.pickups.createPickup(350,3,w.pedPosition(1),7) as number;
 });
 expect(handle).toBeGreaterThan(0);
 const drawn=()=>page.evaluate(h=>(window as any).__game.state().pickups.scripted.find((p:any)=>p.id==='script:'+h)?.drawn,handle);
 const inspect=()=>page.evaluate(h=>{
  const {world:w,game}=(window as any).__game.missionForProfiling().runtime;
  return {...w.pedWeaponInSlot(1,3),collected:game.pickups.hasBeenCollected(h)};
 },handle);
 const prompt=/press tab to .*weapon/i;
 await expect(page.locator('.help-box')).toContainText(prompt,{timeout:10000});
 await expect.poll(drawn).toBe(true);
 // ExtractAmmoFromPickup transfers the seven shells before CJ accepts the weapon.
 const waiting={type:25,ammo:11,collected:false};
 expect(await inspect()).toMatchObject(waiting);
 const record=JSON.parse(await suspend(page)??'null');
 expect(record?.quick).toMatchObject({script:'SUSPEND',kind:2,silent:true});
 await page.reload();
 await click('Resume');
 await ready();
 await expect.poll(drawn,{timeout:10000}).toBe(true);
 // Stay over the same handle for at least two six-frame collection passes.
 const now=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()-t>500,now);
 await expect(page.locator('.help-box')).not.toContainText(prompt);
 expect(await inspect()).toMatchObject(waiting);
 await page.keyboard.press('Tab');
 await expect.poll(drawn,{timeout:10000}).toBeUndefined();
 expect(await inspect()).toMatchObject({type:26,ammo:11,collected:true});
 expect(errors).toEqual([]);
});
