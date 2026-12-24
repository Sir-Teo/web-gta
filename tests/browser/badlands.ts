import {expect,type Page,type TestInfo} from '@playwright/test';
import {play,saveAtDisc,startAtPine} from './angelPine';
import {recordScenario,finishScenario} from './recordScenario';
import {missionBotTick} from './missionBot';

async function runBadlands(page:Page){
 await recordScenario(page,39,'Stage 13 Angel Pine save, BCRASH contact, assisted travel and aim, return on foot near the proof marker');
 await page.evaluate(`window.__missionBotTick=${missionBotTick.toString()}`);
 await page.evaluate(()=>{
  const w=window as any,r=w.__game.missionForProfiling().runtime;
  w.__missionBot={lastShot:0,lastEnter:0,armed:false,travel:[],preSprites:new Set(r.game.radar.traces.flatMap(
   (t:any,i:number)=>t.tracking&&t.sprite!==0?[(i|t.counter<<16)>>>0]:[]))};
  const {x,y,z}=r.game.radar.traces[r.game.radar.index(r.globals.getInt32(1936,true))].position;
  r.world.setPedCoordinates(1,x,y,z);
 });
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread:t}:any)=>t.name==='BCRASH1'));
 let aiming=false,last='';
 await expect.poll(async()=>{
  const state=await page.evaluate(()=>{
   const w=window as any,g=w.__game,m=g.missionForProfiling(),r=m.runtime;
   const t=r.active.find(({thread:t}:any)=>t.name==='BCRASH1')?.thread;
   // Only the accepted witness photo opens the return marker. Help CJ
   // travel back on foot, leaving the actual hand-in and award to BCRASH1.
   let action=null;
   if(t&&m.playerControl&&r.globals.getInt32(27860,true)===8){
    const mark=r.game.radar.traces[r.game.radar.index(t.locals.getInt32(66*4,true))];
    if(!mark?.tracking)throw Error('Badlands is missing the return marker');
    const {x,y,z}=mark.position,p=r.world.pedPosition(1);
    if(Math.hypot(p.x-x,p.y-y)>20)r.world.setPedCoordinates(1,x+4,y,z);
    else if(!g.state().terrainHold&&g.sim.player.grounded)r.world.setPedCoordinates(1,x,y,z);
    action={action:'return to proof marker'};
   }else if(t&&m.playerControl)action=w.__missionBotTick(.25);
   const p=r.world.pedPosition(1);
   return {ip:t&&t.ip-t.base,ms:g.gameTimeMs(),pos:[p.x,p.y,p.z].map(Math.round),hp:g.sim.player.health,vehicle:r.world.pedVehicle(1),
    taken:r.game.stats.get(166),control:m.playerControl,action,title:r.game.missionPassedKey,errors:m.gaveUp,skips:[...m.skipped.values()]};
  });
  const decision=state.action?.action??'';
  if(decision!==last||state.action?.aimCamera||state.ip===undefined)console.log('drive',JSON.stringify(state));
  last=decision;
  if(decision==='press enter car')await page.keyboard.press('KeyF',{delay:150});
  if(!!state.action?.aimCamera!==aiming){
   aiming=!aiming;
   const aim=page.getByRole('button',{name:'Aim',exact:true});
   // Entering a vehicle with the keyboard hides touch controls until the next tap.
   if(aiming)await page.touchscreen.tap(530,190);
   if(aiming||await aim.evaluateAll(rows=>rows.some(b=>b.classList.contains('on'))))await aim.tap({timeout:4000});
  }
  expect(state.errors).toEqual([]);
  if(state.ip===undefined)expect(state.title).toBe('BCRASH1');
  return state.ip===undefined;
 },{timeout:165000,intervals:[250]}).toBe(true);
 await finishScenario(page);
}

// Both paths test the same two saves. The shorter one isolates the call
// by executing just Badlands' original pass routine.
export async function visitCatalina(page:Page,info:TestInfo,mode:'reward'|'badlands'|'bank'){
 const playMission=mode!=='reward';
 await startAtPine(page,13);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,{stats,radar}=r.game;
  const at=(n:number)=>r.globals.getInt32(n,true);
  const marker=radar.traces[radar.index(at(1932))];
  const active=(name:string)=>r.active.filter(({thread}:any)=>thread.name===name).length;
  return {photos:stats.get(166),ms:g.gameTimeMs(),passes:stats.get(147),title:r.game.missionPassedKey,unlocked:stats.get(319),
   city:stats.get(181),stars:g.state().wanted.level,
   stage:at(1972),introduced:at(5424),contact:active('CAT'),phone:active('MOB_CAT'),badlands:active('BCRASH'),
   call:at(5648),marker:marker?.position,sprite:marker?.sprite,help:r.game.help.message,
   wanted:g.state().wanted.level,disc:r.game.pickups.at(at(3512))?.position,skipped:[...m.skipped.values()],faults:g.state().subsystemFaults,abandoned:m.gaveUp};
 });
 await expect.poll(read).toMatchObject({badlands:1,passes:27,stage:0,city:1,stars:0});
 if(playMission)await runBadlands(page);
 else{
  await page.evaluate(async()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   const file=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
   r.start(0,[],{space:Uint8Array.from([...file.slice(1204380,1204449),0x4e,0])});
  });
 }
 await expect.poll(read).toMatchObject({badlands:0,passes:28,stage:1,unlocked:1});
 const {photos,disc}=await read();
 if(playMission)expect(photos).toBeGreaterThan(0);
 await saveAtDisc(page,disc);
 const reload=async()=>{
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.intro);
  expect(saved).toMatchObject({stage:14,passes:28,lastPassed:'BCRASH1'});
  await page.reload();await play(page);
  console.log('Badlands reload',JSON.stringify(await read()));
  await expect.poll(read).toMatchObject({photos,badlands:0,passes:28,stage:1,unlocked:1,city:1,stars:0,title:'BCRASH1',phone:1,skipped:[],faults:[],abandoned:[]});
 };
 await reload();
 // Angel Pine is open in this save: no stars for standing in it. The territory check comes round every 32 frames.
 await page.waitForTimeout(1500);
 expect(await read()).toMatchObject({introduced:0,contact:0,wanted:0});
 const answer=page.getByRole('button',{name:'Action',exact:true});
 await expect(answer).toBeVisible({timeout:40000});
 const ringing=await read();
 console.log('Badlands call',JSON.stringify(ringing));
 expect(ringing).toMatchObject({introduced:0,contact:0,call:8,help:'ANSWER'});
 await page.screenshot({path:info.outputPath('answer.png')});
 await answer.tap();
 await expect.poll(read,{timeout:45000,intervals:[500]}).toMatchObject({introduced:1,contact:1,sprite:37});
 const called=await read();
 console.log('Badlands answered',JSON.stringify(called));
 await saveAtDisc(page,called.disc);
 await reload();
 await expect.poll(read).toMatchObject({introduced:1,contact:1,sprite:37,marker:called.marker});
 if(mode==='bank')await recordScenario(page,40,'First Catalina contact after the call, through the four robbery choices');
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),called.marker);
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.playerOnAMission()&&r.active.filter(({thread}:any)=>thread.name==='CATALIN'&&thread.thisMustBeTheOnlyMissionRunning).length===1;
 },undefined,{timeout:20000});
 expect((await read()).passes).toBe(28);
}
