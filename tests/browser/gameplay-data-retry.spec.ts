import {expect,test} from '@playwright/test';
import {nativeUppercaseKey} from '../../src/engine/nativeKeyGen';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('a running mission receives stats and shop prices after both initial fetches fail',async({page})=>{
 test.setTimeout(60000);
 const attempts={'ar_stats.dat':0,'shopping.dat':0},errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{
  // Chromium logs the two deliberately aborted network requests itself.
  if(message.type()!=='error')return;
  if(message.text().startsWith('Failed to load resource')&&Object.keys(attempts).some(file=>message.location().url.endsWith('/'+file)))return;
  errors.push(message.text());
 });
 let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 for(const file of Object.keys(attempts) as (keyof typeof attempts)[]){
  await page.route('**/play/world/files/data/'+file,async route=>{
   if(++attempts[file]===1)return route.abort('connectionreset');
   await gate;
   await route.continue();
  });
 }
 try{
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await page.waitForFunction(()=>!!(window as any).__game?.missionForProfiling()?.runtime.game);
  await page.evaluate(()=>{
   const g=(window as any).__game,{stats}=g.missionForProfiling().runtime.game;
   // The food defaults equal the file values. Observe the real configuration
   // call to distinguish a successful retry from a mission running on defaults.
   const configure=stats.configureFood;
   stats.configureFood=function(values:number[]){
    configure.call(this,values);
    g.loadedStatValues=[values[11],values[58]];
    stats.configureFood=configure;
   };
  });
 }finally{release();}
 await expect.poll(()=>attempts,{timeout:10000}).toEqual({'ar_stats.dat':2,'shopping.dat':2});
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !!g.loadedStatValues&&!!g.missionForProfiling().runtime.game.shopping.lines;
 },undefined,{timeout:10000});
 const data=await page.evaluate(()=>{
  const g=(window as any).__game,shop=g.missionForProfiling().runtime.game.shopping;
  shop.loadPrices('Clothes');
  return {food:g.loadedStatValues,vest:shop.price(shop.getKey('vestblack',4))};
 });
 expect(data).toEqual({food:[20,1000],vest:10});
 expect(attempts).toEqual({'ar_stats.dat':2,'shopping.dat':2});
 expect(errors).toEqual([]);
});

test('LOAD_PRICES waits at its own instruction and reconnect preserves the purchase',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
 let requests=0,release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/play/world/files/data/shopping.dat',async route=>{
  requests++;await gate;await route.continue();
 });
 const op=(name:string)=>{const value=scmOpcode(name);return [value&255,value>>8];};
 const vest=nativeUppercaseKey('vestblack'),key=[1,vest&255,vest>>>8&255,vest>>>16&255,vest>>>24];
 // Local 0 counts entries into this thread. Local 1 receives the actual price.
 const first=[...op('ADD_VAL_TO_INT_LVAR'),3,0,0,4,1];
 const section=new TextEncoder().encode('Clothes');
 const code=[...first,...op('LOAD_PRICES'),14,section.length,...section,
  ...op('GET_PRICE_OF_ITEM'),...key,3,1,0,...op('BUY_ITEM'),...key,...op('TERMINATE_THIS_SCRIPT')];
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,t=g.priceThread;
  return {ip:t.ip,active:r.active.some((s:any)=>s.thread===t),runs:t.locals.getInt32(0,true),price:t.locals.getInt32(4,true),
   owned:r.game.shopping.purchasedKeys(),money:g.sim.money,failures:m.gaveUp.length};
 });
 try{
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await endStoryMission(page);
  expect(requests).toBe(1);
  await page.evaluate(code=>{
   const g=(window as any).__game;
   g.sim.money=100;
   g.priceThread=g.missionForProfiling().runtime.start(0,[],{space:Uint8Array.from(code)}).thread;
  },code);
  await expect.poll(sample).toEqual({ip:first.length,active:true,runs:1,price:0,owned:[],money:100,failures:0});
  expect(requests).toBe(1);
 }finally{release();}
 await expect.poll(sample).toMatchObject({active:false,runs:1,price:10,owned:[vest],money:90,failures:0});
 const before=await sample();
 await page.evaluate(async()=>{
  const g=(window as any).__game,start=g.gameFrame();
  window.dispatchEvent(new Event('online'));
  while(g.gameFrame()<start+5)await new Promise(requestAnimationFrame);
 });
 expect(await sample()).toEqual(before);
 expect(requests).toBe(1);
 expect(errors).toEqual([]);
});
