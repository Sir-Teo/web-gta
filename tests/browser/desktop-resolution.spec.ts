import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a desktop falling behind draws fewer pixels, and its Display setting takes them back and is kept',async({page})=>{
 test.setTimeout(90000);
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{value:false}));
 await page.goto('/');
 const start=page.getByRole('button',{name:'Explore San Andreas',exact:true});
 await expect(start).toBeEnabled({timeout:60000});
 // One slow window on demand, whatever this machine manages.
 await page.evaluate(async()=>{
  const {DynamicResolution}=await import('/src/core/dynamicResolution.ts' as string);
  DynamicResolution.prototype.frame=function(_now:number,playing:boolean){
   if(playing&&(window as any).slowWindow){(window as any).slowWindow=false;this.level=1;return this.scale;}
  };
 });
 const ratio=()=>page.evaluate(()=>(window as any).__game.render().renderer.getPixelRatio());
 await start.click();await endStoryMission(page);
 expect(await ratio()).toBe(1);
 await page.evaluate(()=>{(window as any).slowWindow=true;});
 await expect.poll(ratio).toBe(.85);
 await page.evaluate(()=>(window as any).__game.setPaused?.(true));
 if(!await page.locator('#display').isVisible())await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Display',exact:true}).click();
 const adaptive=page.locator('#display-dynamic-resolution');
 await expect(adaptive).toBeChecked();await adaptive.uncheck();
 await expect.poll(ratio).toBe(1);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('grove-display-v1')!))).toMatchObject({dynamicResolution:false,frameLimiter:true});
});

test.describe('a dense desktop screen',()=>{
 test.use({viewport:{width:640,height:360},deviceScaleFactor:2});
 test('is drawn at its own density, follows the window to another screen, and keeps the setting',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  const start=page.getByRole('button',{name:'Explore San Andreas',exact:true});
  await expect(start).toBeEnabled({timeout:60000});
  const drawn=()=>page.evaluate(()=>{const {renderer}=(window as any).__game.render(),gl=renderer.getContext();return [renderer.getPixelRatio(),gl.drawingBufferWidth,gl.drawingBufferHeight];});
  expect(await drawn()).toEqual([2,1280,720]);
  await start.click();await endStoryMission(page);
  expect(await drawn()).toEqual([2,1280,720]);
  // The window dragged to an ordinary screen and back: the page's size is the same, only the density changes.
  const cdp=await page.context().newCDPSession(page),density=(deviceScaleFactor:number)=>cdp.send('Emulation.setDeviceMetricsOverride',{width:640,height:360,deviceScaleFactor,mobile:false});
  await density(1);await expect.poll(drawn).toEqual([1,640,360]);
  await density(1.5);await expect.poll(drawn).toEqual([1.5,960,540]);
  await density(2);await expect.poll(drawn).toEqual([2,1280,720]);
  if(!await page.locator('#display').isVisible())await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Display',exact:true}).click();
  const resolution=page.getByLabel('Screen resolution',{exact:true});
  await expect(resolution).toHaveValue('high');await resolution.selectOption('standard');
  await expect.poll(drawn).toEqual([1,640,360]);
  await page.reload();await expect(start).toBeEnabled({timeout:60000});
  expect(await drawn()).toEqual([1,640,360]);
 });
});

test('the goggles\' grain keeps its size on the screen at every resolution',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 const start=page.getByRole('button',{name:'Explore San Andreas',exact:true});
 await expect(start).toBeEnabled({timeout:60000});await start.click();await endStoryMission(page);
 const look=(ratio:number)=>page.evaluate(async ratio=>{
  const g=(window as any).__game,r=g.render(),frame=()=>new Promise(done=>requestAnimationFrame(done));
  r.setPixelRatio(ratio);
  const grain=r.scene.getObjectByName('Native night vision grain');
  g.weapons().vision='nightvision';
  const drawn=r.renderer.info.render.frame;for(let i=0;i<600&&r.renderer.info.render.frame<drawn+3;i++)await frame();
  const out={grain:grain.material.uniforms.uvScale.value.toArray(),size:r.screenSize.toArray()};
  g.weapons().vision=null;r.setPixelRatio(1);return out;
 },ratio);
 const one=await look(1);expect(one.grain[0]).toBeCloseTo(1.5*one.size[0]/640,5);
 expect(await look(2)).toEqual(one);expect(await look(.6)).toEqual(one);
});
