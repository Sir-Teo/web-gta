import {test,expect,type Page} from '@playwright/test';
import {state,visitCourt} from './basketball';
import {hudPointer} from './hudPointer';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test.beforeEach(()=>test.setTimeout(120000));

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const tally=(page:Page)=>page.evaluate(()=>{
 const r=(window as any).__game.missionForProfiling().runtime;
 const value=(key:number)=>r.globals.getInt32(key,true);
 return {challenge:value(7684),high:value(7688),time:value(7692),score:value(7696),
  missedMarker:r.namedThread('BBCHAL')?.locals.getInt32(27*4,true),
  metres:value(7704)+value(7708)/10,points:value(7716),projectile:value(7720),
  record:r.game.stats.get(215),distance:r.game.stats.get(2)};
});

async function finish(page:Page){
 const {money}=(await state(page))!;
 await button(page,'Exit').tap();
 await expect.poll(()=>state(page)).toMatchObject({mini:false,control:true,model:'BBALL_COL',balls:1,money,faults:[]});
 await expect(page.locator('.touch-controls[data-activity=basketball]')).toHaveCount(0);
 await expect(page.locator('.touch-controls .enter')).toBeVisible();
 expect(await page.evaluate(()=>(window as any).__pauseWrites.length)).toBe(2);
}

async function stickPoint(page:Page){
 const stick=page.locator('.touch-stick-zone'),zone=(await stick.boundingBox())!;
 return {x:zone.x+zone.width/2,y:zone.y+zone.height*.55,travel:Number(await stick.getAttribute('data-travel'))};
}

// Drive the real stick relative to BBALL's fixed camera. The script
// steers the dribble, then hands movement back to the player for rebounds.
async function approach(page:Page,browserName:string,target:'marker'|'long shot'|'ball'){
 const pointer=await hudPointer(page,browserName),stick=await stickPoint(page);
 const distances:number[]=[];
 await pointer.down(stick.x,stick.y);
 try{
  for(let i=0;i<60;i++){
   const {dx,dy,distance,action}=await page.evaluate(target=>{
    const r=(window as any).__game.missionForProfiling().runtime,t=r.game.miniGameOwner;
    const f=(i:number)=>t.locals.getFloat32(i*4,true),challenge=r.namedThread('BBCHAL');
    const player=r.world.pedPosition(1);
    const goal=target==='ball'?r.game.objects.at(t.locals.getInt32(4,true)).position:
     target==='marker'?{x:challenge.locals.getFloat32(14*4,true),y:challenge.locals.getFloat32(15*4,true)}:
     {x:2526.1,y:-1667.5};
    const x=goal.x-player.x,y=goal.y-player.y;
    const fx=f(13)-f(10),fy=f(14)-f(11),length=Math.hypot(fx,fy);
    return {dx:(x*fy-y*fx)/length,dy:-(x*fx+y*fy)/length,distance:Math.hypot(x,y),action:t.locals.getInt32(17*4,true)};
   },target);
   if(target==='ball'&&action!==12)break;
   distances.push(distance);
   if(target!=='ball'&&distance<.6)break;
   const force=stick.travel*(distance<1.8?.58:1)/Math.max(distance,.1);
   await pointer.move(stick.x+dx*force,stick.y+dy*force);
   await page.waitForTimeout(65);
  }
 }finally{await pointer.up();await pointer.detach();}
 console.log(target,distances.map(d=>d.toFixed(2)).join(' '));
 if(target==='ball'){
  expect(distances[0]).toBeGreaterThan(1);
  expect(Math.max(...distances)).toBeLessThan(distances[0]+1);
 }else expect(distances.at(-1)).toBeLessThan(.6);
 await expect.poll(()=>state(page),{timeout:10000,intervals:[100]}).toMatchObject({action:11,control:false,balls:1,model:'BBALL_INGAME',faults:[]});
}

async function shoot(page:Page,browserName:string){
 const pointer=await hudPointer(page,browserName),btn=(await button(page,'Shoot').boundingBox())!;
 await pointer.down(btn.x+btn.width/2,btn.y+btn.height/2);
 try{
  // BBALL +19479 samples the release on the next tick. Aim for 0.40.
  await page.waitForFunction(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return (r.world.pedAnimProgress(1,'BBALL_JUMP_SHOT')??0)>=.37;
  },undefined,{timeout:6000});
 }finally{await pointer.up();await pointer.detach();}
 await expect.poll(()=>state(page),{timeout:10000,intervals:[100]}).toMatchObject({action:12,control:true,model:'BBALL_COL',balls:1,faults:[]});
 await expect.poll(async()=>(await tally(page)).projectile).toBe(0);
 const result=await tally(page);
 console.log('shot',result);
 expect(result.points).toBe(result.metres>=6?2:1);
 expect(result.distance).toBeCloseTo(result.metres*3.28,3);
 await expect(button(page,'Sprint')).toBeVisible();
 await expect(button(page,'Shoot')).toBeHidden();
 return result;
}

test('Grove Street supports both idle tricks, a two-pointer and a rebound on touch',async({page,browserName},info)=>{
 await visitCourt(page,{touch:true});
 await expect(button(page,'Challenge')).toBeHidden();
 await expect(page.locator('.help-box')).toContainText('Hold Shoot');
 for(const trick of [1,2]){
  await button(page,'Trick '+trick).tap();
  await expect.poll(async()=>(await state(page))?.action).toBe(13+trick);
  await expect(button(page,'Shoot')).toBeHidden();
  await expect(button(page,'Trick '+trick)).toBeVisible({timeout:12000});
 }
 await approach(page,browserName,'long shot');
 const shot=await shoot(page,browserName);
 expect(shot.points).toBe(2);
 await expect(page.getByText('2 Pointer!! Distance '+shot.metres.toFixed(1)+'m',{exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath('two-pointer.png')});
 await approach(page,browserName,'ball');
 await finish(page);
});

test.describe('full court',()=>{
 test.use({viewport:{width:568,height:320}});
 test('a marker shot adds time and ending the challenge records the score before free play resumes',async({page,browserName},info)=>{
  await visitCourt(page,{touch:true,court:'full'});
  await button(page,'Challenge').tap();
  const timers=page.locator('.mission-timers');
  await expect(timers).toContainText('High Score');
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.namedThread('BBCHAL')?.locals.getInt32(20*4,true)===3);
  const end=button(page,'End challenge'),clock=(await timers.boundingBox())!;
  const stick=(await page.locator('.touch-stick-zone').boundingBox())!,endBox=(await end.boundingBox())!;
  expect(clock.y+clock.height).toBeLessThan(endBox.y);
  expect(endBox.x).toBeGreaterThan(stick.x+stick.width);
  expect(endBox.y).toBeGreaterThan(320*.8);
  await approach(page,browserName,'marker');
  expect(await tally(page)).toMatchObject({challenge:1,score:0,record:0});
  await page.screenshot({path:info.outputPath('marker.png')});
  const shot=await shoot(page,browserName);
  expect(shot.score).toBe(shot.points);
  expect(shot.high).toBe(shot.points);
  expect(shot.time).toBeGreaterThan(60500);
  await page.screenshot({path:info.outputPath('score.png')});
  await approach(page,browserName,'ball');
  // The second marker moves. A tap releases well before the jump peak.
  await approach(page,browserName,'marker');
  const before=await tally(page);
  await button(page,'Shoot').tap();
  await expect.poll(()=>tally(page),{timeout:10000}).toMatchObject({points:-1,missedMarker:1,score:shot.score,high:shot.high,distance:shot.distance});
  await expect.poll(()=>state(page)).toMatchObject({action:12,control:true,model:'BBALL_COL'});
  const miss=await tally(page);
  console.log('miss',miss);
  expect(miss.time).toBeLessThan(before.time);
  await approach(page,browserName,'ball');
  if(process.env.BASKETBALL_CLOCK==='1'){
   // Exercise the full countdown and the five-second result hold at +105221.
   test.setTimeout(240000);
   await expect(page.getByText('Time Expired!',{exact:true})).toBeVisible({timeout:150000});
   await page.screenshot({path:info.outputPath('expired.png')});
  }else await end.tap();
  await expect.poll(()=>tally(page),{timeout:15000}).toMatchObject({challenge:0,record:shot.points});
  await expect(timers).toBeHidden();
  await expect(button(page,'Challenge')).toBeVisible();
  await expect(button(page,'Shoot')).toBeVisible();
  await finish(page);
 });
});

test('holding the stick and shooting on the run glides to the rim, lands and releases the dunk attachment',async({page,browserName},info)=>{
 test.skip(browserName!=='chromium','Two simultaneous contacts require CDP');
 await visitCourt(page,{touch:true});
 const cdp=await page.context().newCDPSession(page),{x,y,travel}=await stickPoint(page);
 const btn=(await button(page,'Shoot').boundingBox())!;
 const start={x,y,id:1},forward={x,y:y-travel,id:1};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
 try{
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[forward]});
  // BBALL +18965 requires a running dribble within 2.4–3.5 m of the post.
  await page.waitForFunction(()=>{
   const r=(window as any).__game.missionForProfiling().runtime,t=r.game.miniGameOwner;
   const a=r.world.pedPosition(1),b=r.game.objects.at(t.locals.getInt32(0,true)).position;
   return t.locals.getInt32(18*4,true)===2&&Math.hypot(b.x-a.x,b.y-a.y)<3.38;
  },undefined,{timeout:5000});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[forward,{x:btn.x+btn.width/2,y:btn.y+btn.height/2,id:2}]});
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.game.miniGameOwner.locals.getInt32(17*4,true)===16,undefined,{timeout:2500});
 }finally{
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
 }
 const attachment=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,t=r.game.miniGameOwner;
  return {action:t.locals.getInt32(17*4,true),attached:t.locals.getInt32(22*4,true),collision:g.sim.playerCollider.isEnabled(),
   mount:r.game.objects.exists(r.globals.getInt32(35128,true))};
 });
 await expect.poll(attachment,{intervals:[50]}).toMatchObject({action:16,attached:1,collision:false,mount:true});
 await page.waitForFunction(()=>((window as any).__game.missionForProfiling().runtime.world.pedAnimProgress(1,'BBALL_DNK')??0)>.38);
 expect(await attachment()).toMatchObject({action:17,attached:1,collision:false,mount:true});
 const {position}=(await state(page))!;
 expect(Math.hypot(position.x-2533.384,position.y+1667.502)).toBeLessThan(.2);
 await page.screenshot({path:info.outputPath('dunk.png')});
 await expect.poll(attachment,{timeout:12000}).toMatchObject({attached:0,collision:true,mount:false});
 await expect.poll(()=>state(page),{timeout:10000}).toMatchObject({balls:1,faults:[]});
 await finish(page);
});
