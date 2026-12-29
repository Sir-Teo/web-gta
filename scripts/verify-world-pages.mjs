import {chromium,expect} from '@playwright/test';
import {preview} from 'vite';
const remote=process.argv[2],server=remote?undefined:await preview({base:'/web-gta/',preview:{host:'127.0.0.1',port:5190,strictPort:true}});
const url=remote??'http://127.0.0.1:5190/web-gta/';
const executablePath=process.env.PW_CHROMIUM_EXECUTABLE;
const browser=await chromium.launch(executablePath?{executablePath}:{channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Observe actual worker messages; input and terrain requests remain entirely game-owned.
 await page.addInitScript(()=>{
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,money:123,
   savedLocation:{x:2493,y:-1660,z:13.3,heading:-Math.PI/2,timeMinutes:480}}));
  window.__productionOpeningReady=false;
  document.addEventListener('DOMContentLoaded',()=>{
   const hud=document.querySelector('.game-ui'),observer=new MutationObserver(records=>{
    if(records.some(r=>(r.oldValue??'').split(' ').includes('screen-faded'))&&!hud.classList.contains('screen-faded')){window.__productionOpeningReady=true;observer.disconnect();}
   });
   if(hud)observer.observe(hud,{attributes:true,attributeFilter:['class'],attributeOldValue:true});
  },{once:true});
  window.__worldMessages=[];const OriginalWorker=window.Worker;
  window.Worker=class extends OriginalWorker{
   regions=new Map();
   postMessage(data,...args){
    if(data?.action==='region'&&data.id>0)this.regions.set(data.id,{x:data.region.x,y:data.region.y});
    super.postMessage(data,...args);
   }
   constructor(...args){
    super(...args);
    this.addEventListener('message',({data})=>{
     if(data.type==='terrain'||data.type==='error')window.__worldMessages.push({
      type:data.type,message:data.message,followId:data.followId,center:this.regions.get(data.followId),stats:data.stats,parts:data.parts?.length,
     });
    });
   }
  };
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Start Game',exact:true}).click({timeout:120000});
 await page.getByRole('button',{name:'Load Game',exact:true}).click();
 const load=page.getByRole('dialog',{name:'Load Game',exact:true});
 await load.getByRole('button',{name:'Slot 1 Saved game',exact:true}).click();
 await load.getByRole('button',{name:'Load selected game',exact:true}).click();
 await page.waitForFunction(()=>window.__productionOpeningReady,undefined,{timeout:120000});
 await expect(page.locator('.menu-backdrop')).toBeHidden();
 await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0',{timeout:30000});
 // The spawn's full terrain can arrive on either side of the fade. Keep it as a baseline
 // and run straight west along Grove Street, independent of the renderer's frame rate.
 await page.keyboard.down('ShiftLeft');await page.keyboard.down('KeyW');
 try{
  await expect.poll(()=>page.evaluate(()=>{
   const messages=window.__worldMessages,spawn=messages.find(m=>m.center);
   if(messages.some(m=>m.type==='error'))return true; // Report the worker error below without waiting for a timeout.
   return !!spawn&&messages.some(m=>m.parts>0&&m.center?.x<=spawn.center.x-40);
  }),{timeout:120000,intervals:[1000],message:'Expected a populated terrain window at least 40 m west of spawn'}).toBe(true);
 }finally{await page.keyboard.up('KeyW');await page.keyboard.up('ShiftLeft');}
 const messages=await page.evaluate(()=>window.__worldMessages);expect(messages.filter(m=>m.type==='error')).toEqual([]);
 await page.waitForTimeout(1000);await expect(page.locator('.menu-backdrop')).not.toBeVisible();
 await page.screenshot({path:`artifacts/world-${remote?'live':'production'}.png`});
 await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Resume game',exact:true})).toBeVisible();expect(errors).toEqual([]);
 console.log(JSON.stringify({url,streamedTerrain:true,messages,errors}));
}finally{await browser.close();await server?.close();}
