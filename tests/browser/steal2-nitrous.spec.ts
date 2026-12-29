import {readFileSync} from 'node:fs';
import {test,expect,type Page} from '@playwright/test';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const bottle=(page:Page)=>page.evaluate(()=>[...(window as any).__game.fleet().cars].find((c:any)=>c.occupied)?.car.nitro);
test.beforeEach(async({page})=>{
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
 await expect(page.getByRole('button',{name:'Nitrous',exact:true})).toBeVisible();
 await expect(page.locator('.help-box')).toContainText('Tap NITROUS');
 await expect.poll(()=>bottle(page)).toMatchObject({burning:false,boosts:2});
});

test('STEAL2 points to the dedicated nitrous control on the Sultan',async({page})=>{
 await page.getByRole('button',{name:'Nitrous',exact:true}).tap();
 await expect.poll(()=>bottle(page)).toMatchObject({burning:true,boosts:1});
 await page.keyboard.press('KeyA');
 await expect(page.locator('.help-box')).toContainText('LEFT MOUSE');
});

for(const source of ['mouse','ControlLeft','ControlRight'])test('STEAL2 sees a short '+source+' tap for one physics step',async({page})=>{
 const steps=await page.evaluate(source=>{
  const g=(window as any).__game,car=[...g.fleet().cars].find((c:any)=>c.occupied);
  g.setFrameLimiter(true);
  // Both edges fall between physics steps. At 30 fps two steps can run in a single draw.
  return new Promise<boolean[]>(done=>{
   const sample:boolean[]=[],before=car.beforeStep;
   car.beforeStep=function(...args:unknown[]){
    sample.push(this.pad.carGunPressed);
    if(sample.length===3){this.beforeStep=before;done(sample);}
    return before.apply(this,args);
   };
   if(source==='mouse'){
    const canvas=document.querySelector('canvas.world')!;
    for(const type of ['mousedown','mouseup'])canvas.dispatchEvent(new MouseEvent(type,{button:0,bubbles:true}));
   }else for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code:source,bubbles:true}));
  });
 },source);
 expect(steps).toEqual([true,false,false]);
 expect(await bottle(page)).toMatchObject({burning:true,boosts:1});
});

test('a held nitrous trigger waits for the driver to stop looking left',async({page})=>{
 const pad=()=>page.evaluate(()=>[...(window as any).__game.fleet().cars].find((c:any)=>c.occupied)?.pad);
 await page.keyboard.down('KeyQ');await page.keyboard.down('ControlLeft');
 await expect.poll(pad).toMatchObject({looking:true,carGun:true,carGunPressed:false});
 expect(await bottle(page)).toMatchObject({burning:false,boosts:2});
 await page.keyboard.up('KeyQ');
 await expect.poll(()=>bottle(page)).toMatchObject({burning:true,boosts:1});
 await page.keyboard.up('ControlLeft');
 await expect.poll(pad).toMatchObject({looking:false,carGun:false,carGunPressed:false});
});
