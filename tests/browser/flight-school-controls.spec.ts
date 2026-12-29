import {expect,test,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const script=readFileSync('public/play/world/files/scripts/main.scm');
const base=readScmHeader(script).missions[83].start;

async function pilot(page:Page,model:number){
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async model=>{
  const m=(window as any).__game.missionForProfiling(),world=m.runtime.world;
  const plane=m.vehicles.create(model,{x:2510,y:-1680,z:140},0);
  await m.vehicles.whenSettled(plane);
  world.freezeVehiclePosition(plane,true);
  world.warpPedIntoCar(1,plane);
  world.loadMissionText('DSERT5');
 },model);
 await expect(page.locator('.touch-controls')).toHaveAttribute('data-mode','aircraft');
 // Run the lesson's PRINT or PRINT_NOW, including its original key and duration.
 return async(at:number,text:RegExp)=>{
  await page.evaluate(bytes=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   r.game.messages.clearSmallMessagesOnly();
   r.start(0,[],{space:Uint8Array.of(...bytes,0x4e,0)});
  },[...script.subarray(base+at,base+at+16)]);
  await expect(page.locator('.prompt')).toContainText(text);
 };
}

test('the Rustler lessons name the yoke and flight controls with road arrows selected',async({page})=>{
 test.setTimeout(90000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'arrows',steeringChosen:true})));
 const lesson=await pilot(page,476);
 await lesson(4142,/THRUST.*runway/);
 await lesson(4501,/GEAR.*retract/);
 await expect(page.getByRole('button',{name:'Gear',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Mission',exact:true})).toBeHidden();
 await lesson(6132,/SLOW.*descends/);
 await lesson(7802,/STICK DOWN.*STICK LEFT/);
 await expect(page.locator('.touch-stick-zone')).toBeVisible();
});

test('the Hunter lessons identify hover, guns and rockets on touch and keyboard',async({page})=>{
 test.setTimeout(90000);
 const lesson=await pilot(page,425);
 await lesson(12266,/BRAKE.*auto-level/);
 await expect(page.getByRole('button',{name:'Brake',exact:true})).toBeVisible();
 await lesson(13457,/ROCKET.*rockets.*FIRE.*guns/);
 await expect(page.getByRole('button',{name:'Rocket',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Fire',exact:true})).toBeVisible();
 await page.keyboard.press('KeyA');
 await expect(page.locator('.prompt')).toContainText(/LEFT CTRL.*guns.* B .*rockets/);
});
