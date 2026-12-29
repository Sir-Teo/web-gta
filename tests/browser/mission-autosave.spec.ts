import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const root='web-gta.progress.v1',auto=root+'.autosave',quick=root+'.slot9';
const manual=JSON.stringify({version:1,money:127,savedLocation:{x:2495,y:-1680,z:13.3,timeMinutes:420,heading:0}});
const saved=(page:Page,key:string)=>page.evaluate(key=>localStorage.getItem(key),key);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
test.use({viewport:{width:960,height:540}});
test.setTimeout(180000);

async function start(page:Page,seedManual=true){
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await button(page,name).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({root,manual,seedManual})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(181,3);g.sim.money=180000;
  if(seedManual){
   localStorage.setItem(root,manual);
   localStorage.setItem(root+'.slot8',manual);
  }
 },{root,manual,seedManual});
}

function read(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
  if(!r)return;
  const s=g.state(),{stats,pickups,radar}=r.game;
  const count=(name:string)=>r.active.filter(({thread}:any)=>thread.name===name).length;
  const at=(n:number)=>r.globals.getInt32(n,true);
  const offer=radar.traces[radar.index(at(220))];
  return {stage:at(2372),pass:r.game.missionPassedKey,passes:stats.get(147),attempts:stats.get(146),progress:stats.get(0),stat:stats.get(325),
   position:r.world.pedPosition(1),money:g.sim.money,spent:stats.get(15),hp:g.sim.player.health,armour:g.sim.player.armour,
   failed:r.game.messages.big.flat().some((x:any)=>x?.key==='M_FAIL'),mission:r.missionRunning,flag:r.playerOnAMission(),control:m.playerControl,seller:count('BUY3'),school:count('PSCH'),
   running:count('DESERT4'),ready:!s.terrainHold&&s.player.grounded&&s.fadeAlpha===0,
   offer:offer?.tracking?offer.sprite:undefined,sale:pickups.all.find((p:any)=>!p.collected&&p.price===80000&&p.position.x===426.375)?.position,
   faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 });
}

async function quarry(page:Page,cash:number){
 await page.evaluate(cash=>{
  const g=(window as any).__game;
  g.sim.money=cash;
  g.missionForProfiling().runtime.world.setPedCoordinates(1,705.158,916.008,-19.652);
 },cash);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return !g.state().terrainHold&&!g.state().fadeAlpha&&g.sim.player.grounded&&r.game.help.message==='CR_2'&&r.globals.getInt32(41968,true)===1;
 },undefined,{timeout:45000});
 for(const enter of [true,false]){
  await page.keyboard.down('KeyF');
  try{await page.waitForFunction(enter=>(window as any).__game.missionForProfiling().runtime.game.miniGameInProgress===enter,enter,{timeout:10000});}
  finally{await page.keyboard.up('KeyF');}
  await page.waitForFunction(enter=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const t=r.active.find(({thread}:any)=>thread.name==='CRANE3')?.thread;
   return !g.state().fadeAlpha&&r.game.playerInfo.controlsCrane===(enter?4:0)&&t?.locals.getInt32(12,true)===(enter?3:1);
  },enter,{timeout:15000});
 }
 const checkpoint=JSON.parse((await saved(page,quick))??'null');
 expect(checkpoint).toMatchObject({money:cash,quick:{script:'CRANE3'},savedAt:expect.any(Number)});
 console.log('quarry',cash,checkpoint.savedAt);
 return checkpoint.savedAt as number;
}

async function ranch(page:Page,fail=false){
 // Stage the prior three ranch jobs and the DESERT contact thread. MAIN
 // +71256 itself sets the declared flag before 0417 launches mission 78.
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.globals.setInt32(2372,3,true);
  if(!r.hasNamedThread('DESERT'))r.start(70918);
  r.world.setPedCoordinates(1,...[2404,2408,2412].map(i=>r.globals.getFloat32(i,true)));
 });
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.playerOnAMission()&&r.hasNamedThread('DESERT4')&&r.game.cutscene.running;
 },undefined,{timeout:60000});
 console.log('ranch',JSON.stringify(await read(page)));
 expect(await saved(page,auto)).toBeNull();
 await page.waitForFunction(fail=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  if(r.game.cutscene.running)g.skipCutscene();
  const t=r.active.find(({thread}:any)=>thread.name==='DESERT4')?.thread;
  // The camera and player return during DESERT4 +264 WAIT 1000, before
  // the +317 pass. A fatal hit here takes +292 M_FAIL on normal restart.
  if(!t||t.ip-t.base!==269)return false;
  if(fail)r.world.setPedHealth(1,0);
  return true;
 },fail,{timeout:45000});
}

test('Verdant Meadows autosaves after its story exit and resumes with the airstrip for sale',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await start(page);
 const earlier=await quarry(page,170000);
 // Preserve the older activity record without carrying the quarry's
 // IsOddJob state into the 0417 launch of DESERT4.
 const oldQuick=await saved(page,quick);
 await start(page,false);
 expect(await saved(page,quick)===oldQuick).toBe(true);
 expect(await saved(page,root)).toBe(manual);
 expect(await saved(page,root+'.slot8')).toBe(manual);
 await page.evaluate(()=>{const p=(window as any).__game.sim.player;p.health=68;p.armour=29;});
 const initial=(await read(page))!;
 await ranch(page);
 await expect.poll(()=>read(page),{timeout:60000}).toMatchObject({stage:4,pass:'DESERT4',passes:initial.passes+1,progress:initial.progress+1,
  mission:false,flag:false,running:0,ready:true,seller:1,school:0,control:true,stat:1,offer:31,sale:{x:426.375},faults:[]});
 const done=(await read(page))!;
 console.log('passed',JSON.stringify(done));
 await expect.poll(async()=>!!await saved(page,auto),{timeout:6000}).toBe(true);
 const text=await saved(page,auto),record=JSON.parse(text!);
 expect(record).toMatchObject({version:1,money:180000,auto:{kind:'mission',script:'DESERT4',health:68},savedLocation:{armour:29,campaign:{version:1}}});
 expect(record.savedAt).toBeGreaterThan(earlier);
 expect(JSON.parse((await saved(page,quick))!).savedAt).toBe(earlier);
 expect(await saved(page,root)).toBe(manual);
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 const restored={stage:4,pass:'DESERT4',passes:done.passes,progress:done.progress,attempts:done.attempts,
  mission:false,flag:false,running:0,ready:true,seller:1,school:0,control:true,stat:1,offer:31,sale:done.sale,money:180000,spent:done.spent,hp:68,armour:29,faults:[]};
 await expect.poll(()=>read(page),{timeout:60000}).toMatchObject(restored);
 const resumed=(await read(page))!;
 console.log('resumed',JSON.stringify(resumed));
 expect(Math.hypot(resumed.position.x+696.0359,resumed.position.y-948.1198)).toBeLessThan(1);
 expect(new URL(page.url()).searchParams.has('resume')).toBe(false);
 // A newer crane save wins Resume without replacing the independent
 // mission record. The latter is still selectable from Load Game.
 const newer=await quarry(page,190000);
 expect(newer).toBeGreaterThan(record.savedAt);
 expect(await saved(page,auto)===text).toBe(true);
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await expect.poll(()=>read(page),{timeout:60000}).toMatchObject({...restored,money:190000});
 expect((await read(page))!.position.x).toBeCloseTo(706.2595,0);
 expect(new URL(page.url()).searchParams.has('resume')).toBe(false);
 await page.reload();
 await button(page,'Start Game').click({timeout:45000});
 for(const name of ['Delete Game','Load Game']){
  await button(page,name).click();
  const dialog=page.getByRole('dialog',{name});
  await expect(dialog.getByRole('button',{name:/^Slot /})).toHaveCount(8);
  await expect(dialog.getByRole('button',{name:'Slot 1 Saved game'})).toBeEnabled();
  const choice=dialog.getByRole('button',{name:'Autosave',exact:true});
  if(name==='Delete Game'){
   await expect(choice).toHaveCount(0);
   await dialog.getByRole('button',{name:'Back'}).click();
  }else{
   await expect(dialog.getByRole('button').first()).toHaveAccessibleName('Autosave');
   for(const [width,height] of [[844,390],[667,375],[568,320]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const layout=await dialog.evaluate(d=>{
     const buttons=Array.from(d.querySelectorAll('button')).filter(b=>b.clientHeight>0);
     const row=buttons[0],bounds=row.getBoundingClientRect(),end=buttons.at(-1)!.getBoundingClientRect();
     return {color:getComputedStyle(row.querySelector('small')!).color,text:row.textContent,start:bounds.top,end:end.bottom,
      scroll:d.scrollHeight-d.clientHeight,width:row.scrollWidth-row.clientWidth};
    });
    console.log('menu',width,height,JSON.stringify(layout));
    await page.screenshot({path:test.info().outputPath('load-'+width+'.png')});
    expect(layout).toMatchObject({text:'Autosave: Verdant Meadows',color:'rgb(255, 255, 128)',scroll:0,width:0});
    expect(layout.start).toBeGreaterThanOrEqual(0);
    expect(layout.end).toBeLessThanOrEqual(height);
   }
   await page.setViewportSize({width:960,height:540});
   await choice.click();
   await button(page,'Load selected game').click();
  }
 }
 await expect.poll(()=>read(page),{timeout:60000}).toMatchObject(restored);
 expect(new URL(page.url()).searchParams.has('load-slot')).toBe(false);
 expect(await saved(page,auto)===text).toBe(true);
 console.log('Loaded explicitly',JSON.stringify(await read(page)));
 // Follow BUY3's live pickup into the actual purchase and PSCH handoff.
 const sale=done.sale;
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x+5,y,z),sale);
 await page.waitForFunction(({x,y,z})=>{
  const g=(window as any).__game;
  const id='script:'+g.missionForProfiling().runtime.globals.getInt32(6748,true);
  return !g.state().terrainHold&&g.sim.player.grounded&&g.groundAt(x,-y,z+2)!==null&&
   g.state().pickups.scripted.some((p:any)=>p.id===id&&p.drawn);
 },sale,{timeout:45000});
 const arrival=await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,g.groundAt(x,-y,z+2));
  return g.gameTimeMs() as number;
 },sale);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+600,arrival);
 expect(await read(page)).toMatchObject({money:180000,spent:done.spent,seller:1,school:0});
 await page.screenshot({path:test.info().outputPath('purchase.png')});
 await page.keyboard.down('Tab');
 try{await page.waitForFunction(()=>(window as any).__game.sim.money===100000,undefined,{timeout:4000});}
 finally{await page.keyboard.up('Tab');}
 await expect.poll(()=>read(page),{timeout:20000}).toMatchObject({seller:0,school:1,money:100000,spent:done.spent+80000,pass:'DESERT4',stage:4,control:true,faults:[]});
 console.log('purchased',JSON.stringify(await read(page)));
 expect(await saved(page,root)).toBe(manual);
 expect(await saved(page,root+'.slot8')).toBe(manual);
 expect(errors).toEqual([]);
});

test('the failed ranch mission returns through M_FAIL and does not autosave',async({page})=>{
 await start(page);
 const initial=(await read(page))!;
 await ranch(page,true);
 await expect.poll(()=>read(page),{intervals:[50],timeout:15000}).toMatchObject({failed:true,stage:3,running:0,mission:false,
  flag:false,passes:initial.passes,progress:initial.progress,attempts:initial.attempts+1,seller:0,stat:0,faults:[]});
 console.log('failed',JSON.stringify(await read(page)));
 await expect.poll(()=>read(page),{timeout:60000}).toMatchObject({ready:true,hp:125,control:true,stage:3,running:0,mission:false,faults:[]});
 expect(await saved(page,auto)).toBeNull();
 expect(await saved(page,root)).toBe(manual);
 expect(await saved(page,root+'.slot8')).toBe(manual);
 await page.reload();
 for(const name of ['Start Game','Load Game'])await button(page,name).click({timeout:45000});
 const row=button(page,'Autosave');
 await expect(row).toBeDisabled();
 await expect(row).toHaveText('Autosave: Empty Slot');
});

test('resuming the quarry keeps its activity flag until the next mission ends',async({page})=>{
 await start(page);
 await quarry(page,170000);
 const previous=await saved(page,quick);
 const pending=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.oddJobPending);
 expect(await pending()).toBe(true);
 await page.reload();
 await button(page,'Resume').click({timeout:45000});
 await expect.poll(()=>read(page),{timeout:60000}).toMatchObject({ready:true,control:true,money:170000,mission:false,faults:[]});
 expect(await pending()).toBe(true);
 // Unlike INTRO1, DESERT4 has no 0A6F that can re-arm after SCRIPT_NAME.
 await ranch(page);
 await expect.poll(()=>read(page),{timeout:60000}).toMatchObject({stage:4,pass:'DESERT4',passes:1,mission:false,flag:false,
  running:0,ready:true,seller:1,control:true,offer:31,faults:[]});
 expect(await pending()).toBe(false);
 expect(await saved(page,auto)).toBeNull();
 expect(await saved(page,quick)===previous).toBe(true);
 console.log('quarry flag cleared after DESERT4 without replacing the checkpoint');
});
