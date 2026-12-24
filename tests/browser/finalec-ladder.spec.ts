import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {playFinaleEscape} from './finaleEscape';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const fromEscape=process.env.SWEEP_VERIFY_FINALE_CHAIN==='1';
const ending=process.env.SWEEP_VERIFY_FINALEC_END==='1';
const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,respect:STAT_RESPECT_MISSION,progress:STAT_PROGRESS_MADE};
// This includes the complete opening and car recordings 288 and 289. The ordinary regression
// in script-door-angle.spec.ts checks the same three attachments without the long drive.
test((fromEscape?'From a campaign reload through the timed escape, ':'')+(ending?'FINALEC reaches the epilogue, credits and mission pass':'FINALEC catches Sweet from the moving ladder and hands CJ the passenger gun'),async({page},info)=>{
 test.skip(!fromEscape&&!ending&&process.env.SWEEP_VERIFY_FINALEC_CATCH!=='1','Long chase through the first burst from the passenger seat');
 test.setTimeout((ending?1900000:480000)+(fromEscape?170000:0));
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 if(fromEscape)await playFinaleEscape(page,info,false,errors);
 else{
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
  await recordScenario(page,112,'cities unlocked, assisted Feltzer approach during the ladder chase'+(ending?', assisted aim at active drive-by attackers during the two passenger legs':', through the first passenger burst only'));
 }
 const initial=await page.evaluate(({city,passes,progress,respect,fromEscape})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const start={passes:r.game.stats.get(passes),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect)};
  if(!fromEscape){r.game.stats.set(city,3);r.loadAndLaunchMission(112);}
  return start;
 },{...stats,fromEscape});
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling();
  return m.playerControl&&m.runtime.missionLocals.getInt32(191*4,true)===1;
 },undefined,{timeout:100000});
 let hanging=false,rescue=false;
 await expect.poll(async()=>{
  const state=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,l=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const truck=l(152),car=l(153),sweet=r.globals.getInt32(131*4,true),time=r.globals.getInt32(8009*4,true),stage=l(191);
   if(!r.active.some(({thread}:any)=>thread.name==='FINALEC'))throw Error('FINALEC ended before the driver change');
   const actor=m.peds.entity(sweet);
   if(!actor||g.state().terrainHold)return {stage};
   if(stage>1)return {stage,driver:w.vehicleDriver(car)===sweet,passenger:w.pedVehicle(1)===car};
   if(!actor.offset||!m.playerControl||w.pedVehicle(1)!==car)return {stage};
   const p=w.pedPosition(sweet),v=w.vehicleMatrix(truck),u=w.vehiclePosition(car),f=v.forward,q=v.position;
   if(Math.abs(p.z-q.z)>12)throw Error('Sweet left the ladder frame');
   // Follow at a distance until the script starts the grip counter. The mission owns the
   // 3 x 3 x 4 catch test at 2681696, Sweet's release, the landing animation and both seats.
   const spot=time>0?{x:p.x-1.6*f.x,y:p.y-1.6*f.y,z:q.z-.7}:{x:q.x-f.x*19,y:q.y-f.y*19,z:q.z-.7};
   if(Math.hypot(spot.x-u.x,spot.y-u.y)>1.1||Math.abs(spot.z-u.z)>2){
    w.setCarCoordinatesNoOffset(car,spot.x,spot.y,spot.z);
    w.setVehicleHeading(car,w.vehicleHeading(truck));
    const speed=m.vehicles.entity(truck).car.body.linvel();w.setVehicleForwardSpeed(car,Math.hypot(speed.x,speed.z));
   }
   return {stage,visible:w.pedIsOnScreen(sweet),clip:actor.clip?.name,time};
  });
  if(!hanging&&state.visible&&state.clip==='fin_hang_loop'){
   hanging=true;await page.screenshot({path:info.outputPath('chase.png')});
  }
  if(!rescue&&state.time>0){
   rescue=true;await page.screenshot({path:info.outputPath('catch.png')});
  }
  return state.driver&&state.passenger;
 },{timeout:345000,intervals:[100]}).toBe(true);
 expect(hanging).toBe(true);expect(rescue).toBe(true);
 // Both switch animations pause during the camera cut. Stage 13 follows only when
 // FIN_SWITCH_P reaches its last frame and the mission has handed aiming back to CJ.
 const gunner=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,l=(n:number)=>r.missionLocals.getInt32(n*4,true);
  const car=l(153),sweet=r.globals.getInt32(131*4,true),ammo=g.weapons().inventory.ammo.get(28);
  return {stage:l(191),driver:w.vehicleDriver(car)===sweet,passenger:w.pedVehicle(1)===car,control:m.playerControl,
   ammo:ammo.clip+ammo.reserve,cj:w.pedAnimProgress(1,'FIN_SWITCH_P'),sweet:w.pedAnimProgress(sweet,'FIN_SWITCH_S')};
 });
 await expect.poll(gunner,{timeout:45000,intervals:[200]}).toMatchObject({stage:13,control:true,driver:true,passenger:true});
 await expect(page.locator('.weapon-crosshair')).toBeVisible();
 const before=await gunner();
 await page.keyboard.down('ControlLeft');
 try{
  await expect.poll(async()=>(await gunner()).ammo,{timeout:5000}).toBeLessThan(before.ammo-1);
  await page.screenshot({path:info.outputPath('gunner.png')});
 }finally{await page.keyboard.up('ControlLeft');}
 await page.screenshot({path:info.outputPath('driver-change.png')});
 if(ending){
  // Steer the aim ray toward the nearest car whose occupants are attacking the Feltzer.
  // Control, weapon, ammunition, range, occlusion, damage and all success checks remain live.
  await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),weapons=g.weapons(),shoot=weapons.firePassengerDriveby.bind(weapons);
   weapons.firePassengerDriveby=(car:any,camera:any)=>{
    const p=car.car.body.translation(),locals=m.runtime.missionLocals,own=locals.getInt32(153*4,true);
    let distance=100,target;
    for(const handle of m.peds.handles){
     const rider=m.peds.entity(handle),aim=rider?.driveBy?.target;
     if(aim?.kind!=='vehicle'||aim.handle!==own||rider.gone||rider.health<=0||rider.car.wrecked||rider.car.disposed||rider.car===car)continue;
     const q=rider.car.car.body.translation(),d=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
     if(d<distance){distance=d;target=q;}
    }
    if(!target)return false;
    const o=camera.origin;
    return shoot(car,{origin:o,direction:{x:target.x-o.x,y:target.y+.2-o.y,z:target.z-o.z}});
   };
  });
  const scenes=new Set<string>(),phases=new Set<number>();
  let credits=false,previous='',logged=0;
  const read=()=>page.evaluate(({city,passes,progress,respect})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,game=r.game;
   const t=r.active.find(({thread}:any)=>thread.name==='FINALEC')?.thread;
   const v=(n:number)=>r.globals.getInt32(n*4,true),l=(n:number)=>r.missionLocals.getInt32(n*4,true);
   return {active:!!t,ip:t?.ip,time:Math.floor(g.gameTimeMs()/1000),phase:v(8014),health:v(8013),
    ammo:g.weapons().inventory.ammo.get(28),waves:[v(8015),v(8016),v(8017),v(8018)],end:l(288),scene:game.cutscene.running?game.cutscene.name.toLowerCase():undefined,
    credits:game.credits.going,control:m.playerControl,city:game.stats.get(city),pass:game.missionPassedKey,
    passes:game.stats.get(passes),progress:game.stats.get(progress),respect:game.stats.get(respect),
    hold:g.state().terrainHold,skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};
  },stats);
  let firing=false;
  try{await expect.poll(async()=>{
   const s=await read(),key=JSON.stringify([s.phase,s.waves,s.end,s.scene,s.credits,s.control]);
   if(s.skipped.length||s.gaveUp.length||errors.length||!s.active&&s.pass!=='RIOT_4')throw Error(JSON.stringify({s,errors}));
   const trigger=s.active&&s.control&&(s.phase===1||s.phase===2)&&!s.scene&&!s.credits;
   if(trigger!==firing){
    if(trigger)await page.keyboard.down('ControlLeft');
    else await page.keyboard.up('ControlLeft');
    firing=trigger;
   }
   if(key!==previous||Date.now()-logged>30000){
    console.log('FINALEC',JSON.stringify(s));previous=key;logged=Date.now();
   }
   if(!phases.has(s.phase)||s.scene&&!scenes.has(s.scene)||s.credits&&!credits){
    await page.screenshot({path:info.outputPath(s.scene?s.scene+'.png':s.credits?'credits.png':'phase-'+s.phase+'.png')});
   }
   phases.add(s.phase);if(s.scene)scenes.add(s.scene);if(s.credits)credits=true;
   return !s.active&&s.control&&!s.credits;
  },{timeout:1400000,intervals:[300]}).toBe(true);
  }finally{if(firing)await page.keyboard.up('ControlLeft');}
  expect([...scenes]).toEqual(['riot4e1','riot4e2','epilog']);
  expect(credits).toBe(true);
  expect(await read()).toMatchObject({city:4,pass:'RIOT_4',passes:initial.passes+1,progress:initial.progress+1,respect:initial.respect+150});
  await page.screenshot({path:info.outputPath('ending.png')});
 }
 const m=await page.evaluate(()=>(window as any).__game.missionForProfiling().snapshot());
 expect(m.skipped).toEqual([]);expect(m.gaveUp).toEqual([]);expect(errors).toEqual([]);
});
