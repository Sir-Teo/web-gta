import {expect,test} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('Alley Oop takes airborne pitch from the steering stick after releasing Gas',async({page})=>{
 test.setTimeout(85000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.globals.setInt32(5187*4,1,true);r.globals.setInt32(53*4,15,true);
  r.game.currentArea=3;r.world.setPedAreaVisible(1,3);
  r.world.setPedCoordinates(1,-2031.7,-116.4,1034.2);
 },STAT_CITY_UNLOCKED);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(71);});
 await page.locator('[data-code=MenuLeft]').tap({timeout:24000});
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.globals.getInt32(988,true)===15,undefined,{timeout:6000});
 await page.locator('[data-code=MenuSelect]').tap({timeout:24000});
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.fleet()?.occupied&&g.missionForProfiling().playerControl;},undefined,{timeout:22000});
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,car=g.fleet().occupied;
  return {lesson:g.missionForProfiling().runtime.globals.getInt32(988,true),model:car?.modelId,
   pitch:car?.pad.steerUpDown,gas:car?.pad.accelerate,contacts:car?.audio.contactWheels,
   turn:car?.car.body.angvel(),faults:g.state().subsystemFaults};
 });
 await expect(page.locator('.prompt')).toContainText('STICK up or down');
 expect(await read()).toMatchObject({lesson:15,model:429});
 const zone=page.locator('.touch-stick-zone'),box=(await zone.boundingBox())!;
 const finger={id:1,x:box.x+box.width*.5,y:box.y+box.height*.45},travel=Number(await zone.getAttribute('data-travel'));
 const gasBox=(await page.getByRole('button',{name:'Gas',exact:true}).boundingBox())!;
 const gas={id:2,x:gasBox.x+gasBox.width/2,y:gasBox.y+gasBox.height/2};
 const session=await page.context().newCDPSession(page);
 const send=(type:'touchStart'|'touchMove'|'touchEnd',touchPoints:typeof finger[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
 try{
  const down={...finger,y:finger.y+travel};
  await send('touchStart',[finger,gas]);await send('touchMove',[down,gas]);
  await expect.poll(read,{timeout:3000,intervals:[30]}).toMatchObject({gas:true,pitch:expect.closeTo(1,1)});
  // Lift the lesson car clear of the tarmac for a reproducible airborne input check.
  await page.evaluate(()=>{
   const body=(window as any).__game.fleet().occupied.car.body,p=body.translation();
   body.setTranslation({...p,y:p.y+25},true);body.setAngvel({x:0,y:0,z:0},true);
  });
  await expect.poll(async()=>(await read()).contacts,{timeout:1500}).toBe(0);
  const held=await read();
  expect(held.gas).toBe(true);
  expect(Math.abs(held.turn.x)).toBeLessThan(.03);
  // The car heads south, so pulling back turns it about the negative world X axis.
  await send('touchEnd',[]);await send('touchStart',[finger]);await send('touchMove',[down]);
  await expect.poll(async()=>(await read()).turn.x,{timeout:1500,intervals:[30]}).toBeLessThan(-.1);
  expect(await read()).toMatchObject({gas:false,contacts:0});
  await send('touchMove',[{...finger,y:finger.y-travel}]);
  await expect.poll(async()=>(await read()).turn.x,{timeout:1500,intervals:[30]}).toBeGreaterThan(.1);
  expect((await read()).contacts).toBe(0);
  expect((await read()).pitch).toBeLessThan(-.95);
 }finally{
  await send('touchEnd',[]);await session.detach();
 }
 expect((await read()).faults).toEqual([]);
});
