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
   const at=flares[0]?.position;
   const light=at&&g.render().pointLights.lights.find((l:any)=>l.radius===32&&
    Math.hypot(l.position[0]-at.x,l.position[1]+at.z,l.position[2]-at.y)<.001);
   return {active:p?.modelId===520,vtol:p?.vtol,flares:flares.length,now:g.gameTimeMs(),hp:p?.health,light:light?.color};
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
  await expect.poll(async()=>(await read()).light).toBeDefined();
  const {light}=await read();
  expect(light).toEqual([light[0],light[0],light[0]]);
  expect(light[0]).toBeGreaterThanOrEqual(.5);expect(light[0]).toBeLessThan(1);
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

test('a nearby guided missile triggers a radar trace, lock warning and automatic Hydra flare',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 await page.keyboard.press('KeyM');
 await page.getByLabel('Aircraft',{exact:true}).selectOption('520');
 await page.getByRole('button',{name:'Fly from Verdant Meadows',exact:true}).click();
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.fleet()?.occupiedPlane?.modelId===520&&g.weapons().nowMs>2100;
 });
 const probe=await page.evaluateHandle(()=>{
  const g=(window as any).__game,w=g.weapons(),plane=g.fleet().occupiedPlane,at=plane.body.translation();
  const warning=w.onMissileLock,blips=w.missileBlips.bind(w);
  const state={warning:false,red:false};
  w.onMissileLock=()=>{warning();state.warning=true;};
  w.missileBlips=(y:number)=>{
   const traces=blips(y);
   if(traces.some((b:any)=>b.colour==='#f00'&&b.size===1))state.red=true;
   return traces;
  };
  w.launchHeatSeeker({x:at.x,y:at.y+4,z:at.z+35},{x:0,y:0,z:-1},plane.body.handle);
  return {state,count:()=>w.projectiles.filter((p:any)=>p.weapon===58&&p.owner===plane.body.handle).length};
 });
 await page.waitForFunction(q=>q.state.red&&q.state.warning&&q.count()>0,probe,{timeout:15000});
 expect(await probe.evaluate(q=>q.count())).toBe(1);
 expect(errors).toEqual([]);
});
