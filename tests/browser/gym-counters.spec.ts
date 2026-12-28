import {test,expect} from '@playwright/test';
import {endStoryMission,prepareGymVisitor} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('the Ganton bench shows the chosen weight and zero reps before CJ completes his first lift',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 await prepareGymVisitor(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,e=g.entryExits().pool.find((p:any)=>p.name==='GYM1'&&p.area===0);
  g.missionForProfiling().runtime.world.setPedCoordinates(1,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-1);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),bench=g.missionForProfiling().runtime.active.find((a:any)=>a.thread.name==='GYMBENC');
  return s.lighting.area!==0&&!s.entryExits.loading&&s.player.grounded&&!!bench;
 },undefined,{timeout:60000});
 // GYMBENCH +570 attaches the bar at 90°, 180°, 270°. Its local forward
 // axis points up when racked. Check the actual rendered pose before use.
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,t=g.missionForProfiling().runtime.active.find((a:any)=>a.thread.name==='GYMBENC').thread;
  const bar=g.scriptObjectViews().groupFor(t.locals.getInt32(30*4,true));
  return bar?.visible?bar.position.clone().set(0,0,-1).applyQuaternion(bar.quaternion).y:0;
 }),{timeout:20000}).toBeCloseTo(1,4);
 await page.evaluate(()=>{
  const g=(window as any).__game,t=g.missionForProfiling().runtime.active.find((a:any)=>a.thread.name==='GYMBENC').thread;
  const x=t.locals.getFloat32(20,true),z=-t.locals.getFloat32(24,true),y=g.state().player.position.y;
  g.placePlayer(x,g.groundAt(x,z,y+1.5)??y,z);
 });
 const choice=page.locator('.script-menu-text',{hasText:/^60 lbs$/});
 // Let the streamed bench process the use point before each attempt.
 for(let i=0;i<5&&!await choice.isVisible();i++){
  await page.waitForTimeout(1500);
  if(!await choice.isVisible())await page.keyboard.press('KeyF',{delay:300});
 }
 await expect(choice).toBeVisible();
 await choice.tap();await page.getByRole('button',{name:'Select',exact:true}).tap();
 await expect(choice).toBeHidden();
 const timer=page.locator('.mission-timers');
 await expect(timer.locator('.timer-value')).toHaveText(['0','60 lbs'],{timeout:30000});
 await expect(timer.locator('.timer-label')).toHaveText([/reps/i,/weight/i]);
 await expect(timer.locator('.timer-bar')).toHaveCount(0);
 const original=await page.evaluate(()=>(window as any).__game.missionForProfiling().onscreenDisplay().counters);
 expect(original).toMatchObject([{slot:0,key:'GYM1_1',type:1},{slot:1,key:'GYM1_2',type:0,value:0}]);
 await page.keyboard.press('KeyF',{delay:200});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.onscreenTimer.counters.some((c:any)=>c.varId)),{timeout:20000}).toBe(false);
 await expect(timer).toBeHidden();
 expect(errors).toEqual([]);
});
