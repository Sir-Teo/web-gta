import {expect,test,type Page} from '@playwright/test';
import {enterPoolOpponent} from './poolSession';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

async function aim(page:Page){
 test.setTimeout(120000);
 await enterPoolOpponent(page);
 const state=()=>page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  const t=m.runtime.active.find((s:any)=>s.thread.name==='POOL2')?.thread;
  const i=(slot:number)=>t?.locals.getInt32(slot*4,true);
  return {stage:i(34),sub:i(35),ready:i(252),pull:t?.locals.getFloat32(200*4,true)};
 });
 const sprint=page.getByRole('button',{name:'Sprint',exact:true});
 await page.getByRole('button',{name:'Enter',exact:true}).tap();
 await expect.poll(state,{timeout:20000}).toMatchObject({stage:1,sub:3});
 await sprint.tap();
 await expect.poll(state,{timeout:30000}).toMatchObject({stage:5,sub:1});
 const quit=page.getByRole('button',{name:'Quit pool',exact:true});
 await expect(quit).toBeVisible();
 await expect(page.locator('.rhythm-up')).toBeHidden();
 return {state,sprint,quit};
}

test('touch aiming keeps the cue available and a drag breaks the rack',async({page})=>{
 const {state,sprint}=await aim(page);
 await sprint.tap();
 await expect.poll(state,{timeout:20000}).toMatchObject({stage:7,sub:2,ready:1});
 const positions=()=>page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  const t=m.runtime.active.find((s:any)=>s.thread.name==='POOL2').thread;
  return Array.from({length:16},(_,n)=>{
   const handle=t.locals.getInt32((82+n)*4,true);
   if(!m.runtime.game.objects.exists(handle))return;
   const {x,y}=m.runtime.game.objects.at(handle).position;
   return {x,y};
  });
 });
 const start=await positions();
 expect(start.filter(Boolean)).toHaveLength(16);
 const session=await page.context().newCDPSession(page);
 const drag=(type:'touchStart'|'touchMove'|'touchEnd',y=0)=>
  session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:480,y}]});
 await drag('touchStart',130);
 try{
  for(const y of [170,210,250,290,330])await drag('touchMove',y);
  await expect.poll(async()=>(await state()).pull).toBeGreaterThan(100);
  for(const y of [280,230,180,130,80,30])await drag('touchMove',y);
 }finally{await drag('touchEnd');}
 await expect.poll(async()=>{
  const moved=(await positions()).map((p,i)=>p&&start[i]?Math.hypot(p.x-start[i].x,p.y-start[i].y):0);
  return moved[0]>.2&&Math.max(...moved.slice(1))>.05;
 },{timeout:15000,intervals:[100]}).toBe(true);
});

test('pool distinguishes cancelling a touch, backing out of a shot and quitting the match',async({page})=>{
 const {state,sprint,quit}=await aim(page);
 const hint=page.locator('.help-box');
 await expect(hint).toContainText('X to quit');
 await page.keyboard.press('KeyF',{delay:140});
 await expect(hint).toContainText('Hold to quit');
 await page.touchscreen.tap(480,130);
 await expect(hint).toContainText('X to quit');
 const box=(await quit.boundingBox())!;
 const session=await page.context().newCDPSession(page);
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',
  touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
 try{
  // Wait longer than the keyboard hold. Touch must still wait for a release.
  const start=await page.evaluate(()=>(window as any).__game.gameTimeMs());
  await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+1200,start);
  expect((await state()).stage).toBe(5);
 }finally{await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});}
 await sprint.tap();
 await expect.poll(state,{timeout:20000}).toMatchObject({stage:7,sub:2,ready:1});
 await expect(quit).toBeHidden();
 await page.getByRole('button',{name:'Enter',exact:true}).tap();
 await expect.poll(state).toMatchObject({stage:5,sub:1});
 await quit.tap();
 await expect.poll(async()=>(await state()).stage).toBeUndefined();
 expect(await page.evaluate(()=>{const g=(window as any).__game;return [g.sim.playerFrozen,g.sim.money];})).toEqual([false,450]);
});
