import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {lowriderStick} from './lowriderInputs';
import {hydraulicDrag} from './lowriderContest';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('the lowrider contest reads a hydraulic drag and scores it',async({page,browserName},info)=>{
 test.setTimeout(125000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 // Stage both cars. Run the contest itself without the SWEET6 wager or camera.
 const cars:number[]=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.state().player.position;
  return [3,-3].map(dx=>m.vehicles.create(536,{x:p.x+dx,y:-p.z,z:-100},0));
 });
 await page.waitForFunction(cars=>cars.every(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.car.body.isEnabled()),cars);
 await page.evaluate(cars=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  for(const h of cars)r.world.setVehicleHydraulics(h,true);
  r.world.warpPedIntoCar(1,cars[0]);
  r.game.cutsceneTrack.preloadBeatTrack(0);
 },cars);
 const controls=page.locator('.touch-controls');
 await expect(controls).toHaveAttribute('data-mode','vehicle',{timeout:20000});
 const steering=page.locator('.touch-steering-choice [data-steering=stick]');
 if(await steering.isVisible())await steering.tap();
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.game.cutsceneTrack.reportedStatus===2);
 await page.evaluate(cars=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  // SWEET6 632293 and 632397-405, with no attached passenger.
  r.globals.setInt32(4088,2,true);
  r.game.cutsceneTrack.play();
  r.start(118229);r.start(106457,[...cars,-1]);
 },cars);
 await expect(controls).toHaveAttribute('data-activity','lowrider');
 const button=page.locator('.touch-button.hydraulics');
 await expect(button).toBeVisible();
 const pointer=await hydraulicDrag(page,browserName),box=(await button.boundingBox())!;
 let last=-1;
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,t=r.namedThread('LOWGAME');
  return {inCar:r.world.pedVehicle(1),active:!!t,stage:t?.locals.getInt32(52,true),move:t?.locals.getInt32(72,true),score:r.globals.getInt32(4072,true),
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 await expect.poll(state,{timeout:10000}).toMatchObject({active:true,stage:2,move:0,faults:[]});
 await pointer.start();
 for(const key of Object.keys(lowriderStick)){
  await pointer.steer(Number(key));
  await expect.poll(state,{intervals:[30]}).toMatchObject({move:Number(key),faults:[]});
 }
 await pointer.up();
 await expect.poll(state).toMatchObject({move:0,faults:[]});
 // The direction checks above consume the first cue. Score the following
 // ones through the same hydraulic button, with a neutral interval.
 const counters=page.locator('.mission-timers');
 await expect(counters.locator('.timer-row')).toHaveCount(2);
 const timers=(await counters.boundingBox())!;
 expect(timers.x).toBeGreaterThan(page.viewportSize()!.width*.65);
 expect(timers.y+timers.height).toBeLessThan(box.y);
 for(let i=0;i<4;i++){
  const prompt=await page.waitForFunction(last=>{
   const t=(window as any).__game.missionForProfiling().runtime.namedThread('LOWGAME');
   if(!t)return {key:0,number:-1};
   const l=(i:number)=>t.locals.getInt32(i*4,true);
   if(l(21)>=9&&l(21)<=16&&l(22)>last&&l(20)<=80&&l(20)>-50)return {key:l(21),number:l(22)};
  },last,{timeout:30000});
  const cue=await prompt.jsonValue();await prompt.dispose();
  if(!cue?.key)throw Error('The contest ended before the timed inputs.');
  last=cue.number;
  await pointer.start();
  await pointer.steer(cue.key);
  await page.waitForTimeout(66);
  expect((await state()).move).toBe(cue.key);
  await pointer.up();
 }
 await page.screenshot({path:info.outputPath('playing.png')});
 await pointer.detach();
 const result=await state();
 console.log('lowrider result',JSON.stringify(result));
 expect(result.score).toBeGreaterThan(0);
 expect(result.faults).toEqual([]);
 await page.locator('.touch-button.enter').tap({timeout:3000});
 await expect.poll(state).toMatchObject({active:false,score:0,faults:[],inCar:cars[0]});
 await expect(counters).toBeHidden();
 await expect(controls).not.toHaveAttribute('data-activity','lowrider');
 expect(errors).toEqual([]);
});
