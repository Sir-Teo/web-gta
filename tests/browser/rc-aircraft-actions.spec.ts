import {readFileSync} from 'node:fs';
import {test,expect} from '@playwright/test';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const sc=readFileSync('public/play/world/files/scripts/main.scm');
for(const [id,model,key,label,helpAt,readAt] of [
 [73,464,'ZERO2','Cancel',5234,5256],
 [74,501,'ZERO4','Magnet',10165,20574],
] as const)test(key+' offers '+label+' only while the script checks Circle',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(async({model,key})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(model,{x:2510,y:-1680,z:140},0);
  await m.vehicles.whenSettled(h);
  w.freezeVehiclePosition(h,true);
  w.takeRemoteControlOfCar(0,h);
  w.setEnableRcDetonate(0);w.setEnableRcDetonateOnContact(0);
  w.loadMissionText(key);
 },{model,key});
 await expect(page.locator('.touch-controls')).toHaveAttribute('data-mode','aircraft');
 await expect(page.getByRole('button',{name:'Exit',exact:true})).toBeHidden();
 const action=page.getByRole('button',{name:label,exact:true}),help=page.locator('.help-box');
 await expect(action).toBeHidden();

 // Retain each mission's PRINT_HELP and IS_BUTTON_PRESSED. Loop on WAIT 0 until the button is accepted.
 const base=readScmHeader(sc).missions[id].start;
 const code=[...sc.subarray(base+helpAt,base+helpAt+11),1,0,4,0,0xd6,0,4,0,
  ...sc.subarray(base+readAt,base+readAt+6),0x4d,0,1,11,0,0,0,0x4e,0];
 const start=()=>page.evaluate(code=>{
  const g=(window as any).__game;
  g.rcProbe=g.missionForProfiling().runtime.start(0,[],{space:Uint8Array.from(code)}).thread;
 },code);
 const accepted=()=>page.evaluate(()=>(window as any).__game.rcProbe.terminated);
 await start();
 await expect(help).toContainText('Tap '+label.toUpperCase());
 await action.tap();
 await expect.poll(accepted).toBe(true);
 await expect(action).toBeHidden();

 await start();
 await expect(action).toBeVisible();
 await page.keyboard.press('KeyA');
 await expect(help).toContainText(id===73?'Press B':'LEFT MOUSE');
 await page.mouse.click(422,195);
 if(id===73){
  await expect.poll(()=>page.evaluate(()=>(window as any).__game.weapons().aircraftShots)).toBeGreaterThan(0);
  expect(await accepted()).toBe(false);
  await page.keyboard.press('KeyB');
 }
 await expect.poll(accepted).toBe(true);
});
