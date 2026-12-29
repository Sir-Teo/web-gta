import {expect,test} from '@playwright/test';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

// Stage access to the lessons. The original scripts handle browsing, the
// driving direction question, the vehicle handoff and leaving the school.
for(const school of [
 {id:71,name:'DSKOOL',unlock:53,lesson:247,last:14,menu:1769},
 {id:119,name:'BOAT',unlock:1962,lesson:8189,last:2,menu:1452},
 {id:120,name:'BSKOOL',unlock:2162,lesson:247,last:2,menu:789},
])test(school.name+' browses, starts and exits a lesson by touch',async({page},info)=>{
 test.setTimeout(100000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 const before=await page.evaluate(({school,city,passes})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);
  if(school.id===71){
   r.globals.setInt32(5187*4,1,true);
   r.game.currentArea=3;r.world.setPedAreaVisible(1,3);
   r.world.setPedCoordinates(1,-2031.7,-116.4,1034.2);
  }
  r.globals.setInt32(school.unlock*4,school.last,true);
  return r.game.stats.get(passes);
 },{school,city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED});
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(id=>{(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(id);},school.id);
 const state=()=>page.evaluate(({school,passes})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,t=r.active.find((a:any)=>a.thread.name===school.name)?.thread;
  return {hud:r.game.displayHud,active:!!t,ip:t&&t.ip-t.base,lesson:r.globals.getInt32(school.lesson*4,true),control:m.playerControl,
   driving:!!r.world.pedVehicle(1),passes:r.game.stats.get(passes),fade:g.state().fadeAlpha,hold:g.state().terrainHold,
   time:r.globals.getInt32(1012,true),
   gaveUp:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
 },{school,passes:STAT_MISSIONS_PASSED});
 const button=(name:string)=>page.locator('[data-code="Menu'+name+'"]');
 const ok={gaveUp:[],skipped:[],faults:[],passes:before};
 await expect.poll(state,{timeout:20000}).toMatchObject({active:true,hud:false,fade:0,hold:false,ip:school.menu,...ok});
 await expect(button('Select')).toBeVisible({timeout:8000});
 await expect(button('Back')).toBeVisible();
 await expect(page.locator('.location')).toBeHidden();
 await expect(page.locator('.rhythm-up')).toBeHidden();
 const initial=(await state()).lesson;
 await button('Right').tap();
 // Each arrow loops on WAIT until release. The lesson changes before
 // that loop ends, so wait for the selector to listen again before tapping.
 await expect.poll(state).toMatchObject({ip:school.menu,lesson:initial===1?2:1});
 await button('Left').tap();
 await expect.poll(state).toMatchObject({ip:school.menu,lesson:initial});
 if(school.id===71){
  // Android omits the paired 12/13 test in both menu directions.
  for(const [arrow,lesson] of [['Left',14],['Left',11],['Right',14],['Left',11],['Left',10],['Left',9]] as const){
   await button(arrow).tap();
   await expect.poll(state).toMatchObject({ip:school.menu,lesson});
  }
  await button('Select').tap();
  await expect(button('Select')).toBeHidden();
  await expect(button('Back')).toBeVisible();
  await page.screenshot({path:info.outputPath('course.png')});
  await button('Right').tap();
 }else{
  if(school.id===120&&initial!==2){
   await button('Right').tap();
   await expect.poll(state).toMatchObject({ip:school.menu,lesson:2});
  }
  await button('Select').tap();
 }
 const started=school.id===71?8:school.id===120?2:initial;
 await expect.poll(state,{timeout:24000}).toMatchObject({active:true,control:true,driving:true,lesson:started,...ok});
 if(school.id!==119){
  const limit=school.id===71?13000:16000;
  const {time}=await state();
  expect(time).toBeGreaterThan(limit-1800);
  expect(time).toBeLessThanOrEqual(limit);
 }
 for(const name of ['Select','Back','Left','Right'])await expect(button(name)).toBeHidden();
 await expect(page.locator('.rhythm-up')).toBeHidden();
 const choice=page.locator('button[data-steering="stick"]');
 if(await choice.isVisible())await choice.tap();
 if(school.id===119){
  // BOAT's first dynamic gate used to fall to the bottom while the
  // radar blips stayed up. Allow both markers time to settle.
  expect(started).toBe(2);
  const begin=await page.evaluate(()=>(window as any).__game.gameTimeMs());
  await page.waitForFunction(start=>(window as any).__game.gameTimeMs()-start>3200,begin);
  const immersion=await page.evaluate(()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const {min,max}=g.scriptObjectViews().modelBounds('BOUY');
   return [56,57].map(n=>{
    const marker=r.game.objects.at(r.missionLocals.getInt32(n*4,true));
    return -(marker.position.z+min.z)/(max.z-min.z);
   });
  });
  for(const fraction of immersion){
   expect(fraction).toBeGreaterThan(.1);
   expect(fraction).toBeLessThan(.5);
  }
 }
 if(school.id===120){
  // Stop short in The 180. The school should offer a retry on the
  // results screen and start another timed attempt on Select.
  const session=await page.context().newCDPSession(page);
  const hold=async(name:string,until:()=>Promise<void>)=>{
   const box=await page.getByRole('button',{name,exact:true}).boundingBox();
   if(!box)throw Error(name+' not visible');
   const touchPoints=[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}];
   await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
   try{await until();}
   finally{await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  try{
   await hold('Gas',()=>expect.poll(async()=>(await state()).time,{intervals:[50]}).toBeLessThan(15500));
   await hold('H-brake',()=>expect.poll(state).toMatchObject({control:false}));
  }finally{await session.detach();}
  await expect(button('Select')).toBeVisible({timeout:10000});
  await expect(button('Back')).toBeVisible();
  await expect(button('Right')).toBeHidden();
  await expect(page.locator('.vehicle-name')).toBeHidden();
  await page.screenshot({path:info.outputPath('results.png')});
  await button('Select').tap();
  await expect.poll(state,{timeout:15000}).toMatchObject({active:true,control:true,driving:true,lesson:2,...ok});
 }
 await page.locator('.touch-button.enter:visible').tap({timeout:6000});
 // Leaving the vehicle aborts the attempt and returns to the preview.
 await expect.poll(state,{timeout:16000}).toMatchObject({active:true,ip:school.menu,driving:false,hud:false,fade:0,...ok});
 // Each school fades its own preview sprite separately from the camera.
 await page.waitForFunction(id=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return (id===119?r.globals.getInt32(32776,true):r.missionLocals.getInt32((id===71?44:64)*4,true))===0;
 },school.id,{timeout:10000});
 await page.screenshot({path:info.outputPath('lessons.png')});
 await button('Back').tap();
 await expect.poll(state,{timeout:16000}).toMatchObject({active:false,control:true,driving:false,hud:true,...ok});
 await expect(page.locator('.game-ui')).not.toHaveClass(/school-menu/);
 await expect(button('Select')).toBeHidden();
 await expect(button('Back')).toBeHidden();
 expect(errors).toEqual([]);
});
