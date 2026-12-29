import {expect,test} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
for(const side of ['left','right'])test('Bike School completes a touch 360 steering '+side,async({page})=>{
 test.setTimeout(85000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'arrows',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.globals.setInt32(2162*4,1,true);r.loadAndLaunchMission(120);
 },STAT_CITY_UNLOCKED);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const global=(offset:number)=>r.globals.getInt32(offset,true);
  return {turn:global(1096),score:global(1084),unlocked:global(8648),faults:g.state().subsystemFaults};
 });
 await page.locator('[data-code=MenuSelect]').tap({timeout:24000});
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.fleet()?.occupiedBike&&g.missionForProfiling().playerControl;},undefined,{timeout:22000});
 const session=await page.context().newCDPSession(page);
 const center=async(name:string,id:number)=>{
  const box=(await page.getByRole('button',{name,exact:true}).boundingBox({timeout:6500}))!;
  return {id,x:box.x+box.width/2,y:box.y+box.height/2};
 };
 const hold=await center('H-brake',1),steer=await center('Steer '+side,2);
 try{
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[hold]});
  await expect(page.locator('.help-box')).toContainText('steer left or right');
  await page.waitForFunction(()=>{
   const b=(window as any).__game.fleet().occupiedBike;
   return b?.pedalPressures.accelerate===1&&b.pedalPressures.reverse===1&&!b.brake;
  },undefined,{timeout:4000});
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[hold,steer]});
  await expect.poll(async()=>(await read()).turn,{timeout:18000,intervals:[50]}).toBe(4);
 }finally{
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await session.detach();
 }
 await expect.poll(read,{timeout:9000}).toMatchObject({unlocked:2,faults:[]});
 expect((await read()).score).toBeGreaterThanOrEqual(70);
});

for(const pedals of [['Gas','Brake'],['H-brake']])test('Driving School scores the touch 360 when the car settles and unlocks the 180 with '+pedals.join(' and '),async({page})=>{
 test.setTimeout(85000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'arrows',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);
  r.globals.setInt32(5187*4,1,true);r.globals.setInt32(53*4,1,true);
  r.game.currentArea=3;r.world.setPedAreaVisible(1,3);
  r.world.setPedCoordinates(1,-2031.7,-116.4,1034.2);
 },STAT_CITY_UNLOCKED);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(71);});
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const at=(n:number)=>r.globals.getInt32(n*4,true);
  return {lesson:at(247),turn:at(274),grade:at(271),unlocked:at(53),control:m.playerControl,faults:g.state().subsystemFaults};
 });
 await page.locator('[data-code=MenuSelect]').tap({timeout:24000});
 await expect.poll(read,{timeout:22000}).toMatchObject({lesson:1,control:true,unlocked:1});
 const fingers=await Promise.all([...pedals,'Steer right'].map(async(name,index)=>{
  const box=(await page.getByRole('button',{name,exact:true}).boundingBox({timeout:6500}))!;
  return {id:index+1,x:box.x+box.width/2,y:box.y+box.height/2};
 }));
 const session=await page.context().newCDPSession(page);
 try{
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers});
  await expect.poll(async()=>(await read()).turn,{timeout:19000,intervals:[50]}).toBe(4);
 }finally{
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await session.detach();
 }
 await expect.poll(read,{timeout:9000}).toMatchObject({unlocked:2,control:false,faults:[]});
 expect((await read()).grade).toBeGreaterThanOrEqual(70);
});
