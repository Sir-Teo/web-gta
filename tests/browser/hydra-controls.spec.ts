import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const touch of [false,true])test.describe(touch?'Touch':'Keyboard',()=>{
 test.use({hasTouch:touch});
 test('Hydra can deploy flares and change nozzle mode',async({page},info)=>{
  test.setTimeout(120000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(touch?'/?touch=1':'/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded,undefined,{timeout:60000});
  await endStoryMission(page);
  await page.keyboard.press('KeyM');
  await page.getByLabel('Aircraft',{exact:true}).selectOption('520');
  await page.getByRole('button',{name:'Fly from Verdant Meadows',exact:true}).click();
  const read=()=>page.evaluate(()=>{
   const g=(window as any).__game,p=g.fleet()?.occupiedPlane;
   const flares=g.weapons().projectiles.filter((f:any)=>f.weapon===58&&f.owner===p?.body.handle);
   return {active:p?.modelId===520,vtol:p?.vtol,flares:flares.length,now:g.gameTimeMs(),hp:p?.health};
  });
  await expect.poll(async()=>(await read()).active,{timeout:30000}).toBe(true);
  await expect.poll(async()=>(await read()).now).toBeGreaterThan(2100);
  const initial=await read();
  if(touch){
   await page.touchscreen.tap(125,240);
   const controls=page.locator('.touch-controls');
   const button=(name:string)=>controls.getByRole('button',{name,exact:true});
   await expect(button('Aim')).toBeVisible();
   await button('VTOL').tap();await button('Flare').tap();await button('Flare').tap();
  }else{
   await expect(page.locator('.flight-instruments')).toContainText('Space brake');
   await page.keyboard.press('KeyT');await page.keyboard.press('KeyU');await page.keyboard.press('KeyU');
  }
  await expect.poll(read).toMatchObject({active:true,vtol:!initial.vtol,flares:1,hp:initial.hp});
  await page.screenshot({path:info.outputPath('flare.png')});
  expect(errors).toEqual([]);
 });
});

test('a parked Hydra lifts vertically under immediate throttle',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 await page.keyboard.press('KeyM');
 await page.getByLabel('Aircraft',{exact:true}).selectOption('520');
 await page.getByRole('button',{name:'Fly from Verdant Meadows',exact:true}).click();
 await page.waitForFunction(()=>(window as any).__game.fleet()?.occupiedPlane?.modelId===520,undefined,{timeout:30000});
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,p=g.fleet().occupiedPlane;
  return {...p.body.translation(),time:g.gameTimeMs(),nozzle:p.nozzle,vtol:p.vtol,ground:p.grounded};
 });
 const start=await sample();
 await page.keyboard.down('KeyW');
 try{await page.waitForFunction(time=>(window as any).__game.gameTimeMs()>time+3000,start.time);}
 finally{await page.keyboard.up('KeyW');}
 const lifted=await sample();
 expect(Math.hypot(lifted.x-start.x,lifted.z-start.z)).toBeLessThan(3);
 expect(lifted.y-start.y).toBeGreaterThan(1);
 expect(lifted).toMatchObject({ground:false,vtol:true,nozzle:5000});
});
