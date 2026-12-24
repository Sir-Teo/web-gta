import {test,recordScenario,finishScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const resume=process.env.SWEEP_TRAIL_FROM;
if(resume)test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
test('SCRASH2 follows the scheduled train, the reporter on foot, the taxi and the meeting on the pier',async({page},info)=>{
 test.skip(!resume&&process.env.SWEEP_VERIFY_SCRASH2!=='full','Plays Snail Trail with the full train journey');
 test.setTimeout(850000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const before=await (async()=>{
  if(resume){
   const start=await loadCountryside(page,resume);
   expect(start).toMatchObject({passes:46,pass:'SYND_3',syndStage:6,crashStage:1,garageMarker:{sprite:16}});
   const rounds=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,34));
   await visit(page,'SCRASH2',start.garageMarker!.position,52,'Outrider save. Assisted movement to rifle, stations, taxi and pier. Assisted weapon selection and aim.');
   return {...start,rounds};
  }
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
  await recordScenario(page,52,'San Fierro unlocked. Player travel assisted to the rifle, stations, behind the taxi and to the pier. Aim assisted with the mission rifle. Original train timetable, reporter walk, taxi and mission timers.');
  return page.evaluate(stats=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   const start={cash:r.game.money,rounds:0,passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress)};
   r.game.stats.set(stats.city,2);r.loadAndLaunchMission(52);
   return start;
  },stats);
 })();
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='SCRASH2'));
 const read=()=>page.evaluate(stats=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state();
  if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene();
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true);
  const ped=(id:number)=>id>1&&m.peds.exists(id)?{id,...w.pedPosition(id),hp:m.peds.healthOf(id),ride:w.pedVehicle(id),
   feet:m.peds.entity(id)?.actor?.player.position.y}:undefined;
  const car=(id:number)=>id>0&&m.vehicles.exists(id)&&m.vehicles.entity(id)?
   {id,...w.vehiclePosition(id),model:m.vehicles.entity(id).modelId,speed:w.vehicleSpeed(id),heading:w.vehicleHeading(id)}:undefined;
  return {now:g.gameTimeMs(),active:r.active.some(({thread}:any)=>thread.name==='SCRASH2'),phase:i(34),step:i(35),
   ready:m.playerControl&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0,control:m.playerControl,
   p:w.pedPosition(1),hp:g.sim.player.health,pickup:i(95),rifle:w.pedWeaponAmmo(1,34),scope:g.weapons().firstPerson,cue:r.game.messages.briefs[0]?.key,
   engine:car(i(81)),carriage:car(i(83)),trainDistance:i(120),stopped:i(140),reporter:ped(i(78)),driver:ped(i(79)),
   contact:ped(i(80)),taxi:car(i(87)),route:i(101),waypoint:i(127),grace:i(152),suspicion:r.globals.getInt32(7238*4,true),
   pass:r.game.missionPassedKey,progress:r.game.stats.get(stats.progress),passes:r.game.stats.get(stats.passes),
   errors:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },stats);
 const walkTo=(x:number,y:number,z:number,heading=0)=>page.evaluate(({x,y,z,heading})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
 },{x,y,z,heading});
 const checks={rifle:false,departure:false,arrival:false,platform:false,street:false,taxi:false,meeting:false};
 const photo=async(name:string)=>{if(process.env.SWEEP_SCENARIO_DIR)await page.screenshot({path:info.outputPath(name+'.png')});};
 let pick=false,station=false,market=false,pier=0,lastMove=0,lastShot=0;
 const road:{x:number;y:number;z:number}[]=[];
 let next=0,last='',finish:Awaited<ReturnType<typeof read>>|undefined;
 await expect.poll(async()=>{
  const s=await read(),{phase,step,now,ready,p,engine,taxi,reporter,driver,contact}=s;
  const mark=JSON.stringify([phase,step,s.cue,s.route,s.waypoint,reporter?.ride]);
  if(mark!==last||now>=next){console.log('SCRASH2',JSON.stringify(s));last=mark;next=now+12000;}
  if(!s.active||s.errors.length||s.hp<=0||now>730000){finish=s;return true;}
  if(ready&&phase===1&&s.pickup>0&&!pick){pick=true;await walkTo(-2063.225,258.327,34.74,180);}
  if(ready&&phase===2&&!station){station=true;checks.rifle=pick&&s.rifle===before.rounds+5;await walkTo(-1952.791,136.561,25.273,270);}
  if(phase===3&&engine){
   if(engine.speed>15&&engine.y<0)checks.departure=true;
   if(ready&&!market&&s.trainDistance>0&&s.trainDistance<360){
    market=true;await walkTo(815.045,-1323.097,12.504,180);
   }
   if(market&&step>=2&&engine.x>820&&engine.y<-1370&&engine.speed<.5)checks.arrival=true;
  }
  if(phase===4&&reporter){
   if(s.carriage?.model===570&&!reporter.ride&&Math.abs(reporter.feet+1.508)<.1)checks.platform=true;
   if(reporter.feet>12&&step>=7)checks.street=true;
  }
  if(ready&&phase===5&&taxi&&reporter){
   if(!checks.taxi&&taxi.model===420&&taxi.id===reporter.ride&&taxi.id===driver?.ride){
    checks.taxi=true;await photo('taxi');
   }
   // Follow the road already travelled. Cutting across the next turn can trip the spook meter.
   const {x,y,z}=taxi,previous=road.at(-1),gap=Math.hypot(p.x-x,p.y-y);
   if(!previous||Math.hypot(previous.x-x,previous.y-y)>2.4)road.push({x,y,z});
   if(road.length>180)road.shift();
   if((gap>80||gap<45&&!s.grace)&&now-lastMove>650){
    const angle=taxi.heading*Math.PI/180;
    let target={x:x+60*Math.sin(angle),y:y-60*Math.cos(angle),z},best=Infinity;
    for(let j=road.length-1;j>=0;j--){
     const q=road[j]!,d=Math.hypot(q.x-x,q.y-y);
     if(d>90)break;
     if(d>51&&Math.abs(d-62)<best){target=q;best=Math.abs(d-62);}
    }
    await walkTo(target.x,target.y,target.z-.45,Math.atan2(target.x-x,y-target.y)*180/Math.PI);
    lastMove=now;
   }
  }
  if(ready&&phase===6&&step>=1&&!pier){
   // Both scripts alert the contact inside 30 m. Stay along the pier, beyond that radius.
   pier=now;await walkTo(362.7,-1996.8,6.84,180);
   await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCurrentWeapon(1,34));
   if(resume)await page.getByRole('button',{name:'Aim',exact:true}).tap();
   else{await page.mouse.move(360,240);await page.mouse.down({button:'right'});}
  }
  if(ready&&phase===6&&pier&&now-pier>1100&&step>=4&&step<99){
   if(!checks.meeting&&reporter?.hp>0&&contact?.hp>0){
    checks.meeting=Math.hypot(reporter.x-contact.x,reporter.y-contact.y)<2&&reporter.y<-2033;
    if(checks.meeting)await photo('meeting');
   }
   const target=reporter?.hp>0?reporter:contact;
   if(checks.meeting&&target?.hp>0&&now-lastShot>520){
    if(await page.evaluate(({x,y,z})=>(window as any).__game.fireAt(x,z+.32,-y),target))lastShot=now;
   }
  }
  return false;
 },{timeout:805000,intervals:[105]}).toBe(true);
 if(pier&&!resume)await page.mouse.up({button:'right'});
 // The save disc requires CJ to put down the rifle. Touch Aim stays
 // latched after firing, unlike the held mouse button in the direct run.
 if(resume&&finish?.scope==='sniper'){
  await page.getByRole('button',{name:'Aim',exact:true}).tap();
  await page.waitForFunction(()=>{
   const w=(window as any).__game.weapons();
   return !w.aiming&&w.inventory.cooldown<=0;
  },undefined,{timeout:10000});
 }
 console.log('SCRASH2 finish',JSON.stringify({finish,checks}));
 expect(checks).toEqual({rifle:true,departure:true,arrival:true,platform:true,street:true,taxi:true,meeting:true});
 expect(finish).toMatchObject({active:false,control:true,pass:'SCRA_2',errors:[],
  progress:before.progress+1,passes:before.passes+1});
 if(resume){
  await finishScenario(page);
  await expect.poll(()=>campaign(page),{timeout:20000}).toMatchObject({pass:'SCRA_2',cash:before.cash,crashStage:2,
   syndStage:6,garageMarker:{sprite:43},crashContact:0});
  const after=await campaign(page);
  await checkpoint(page,info,'trail',after.doherty!);
  expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,34))).toBe(finish!.rifle);
 }
 expect(errors).toEqual([]);
});
