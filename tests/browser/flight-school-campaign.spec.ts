import {flyStunt} from './flyStunt';
import {flyTargets} from './flyTargets';
import {flyHunter} from './flyHunter';
import {expect,type Page} from '@playwright/test';
import {campaign,checkpoint,loadCountryside,visit,walk} from './countryside';
import {test,finishScenario} from './recordScenario';
import {flySkydive,graduationState} from './flySkydive';
import {flyCircuit} from './flyCircuit';
import {flyTakeoff,flyLanding} from './flightLessons';

const landingSave=process.env.SWEEP_LANDING_FROM;
const resume=landingSave??process.env.SWEEP_SCHOOL_FROM;
const consecutive=!landingSave&&process.env.SWEEP_SCHOOL_CONSECUTIVE==='1';
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const school=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,{game}=r;
 const at=(n:number)=>r.globals.getInt32(n*4,true);
 const t=r.active.find(({thread}:any)=>thread.name==='DESERT5')?.thread;
 const plane=g.fleet()?.occupiedPlane;
 return {active:!!t,ip:t&&t.ip-t.base,control:m.playerControl,busy:r.playerOnAMission(),hud:game.displayHud,
  fade:g.state().fadeAlpha,hold:g.state().terrainHold,grounded:g.sim.player.grounded,p:g.sim.player.position,
  model:plane?.modelId,failed:r.missionLocals.getInt32(236*4,true),skill:game.stats.get(223),licence:at(1955),intro:at(1954),unlocked:at(1952),selection:at(1953),
  grades:Array.from({length:10},(_,i)=>at(1942+i)),passed:game.missionPassedKey,stage:at(593),
  errors:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults,
  buttons:[...document.querySelectorAll('button')].filter(b=>b.offsetWidth).map(b=>b.getAttribute('aria-label')||b.textContent?.slice(0,16))};
});

async function enter(page:Page){
  await walk(page,{x:431.375,y:2530.625,z:16});
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return !g.state().terrainHold&&g.sim.player.grounded;
  });
  await visit(page,'DESERT5',{x:415.55,y:2533.57,z:19.18},83,'Airstrip purchased in campaign. Assisted travel to the school.');
}

test('flight school from the purchased airstrip',async({page},info)=>{
 test.skip(!resume,'Provide the ranch save after buying Verdant Meadows');
 test.setTimeout(320000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({passes:60,pass:'DESERT4',busy:false});
 const capture=async(name:string)=>{
  console.log(name,JSON.stringify(await school(page)));
  await page.screenshot({path:info.outputPath(name+'.png')});
 };
 const tap=async(name:string)=>page.getByRole('button',{name,exact:true}).tap({timeout:6000});
 const result=async(name:string)=>{
  await expect.poll(()=>school(page),{timeout:18000}).toMatchObject({hud:false,fade:0,buttons:expect.arrayContaining(['Select','Back'])});
  // Steering used the keyboard. Tap the scenery to resume touch prompts.
  await page.touchscreen.tap(410,95);
  await page.getByRole('button',{name:'Select',exact:true}).waitFor({state:'visible',timeout:4000});
  await capture(name);
  await tap('Select');
  await expect.poll(()=>school(page),{timeout:15000}).toMatchObject({hud:false,fade:0,buttons:expect.arrayContaining(['Left','Right']),ip:2841});
  await page.waitForTimeout(600);
  await capture(name+'Menu');
 };
 const disc=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.game.pickups.at(r.globals.getInt32(3524,true)).position;
 });
 if(!landingSave){
  await enter(page);
  await page.waitForFunction(()=> (window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='DESERT5'&&thread.sceneSkipIp!==undefined),undefined,{timeout:30000});
  await page.waitForTimeout(1100);
  await capture('intro');
  await page.getByRole('button',{name:'Skip',exact:true}).tap();
  await expect.poll(()=>school(page),{timeout:55000}).toMatchObject({active:false,control:true,intro:1});
  await capture('outside');
  await enter(page);
  await expect.poll(()=>school(page),{timeout:18000}).toMatchObject({active:true,hud:false,fade:0,hold:false});
  await page.waitForTimeout(1200);
  await capture('picker');
  await expect(page.getByRole('button',{name:'Left',exact:true})).toHaveCount(1);
  await expect(page.locator('.rhythm-up')).toBeHidden();
  await tap('Select');
  await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({model:476,control:true,hud:true});
  await page.waitForTimeout(600);
  await capture('aircraft');
  // Taxi out of the marked runway without taking off.
  const session=await page.context().newCDPSession(page);
  const touchPoints=await Promise.all(['Thrust','Yaw ▶'].map(async(name,id)=>{
   const box=await page.getByRole('button',{name,exact:true}).boundingBox();
   if(!box)throw Error(name+' not visible');
   return {id:id+1,x:box.x+box.width/2,y:box.y+box.height/2};
  }));
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
  try{
   await expect.poll(()=>school(page),{timeout:24000,intervals:[140]}).toMatchObject({control:false,failed:1});
  }finally{
   await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await session.detach();
  }
  await expect.poll(()=>school(page),{timeout:18000}).toMatchObject({hud:false,fade:0,buttons:expect.arrayContaining(['Select','Back'])});
  await capture('failure');
  expect(await school(page)).toMatchObject({unlocked:1,skill:0,grades:Array(10).fill(0)});
  await tap('Select');
  await expect.poll(()=>school(page),{timeout:18000}).toMatchObject({model:476,control:true,hud:true,failed:0});
  await capture('retry');
  await flyTakeoff(page);
  await result('takeoff');
  const takeoff=await school(page);
  expect(takeoff.grades[0]).toBeGreaterThanOrEqual(70);
  expect(takeoff).toMatchObject({skill:60,unlocked:2,selection:2});
  if(!consecutive){
   await tap('Back');
   await expect.poll(()=>school(page),{timeout:15000}).toMatchObject({active:false,control:true,busy:false,hud:true});
   await checkpoint(page,info,'takeoff',disc);
   expect(await school(page)).toMatchObject({intro:1,skill:60,grades:takeoff.grades,unlocked:2,selection:2});
  }
 }
 if(!consecutive)await enter(page);
 await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({intro:1,skill:60,ip:2841,selection:2,hud:false,fade:0});
 await capture('landMenu');
 await tap('Select');
 await expect.poll(()=>school(page),{timeout:18000}).toMatchObject({model:476,control:true,hud:true});
 await flyLanding(page);
 await result('landing');
 const landing=await school(page);
 expect(landing.grades[1]).toBeGreaterThanOrEqual(70);
 expect(landing).toMatchObject({skill:120,unlocked:4,selection:4});
 await capture('circuit');
 await tap('Back');
 await expect.poll(()=>school(page),{timeout:15000}).toMatchObject({active:false,control:true,busy:false,hud:true});
 await capture('exit');
 await checkpoint(page,info,'lessons',disc);
 expect(await school(page)).toMatchObject({skill:120,unlocked:4,grades:landing.grades,intro:1,stage:4,passed:'DESERT4'});
 expect(await campaign(page)).toMatchObject({passes:60,progress:start.progress,cash:start.cash});
 expect(errors).toEqual([]);
});

const circuit=process.env.SWEEP_CIRCUIT_FROM;
for(const direction of ['Left','Right'])test('the saved flying school starts the '+direction+' circuit by touch',async({page},info)=>{
 test.skip(!circuit,'Supply the ranch save after landing');
 test.setTimeout(90000);
 await loadCountryside(page,circuit!);
 const saved=await school(page);
 expect(saved).toMatchObject({intro:1,skill:120,stage:4,unlocked:4,selection:4});
 await enter(page);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 const local=(n:number)=>page.evaluate(n=>(window as any).__game.missionForProfiling().runtime.missionLocals.getInt32(4*n,true),n);
 await expect(button('Select')).toBeVisible({timeout:20000});
 await expect.poll(()=>school(page)).toMatchObject({ip:2841,fade:0});
 await page.waitForTimeout(550);
 await button('Left').tap();
 await expect.poll(()=>local(34)).toBe(2);
 await expect.poll(()=>school(page)).toMatchObject({ip:2841});
 await button('Right').tap();
 await expect.poll(()=>local(34)).toBe(4);
 await expect.poll(()=>school(page)).toMatchObject({ip:2841});
 await button('Select').tap();
 await expect.poll(()=>local(230)).toBe(1);
 await expect(button('Select')).toBeHidden();
 await expect(button('Back')).toBeHidden();
 await page.waitForTimeout(900);
 await expect(button('Left')).toBeVisible();
 await expect(button('Right')).toBeVisible();
 await expect(page.locator('.rhythm-up')).toBeHidden();
 await page.screenshot({path:info.outputPath('direction.png')});
 await button(direction).tap();
 await expect.poll(()=>school(page),{timeout:25000}).toMatchObject({model:476,control:true,hud:true,errors:[],skips:[],faults:[]});
 const course=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,loc=r.missionLocals;
  return {id:loc.getInt32(34*4,true),dy:loc.getFloat32(94*4,true)-loc.getFloat32(93*4,true),radius:loc.getFloat32(129*4,true)};
 });
 console.log('CIRCUIT',JSON.stringify({direction,...course}));
 expect(course).toEqual(direction==='Left'?{id:3,dy:-300,radius:36}:{id:4,dy:300,radius:36});
 await expect(button('Thrust')).toBeVisible();
 await expect(button('Left')).toBeHidden();
 await expect(button('Right')).toBeHidden();
});

test('leaving the circuit picker by touch restores the HUD and removes menu controls',async({page},info)=>{
 test.skip(!circuit,'Supply the ranch save after landing');
 test.setTimeout(85000);
 await loadCountryside(page,circuit!);
 await enter(page);
 await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({hud:false,fade:0,ip:2841});
 await page.getByRole('button',{name:'Back',exact:true}).tap();
 await expect.poll(()=>school(page),{timeout:15000}).toMatchObject({active:false,busy:false,control:true,hud:true,fade:0,skill:120});
 const restored=await school(page);
 expect(restored.buttons).not.toContain('Right');
 expect(restored.buttons).not.toContain('Left');
 console.log('RESTORED',JSON.stringify(restored));
 await expect(page.getByRole('button',{name:'Sprint',exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath('exit.png')});
});

test('fly the circuit or Hunter from the previous saved lesson',async({page},info)=>{
 const stunt=!!process.env.SWEEP_STUNT_FROM;
 const hunter=!!process.env.SWEEP_HUNTER_FROM;
 const save=process.env.SWEEP_STUNT_FROM??process.env.SWEEP_HUNTER_FROM??process.env.SWEEP_FLY_CIRCUIT_FROM;
 test.skip(!save,'Supply a flight school save');
 test.setTimeout(220000);
 const start=await loadCountryside(page,save!);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 await enter(page);
 await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({active:true,ip:2841,hud:false,fade:0});
 const before=await school(page);
 expect(stunt?[10,11]:hunter?[7,8,9]:[4,6]).toContain(before.unlocked);
 const courses=[
  {selection:4,unlocked:6,landing:false,name:'circuit'},
  {selection:6,unlocked:7,landing:true,name:'circuitLanding'},
  {selection:7,unlocked:8,landing:false,name:'hunter'},
  {selection:8,unlocked:9,landing:true,name:'hunterLanding'},
  {selection:9,unlocked:10,landing:false,name:'targets'},
  {selection:10,unlocked:11,landing:false,name:'loop'},
  {selection:11,unlocked:12,landing:false,name:'roll'},
 ];
 const index=courses.findIndex(c=>c.selection===before.unlocked);
 const {unlocked,landing,name}=courses[index];
 const skill=before.skill+60;
 expect(before.selection).toBe(before.unlocked);
 await button('Select').tap();
 await expect(button('Select')).toBeHidden();
 const right=process.env.SWEEP_CIRCUIT_RIGHT==='1';
 if(!hunter&&!stunt)await button(right?'Right':'Left').tap();
 await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({model:stunt?513:hunter?425:476,control:true,hud:true});
 if(stunt)await flyStunt(page,name==='roll');
 else if(name==='targets')await flyTargets(page);
 else if(hunter)await flyHunter(page,landing);
 else{
  const course=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.missionLocals.getInt32(34*4,true));
  expect(course).toBe(before.selection-(right?0:1));
  await flyCircuit(page,landing);
 }
 await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({control:false,fade:0,hud:false});
 console.log('RESULT',JSON.stringify(await school(page)));
 await page.screenshot({path:info.outputPath('score.png')});
 const score=await school(page);

 expect(score.grades[index+2]).toBeGreaterThanOrEqual(70);
 expect(score).toMatchObject({unlocked,skill,licence:1,errors:[],skips:[],faults:[]});
 expect(score.grades.slice(0,index+2)).toEqual(before.grades.slice(0,index+2));
 await page.touchscreen.tap(415,90);
 await button('Select').tap();
 await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({active:true,ip:2841,hud:false,fade:0});
 await button('Back').tap();
 await expect.poll(()=>school(page),{timeout:16000}).toMatchObject({active:false,busy:false,control:true,hud:true});
 const disc=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.game.pickups.at(r.globals.getInt32(3524,true)).position;
 });
 await checkpoint(page,info,name,disc);
 expect(await school(page)).toMatchObject({grades:score.grades,unlocked,skill,licence:1});
 expect(await campaign(page)).toMatchObject({progress:start.progress,passes:start.passes,cash:start.cash});
});

test('graduate from the nine-grade campaign and start DESERT6 after reload',async({page},info)=>{
 const slot=process.env.SWEEP_GRADUATE_FROM;
 test.skip(!slot,'Supply the campaign save after Barrel Roll');
 test.setTimeout(185000);
 const start=await loadCountryside(page,slot!);
 const before=await school(page);
 expect(before).toMatchObject({stage:4,skill:540,selection:12,unlocked:12});
 expect(Math.min(...before.grades.slice(0,9))).toBeGreaterThanOrEqual(70);
 expect(before.grades[9]).toBe(0);
 await enter(page);
 await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({active:true,ip:2841,hud:false,fade:0});
 await page.getByRole('button',{name:'Select',exact:true}).tap();
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.state().player.position.y>200&&g.missionForProfiling().playerControl;
 },undefined,{timeout:30000});
 await flySkydive(page);
 const earned=await graduationState(page);
 console.log('PASS',JSON.stringify(earned));
 expect(earned).toMatchObject({stage:5,completed:1,stat:1,skill:600,
  school:{sprite:36,shortRange:true,display:3},story:{sprite:5,shortRange:false,display:3}});
 expect(earned.score).toBeGreaterThanOrEqual(70);
 await expect.poll(()=>school(page),{timeout:20000}).toMatchObject({active:false,hud:true,control:true,busy:false,fade:0,passed:'DESERT5',errors:[],skips:[],faults:[]});
 await page.screenshot({path:info.outputPath('graduation.png')});
 await finishScenario(page);
 const disc=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.game.pickups.at(r.globals.getInt32(3524,true)).position;
 });
 await checkpoint(page,info,'graduation',disc);
 expect(await graduationState(page)).toEqual(earned);
 expect(await school(page)).toMatchObject({grades:[...before.grades.slice(0,9),earned.score],skill:600,stage:5});
 expect(await campaign(page)).toMatchObject({passes:start.passes+1,progress:start.progress+1,pass:'DESERT5',cash:start.cash});
 const p=earned.story.position;
 await visit(page,'DESERT6',{...p,z:p.z+4},79,'Graduated in the connected campaign. Assisted travel to the contact after a ranch reload.');
});
