import {readFileSync} from 'node:fs';
import {test,expect} from '@playwright/test';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('STEAL2 points to the dedicated nitrous control on the Sultan',async({page})=>{
 test.setTimeout(120000);
 const sc=readFileSync('public/play/world/files/scripts/main.scm'),base=readScmHeader(sc).missions[68].start;
 // Run the mission's ADD_VEHICLE_MOD and the nitrous PRINT_HELP together at Ganton.
 const code=[...sc.subarray(base+921,base+932),...sc.subarray(base+12962,base+12973),0x4e,0];
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.waitForFunction(()=>!!(window as any).__game.fleet()?.upgradeTables());
 await page.evaluate(async code=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const h=m.vehicles.create(560,{x:2514.461,y:-1674.104,z:13.25},90);
  await m.vehicles.whenSettled(h);
  w.warpPedIntoCar(1,h);w.loadMissionText('STEAL2');
  const t=r.start(0,[],{mission:true,space:Uint8Array.from(code)}).thread;
  t.usesMissionCleanup=false;t.locals.setInt32(35*4,h,true);
 },code);
 const help=page.locator('.help-box'),nitro=page.getByRole('button',{name:'Nitrous',exact:true});
 const bottle=()=>page.evaluate(()=>[...(window as any).__game.fleet().cars].find((c:any)=>c.occupied)?.car.nitro);
 await expect(nitro).toBeVisible();
 await expect(help).toContainText('Tap NITROUS');
 await expect.poll(bottle).toMatchObject({burning:false,boosts:2});
 await nitro.tap();
 await expect.poll(bottle).toMatchObject({burning:true,boosts:1});
 await page.keyboard.press('KeyA');
 await expect(help).toContainText('LEFT MOUSE');
});
