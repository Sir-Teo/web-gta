import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('holding the Hydra Rocket button fires one pair until a fresh touch',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),world=m.runtime.world;
  const jet=m.vehicles.create(520,{x:2510,y:-1680,z:140},0);
  await m.vehicles.whenSettled(jet);
  world.freezeVehiclePosition(jet,true);
  world.warpPedIntoCar(1,jet);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.fleet().occupiedPlane?.modelId===520&&!g.state().terrainHold&&g.gameTimeMs()>500;
 });
 const rocket=page.locator('.touch-controls').getByRole('button',{name:'Rocket',exact:true});
 await expect(rocket).toBeVisible();
 const control=(enabled:boolean)=>page.evaluate(value=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,value),enabled);
 const cdp=await page.context().newCDPSession(page);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),jet=g.fleet().occupiedPlane;
  const rounds=w.projectiles.filter((p:any)=>p.owner===jet.body.handle&&p.kind==='rocket'&&p.weapon===35);
  return {ms:g.gameTimeMs() as number,shots:w.aircraftShots as number,ids:rounds.map((p:any)=>p.id) as number[]};
 });
 const samples=[];
 for(const id of [1,2]){
  const before=await read(),box=(await rocket.boundingBox())!;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id,x:box.x+box.width/2,y:box.y+box.height/2}]});
  try{
   await expect.poll(async()=>(await read()).shots).toBe(before.shots+1);
   const press=await read();
   expect(press.ids.filter(n=>!before.ids.includes(n))).toHaveLength(2);
   // Two full 500 ms cooldowns elapse while the same finger stays down.
   await page.waitForFunction(ms=>(window as any).__game.gameTimeMs()>ms+1100,press.ms);
   await expect(rocket).toHaveClass(/\bon\b/);
   const held=await read();
   expect(held.shots).toBe(press.shots);
   if(id===1){
    // A script taking control must cancel this finger even if it hands
    // control back before the pilot releases the screen.
    await control(false);
    await expect(rocket).toBeHidden();
    await expect(page.getByRole('button',{name:'Thrust',exact:true})).toBeVisible();
    await control(true);
    await expect(rocket).toBeVisible();
    await expect(rocket).not.toHaveClass(/\bon\b/);
    expect((await read()).shots).toBe(held.shots);
   }
   samples.push({before,press,held});
  }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  await expect(rocket).not.toHaveClass(/\bon\b/);
 }
 await info.attach('rocket-presses.json',{body:JSON.stringify(samples),contentType:'application/json'});
 expect(samples[1].held.shots-samples[0].before.shots).toBe(2);
});
