import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const full=process.env.SWEEP_VERIFY_MANSION5==='full';
const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};

test(full?'MANSON5 follows Loc from the beach to the studio':'MANSON5 boards the three hovercraft without skipping the beach scene',async({page},info)=>{
 test.setTimeout(full?850000:155000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:85000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 if(full)await recordScenario(page,105,'City unlocked, buggy ride to the beach and travel behind the chase vehicles assisted. Scripted boarding and vehicle changes.');
 const before=await page.evaluate(stats=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const start={story:r.globals.getInt32(626*4,true),passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect)};
  r.game.stats.set(stats.city,3);r.loadAndLaunchMission(105);
  return start;
 },stats);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  if(!(window as any).__recordScenario&&m.runtime.game.cutscene.running)g.skipCutscene();
  return m.playerControl&&g.state().fadeAlpha===0&&m.vehicles.handles.some((h:number)=>m.vehicles.entity(h)?.modelId===424);
 },null,{timeout:full?235000:90000});
 await page.keyboard.press('KeyF',{delay:185});
 const checks={buggy:false,boarding:false,chase:false,pier:false,karts:false};
 let last='',next=0,finish;
 await expect.poll(async()=>{
  const s=await page.evaluate(({stats,full,travelled,pier})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state();
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs();
   const t=r.active.find(({thread}:any)=>thread.name==='MANSON5')?.thread;
   const ride=w.pedVehicle(1),passenger=(n:number)=>i(n)>1&&m.peds.exists(i(n))?w.pedVehicle(i(n)):undefined;
   const p=w.pedPosition(1),loc=i(35)>1&&m.peds.exists(i(35))?w.pedPosition(i(35)):undefined;
   const d=loc?Math.hypot(p.x-loc.x,p.y-loc.y):undefined;
   const files:number[]=r.game.vehicleRecordings.playbacks.filter(Boolean).map((v:any)=>v.fileNumber);
   const hover=files.includes(700),kart=files.includes(704);
   const target=passenger(35),buddy=passenger(34),v=i(41)>0&&m.vehicles.entity(i(41));
   const ready=t&&m.playerControl&&ride>0&&!state.terrainHold&&state.fadeAlpha===0;
   if(ready&&!travelled&&buddy===ride){
    // Park clear of the two scripted dismount points.
    w.setVehicleForwardSpeed(ride,0);w.setVehicleCoordinates(ride,-26,-1155,7.066);travelled=true;
   }else if(full&&ready&&travelled&&loc){
    // Follow the actual playback. Only CJ's own vehicle moves under test control.
    if(hover&&ride===i(39)&&Math.hypot(loc.x-835,loc.y+1907)<153&&!pier){
     w.setVehicleForwardSpeed(ride,0);w.setVehicleCoordinates(ride,834,-1906,11.99);pier=true;
    }else if((hover&&!pier&&ride===i(39)||kart&&ride===i(42))&&(d??0)>(kart?39:68)){
     const a=w.vehicleHeading(i(kart?44:41)),ang=a*Math.PI/180;
     w.setVehicleForwardSpeed(ride,0);
     w.setVehicleCoordinates(ride,loc.x+Math.sin(ang)*11,loc.y-Math.cos(ang)*11,loc.z+.4);
     w.setVehicleHeading(ride,a);
    }
   }
   return {now,active:!!t,ip:t&&t.ip-t.base,control:m.playerControl,cue:r.game.messages.briefs[0]?.key,
    ride,buddy,target,p,loc,d,files,travelled,pier,loaded:!!v&&g.carEntry().clips.loaded(v.animGroup),
    boarded:!!target&&target===i(41),chase:hover&&ride===i(39)&&buddy===i(40)&&target===i(41),
    karts:kart&&ride===i(42)&&target===i(44),hp:g.sim.player.health,pass:r.game.missionPassedKey,
    story:r.globals.getInt32(626*4,true),passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),
    respect:r.game.stats.get(stats.respect),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:state.subsystemFaults};
  },{stats,full,travelled:checks.buggy,pier:checks.pier});
  checks.buggy||=s.travelled;
  checks.boarding||=s.boarded&&s.loaded&&!s.control;
  checks.chase||=s.chase&&s.control&&(s.d??Infinity)<240;
  checks.pier||=s.pier;
  checks.karts||=s.karts&&s.control&&(s.d??Infinity)<130;
  const phase=JSON.stringify(checks);
  if(phase!==last||s.now>=next||!s.active){
   console.log('CHASE',JSON.stringify({checks,...s}));next=s.now+5100;
   if(phase!==last||!s.active)await page.screenshot({path:info.outputPath((s.pass??'chase')+'-'+Object.values(checks).filter(Boolean).length+'.png')});
   last=phase;
  }
  finish=s;
  return !s.active||!!(s.failed.length||s.skipped.length||s.faults.length||errors.length)||s.hp<=0||(!full&&checks.chase)||s.now>(full?495000:58000);
 },{timeout:full?605000:100000,intervals:[110]}).toBe(true);
 expect(errors).toEqual([]);
 expect(finish).toMatchObject({active:!full,failed:[],skipped:[],faults:[]});
 expect(checks).toMatchObject({buggy:true,boarding:true,chase:true});
 if(full){
  expect(checks).toMatchObject({pier:true,karts:true});
  expect(finish).toMatchObject({pass:'MAN_5',control:true,story:before.story+1,passes:before.passes+1,progress:before.progress+1,respect:before.respect+50});
 }
});
