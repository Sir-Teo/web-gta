import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('BCOUR delivers the three first-round BMX packages with the two throw buttons',async({page})=>{
 test.setTimeout(180000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 const {bike,before}=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  const bike=m.vehicles.create(481,{x:2514.461,y:-1674.104,z:13.25},90);
  await m.vehicles.whenSettled(bike);r.world.warpPedIntoCar(1,bike);
  const before=r.game.stats.get(154);
  r.loadAndLaunchMission(131);
  return {bike,before};
 });
 const left=page.getByRole('button',{name:'◀ Throw',exact:true}),right=page.getByRole('button',{name:'Throw ▶',exact:true});
 await expect(page.locator('.help-box')).toContainText(/◀ THROW.*THROW ▶/,{timeout:30000});
 await expect(page.getByRole('button',{name:'Bunny hop',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Fire',exact:true})).toBeHidden();
 const cdp=await page.context().newCDPSession(page);
 const state=()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,p=r.game.pads.pads[0];
  return {delivered:r.game.stats.get(154),remaining:r.globals.getInt32(33060,true),
   pad:[p.leftShoulder2,p.rightShoulder2,p.circle,p.leftShoulder1],stage:r.missionLocals.getInt32(746*4,true)};
 });
 for(let i=0;i<3;i++){
  // Stage the approach alongside each real hoop. Leave object flight, delivery,
  // the button release latch and level progression to the running mission.
  await page.evaluate(({bike,i})=>{
   const r=(window as any).__game.missionForProfiling().runtime,f=(n:number)=>r.missionLocals.getFloat32(4*(n+i),true);
   r.world.setVehicleCoordinates(bike,f(193),f(223)+(i===1?-2.5:2.5),f(253)+1.5);
   r.world.setVehicleHeading(bike,90);
  },{bike,i});
  await page.waitForFunction(i=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   return !g.state().terrainHold&&r.world.pedPosition(1).z<r.missionLocals.getFloat32(4*(253+i),true)+1;
  },i);
  if(i===0){
   const b=(await left.boundingBox())!;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:b.x+b.width/2,y:b.y+b.height/2}]});
   try{
    await expect.poll(state,{intervals:[20]}).toMatchObject({remaining:5,pad:[255,0,255,0]});
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }else await (i===1?right:left).tap();
  await expect.poll(state,{timeout:10000}).toMatchObject({delivered:before+i+1,remaining:5-i,pad:[0,0,0,0]});
 }
 await expect.poll(state).toMatchObject({stage:20});
 await expect(left).toBeHidden();await expect(right).toBeHidden();
 // On the return trip the clock shares a row with the wanted stars.
 await page.evaluate(()=>(window as any).__game.setWantedLevel(2));
 await expect(page.locator('.wanted-status')).toBeVisible();
 await expect(page.locator('.mission-timers')).toBeVisible();
 for(const [width,height] of [[844,390],[667,375],[568,320],[390,844],[320,568]]){
  await page.setViewportSize({width,height});
  if(width===390)await page.getByRole('button',{name:'Play anyway',exact:true}).tap({timeout:6000});
  await expect(page.locator('.touch-controls')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>{
   const rect=(sel:string)=>document.querySelector(sel)!.getBoundingClientRect();
   const t=rect('.mission-timers'),stars=rect('.wanted-stars');
   return t.left>=0&&t.width>0&&t.right+4<=stars.left&&stars.width>0&&stars.right<=innerWidth;
  })).toBe(true);
 }
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
