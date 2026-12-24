import {test,recordScenario,scenarioTimeout,finishScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {STAT_CITY_UNLOCKED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

// Record the keyboard and phone runs in separate SWEEP_SCENARIO_DIR directories.
const resume=process.env.SWEEP_TBONE_FROM;
const drop=process.env.DRIV2_DROP==='1';
const onFoot=process.env.DRIV2_FOOT==='1';
const touch=!!resume||process.env.DRIV2_TOUCH==='1';
const setup=['Assisted travel to the ambush, couriers and delivery.',touch?'Touch Grab.':'Left Ctrl.',
 drop?'Staged 1 and 2 HP losses on first courier.':'',onFoot?'First grab on foot, assisted dismount and remount.':''].filter(Boolean).join(' ');
if(touch)test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test(`DRIV2 collects four packages with ${touch?'touch Grab':'Left Ctrl'} and registers the delivery`,async({page},testInfo)=>{
 test.setTimeout(scenarioTimeout(180000));
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const initial=await (async()=>{
  if(resume){
   const before=await loadCountryside(page,resume);
   expect(before).toMatchObject({passes:43,pass:'SYND_2',syndStage:3,jizzyStat:1,clubMarker:{sprite:23}});
   await visit(page,'DRIV2',before.clubMarker!.position,65,'Jizzy save. '+setup);
   return {...before,money:before.cash};
  }
  await page.goto(touch?'/?touch=1':'/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
  await recordScenario(page,65,'City unlocked. '+setup);
  return page.evaluate(({city,progress,respect})=>{
   const {runtime:r}=(window as any).__game.missionForProfiling();
   r.game.stats.set(city,3);
   const state={progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),money:r.game.money,passes:r.game.stats.get(147)};
   r.loadAndLaunchMission(65);
   return state;
  },{city:STAT_CITY_UNLOCKED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION});
 })();
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene();
  const t=r.active.find(({thread}:any)=>thread.name==='DRIV2')?.thread;
  return t&&t.ip-t.base===1285&&m.playerControl&&!g.state().terrainHold;
 },undefined,{timeout:scenarioTimeout(40000)});
 // The mission sets up the couriers, attaches their packages and puts CJ on his own FCR-900.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1820.72,382.73,16.04));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,l=(n:number)=>r.missionLocals.getInt32(n*4,true);
  return l(127)===1&&m.playerControl&&!g.state().terrainHold&&r.world.pedVehicle(1)===l(35);
 },undefined,{timeout:45000});
 // Stage only CJ's approach. Leave the other bikes, package positions, button latch (167@) and counter to DRIV2.
 const grab=page.getByRole('button',{name:'Grab',exact:true});
 if(touch){
  await expect(grab).toBeVisible();
  const fire=page.getByRole('button',{name:'Fire',exact:true});
  await expect(fire).toBeVisible();
  if(!resume){
   // Direct starts are unarmed. Check that holding Fire still presses
   // circle without arming the script's one-grab-per-press latch.
   await fire.hover();await page.mouse.down();
   try{
    await expect.poll(()=>page.evaluate(()=>{
     const r=(window as any).__game.missionForProfiling().runtime,p=r.game.pads.pads[0];
     return [p.circle,p.leftShoulder1,r.missionLocals.getInt32(167*4,true)];
    })).toEqual([255,0,0]);
   }finally{await page.mouse.up();}
  }
  await page.screenshot({path:testInfo.outputPath('couriers.png')});
 }
 const trace=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,l=(i:number)=>r.missionLocals.getInt32(i*4,true);
  return {now:g.gameTimeMs(),weapon:g.weapons().inventory.selected,ammo:w.pedWeaponAmmo(1,28),wanted:r.game.wanted.level,
   cash:r.game.money,count:r.globals.getInt32(7740,true),flags:[123,124,125,126].map(l),couriers:[58,59,60,61].map(n=>w.vehicleHealth(l(n))),
   packages:[38,39,40,41].map(n=>r.game.objects.exists(l(n))?r.game.objects.isAttached(l(n)):null),
   control:m.playerControl,ride:w.pedVehicle(1),bike:l(35),cue:r.game.messages.briefs[0]?.key};
 });
 const chase=await trace();
 console.log('chase',JSON.stringify(chase));
 // Apply controlled damage alongside courier 1. DRIV2 samples integer HP
 // once per pass. One point is harmless, a two-point loss drops the box.
 if(drop){
  const courier=(damage=0)=>page.evaluate(damage=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,l=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const bike=l(35),other=l(58),rider=l(54),objects=r.game.objects;
   if(damage){
    const p=w.vehiclePosition(other),heading=w.vehicleHeading(other),a=heading*Math.PI/180,v=m.vehicles.entity(other).car.body.linvel();
    w.setCarCoordinatesNoOffset(bike,p.x+1.55*Math.cos(a),p.y+1.55*Math.sin(a),p.z);
    w.setVehicleHeading(bike,heading);w.setVehicleForwardSpeed(bike,Math.hypot(v.x,v.z));
    w.setVehicleHealth(other,w.vehicleHealth(other)-damage);
   }
   return {hp:l(70),attached:objects.isAttached(l(38)),held:w.pedIsHoldingObject(rider,l(38)),
    mounted:w.pedVehicle(rider)===other,mode:l(159),count:r.globals.getInt32(7740,true)};
  },damage);
  await expect.poll(courier).toMatchObject({hp:1000,attached:true,mounted:true});
  await courier(1);
  await expect.poll(courier).toMatchObject({hp:999,attached:true,count:0});
  console.log('before drop',await courier(2));
  await expect.poll(courier,{intervals:[30]}).toMatchObject({hp:997,attached:false,mounted:false,count:0});
  await expect.poll(courier,{intervals:[30],timeout:20000}).toMatchObject({held:true,mode:2,count:0});
  await expect.poll(courier,{timeout:20000}).toMatchObject({attached:true,mounted:true,held:false,mode:1,count:0});
  console.log('recovered',await courier());
 }
 for(let i=0;i<4;i++){
  const walk=onFoot&&i===0;
  if(walk){
   await page.evaluate(()=>{
    const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
    w.warpPedFromCarToCoord(1,p.x+2,p.y,p.z);
   });
   if(touch){
    await expect(page.getByRole('button',{name:'Crouch',exact:true})).toBeVisible();
    await expect(grab).toBeVisible();
   }
   await expect(page.locator('.help-box')).toContainText(touch?'GRAB':'TAB');
   await page.screenshot({path:testInfo.outputPath('foot.png')});
  }
  const key=walk?'Tab':'ControlLeft';
  let pressed=false;
  await expect.poll(async()=>{
   const state=await page.evaluate(({i,walk})=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
    const l=(n:number)=>r.missionLocals.getInt32(n*4,true);
    const count=r.globals.getInt32(1935*4,true),h=l(38+i),bike=l(35),other=l(58+i),objects=r.game.objects;
    if(count>i)return l(123+i)===1&&!objects.exists(h)?'collected':'inconsistent';
    if(l(167)===1)return 'release';
    if(!m.playerControl||g.state().terrainHold||(walk?!!w.pedVehicle(1):w.pedVehicle(1)!==bike)||!objects.exists(h)||!objects.isAttached(h))return 'waiting';
    const p=objects.at(h).position,c=w.pedPosition(1);
    if(Math.max(Math.abs(c.x-p.x),Math.abs(c.y-p.y),Math.abs(c.z-p.z))<=2)return 'in reach';
    const heading=w.vehicleHeading(other),a=heading*Math.PI/180,v=m.vehicles.entity(other).car.body.linvel();
    if(walk){
     w.setPedCoordinates(1,p.x+1.5*Math.cos(a)-Math.sin(a),p.y+1.5*Math.sin(a)+Math.cos(a),p.z-.9);
     return 'following';
    }
    // Use the other FCR's chassis height. SET_CAR_COORDINATES adds another model lift to the package.
    w.setCarCoordinatesNoOffset(bike,p.x+1.45*Math.cos(a)-.75*Math.sin(a),p.y+1.45*Math.sin(a)+.75*Math.cos(a),w.vehiclePosition(other).z);
    w.setVehicleHeading(bike,heading);
    w.setVehicleForwardSpeed(bike,Math.hypot(v.x,v.z));
    return 'following';
   },{i,walk});
   if(pressed&&state!=='in reach'){await page.keyboard.up(key);pressed=false;}
   if(!pressed&&state==='in reach'){
    if(touch)await grab.tap();
    else{await page.keyboard.down(key);pressed=true;}
   }
   return state==='collected'&&pressed===false;
  },{message:`Package ${i+1}`,intervals:[60],timeout:15000}).toBe(true);
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.missionLocals.getInt32(167*4,true)===0);
  const taken=await trace();
  expect(taken).toMatchObject({count:i+1,ammo:chase.ammo,cash:initial.money,wanted:0});
  console.log('snatch',JSON.stringify(taken));
  if(walk){
   expect(taken.ride).toBeFalsy();
   await page.evaluate(bike=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,bike),chase.bike);
  }
 }
 // HJ tracks at least ten ticks after takeoff, including grounded ticks. Wait for
 // its outer loop (PC 159712, outside the measurement loop at 160892) so assisted travel cannot inflate the stunt bonus.
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,bike=r.missionLocals.getInt32(35*4,true);
  if(!r.missionLocals.getInt32(166*4,true)||g.state().terrainHold||r.world.vehicleIsInAirProper(bike)||
     r.active.some(({thread:t}:any)=>t.name==='HJ'&&t.ip===160892))return false;
  const f=(i:number)=>r.missionLocals.getFloat32(i*4,true);
  r.world.setVehicleCoordinates(bike,f(93),f(94),f(95));
  return true;
 });
 await expect.poll(()=>page.evaluate(({progress,respect})=>{
  const m=(window as any).__game.missionForProfiling(),{runtime:r}=m;
  return {passed:r.game.missionPassedKey,active:r.active.some(({thread}:any)=>thread.name==='DRIV2'),
   control:m.playerControl,progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),money:r.game.money,
   passes:r.game.stats.get(147),gaveUp:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
 },{progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION}),{timeout:45000}).toEqual({
  passed:'FAR_2',active:false,control:true,progress:initial.progress+1,respect:initial.respect+20,
  money:initial.money+5000,passes:initial.passes+1,gaveUp:[],skipped:[],
 });
 if(touch)await expect(grab).toBeHidden();
 if(resume){
  await finishScenario(page);
  const after=await campaign(page);console.log('delivered',JSON.stringify(after));
  expect(after).toMatchObject({pass:'FAR_2',syndStage:4,syndContact:1,cash:initial.money+5000});
  await checkpoint(page,testInfo,'tbone',after.doherty!);
 }
 expect(errors).toEqual([]);
});
