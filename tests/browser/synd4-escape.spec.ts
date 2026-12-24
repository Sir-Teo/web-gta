import {test,recordScenario,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit,walk} from './countryside';
import {expect,type Page,type TestInfo} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
const afterTrail=process.env.SWEEP_ICE_FROM;
if(afterTrail)test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

async function startAtDoherty(page:Page,info:TestInfo,path:string){
 const start=await loadCountryside(page,path);
 expect(start).toMatchObject({pass:'SCRA_2',passes:47,progress:45,syndStage:6,crashStage:2,garageMarker:{sprite:43}});
 const marker=start.garageMarker!.position;
 const clock=()=>page.evaluate(()=>{
  const c=(window as any).__game.missionForProfiling().runtime.game.clock;
  return c.hours*60+c.minutes;
 });
 // A save at Doherty advances six hours. Check the daytime rejection
 // while travelling through the hours outside the contact's window.
 for(let saves=0;saves<3;saves++){
  const minutes=await clock();
  console.log('Doherty minutes',minutes);
  if(minutes<360||minutes>=1200)break;
  await walk(page,marker);
  await page.waitForFunction(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return !r.playerOnAMission()&&r.game.messages.briefs.some((msg:any)=>msg?.key==='MTIME1');
  },undefined,{timeout:12000});
  expect(await campaign(page)).toEqual(start);
  await checkpoint(page,info,'later'+saves,start.doherty!);
  expect(((await clock())-minutes+1440)%1440).toBeGreaterThanOrEqual(360);
 }
 const minutes=await clock();
 expect(minutes<360||minutes>=1200).toBe(true);
 await visit(page,'SYND4',marker,61,'Snail Trail save. Assisted travel and disc saves to reach the night window. Assisted movement and pistol aim.');
 expect(await campaign(page)).toMatchObject({busy:true,passes:47,pass:'SCRA_2',faults:[],errors:[],skips:[]});
 return {progress:start.progress,passes:start.passes,respect:start.respect,money:start.cash};
}

const scooter=process.env.SWEEP_VERIFY_SYND4==='scooter';
test('SYND4 follows the getaway, armed escape on foot, phone pickup and call',async({page},info)=>{
 test.skip(!afterTrail&&!scooter&&process.env.SWEEP_VERIFY_SYND4!=='full','Plays both club scenes and the full chase');
 test.setTimeout(afterTrail?600000:480000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const before=afterTrail?await startAtDoherty(page,info,afterTrail):await (async()=>{
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
  await recordScenario(page,61,'Direct launch with city access. CJ travel and pistol aim assisted. '+(scooter?
   'Parked Broadway destroyed before entering the club to trigger the Pizzaboy branch.':'Original Broadway getaway.'));
  return page.evaluate(stats=>{
   const r=(window as any).__game.missionForProfiling().runtime,game=r.game;
   const initial={progress:game.stats.get(stats.progress),passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),money:game.money};
   game.stats.set(stats.city,2);r.loadAndLaunchMission(61);
   return initial;
  },stats);
 })();
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='SYND4'));

 const steps={roof:false,sky:false,club:false,door:false,chase:0,model:0,follow:0,lastShot:0,exit:0,armed:false,drop:0,phone:false,collected:false};
 const read=()=>page.evaluate(({steps,stats,scooter,skip})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state(),game=r.game;
  if(skip&&!(window as any).__recordScenario&&game.cutscene.running)g.skipCutscene();
  const t=r.active.find(({thread}:any)=>thread.name==='SYND4')?.thread,now=g.gameTimeMs();
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true),globalFloat=(n:number)=>r.globals.getFloat32(n*4,true);
  const ready=t&&m.playerControl&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0;
  const area=state.lighting.area,phase=i(41),ip=t?t.ip-t.base:-1;
  const move=(x:number,y:number,z:number,heading=0)=>{
   w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
  };
  const enter=(name:string,heading:number)=>{
   const slot=g.entryExits().pool.findIndex((e:any)=>e?.name===name&&e.area===area);
   if(slot<0)return false;
   const q=g.entryExitEntrance(slot);move(q.x,q.y,q.z,heading);return true;
  };
  if(ready&&area===0&&!steps.roof&&ip>2000&&ip<3500&&m.vehicles.entity(i(64))?.modelId===575){
   if(scooter)w.explodeVehicle(i(64));
   move(-2660.145,1419.2113,22.8906);steps.roof=true;
  }
  if(ready&&area===0&&steps.roof&&!steps.sky&&ip>=4600&&ip<5243)steps.sky=enter('PDOMES',0);
  if(ready&&area===3&&i(48)===1&&g.sim.player.grounded&&!steps.club){
   move(-2668.7161,1421.8464,905.277);steps.club=true;
  }
  if(ready&&area===3&&phase===1&&!steps.door)steps.door=enter('PDOMES2',180);
  if(ready&&phase===2&&!i(56)&&m.peds.exists(i(39))&&m.peds.healthOf(i(39))>0){
   const id=i(39),car=i(64),p=w.pedPosition(1),{x,y,z}=w.pedPosition(id),gap=Math.hypot(x-p.x,y-p.y);
   const fire=(height:number)=>{
    if(now-steps.lastShot<=150)return;
    if(w.pedActiveWeapon(1)?.type!==23)w.setPedCurrentWeapon(1,23);
    else if(g.fireAt(x,z+height,-y))steps.lastShot=now;
   };
   if(w.pedVehicle(id)===car){
    if(!steps.chase){steps.chase=now;steps.model=m.vehicles.entity(car).modelId;}
    const angle=w.vehicleHeading(car),a=angle*Math.PI/180;
    const forward=(y-p.y)*Math.cos(a)-(x-p.x)*Math.sin(a);
    // Approach from behind and avoid hitting the fuel cap. Stop as soon as the car catches fire.
    if(now-steps.chase>1800&&(gap>26||forward<gap*.91)&&now-steps.follow>850){
     move(x+17*Math.sin(a),y-17*Math.cos(a),z-.32,angle);steps.follow=now;
    }else if(now-steps.chase>3200&&now-steps.follow>200&&forward>=gap*.92&&m.vehicles.entity(car).health>=250)fire(.26);
   }else if(steps.chase&&now-steps.chase>1200&&!w.pedVehicle(id)){
    if(!steps.exit)steps.exit=now;
    if(m.peds.entity(id)?.fleePlayer?.shooting?.phase==='burst')steps.armed=true;
    if(gap>20&&now-steps.follow>1000){
     move(x+12*(p.x-x)/gap,y+12*(p.y-y)/gap,z-1);steps.follow=now;
    }else if(now-steps.exit>550)fire(.28);
   }
  }
  if(ready&&i(56)===1&&i(78)>0&&!steps.phone){
   if(!steps.drop)steps.drop=now;
   if(now-steps.drop>1300){
    move(globalFloat(7304),globalFloat(7306),r.missionLocals.getFloat32(136*4,true)-.5);steps.phone=true;
   }
  }
  if(steps.phone&&i(56)===2)steps.collected=true;
  return {steps,active:!!t,control:m.playerControl,pass:game.missionPassedKey,progress:game.stats.get(stats.progress),
   passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),money:game.money,hp:g.sim.player.health,
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{steps,stats,scooter,skip:!!afterTrail});
 const photos=new Set<string>();
 await expect.poll(async()=>{
  const s=await read();Object.assign(steps,s.steps);
  if(process.env.SWEEP_SCENARIO_DIR||afterTrail)for(const k of ['club','chase','armed','drop','collected'] as const){
   if(steps[k]&&!photos.has(k)){photos.add(k);console.log(k,JSON.stringify(steps));await page.screenshot({path:info.outputPath(k+'.png')});}
  }
  return !s.active||s.faults.length>0;
 },{timeout:360000,intervals:[105]}).toBe(true);
 const finish=await read();
 console.log('SYND4 result',JSON.stringify(finish));
 expect(steps).toMatchObject({roof:true,sky:true,club:true,door:true,model:scooter?448:575,armed:true,phone:true,collected:true});
 expect(finish).toMatchObject({active:false,control:true,pass:'SYND_4',progress:before.progress+1,passes:before.passes+1,
  respect:before.respect+30,money:before.money+12000,faults:[]});
 if(afterTrail){
  await finishScenario(page);
  const after=await campaign(page);
  expect(after).toMatchObject({pass:'SYND_4',passes:48,progress:46,syndStage:7,crashStage:2,
   garageMarker:{sprite:43,position:{x:expect.closeTo(-1717.05,2),y:expect.closeTo(1280.91,2),z:expect.closeTo(6.23,2)}}});
  await checkpoint(page,info,'ice',after.doherty!);
  await visit(page,'SYN5',after.garageMarker!.position,64,'Ice Cold Killa save. Assisted approach to the Pier 69 marker.');
  expect(await campaign(page)).toMatchObject({pass:'SYND_4',passes:48,busy:true,faults:[],errors:[],skips:[]});
 }
 expect(errors).toEqual([]);
});
