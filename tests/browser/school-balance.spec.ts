import {expect,test} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('Double-tapping and holding Gas clears the Bike School wheelie and earns the next lesson',async({page})=>{
 test.setTimeout(85000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'arrows',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.globals.setInt32(2162*4,3,true);r.loadAndLaunchMission(120);
 },STAT_CITY_UNLOCKED);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const global=(offset:number)=>r.globals.getInt32(offset,true);
  return {lesson:global(988),stage:global(1096),wheelie:r.game.wheelStats.bikeRearWheelCounter,
   y:r.world.pedPosition(1).y,record:global(8656),unlocked:global(8648),faults:g.state().subsystemFaults};
 });
 const select=page.locator('[data-code=MenuSelect]');
 await select.waitFor({state:'visible',timeout:24000});
 expect((await read()).lesson).toBe(3);
 await select.tap();
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.fleet()?.occupiedBike&&g.missionForProfiling().playerControl;},undefined,{timeout:22000});
 await expect(page.locator('.help-box')).toContainText('double-tap and hold GAS');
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
  await press(gas);
  await travel(39);
  expect((await read()).wheelie).toBe(0);
  await release();
  await press(gas);await release();await press(gas);
  await travel(70);
  expect(await read()).toMatchObject({stage:1,wheelie:expect.any(Number)});
  expect((await read()).wheelie).toBeGreaterThan(0);
  await travel(86);
  expect((await read()).stage).toBe(2);
  await release();
  await travel(109);
  await press(brake);
  await expect.poll(async()=>(await read()).record,{intervals:[50],timeout:7000}).toBeGreaterThanOrEqual(70);
 }finally{
  await release();await session.detach();
 }
 await expect.poll(read,{timeout:7000}).toMatchObject({unlocked:4,faults:[]});
});
