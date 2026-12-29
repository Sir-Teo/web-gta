import {readFileSync} from 'node:fs';
import {test,expect} from '@playwright/test';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('FINALEC lets CJ aim from the passenger seat and hides Exit until the script unlocks it',async({page})=>{
 test.setTimeout(120000);
 const sc=readFileSync('public/play/world/files/scripts/main.scm'),base=readScmHeader(sc).missions[112].start;
 const slice=(a:number,b:number)=>[...sc.subarray(base+a,base+b)];
 // Keep the mission flag, text, SMG grant, seat, drive-by order, controls and help from the driver change.
 const code=[...slice(36,43),...slice(58,69),...slice(14577,14589),...slice(14677,14687),
  ...slice(16097,16146),...slice(16313,16324),1,0,1,0x60,0xea,0,0,0x4e,0];
 await page.addInitScript(()=>{
  const w=window as any;
  w.pad={id:'Xbox',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[w.pad]});
 });
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(async code=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const h=m.vehicles.create(533,{x:2514.461,y:-1674.104,z:13.25},90);
  await m.vehicles.whenSettled(h);
  const sweet=m.peds.createInCar(23,'SWEET',h,'driver');
  while(!m.peds.entity(sweet)?.rider)await new Promise(requestAnimationFrame);
  const t=m.runtime.start(0,[],{mission:true,space:Uint8Array.from(code)}).thread;
  t.name='FINALEC';t.usesMissionCleanup=false;t.locals.setInt32(153*4,h,true);
 },code);
 const exit=page.getByRole('button',{name:'Exit',exact:true}),help=page.locator('.help-box');
 const ammo=()=>page.evaluate(()=>{const a=(window as any).__game.weapons().inventory.ammo.get(28);return a.clip+a.reserve;});
 const yaw=()=>page.evaluate(()=>(window as any).__game.render().yaw);
 await expect(page.locator('.weapon-crosshair')).toBeVisible();
 await expect(help).toContainText(/Swipe.*FIRE/);
 await expect(exit).toBeHidden();
 // The former steering area must now pass a left-thumb swipe to the passenger camera.
 const initial=await yaw();
 await page.evaluate(()=>{
  const surface=document.elementFromPoint(210,278)!;
  for(const [type,x] of [['pointerdown',210],['pointermove',290],['pointerup',290]] as const)
   surface.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:17,clientX:x,clientY:278,bubbles:true,cancelable:true}));
 });
 await expect.poll(async()=>Math.abs(await yaw()-initial)).toBeGreaterThan(.15);
 const before=await ammo();
 await page.getByRole('button',{name:'Fire',exact:true}).tap();
 await expect.poll(ammo).toBeLessThan(before);
 await page.evaluate(code=>{
  (window as any).__game.missionForProfiling().runtime.start(0,[],{space:Uint8Array.from(code)});
 },[...slice(57542,57549),0x4e,0]);
 await expect(exit).toBeVisible();
 const after=await yaw(),rounds=await ammo();
 await page.evaluate(()=>{
  const pad=(window as any).pad;pad.axes[2]=.7;Object.assign(pad.buttons[1],{pressed:true,value:1});
 });
 await expect(help).toContainText(/RIGHT STICK.* B /);
 await expect.poll(async()=>Math.abs(await yaw()-after)).toBeGreaterThan(.15);
 await expect.poll(ammo).toBeLessThan(rounds-1);
});
