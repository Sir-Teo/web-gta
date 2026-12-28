import {expect,type Page} from '@playwright/test';

// A mobile tab can be killed immediately after the hidden event. Read
// slot 9 synchronously, before showing the page or doing a real reload.
export async function suspend(page:Page){
 const record=await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
  try{
   document.dispatchEvent(new Event('visibilitychange'));
   return localStorage.getItem('web-gta.progress.v1.slot9');
  }finally{
   Reflect.deleteProperty(document,'hidden');
   Reflect.deleteProperty(document,'visibilityState');
   document.dispatchEvent(new Event('visibilitychange'));
  }
 });
 expect(await page.evaluate(()=>(window as any).__game.state().paused)).toBe(true);
 return record;
}
