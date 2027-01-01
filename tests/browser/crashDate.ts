import {readFile} from 'node:fs/promises';
import {finishDinner} from './denise';
import {expect,type Page,type TestInfo} from '@playwright/test';

export async function loadDiscSave(page:Page,saved:string){
 const fixture=JSON.parse(await readFile(saved,'utf8'));
 const progress=fixture.origins?.[0]?.localStorage?.find((item:{name:string})=>item.name==='web-gta.progress.v1')?.value;
 if(typeof progress!=='string')throw Error('No game progress in '+saved);
 await page.addInitScript(progress=>{
  localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true}));
  // Reload must use the disc save written by CJ, not the seed.
  if(!localStorage.getItem('web-gta.progress.v1'))localStorage.setItem('web-gta.progress.v1',progress);
 },progress);
}

export async function seedCrashSave(page:Page,completed=false){
 await page.addInitScript(completed=>{
  localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true}));
  if(localStorage.getItem('web-gta.progress.v1'))return;
  const passes=completed?13:12;
  const intro={stage:9,smoke:1,loc:2,tutorial:3,passes,progress:passes,respect:46,
   ...(completed?{crash:1,lastPassed:'CRASH_1',denise:{rating:15,progress:0,carHelp:false}}:{}),
   flags:['crashContact','gymTour','cesarContact','call19','call9',...(completed?['denisePending']:[])]};
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,money:500,savedLocation:{
   ...(completed?{x:2402.3,y:-1727.5,z:13.5,timeMinutes:830}:{x:2495,y:-1680,z:13.3,timeMinutes:540}),heading:0,intro,
  }}));
 },completed);
}

export async function waitForCrashSave(page:Page,completed=false){
 await page.waitForFunction(passes=>{
  const g=(window as any).__game,m=g?.missionForProfiling();
  return g?.state().fadeAlpha===0&&m?.runtime.game.stats.get(147)===passes&&m.playerControl;
 },completed?13:12,{timeout:45000});
}

export async function enterBurningDesire(page:Page,info:TestInfo){
 const contact=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,radar=r.game.radar;
  const i=(n:number)=>r.globals.getInt32(n,true),marker=radar.traces[radar.index(i(1752))];
  return {stage:i(1824),unlocked:!!(i(1624)&1),introduced:i(5372),at:marker?.position,
   tracking:marker?.tracking,passes:r.game.stats.get(147),control:!r.playerOnAMission()};
 });
 console.log('donut shop',JSON.stringify(contact));
 expect(contact).toMatchObject({stage:0,unlocked:false,introduced:1,tracking:true,passes:12,control:true});
 await enterContact(page,info,contact.at,'CRASH1');
}

export async function enterGrayImports(page:Page,info:TestInfo){
 const contact=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,radar=r.game.radar;
  const marker=radar.traces[radar.index(r.globals.getInt32(1752,true))];
  return {at:marker?.position,open:marker?.tracking,stage:r.globals.getInt32(1824,true),passes:r.game.stats.get(147),last:r.game.missionPassedKey};
 });
 console.log('Gray Imports',JSON.stringify(contact));
 expect(contact).toMatchObject({open:true,stage:1,passes:15,last:'SWEET_7'});
 await enterContact(page,info,contact.at,'DRUGS3');
}

export async function enterContact(page:Page,info:TestInfo,at:{x:number;y:number;z:number},name:'CRASH1'|'CRASH4'|'SWEET7'|'DRUGS3'){
 // Approach from the street. Starting inside the marker bypasses the walk-in check.
 const start={...at,x:at.x+(name==='CRASH1'||name==='DRUGS3'?3:-3)};
 await page.evaluate(({x,y,z})=>(window as any).__game.placePlayer(x,z+.12,-y),start);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game,p=g.sim.player;
  return p.grounded&&!g.state().terrainHold&&Math.hypot(p.position.x-x,p.position.z+y)<.8;
 },start,{timeout:20000});
 const turned=await page.evaluate(({x,y})=>{
  const g=(window as any).__game,p=g.sim.player.position;
  g.turnPlayer(Math.atan2(x-p.x,-y-p.z));
  return g.gameTimeMs();
 },at);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+1000,turned);
 console.log('approach',name,JSON.stringify(await state(page)));
 const zone=page.locator('.touch-stick-zone');
 await expect(zone).toBeVisible();
 const shot={DRUGS3:'docks-contact',CRASH1:'contact',CRASH4:'doberman-contact',SWEET7:'sweet-contact'};
 await page.screenshot({path:info.outputPath(shot[name]+'.png')});
 const rect=(await zone.boundingBox())!,travel=Number(await zone.getAttribute('data-travel'));
 const cdp=page.context().browser()?.browserType().name()==='chromium';
 const client=cdp?await page.context().newCDPSession(page):undefined;
 const stick=(type:'touchStart'|'touchMove'|'touchEnd',delta:number)=>{
  const x=rect.x+rect.width*.7,y=rect.y+rect.height*.38-delta;
  if(client)return client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y}]});
  const pointer={touchStart:'pointerdown',touchMove:'pointermove',touchEnd:'pointerup'};
  return zone.dispatchEvent(pointer[type],{pointerType:'touch',pointerId:7,clientX:x,clientY:y});
 };
 await stick('touchStart',0);
 try{
  await stick('touchMove',travel);
  await page.waitForFunction(({x,y})=>{
   const g=(window as any).__game,p=g.sim.player.position;
   return g.missionForProfiling().runtime.playerOnAMission()||Math.hypot(p.x-x,p.z+y)<.6;
  },at,{timeout:8000});
 }finally{await stick('touchEnd',0);await client?.detach();}
 console.log('arrival',name,JSON.stringify(await state(page)));
 await page.waitForFunction(name=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.playerOnAMission()&&r.namedThread(name)?.thisMustBeTheOnlyMissionRunning;
 },name,{timeout:30000});
 console.log(name,'launched from contact');
}

const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,s=g.state(),stats=r.game.stats;
 const i=(offset:number)=>r.globals.getInt32(offset,true),radar=r.game.radar;
 const sweet=radar.traces[radar.index(i(1740))];
 const donut=radar.traces[radar.index(i(1752))];
 return {donut:!!donut?.tracking,respect:stats.get(224),sweetStage:i(1808),phone:i(5648),doberman:i(5384),sweet:sweet?.tracking?sweet.position:null,passes:stats.get(147),last:r.game.missionPassedKey,crash:i(1824),unlocked:!!(i(1624)&1),rating:i(1436),
  progress:stats.get(252),points:stats.get(65),active:stats.get(184),lifetime:stats.get(186),success:stats.get(188),failed:stats.get(185),
  agent:r.namedThread('GFAGNT')?.locals.getInt32(0,true),call:i(1568),mission:i(1636),marker:!!radar.traces[radar.index(i(1592))]?.tracking,dating:!!r.namedThread('GFDATE'),
  area:r.game.currentArea,stack:s.entryExits.stack,grounded:s.player.grounded,control:m.playerControl,
  at:r.world.pedPosition(1),car:r.world.pedVehicle(1),minute:Math.floor(g.sim.timeMinutes),cash:r.game.money,
  help:r.game.help.message,brief:r.game.messages.briefs[0]?.key,faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

export async function exitJohnsonHouse(page:Page){
 await page.evaluate(()=>{
  const g=(window as any).__game,floor=g.groundAt(2496.05,1692.73,1016);
  if(floor===null)throw Error('No floor at the interior exit');
  g.placePlayer(2496.05,floor,1692.73);
 });
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.lighting.area===0&&!s.entryExits.stack.length&&!s.entryExits.loading&&s.player.grounded&&s.fadeAlpha===0;
 },undefined,{timeout:45000});
}

export async function saveAtHome(page:Page,info:TestInfo,phase:'mission'|'date'|'doberman'|'sepulcros'|'imports'){
 const milestone={
  mission:{passes:13,last:'CRASH_1',crash:1},
  date:{passes:13,last:'CRASH_1',crash:1},
  doberman:{passes:14,last:'CRASH_2',crash:1},
  sepulcros:{passes:15,last:'SWEET_7',crash:1,donut:true,sweet:null,sweetStage:9,respect:96},
  imports:{passes:16,last:'CRASH_3',crash:2,donut:false,sweet:null,sweetStage:9,respect:96},
 }[phase];
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  if(r.world.pedVehicle(1)>0)r.world.warpPedFromCarToCoord(1,2495.7,-1689,13.5);
  r.world.setPedCoordinates(1,2495.33,-1690.75,13.5);
 });
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.lighting.area===3&&s.player.grounded&&!s.entryExits.loading&&s.fadeAlpha===0;
 },undefined,{timeout:25000});
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const [x,y,z]=[886,904,922].map(i=>r.globals.getFloat32(i*4,true)),floor=g.groundAt(x,-y,z+1);
  if(floor===null)throw new Error('No floor at the save disc');
  r.world.setPedCoordinatesNoOffset(1,x,y,floor);
 });
 const save=page.getByRole('button',{name:'Save checkpoint',exact:true});
 await save.waitFor({timeout:20000});
 const before=await state(page);
 expect(before).toMatchObject({...milestone,unlocked:true,area:3,stack:['CARLS'],dating:false,marker:true,active:1,lifetime:1,faults:[]});
 console.log(phase,'before',JSON.stringify(before));
 await page.screenshot({path:info.outputPath(phase+'-disc.png')});
 await save.tap();
 await expect(save).toBeHidden();
 const saved=await page.evaluate(()=>{
  const data=JSON.parse(localStorage.getItem('web-gta.progress.v1')!),loc=data.savedLocation;
  return {minute:loc.timeMinutes,crash:loc.intro?.crash,denise:loc.intro?.denise,flags:loc.intro?.flags,
   campaign:!!loc.campaign,missing:!!loc.storyUnavailable,money:data.money};
 });
 console.log(phase,'saved',JSON.stringify(saved));
 expect(saved).toMatchObject({minute:(before.minute+360)%1440,missing:false,money:before.cash});
 expect(saved.campaign).toBe(true);
 await page.reload();
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state();
  return s?.lighting.area===3&&s.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&g.missionForProfiling()?.playerControl;
 },undefined,{timeout:45000});
 const loaded=await state(page);
 console.log(phase,'loaded',JSON.stringify(loaded));
 expect(loaded).toMatchObject({...milestone,unlocked:true,rating:before.rating,
  progress:before.progress,success:before.success,failed:before.failed,cash:before.cash,dating:false,faults:[]});
 expect(loaded).toMatchObject({marker:true,points:before.points,active:1,lifetime:1,doberman:before.doberman});
 if(before.doberman)expect(loaded.sweet).toEqual(before.sweet);
 await page.screenshot({path:info.outputPath(phase+'-loaded.png')});
 await exitJohnsonHouse(page);
 const street=await state(page);
 console.log(phase,'outside',JSON.stringify(street));
 expect(street).toMatchObject({active:1,lifetime:1,points:before.points,rating:before.rating,success:before.success,marker:true,faults:[]});
 await page.screenshot({path:info.outputPath(phase+'-street.png')});
 return street;
}

export async function afterBurningDesire(page:Page,info:TestInfo,answerCall=false){
 await page.screenshot({path:info.outputPath('cleared.png')});
 console.log('reward',JSON.stringify(await state(page)));
 // GFAGNT registers the relationship on its next visit to Denise.
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({marker:true,active:1,lifetime:1,points:200,success:0,failed:0});
 await saveAtHome(page,info,'mission');
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.world.setPedCoordinates(1,2401.965,-1723.22,12.6);
 });
 await finishDinner(page,info,{venue:'FDCHICK',area:9,clip:'DATE2A',skip:false,liked:true});
 const result=await state(page);
 console.log('date result',JSON.stringify(result));
 expect(result).toMatchObject({passes:13,crash:1,unlocked:true,success:1,failed:0,active:1,lifetime:1,points:200,marker:true,faults:[]});
 if(answerCall){
  // MOB_LA1 +181716 calls after Burning Desire. Use the ordinary phone controls.
  await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({phone:18,mission:1,help:'ANSWER',doberman:0});
  await page.getByRole('button',{name:'Action',exact:true}).tap();
  await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({help:'CELSKIP'});
  await expect(page.locator('.help-box .help-key .widget-art')).toHaveAttribute('data-art','hud_Cellphone');
  await page.screenshot({path:info.outputPath('call.png')});
  await page.getByRole('button',{name:'Enter',exact:true}).tap();
  await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({doberman:1,mission:0,success:1,
   sweet:{x:expect.closeTo(1365.25,1),y:expect.closeTo(-1280.12,1)},faults:[]});
 }
 const street=await saveAtHome(page,info,'date');
 if(answerCall){
  expect(street.sweet).toBeTruthy();
  await enterContact(page,info,street.sweet,'CRASH4');
 }
}
