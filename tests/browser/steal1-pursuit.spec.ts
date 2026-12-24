import {expect} from '@playwright/test';
import {test,recordScenario,finishScenario} from './recordScenario';
import {assistMissionVehicles} from './missionVehicles';
import {play,saveAtDisc,startAtPine} from './angelPine';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

test.use({hasTouch:true});

test('STEAL1 tracks and spins the Uranus, lets the driver flee and delivers the car to the garage',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_STEAL1!=='1','Zeroing In');
 test.setTimeout(350000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await startAtPine(page,13);
 await page.evaluate(`window.__missionBot={travel:[]};window.__assistMissionVehicles=${assistMissionVehicles.toString()}`);
 await recordScenario(page,67,'direct launch from an Angel Pine checkpoint with San Fierro unlocked, assisted CJ car positioning, heading and approach speed, camera, boarding and delivery');
 const stats={city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
 const before=await page.evaluate(({city,pass,progress,respect})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const state={locked:r.game.garages.garages.find((x:any)=>x.name.toUpperCase()==='MDS1SFS')?.inactive,passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),story:r.globals.getInt32(544*4,true),cash:r.game.money};
  r.game.stats.set(city,1);r.world.setPedCoordinates(1,-2032,176.6,27.84);r.loadAndLaunchMission(67);return state;
 },stats);
 expect(before.locked).toBe(true);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='STEAL1'));
 const seen=new Set<string>(),cues=new Set<string>();
 let spun=false,playback=false;
 let last='',next=0,finish:any;
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='STEAL1')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
   const now=g.gameTimeMs(),hold=g.state().terrainHold;
   const driver=i(443),v=w.pedVehicle(1),p=w.pedPosition(1),car=i(449),target=i(435);
   const ride=(h:number)=>{
    const e=m.vehicles.entity(h);if(!h||!e)return;
    const at=w.vehiclePosition(h),vel=w.getCarSpeedVector(h),fx=w.vehicleForwardX(h),fy=w.vehicleForwardY(h);
    return {h,hp:w.vehicleHealth(h),pos:at,vel,fx,fy,forward:vel.x*fx+vel.y*fy,side:vel.x*fy-vel.y*fx,
     speed:w.vehicleSpeed(h),wheels:e.wheelGround?.filter(Boolean).length,heading:w.vehicleHeading(h),spin:e.car.body.angvel().y,
     visible:w.vehicleIsOnScreen(h),waiting:e.waitingForCollision,contact:e.collisionAge};
   };
   const lead=ride(target),mine=v&&ride(v),driverExists=driver>0&&m.peds.exists(driver);
   const npc=driverExists?{hp:m.peds.healthOf(driver),seat:w.pedVehicle(driver),p:w.pedPosition(driver)}:undefined;
   const browser=window as any;
   if(!browser.__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   const move=t&&m.playerControl&&!hold&&lead&&g.sim.player.health>0&&browser.__assistMissionVehicles(browser,[],v);
   const action=move?.action??'',hits=browser.__missionBot.stealDrive?.hits??0;
   const msg=r.game.messages;
   return {active:!!t,ms:now,ip:t&&t.ip-t.base,control:m.playerControl,hold,p,hp:g.sim.player.health,v,car,mine,lead,npc,
    shop:r.game.garages.garages.find((x:any)=>x.name.toUpperCase()==='MDS1SFS')?.inactive,
    recorded:r.game.vehicleRecordings.playbacks.some((x:any)=>x?.fileNumber===171&&x.vehicle===target),
    stage:[34,40,49,50,51,65].map(i),speed:f(442),ratio:f(364),index:a(7402),hits,garage:r.game.garages.garages.find((x:any)=>x.name.toUpperCase()==='HBGDSFS')?.doorState,action,
    cues:[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean),wanted:r.game.wanted.level,pass:r.game.missionPassedKey,money:r.game.money,
    passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect),story:a(544),mod:a(1499),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },stats);
  if(s.stage[1]===3&&s.ratio>2.2&&s.lead&&s.lead.hp<1000)spun=true;
  if(s.recorded)playback=true;
  for(const cue of s.cues)cues.add(cue);
  if(s.action==='take'){
   expect(s.npc?.hp).toBeGreaterThan(0);expect(s.npc?.seat).toBeUndefined();
   expect(s.lead?.speed).toBeLessThan(1);
  }
  const key=[s.stage.slice(0,5),s.v,s.control,s.cues,s.garage,s.index,s.lead?.hp].join('-');
  if(last!==key||s.action||Date.now()>next||!s.active||s.stage[0]===2&&s.stage[1]===2){console.log('STEAL',JSON.stringify(s));next=Date.now()+2200;last=key;}
  if(['trail','hit','take','garage'].includes(s.action)&&!seen.has(s.action)){seen.add(s.action);await page.screenshot({path:info.outputPath(s.action+'.png')});}
  finish=s;
  return !s.active||s.hp<=0||s.hits>6||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:255000,intervals:[75]}).toBe(true);
 expect(errors).toEqual([]);
 expect([...seen]).toEqual(expect.arrayContaining(['trail','hit','take','garage']));
 expect(spun).toBe(true);expect(playback).toBe(true);
 expect([...cues]).toEqual(expect.arrayContaining(['STL1_05','STL1_06','JAP_MOD','WANG_C']));
 expect(finish.v).toBeUndefined();
 expect(finish).toMatchObject({shop:false,garage:0,wanted:0,money:before.cash+5000,active:false,control:true,failed:[],skipped:[],pass:'STEAL_1',mod:1,
  passes:before.passes+1,progress:before.progress+1,respect:before.respect+5,story:before.story+1});
 await page.screenshot({path:info.outputPath('passed.png')});
 await finishScenario(page);
 const disc=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.game.pickups.at(r.globals.getInt32(3512,true)).position;
 });
 console.log('DISC',JSON.stringify(disc));
 await saveAtDisc(page,disc);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.campaign?.version)).toBe(1);
 await page.reload();await play(page);
 const readBack=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return {money:r.game.money,key:r.game.missionPassedKey,story:r.globals.getInt32(544*4,true),mod:r.globals.getInt32(1499*4,true),
   shop:r.game.garages.garages.find((x:any)=>x.name.toUpperCase()==='MDS1SFS')?.inactive,faults:g.state().subsystemFaults};
 });
 const resumed=await readBack();
 console.log('RESUMED',JSON.stringify(resumed));
 expect(resumed).toEqual({money:finish.money,key:'STEAL_1',story:finish.story,mod:1,shop:false,faults:[]});
 // Older campaign slots have the mission globals but no saved garage table.
 const rows=await page.evaluate(()=>{
  const key='web-gta.progress.v1',slot=JSON.parse(localStorage.getItem(key)!);
  const count=slot.savedLocation.garages.rows.length;
  delete slot.savedLocation.garages;
  localStorage.setItem(key,JSON.stringify(slot));
  return count;
 });
 expect(rows).toBeGreaterThan(0);
 await page.reload();await play(page);
 const legacy=await readBack();
 console.log('LEGACY',JSON.stringify(legacy));
 expect(legacy).toEqual(resumed);
 expect(errors).toEqual([]);
});
