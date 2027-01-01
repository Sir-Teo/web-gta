import {test,expect} from '@playwright/test';
import {hudPointer} from './hudPointer';
import {endStoryMission,prepareGymVisitor} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
for(const [name,coordinate,weight,stat] of [['GYMBENC',5,60,46],['GYMDUMB',4,30,47]] as const)
test(name+' registers alternating lifts, records a best and returns control after the set',async({page},info)=>{
 test.setTimeout(120000);
 if(name==='GYMBENC')await page.setViewportSize({width:568,height:320});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 await prepareGymVisitor(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,e=g.entryExits().pool.find((p:any)=>p.name==='GYM1'&&p.area===0);
  g.missionForProfiling().runtime.world.setPedCoordinates(1,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-1);
 });
 await page.waitForFunction(name=>{
  const g=(window as any).__game,s=g.state(),bench=g.missionForProfiling().runtime.active.find((a:any)=>a.thread.name===name);
  return s.lighting.area!==0&&!s.entryExits.loading&&s.player.grounded&&!!bench;
 },name,{timeout:60000});
 // GYMBENCH +570 attaches the bar at 90°, 180°, 270°. Its local forward
 // axis points up when racked. Check the actual rendered pose before use.
 if(name==='GYMBENC')await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,t=g.missionForProfiling().runtime.active.find((a:any)=>a.thread.name==='GYMBENC').thread;
  const bar=g.scriptObjectViews().groupFor(t.locals.getInt32(30*4,true));
  return bar?.visible?bar.position.clone().set(0,0,-1).applyQuaternion(bar.quaternion).y:0;
 }),{timeout:20000}).toBeCloseTo(1,4);
 await page.evaluate(({name,coordinate})=>{
  const g=(window as any).__game,t=g.missionForProfiling().runtime.namedThread(name);
  const x=t.locals.getFloat32(4*coordinate,true),z=-t.locals.getFloat32(4*(coordinate+1),true),y=g.state().player.position.y;
  g.placePlayer(x,g.groundAt(x,z,y+1.5)??y,z);
 },{name,coordinate});
 const choice=page.locator('.script-menu-text',{hasText:new RegExp('^'+weight+' lbs$')});
 // Let the streamed machine process the use point before each attempt.
 for(let i=0;i<5&&!await choice.isVisible();i++){
  await page.waitForTimeout(1500);
  if(!await choice.isVisible())await page.getByRole('button',{name:'Enter',exact:true}).tap({timeout:5000});
 }
 await expect(choice).toBeVisible();
 await choice.tap();await page.getByRole('button',{name:'Select',exact:true}).tap();
 await expect(choice).toBeHidden();
 const timer=page.locator('.mission-timers');
 await expect(timer.locator('.timer-value')).toHaveText(['0',weight+' lbs'],{timeout:30000});
 await expect(timer.locator('.timer-label')).toHaveText([/reps/i,/weight/i]);
 await expect(timer.locator('.timer-bar')).toHaveCount(0);
 const original=await page.evaluate(()=>(window as any).__game.missionForProfiling().onscreenDisplay().counters);
 expect(original).toMatchObject([{slot:0,key:'GYM1_1',type:1},{slot:1,key:'GYM1_2',type:0,value:0}]);
 const controls=page.locator('.touch-controls');
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 await expect(controls).toHaveAttribute('data-activity','weights');
 await expect(button('Fire')).toBeHidden();
 await expect(button('Sprint')).toBeHidden();
 const state=()=>page.evaluate(stat=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {reps:m.onscreenDisplay(true)?.counters[0]?.value,best:r.game.stats.get(stat),control:m.playerControl,
   collision:g.sim.playerCollider.isEnabled(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },stat);
 // Observe actual render samples through both reversals. The bar has
 // a 10 cm grip offset. Each dumbbell sits directly on its hand bone.
 const trace=await page.evaluateHandle(name=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,t=r.namedThread(name);
  const result={frames:0,maxError:0,low:Infinity,high:-Infinity,minSpan:Infinity,missing:0};
  const handles=(name==='GYMBENC'?[30]:[25,26]).map(i=>t.locals.getInt32(i*4,true));
  const sample=()=>{
   if(!r.game.onscreenTimer.gymWeight)return;
   const actor=g.render().nativeCharacter,right=actor.bonePosition(24),left=actor.bonePosition(34);
   result.minSpan=Math.min(result.minSpan,right.distanceTo(left));
   result.low=Math.min(result.low,right.y);result.high=Math.max(result.high,right.y);
   for(const [i,h] of handles.entries()){
    const group=g.scriptObjectViews().groupFor(h);
    if(!group?.visible){result.missing++;continue;}
    const target=i?left:right;
    const distance=group.position.distanceTo(target);
    result.maxError=Math.max(result.maxError,Math.abs(distance-(name==='GYMBENC'?0.1:0)));
   }
   result.frames++;
   requestAnimationFrame(sample);
  };
  sample();
  return result;
 },name);
 const {width}=page.viewportSize()!;
 expect((await timer.boundingBox())!.x).toBeGreaterThan(width*.61);
 await page.screenshot({path:info.outputPath('weights.png')});
 await button('Lift 2').tap();
 await expect(controls).toHaveAttribute('data-lift','first');
 for(let i=0;i<50&&(await state()).reps<2;i++){
  const next=await controls.getAttribute('data-lift');
  await button(next==='first'?'Lift 1':'Lift 2').tap({timeout:3000});
  await page.waitForTimeout(70);
 }
 const pose=await trace.jsonValue();await trace.dispose();
 console.log(name,JSON.stringify({pose,...await state()}));
 expect(pose.missing).toBe(0);
 expect(pose.frames).toBeGreaterThan(5);
 expect(pose.maxError).toBeLessThan(.005);
 expect(pose.high-pose.low).toBeGreaterThan(.25);
 if(name==='GYMBENC')expect(pose.minSpan).toBeGreaterThan(.65);
 expect((await state()).reps).toBeGreaterThanOrEqual(2);
 expect((await state()).best).toBe(weight);
 await page.screenshot({path:info.outputPath('reps.png')});
 await button('End set').tap();
 await expect(timer).toBeHidden({timeout:15000});
 await expect(controls).not.toHaveAttribute('data-activity','weights');
 await expect.poll(state,{timeout:18000}).toMatchObject({control:true,collision:true,best:weight,faults:[]});
 expect(errors).toEqual([]);
});

for(const bike of [false,true])
test(bike?'the exercise bike starts at rest, changes level and quits':'the treadmill waits for input, changes level and throws CJ off when power runs out',async({page,browserName},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const name=bike?'GYMBIKE':'GYMTREA';
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true);
 await endStoryMission(page);
 await prepareGymVisitor(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,door=g.entryExits().pool.find((p:any)=>p.name==='GYM1'&&p.area===0);
  g.missionForProfiling().runtime.world.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
 });
 await page.waitForFunction(name=>{
  const g=(window as any).__game,s=g.state(),r=g.missionForProfiling().runtime,t=r.namedThread(name);
  // GYMTREAD +942 requires a tick outside the use point before it arms.
  return s.lighting.area!==0&&!s.entryExits.loading&&s.player.grounded&&!!t&&
   (name==='GYMBIKE'||t.ip>=573&&r.globals.getInt32(7360,true)===0);
 },name,{timeout:45000});
 await page.evaluate(name=>{
  const g=(window as any).__game,t=g.missionForProfiling().runtime.namedThread(name);
  const offset=name==='GYMBIKE'?20:4;
  const x=t.locals.getFloat32(offset,true),z=-t.locals.getFloat32(offset+4,true),y=g.state().player.position.y;
  g.placePlayer(x,g.groundAt(x,z,y+1.5)??y,z);
 },name);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 await button('Enter').tap({timeout:12000});
 await button('Select').tap({timeout:12000});
 const reading=()=>page.evaluate(name=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const counters=m.onscreenDisplay()?.counters??[];
  const value=(key:string)=>counters.find((v:any)=>v.key===key)?.value;
  const actor=g.render().nativeCharacter;
  return {progress:r.namedThread(name)?.locals.getFloat32(15*4,true),distance:value('GYM1_3'),level:value('GYM1_4'),
   power:value('GYM1_1'),control:m.playerControl,clip:actor.reactionName,head:actor.headPosition().project(g.render().camera).y,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },name);
 const ring=page.getByRole('group',{name:bike?'Pedal':'Run'});
 // Three first-use treadmill instructions take 13 game seconds before the mounting clip.
 await expect(ring).toBeVisible({timeout:45000});
 await expect.poll(reading).toMatchObject({...(bike?{progress:0}:{}),level:1,distance:0,faults:[]});
 for(const name of ['Up','Down','Fire','Sprint'])await expect(button(name)).toBeHidden();
 await expect(button('Quit exercise')).toBeVisible();
 await button('Right').tap();
 await expect.poll(reading).toMatchObject({level:2,distance:0});
 await button('Left').tap();
 await expect.poll(reading).toMatchObject({level:1,distance:0});
 expect(Math.abs((await reading()).head)).toBeLessThan(.95);
 const box=(await ring.boundingBox())!;
 const pointer=await hudPointer(page,browserName);
 try{
  for(let i=0;i<64;i++){
   const angle=(i+.5)*Math.PI/4*(bike?1:-1);
   const x=box.x+box.width*(.5+.35*Math.cos(angle)),y=box.y+box.height*(.5+.35*Math.sin(angle));
   if(i)await pointer.move(x,y);else await pointer.down(x,y);
   await page.waitForTimeout(40);
  }
  await pointer.up();
 }finally{await pointer.detach();}
 await expect.poll(async()=>(await reading()).distance).toBeGreaterThan(0);
 const active=await reading();
 console.log(name,JSON.stringify(active));
 expect(active.power).toBeGreaterThan(0);
 await page.screenshot({path:info.outputPath('active.png')});
 if(bike){
  await page.keyboard.press('ShiftLeft',{delay:100});
  await expect(ring).toBeHidden();
  await page.touchscreen.tap(420,320);
  await expect(ring).toBeVisible();
  await button('Quit exercise').tap();
 }else{
  await expect.poll(async()=>(await reading()).clip,{intervals:[50],timeout:18000}).toMatch(/falloff/i);
  await page.screenshot({path:info.outputPath('fall.png')});
 }
 await expect(ring).toBeHidden({timeout:15000});
 await expect.poll(reading,{timeout:15000}).toMatchObject({control:true,distance:undefined,faults:[]});
 expect(errors).toEqual([]);
});
