import {expect,type Page,type TestInfo} from '@playwright/test';
import {startAtPine} from './angelPine';

export async function startExports(page:Page){
 await startAtPine(page,13);
 await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(181,2);g.sim.money=1000;
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  r.start(0,[],{space:Uint8Array.from([...bytes.slice(1789832,1789854),...bytes.slice(1795426,1795433),...bytes.slice(1795498,1795540),0x4e,0])});
  r.world.setPedCoordinates(1,-1578.163,63.795,16.328);
 });
 await expect.poll(()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.globals.getInt32(4200,true);
 }),{timeout:15000}).toBe(402);
}

export async function confirmExport(page:Page,info:TestInfo,model:number){
 const confirm=page.getByRole('button',{name:'Confirm export',exact:true});
 const read=()=>page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  const t=m.runtime.active.find(({thread}:any)=>thread.name==='IMPEXPM').thread;
  return {stage:t.locals.getInt32(16*4,true),age:t.locals.getInt32(32*4,true),crane:m.ropes.enable};
 });
 await expect(confirm).toBeVisible({timeout:20000});
 await expect(confirm.locator('.widget-art')).toHaveAttribute('data-art','mission_start');
 const pending={stage:2,crane:[false,false,false]};
 expect(await read()).toMatchObject(pending);
 if([402,468,534,521,587].includes(model))await page.screenshot({path:info.outputPath(model+'.png')});
 if(model===402){
  // An early release is ignored. Holding through five seconds and then
  // cancelling must also leave the camera and the delivery unchanged.
  expect((await read()).age).toBeLessThan(5000);
  const pause=await page.getByRole('button',{name:'Pause',exact:true}).boundingBox();
  expect((await confirm.boundingBox())!.y).toBeGreaterThan(pause!.y+pause!.height+6);
  await confirm.tap({timeout:3000});
  const box=(await confirm.boundingBox())!,cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
  await expect.poll(async()=>(await read()).age,{timeout:12000}).toBeGreaterThan(5200);
  expect(await read()).toMatchObject(pending);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await cdp.detach();await page.waitForTimeout(300);
  expect(await read()).toMatchObject(pending);
 }else await expect.poll(async()=>(await read()).age,{timeout:12000,intervals:[250]}).toBeGreaterThan(5000);
 await confirm.tap({timeout:3000});
 await expect(confirm).toBeHidden();
 await expect.poll(read).toMatchObject({crane:[true,true,true]});
}
