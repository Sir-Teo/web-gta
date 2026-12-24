import {expect} from '@playwright/test';
import {test,recordScenario,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {assistMissionVehicles} from './missionVehicles';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const resume=process.env.SWEEP_HIGHJACK_FROM;
if(resume)test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('TORENO2 holds alongside the truck, transfers the passenger and delivers the tanker',async({page},info)=>{
 test.skip(!resume&&process.env.SWEEP_VERIFY_TORENO2!=='1','Highjack');
 test.setTimeout(420000);
 const errors:string[]=[];page.on('pageerror',err=>errors.push(err.message));
 page.on('console',msg=>{if(msg.text().startsWith('Terrain window installed without support'))console.log('Terrain',msg.text());});
 const start=resume?await loadCountryside(page,resume):undefined;
 if(start)expect(start).toMatchObject({pass:'DESERT1',passes:57,saves:17});
 else{
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 }
 await page.evaluate(`window.__missionBot={travel:[]};window.__assistMissionVehicles=${assistMissionVehicles.toString()}`);
 if(!resume)await recordScenario(page,76,'direct launch with city unlocked, assisted motorcycle entry, approach and matching the speed of the cab, boarding and delivery');
 const stats={city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
 const before=await page.evaluate(({city,pass,progress,respect,connected})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const state={cash:r.game.money,passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),story:r.globals.getInt32(593*4,true)};
  if(!connected){
   r.game.stats.set(city,3);r.world.setPedCoordinates(1,-705,922,11.3);
   r.loadAndLaunchMission(76);
  }
  return state;
 },{...stats,connected:!!resume});
 if(resume){
  const marker=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime,radar=r.game.radar;
   return radar.traces[radar.index(r.globals.getInt32(2320,true))].position;
  });
  await visit(page,'TORENO2',marker,76,'Ranch save after call 42. Assist travel, speed matching, truck entry and delivery.');
 }
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='TORENO2'));
 const seen=new Set<string>();
 let aligned=false,attached=false,transferred=false,deliveryStart:number|undefined,distance=0;
 let last='',next=0,finish:any,cashAtGarage:number|undefined;
 await expect.poll(async()=>{
  const s=await page.evaluate(({stats,connected})=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='TORENO2')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
   const ms=g.gameTimeMs(),hold=g.state().terrainHold;
   const cab=i(34),driver=i(35),bike=i(36),trailer=i(37),cesar=a(133),v=w.pedVehicle(1),stage=i(41),step=i(42);
   const ride=(h:number)=>{
    if(!h||!m.vehicles.entity(h))return;
    const e=m.vehicles.entity(h),p=w.vehiclePosition(h),q=(e.car?.body??e.body).rotation();
    return {h,hp:w.vehicleHealth(h),p,engine:e.engineRunning,driverOut:e.driverOut,driverless:e.driverless,driverDead:e.driverDead,
     gas:e.gasPedal,brake:e.input?.pedals?.brake,hold:e.holdForEntry,auto:e.autopilot?.native,inputs:e.controlsDisabled,stopped:e.frozen,speed:w.vehicleSpeed(h),wheels:e.wheelGround?.filter(Boolean).length,heading:w.vehicleHeading(h),
     up:1-2*(q.x*q.x+q.z*q.z),waiting:e.waitingForCollision,dead:w.vehicleIsDeadForScript(h),attached:w.isVehicleAttached(h),driver:w.vehicleDriver(h)};
   };
   const npc=(h:number)=>h>0&&m.peds.exists(h)?{hp:m.peds.healthOf(h),seat:w.pedVehicle(h),p:w.pedPosition(h)}:undefined;
   const truck=ride(cab),tank=ride(trailer),motor=ride(bike),passenger=npc(cesar),man=npc(driver),joint=!!(truck&&tank&&w.trailerIsAttachedToCab(trailer,cab));
   const p=w.pedPosition(1);
   if(!b.__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   const boarding=connected&&stage===1&&!v;
   let move;
   if(t&&m.playerControl&&!hold&&g.sim.player.health>0){
    if(boarding){
     if(!b.__missionBot.mount&&motor&&g.state().fadeAlpha===0){
      b.__missionBot.mount=true;
      w.setPedCoordinates(1,motor.p.x-1.4,motor.p.y,motor.p.z);
      move={action:'mount'};
     }
    }else move=b.__assistMissionVehicles(b,[],v);
   }
   const action=move?.action==='wait for the transfer'?'':move?.action??'';
   const msg=r.game.messages;
   return {active:!!t,ms,ip:t&&t.ip-t.base,control:m.playerControl,hold,hp:g.sim.player.health,p,v,truck,tank,motor,passenger,man,joint,action,cesar,
    unlocked:r.game.stats.get(326),faults:g.state().subsystemFaults,stage,step,ready:i(47),timer:i(58),fail:i(44),balance:i(54),anim:f(52),
    cues:[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean),wanted:r.game.wanted.level,pass:r.game.missionPassedKey,money:r.game.money,
    passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect),story:a(593),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },{stats,connected:!!resume});
  if(s.action==='mount'){
   expect(s.motor?.p.z).toBeCloseTo(11.93,1);
   await page.getByRole('button',{name:'Enter',exact:true}).tap({timeout:8000});
  }
  if(s.stage===2&&s.ready===1&&s.joint&&s.passenger?.seat===s.motor?.h&&s.cues.includes('HOLD_1'))aligned=true;
  if(s.stage===3&&s.motor?.attached&&s.timer>3500&&s.joint&&!s.control)attached=true;
  if(s.stage===3&&s.step===6&&s.man?.seat===s.truck?.h&&s.passenger?.seat===s.truck?.h&&!s.motor?.attached)transferred=true;
  if(s.action==='take'){
   expect(s.balance).toBe(16);expect(s.truck?.driver).toBe(-1);
   expect(s.passenger?.seat).toBe(s.truck?.h);expect(s.man?.seat).toBeUndefined();
  }
  if(s.action==='home'){
   expect(s.truck?.driver).toBe(1);expect(s.joint).toBe(true);
  }
  // Income on the bike approach is separate from ADD_SCORE.
  if(s.stage===5&&s.step===3&&s.active&&s.truck&&s.tank)cashAtGarage=s.money;
  if(s.stage===5&&!s.v&&s.truck&&s.truck.driver===s.cesar&&s.tank){
   expect(s.joint).toBe(true);expect(s.truck.engine).toBe(true);expect(s.truck.driverless).toBe(false);
   deliveryStart??=Number(s.truck.p.x);distance=Math.max(distance,deliveryStart-s.truck.p.x);
  }
  const key=[s.stage,s.step,s.balance,s.v,s.control,s.cues,s.joint,s.passenger?.seat,s.man?.seat,s.motor?.attached,s.ready].join('-');
  if(last!==key||s.action||Date.now()>next||!s.active){console.log('HIJACK',JSON.stringify(s));next=Date.now()+1600;last=key;}
  const shot=s.stage===5&&s.step===3?'delivery':s.motor?.attached?'jump':s.stage===3&&s.step===6?'fight':s.action;
  if(shot&&!seen.has(shot)){seen.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||s.hp<=0||!!(s.failed.length||s.skipped.length||errors.length)||s.ms>(resume||process.env.SWEEP_SCENARIO_DIR?270000:72000)||s.stage===2&&!s.v;
 },{timeout:340000,intervals:[80]}).toBe(true);
 expect(errors).toEqual([]);
 await page.screenshot({path:info.outputPath('result.png')});
 console.log('DELIVERY',JSON.stringify({aligned,attached,transferred,distance,initial:before.cash,cashAtGarage,final:finish.money}));
 expect([...seen]).toEqual(expect.arrayContaining(['bridge','alongside','jump','fight','take','home','delivery']));
 expect({aligned,attached,transferred}).toEqual({aligned:true,attached:true,transferred:true});
 expect(distance).toBeGreaterThan(5);
 expect(cashAtGarage).toBeDefined();
 expect(finish.v).toBeUndefined();
 expect(finish).toMatchObject({active:false,control:true,wanted:0,unlocked:1,faults:[],respect:before.respect,failed:[],skipped:[],pass:'DESERT2',money:cashAtGarage!+7000,passes:before.passes+1,progress:before.progress+1,story:before.story+1});
 if(start){
  expect(seen.has('mount')).toBe(true);
  await finishScenario(page);
  expect(await campaign(page)).toMatchObject({pass:'DESERT2',passes:58,progress:start.progress+1,respect:start.respect,errors:[],skips:[],faults:[]});
  await checkpoint(page,info,'highjack',start.doherty!);
 }
});
