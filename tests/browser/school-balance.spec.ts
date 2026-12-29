import {expect,test} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
for(const [lesson,name,hint] of [
 [3,'Wheelie','double-tap and hold GAS'],[4,'Jump & Stop',''],[5,'Stoppie','hold BRAKE'],
] as const)test('Touch Bike School unlocks the next lesson after '+name,async({page})=>{
 test.setTimeout(85000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'arrows',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(({city,lesson})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.globals.setInt32(2162*4,lesson,true);r.loadAndLaunchMission(120);
 },{city:STAT_CITY_UNLOCKED,lesson});
 const read=()=>page.evaluate(lesson=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const global=(offset:number)=>r.globals.getInt32(offset,true);
  return {lesson:global(988),stage:global(1096),wheelie:r.game.wheelStats.bikeRearWheelCounter,
   stoppie:r.game.wheelStats.bikeFrontWheelCounter,y:r.world.pedPosition(1).y,record:global(lesson===3?8656:lesson===4?8672:8660),unlocked:global(8648),faults:g.state().subsystemFaults};
 },lesson);
 const select=page.locator('[data-code=MenuSelect]');
 await select.waitFor({state:'visible',timeout:24000});
 expect((await read()).lesson).toBe(lesson);
 await select.tap();
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.fleet()?.occupiedBike&&g.missionForProfiling().playerControl;},undefined,{timeout:22000});
 if(hint)await expect(page.locator('.help-box')).toContainText(hint);
 const session=await page.context().newCDPSession(page);
 const center=async(name:string)=>{
  const box=(await page.getByRole('button',{name,exact:true}).boundingBox({timeout:6500}))!;
  return {id:1,x:box.x+box.width/2,y:box.y+box.height/2};
 };
 const gas=await center('Gas'),brake=await center('Brake'),start=await read();
 const press=(point:typeof gas)=>session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 const release=()=>session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const travel=(metres:number)=>page.waitForFunction(y=>(window as any).__game.missionForProfiling().runtime.world.pedPosition(1).y<=y,start.y-metres,{timeout:11000});
 try{
  if(lesson===3){
   await press(gas);
   await travel(39);
   expect((await read()).wheelie).toBe(0);
   await release();
   await press(gas);await release();await press(gas);
  }else if(lesson===4){
   await press(gas);
   await travel(61);
   expect(await page.evaluate(()=>(window as any).__game.fleet().occupiedBike?.airborne)).toBe(true);
  }else{
   const zone=page.locator('.touch-stick-zone.lean-only'),box=(await zone.boundingBox())!;
   const finger={id:2,x:box.x+box.width*.45,y:box.y+box.height*.2};
   const range=Number(await zone.getAttribute('data-travel'));
   const lean=async(amount:number,pedal?:typeof gas)=>{
    const pedals=pedal?[pedal]:[];
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[...pedals,finger]});
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[...pedals,{...finger,y:finger.y-range*amount}]});
   };
   // Ride tucked, then shift all the way forward. Coast on the front
   // wheel once the tail rises, keeping the left thumb forward.
   await lean(.64,gas);
   await travel(49);await release();await lean(1,brake);
   await page.waitForFunction(()=>{
    const q=(window as any).__game.fleet().occupiedBike?.body.rotation();
    return q&&2*(q.w*q.x-q.y*q.z)<-.438;
   },undefined,{timeout:4500});
   await release();await lean(1);
  }
  await travel(70);
  const middle=await read();
  if(lesson!==4){
   expect(middle.stage).toBe(1);
   expect(lesson===3?middle.wheelie:middle.stoppie).toBeGreaterThan(0);
  }
  await travel(86);
  expect((await read()).stage).toBe(2);
  if(lesson===4)await travel(111);
  await release();
  if(lesson!==4)await travel(lesson===3?109:118);
  await press(brake);
  await expect.poll(async()=>(await read()).record,{intervals:[50],timeout:7000}).toBeGreaterThanOrEqual(70);
  await release();
 }finally{
  await session.detach();
 }
 await expect.poll(read,{timeout:7000}).toMatchObject({unlocked:lesson+1,faults:[]});
});
