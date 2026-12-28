import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.setTimeout(150000);
test.use({viewport:{width:960,height:540}});
test.beforeEach(({page})=>{
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,240));});
});
const first='web-gta.progress.v1',quick=first+'.slot9';
const manual=JSON.stringify({version:1,money:127,savedLocation:{x:2495,y:-1680,z:13.3,timeMinutes:420,heading:0}});
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const stored=(page:Page,key:string)=>page.evaluate(key=>localStorage.getItem(key),key);

async function quarry(page:Page){
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await button(page,name).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({first,manual})=>{
  localStorage.setItem(first,manual);
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(181,2);
  r.world.setPedCoordinates(1,705.158,916.008,-19.652);
 },{first,manual});
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({prompt:1,phase:1,ready:true});
 await page.evaluate(()=>{
  const g=(window as any).__game,inv=g.weapons().inventory;
  inv.give(22,50);inv.select(22);
  g.missionForProfiling().runtime.game.stats.player.hunger.hoursDidntEat=7;
  // A nonzero history catches both losing stat 131 and counting the saved star again.
  g.missionForProfiling().runtime.game.stats.set(131,13);
  g.sim.money=879;g.sim.player.health=63;g.sim.player.armour=27;g.sim.player.stamina=20;g.setWantedLevel(1);
 });
}

function state(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
  if(!r)return;
  const named=(name:string)=>r.active.filter((s:any)=>s.thread.name===name),tasks=named('CRANE3'),t=tasks[0]?.thread;
  const s=g.state(),inv=g.weapons().inventory,ammo=inv.ammo.get(22);
  return {ready:!s.terrainHold&&s.fadeAlpha===0,phase:t?.locals.getInt32(12,true),prompt:r.globals.getInt32(41968,true),
   launcher:named('CRANES').length,instances:tasks.length,mini:r.game.miniGameInProgress,controls:r.game.playerInfo.controlsCrane,control:m.playerControl,
   attached:m.world.playerAttachedObject(),base:r.globals.getInt32(10960,true),turn:r.game.objects.getHeading(r.globals.getInt32(10964,true)),
   camera:!!g.render().fixedCamera,hidden:g.render().scriptPlayerHidden,collider:g.sim.playerCollider.isEnabled(),frozen:g.sim.playerFrozen,
   money:g.sim.money,health:g.sim.player.health,armour:g.sim.player.armour,stamina:g.sim.player.stamina,capacity:g.sim.playerSprintCapacity(),
   wanted:s.wanted.level,starsAttained:r.game.stats.get(131),hours:r.game.stats.player.hunger.hoursDidntEat,
   minute:g.sim.timeMinutes,weapon:inv.selected,ammo:ammo&&ammo.clip+ammo.reserve,position:r.world.pedPosition(1),
   faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 });
}
async function toggle(page:Page,enter:boolean){
 await page.keyboard.down('KeyF');
 try{await expect.poll(async()=>(await state(page))?.mini,{intervals:[25,50]}).toBe(enter);}
 finally{await page.keyboard.up('KeyF');}
 await expect.poll(()=>state(page),{timeout:10000}).toMatchObject(enter?
  {phase:3,controls:4,hidden:true,frozen:true,collider:false,camera:true,weapon:0,faults:[]}:
  {phase:1,controls:0,hidden:false,frozen:false,collider:true,camera:false,weapon:22,faults:[]});
}
async function resume(page:Page){
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g?.missionForProfiling()?.runtime;
  return g?.sim.money===879&&r?.active.some((s:any)=>s.thread.name==='CRANE3');
 },undefined,{timeout:60000});
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({ready:true,instances:1,launcher:1,phase:1,
  mini:false,controls:0,attached:undefined,hidden:false,frozen:false,collider:true,camera:false,weapon:22,ammo:50,
  money:879,health:63,armour:27,wanted:1,hours:7,faults:[]});
 expect(new URL(page.url()).searchParams.has('resume')).toBe(false);
 expect(await stored(page,first)).toBe(manual);
 return (await state(page))!;
}

test('CRANE3 resumes on foot from the mount and exit boundaries without touching a manual slot',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await quarry(page);
 const before=(await state(page))!;
 expect(before.starsAttained).toBe(14);
 expect(await stored(page,quick)).toBeNull();
 await toggle(page,true);
 const mounted=(await state(page))!;
 console.log('crane entry',JSON.stringify({before,mounted}));
 expect(mounted.attached).toBe(before.base);
 expect(mounted).toMatchObject({health:63,armour:27,wanted:1,hours:7});
 expect(mounted.stamina).toBeLessThan(mounted.capacity);
 const entry=JSON.parse((await stored(page,quick))??'null');
 expect(entry).toMatchObject({quick:{kind:2,script:'CRANE3',silent:true,health:63,wanted:1,hoursDidntEat:7},money:879,selected:22,
  visits:{safehouse:0},savedLocation:{armour:27,campaign:{version:1}}});
 expect(entry.savedLocation.timeMinutes).toBeGreaterThanOrEqual(before.minute);
 expect(entry.savedLocation.timeMinutes).toBeLessThanOrEqual(mounted.minute);
 expect(entry.savedLocation.x).toBeCloseTo(705.158,2);
 expect(entry.savedLocation.y).toBeCloseTo(916.008,2);
 expect(await stored(page,first)).toBe(manual);
 // Reload while mounted. The streamed script is re-launched by MAIN, not
 // restored inside the minigame with a stale camera or player attachment.
 const outside=await resume(page);
 console.log('resume entry',JSON.stringify(outside));
 expect(outside.starsAttained).toBe(before.starsAttained);
 // Contact resolution can shift the capsule by its radius after loading.
 expect(Math.hypot(outside.position.x-705.158,outside.position.y-916.008)).toBeLessThan(.5);
 expect(outside.prompt).toBe(1);
 expect(outside.stamina).toBe(outside.capacity);
 await toggle(page,true);
 await page.keyboard.down('KeyA');
 try{await expect.poll(async()=>(await state(page))?.turn).toBeGreaterThan(outside.turn+3);}
 finally{await page.keyboard.up('KeyA');}
 await toggle(page,false);
 const exited=(await state(page))!,exit=JSON.parse((await stored(page,quick))??'null');
 expect(exit.quick.silent).toBeUndefined();
 expect(exit.savedLocation.x).toBeCloseTo(706.2595,2);
 expect(exit.savedLocation.y).toBeCloseTo(918.6275,2);
 const restored=await resume(page);
 console.log('resume exit',JSON.stringify({exited,restored}));
 expect(restored.starsAttained).toBe(before.starsAttained);
 expect(Math.hypot(restored.position.x-706.2595,restored.position.y-918.6275)).toBeLessThan(.5);
 expect(restored.turn).toBeCloseTo(exited.turn,2);
 await page.reload();
 await button(page,'Start Game').click({timeout:45000});
 for(const name of ['Load Game','Delete Game']){
  await button(page,name).click();
  const menu=page.getByRole('dialog',{name});
  await expect(menu.getByRole('button',{name:/^Slot /})).toHaveCount(8);
  await expect(menu.getByRole('button',{name:'Slot 1 Saved game'})).toBeEnabled();
  await menu.getByRole('button',{name:'Back'}).click();
 }
 expect(errors).toEqual([]);
});

test('a rejected slot 9 write shows Save failed and leaves the previous crane checkpoint playable',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await quarry(page);
 await toggle(page,true);
 const previous=await stored(page,quick);
 expect(previous).not.toBeNull();
 await page.evaluate(key=>{
  const w=window as any;
  w.__game.sim.money=297;
  const write=Storage.prototype.setItem;
  w.rejectedResumeWrites=0;
  Storage.prototype.setItem=function(k,value){
   if(this===localStorage&&k===key){
    w.rejectedResumeWrites++;
    throw new DOMException('Slot 9 full','QuotaExceededError');
   }
   write.call(this,k,value);
  };
 },quick);
 await toggle(page,false);
 expect(await page.evaluate(()=>(window as any).rejectedResumeWrites)).toBe(1);
 const message=page.getByText('Save failed!',{exact:true});
 await expect(message).toBeVisible();
 await expect(message).toBeInViewport();
 await page.screenshot({path:test.info().outputPath('save-failed.png')});
 const live=(await state(page))!;
 console.log('rejected resume',await message.innerText(),JSON.stringify(live));
 expect(live).toMatchObject({ready:true,control:true,attached:undefined,money:297,health:63,armour:27,ammo:50,starsAttained:14});
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(async()=>{
   const {position}=(await state(page))!;
   return Math.hypot(position.x-live.position.x,position.y-live.position.y);
  }).toBeGreaterThan(.75);
 }finally{await page.keyboard.up('KeyW');}
 expect(await stored(page,quick)===previous).toBe(true);
 expect(await stored(page,first)).toBe(manual);
 // Reload drops the prototype override and consumes the original entry record.
 const restored=await resume(page);
 expect(restored.prompt).toBe(1);
 expect(restored.starsAttained).toBe(14);
 expect(await stored(page,quick)===previous).toBe(true);
 await page.reload();
 await expect(page.locator('#title-resume')).toBeVisible({timeout:45000});
 expect(new URL(page.url()).searchParams.has('resume')).toBe(false);
 expect(errors).toEqual([]);
});

test('an active mission suppresses the quarry save without replacing an older quick resume',async({page})=>{
 await quarry(page);
 await toggle(page,true);
 const previous=await stored(page,quick);
 expect(previous).not.toBeNull();
 // SaveGameForPause(3/4) checks bAlreadyRunningAMissionScript. Suppress a
 // different exit location and a second mount with a different balance.
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.sim.money=297;
  g.missionForProfiling().runtime.game.alreadyRunningAMissionScript=true;
 });
 await toggle(page,false);
 expect(await stored(page,quick)===previous).toBe(true);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,705.158,916.008,-19.652));
 await expect.poll(()=>state(page)).toMatchObject({prompt:1,phase:1});
 await toggle(page,true);
 expect(await stored(page,quick)===previous).toBe(true);
 expect(await stored(page,first)).toBe(manual);
});

test('missing and damaged quick records return to the title without loading another slot',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/?campaign&resume=1');
 const title=button(page,'Start Game');
 await expect(title).toBeEnabled({timeout:60000});
 await expect(page.locator('#title-resume')).toBeHidden();
 await expect(page.locator('.menu-message')).toContainText('unavailable');
 expect(new URL(page.url()).searchParams.has('resume')).toBe(false);
 await page.evaluate(({first,manual,quick})=>{
  localStorage.setItem(first,manual);
  localStorage.setItem(quick,'{"version":1,');
 },{first,manual,quick});
 await page.goto('/?campaign&resume=1');
 await expect(title).toBeEnabled({timeout:60000});
 await expect(page.locator('.menu-message')).toContainText('unavailable');
 expect(new URL(page.url()).searchParams.has('resume')).toBe(false);
 expect(await stored(page,first)).toBe(manual);
 // Manual Load must remain available after a failed direct request.
 for(const name of ['Start Game','Load Game','Slot 1 Saved game','Load selected game'])await button(page,name).click();
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g?.sim.money===127&&g.sim.player.grounded&&!g.state().terrainHold&&g.state().fadeAlpha===0;
 },undefined,{timeout:60000});
 expect(await stored(page,first)).toBe(manual);
 expect(errors).toEqual([]);
});
