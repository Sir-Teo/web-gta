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
