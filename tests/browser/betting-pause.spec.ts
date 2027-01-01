import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {doorCheckpoint} from './doorCheckpoint';

const slot='web-gta.progress.v1.slot9';
const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),sprites=s.nativeScriptSprites,threads=r.active.map(({thread}:any)=>thread);
 const game=threads.find((t:any)=>t.name==='OTB'),local=(index:number)=>game?.locals.getInt32(index*4,true);
 const machines=threads.filter((t:any)=>t.name==='OTB_MSC');
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:!s.terrainHold&&!s.fadeAlpha&&g.sim.player.grounded,
  control:m.playerControl,inControl:r.world.playerMissionGates(0).inControl,position:r.world.pedPosition(1),money:g.sim.money,help:r.game.help.message,
  machines:machines.length,prompts:machines.filter((t:any)=>t.locals.getInt32(4,true)===1).length,
  mission:r.missionRunning,stage:local(76),choosing:local(74),
  art:sprites.ready&&sprites.loaded?.includes('ld_otb2')&&sprites.decoded>0,
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults,...sprites.errors]};
});

async function play(page:Page){
 // Capture at the slot write. Android OTB_MSC +275 is followed by WAIT
 // 1234, before web +277 disables control and +322 requests mission 7.
 await page.evaluate(slot=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   set.call(this,key,value);
   if(key!==slot)return;
   const t=r.currentThread,data=JSON.parse(value);
   (window as any).__betting={thread:t,now:r.clockMs,ip:t.ip,quick:data.quick,
    control:m.playerControl,mission:r.missionRunning,request:r.globals.getInt32(2832,true),
    x:data.savedLocation.x,y:data.savedLocation.y,money:data.money,area:data.savedLocation.area};
   Storage.prototype.setItem=set;
  };
 },slot);
 await page.keyboard.down('KeyF');
 try{await page.waitForFunction(()=>(window as any).__betting,undefined,{timeout:7000});}
 finally{await page.keyboard.up('KeyF');}
 const snapshot=await page.evaluate(()=>{
  const {thread,now,...data}=(window as any).__betting;
  return {...data,wait:thread.wakeTime-now};
 });
 console.log('OTB_MSC checkpoint',JSON.stringify(snapshot));
 expect(snapshot).toMatchObject({ip:277,wait:1234,quick:{kind:1,script:'OTB_MSC'},control:true,
  mission:false,request:-1,money:5000,area:3});
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({mission:true,stage:0,choosing:0,art:true,money:5000,faults:[]});
 await page.keyboard.down('ShiftLeft');
 try{await expect.poll(()=>state(page),{timeout:10000}).toMatchObject({stage:1,art:true,money:5000,faults:[]});}
 finally{await page.keyboard.up('ShiftLeft');}
 return snapshot;
}

async function visit(page:Page,touch=false){
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game']){
  const button=page.getByRole('button',{name,exact:true});
  if(touch)await button.tap({timeout:60000});else await button.click({timeout:60000});
 }
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const d=g.entryExits().pool.find((o:any)=>o.name==='GENOTB'&&o.area===0);
  g.sim.money=5000;
  r.world.switchEntryExit(d.name,true);
  r.world.setPedCoordinates(1,(d.rect[0]+d.rect[2])/2,(d.rect[1]+d.rect[3])/2,d.entranceZ-1);
 });
 const idle={area:3,stack:['GENOTB'],ready:true,control:true,mission:false,money:5000,faults:[]};
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject(idle);
 await approach(page);
 // OTB_MSC +265 checks CAN_PLAYER_START_MISSION after clearing the
 // prompt. On Resume the help can appear while CJ is still landing.
 const prompt={...idle,prompts:1,help:'OTB_A',inControl:true};
 await expect.poll(()=>state(page),{timeout:10000}).toMatchObject(prompt);
 await doorCheckpoint(page,'GENOTB');
 return prompt;
}

async function approach(page:Page){
 // Web MAIN +58557 registers the OTB_MACHINE object brain. Use the
 // actual machine-relative offset from OTB_MSC +110.
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,p=r.world.pedPosition(1);
  const d=(o:any)=>Math.hypot(p.x-o.position.x,p.y-o.position.y,p.z-o.position.z);
  const machine=r.game.objects.all.filter((o:any)=>o.model==='OTB_MACHINE').sort((a:any,b:any)=>d(a)-d(b))[0];
  if(!machine)return false;
  const {position:a,right:b}=r.game.objects.matrix(machine.handle);
  const x=a.x-b.x,z=-a.y+b.y;
  g.placePlayer(x,g.groundAt(x,z,a.z+1.5)??p.z-1,z);
  return true;
 },undefined,{timeout:12000});
}

test('Resume at Inside Track restores the machine prompt before mission 7 and allows another horse selection',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const prompt=await visit(page);
 const saved=await play(page);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject(prompt);
 const resumed=await state(page);
 console.log('OTB_MSC resumed',JSON.stringify(resumed));
 expect(Math.hypot(resumed!.position.x-saved.x,resumed!.position.y-saved.y)).toBeLessThan(.5);
 await play(page);
 expect(errors).toEqual([]);
});

test.describe('Inside Track on a phone',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('tap a horse, change the stake, back out for a refund and finish a race',async({page},info)=>{
  test.setTimeout(240000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const prompt=await visit(page,true);
  const controls=page.locator('.touch-controls');
  const button=(name:string)=>controls.getByRole('button',{name,exact:true});
  const tap=(name:string)=>button(name).tap({timeout:8000});
  const read=()=>page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
   const t=r.active.find(({thread}:any)=>thread.name==='OTB')?.thread;
   const get=(i:number)=>t?.locals.getInt32(i*4,true);
   return {stage:get(76),horse:[65,66,67,68,69].findIndex(i=>get(i)===1)+1,stake:get(87),
    racing:get(453),done:get(579),profit:get(563),money:g.sim.money,
    odds:get(450),places:[534,535,536,537,538].map(get),
    wagered:r.game.stats.get(35),won:r.game.stats.get(37),best:r.game.stats.get(38),loss:r.game.stats.get(39),
    sprites:g.state().nativeScriptSprites.loaded};
  });
  const open=async()=>{
   await controls.locator('.enter').tap();
   await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({stage:0,choosing:0,art:true,money:5000,faults:[]});
   await expect(button('Horse 5')).toBeVisible();
   await expect(button('Up')).toBeHidden();
   await expect(page.locator('.native-navigation').first()).toBeHidden();
   await expect(page.locator('.status').first()).toBeHidden();
  };
  const start=(await state(page))!.position;
  await open();
  await page.screenshot({path:info.outputPath('horse.png')});
  await tap('Horse 5');
  await expect(button('Place bet')).toBeDisabled();
  expect(await read()).toMatchObject({stage:1,horse:5,stake:0});
  await tap('Add $1000');
  await tap('Add $25');
  await expect.poll(read).toMatchObject({stake:1025,money:3975});
  await tap('Add $10000');
  await tap('Add $5');
  await expect.poll(read).toMatchObject({stake:1030,money:3970});
  await tap('Clear bet');
  await expect.poll(read).toMatchObject({stake:0,money:5000});
  await tap('Add $5000');
  await expect.poll(read).toMatchObject({stake:5000,money:0});
  await tap('Back');
  await expect.poll(read).toMatchObject({stage:0,stake:0,money:5000,wagered:0});
  await tap('Exit');
  // OTB_MSC +382 places CJ two metres from the console on return,
  // outside the 0.6 m prompt box. Walk-up positioning is staged again.
  const returned={...prompt,prompts:0,help:''};
  await expect.poll(()=>state(page),{timeout:20000}).toMatchObject(returned);
  const exit=(await state(page))!.position;
  expect(Math.hypot(exit.x-start.x,exit.y-start.y)).toBeCloseTo(1,1);
  await approach(page);
  await expect.poll(()=>state(page),{timeout:10000}).toMatchObject(prompt);
  await open();
  await page.setViewportSize({width:568,height:320});
  await tap('Horse 3');
  await tap('Add $250');
  await tap('Add $5');
  await expect.poll(read).toMatchObject({stage:1,horse:3,stake:255,money:4745});
  // Record the third horse's quoted odds before racing. +12835 looks
  // up its place in the finish order, and +12872 multiplies a win.
  const {odds}=await read();
  expect(odds).toBeGreaterThan(0);
  await page.screenshot({path:info.outputPath('bet.png')});
  await tap('Place bet');
  await expect.poll(read,{timeout:30000}).toMatchObject({racing:1,sprites:expect.arrayContaining(['ld_otb'])});
  await expect(button('Back')).toBeHidden();
  await page.screenshot({path:info.outputPath('race.png')});
  await expect(button('Continue')).toBeVisible({timeout:150000});
  const result=await read();
  expect([...result.places].sort()).toEqual([1,2,3,4,5]);
  const won=result.places[2]===1?255*odds:0;
  expect(result).toMatchObject({stake:255,money:4745,done:1,wagered:0,profit:won});
  console.log('OTB ticket',JSON.stringify({odds,places:result.places,won}));
  await page.screenshot({path:info.outputPath('result.png')});
  await tap('Continue');
  const money=won>0?5000+won:4745;
  await expect.poll(()=>state(page),{timeout:20000}).toMatchObject({...returned,money});
  expect(await read()).toMatchObject({wagered:255,won,best:won,loss:won?0:255,sprites:[]});
  await expect(button('Continue')).toBeHidden();
  await expect(button('Sprint')).toBeVisible();
  expect(errors).toEqual([]);
 });
});
