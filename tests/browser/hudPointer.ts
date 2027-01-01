import type {Page} from '@playwright/test';

/** Playwright exposes continuous touch contacts through Chromium's CDP.
 * WebKit can exercise the same HUD pointer capture with a mouse. */
export async function hudPointer(page:Page,browserName:string){
 const cdp=browserName==='chromium'?await page.context().newCDPSession(page):undefined;
 return {
  async down(x:number,y:number){
   if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   else{await page.mouse.move(x,y);await page.mouse.down();}
  },
  async move(x:number,y:number){
   if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y,id:1}]});
   else await page.mouse.move(x,y);
  },
  async up(){
   if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   else await page.mouse.up();
  },
  async detach(){await cdp?.detach();}
 };
}
