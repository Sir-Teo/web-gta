import {campaign,checkpoint,loadCountryside,visit,walk} from './countryside';
import {test,recordScenario,finishScenario} from './recordScenario';
import {expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
const resume=process.env.SWEEP_VALET_FROM;
if(resume)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
async function triggerWarning(page:Page){
 await page.evaluate(()=>(window as any).__game.setWantedLevel(1));
 await page.waitForFunction(()=>{const r=(window as any).__game.missionForProfiling().runtime;
  return r.missionLocals.getInt32(95*4,true)===1&&r.game.messages.briefs.some((b:any)=>b?.key==='VAL_B3');
 },undefined,{timeout:10000});
}

test('SCRASH3 picks up the uniform, borrows the Merit, parks it and calls the police',async({page},info)=>{
 const repair=process.env.SWEEP_VERIFY_SCRASH3==='repair';
 test.skip(!resume&&!repair&&process.env.SWEEP_VERIFY_SCRASH3!=='full','Plays 555 We Tip including the valet queue and the arrest');
 test.setTimeout(475000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=async()=>{
  if(resume){
   const saved=await loadCountryside(page,resume);
   console.log('garage',JSON.stringify(saved));
   expect(saved).toMatchObject({pass:'GAR_1',passes:39,crashContact:1,crashStage:0,garageStage:1,valetStats:[0,0]});
   await visit(page,'SCRASH3',saved.garageMarker!.position,51,
    'Doherty save. One star supplied, real bribe and saved shotgun. Assisted travel and aim. Keyboard boarding and driving on staged approaches.'+
    (repair?' A door dent tests the repair trip.':''));
   return saved;
  }
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
  await recordScenario(page,51,'City access, M4, aim and player approaches supplied. Keyboard boarding and short drives from staged approaches. The streamed valets, pickup, garage, timer, parking check and arrest run in the original mission.'+(repair?' A scripted dent on the return tests the garage retry.':''));
  const before=await page.evaluate(stats=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   const start={passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress)};
   r.game.stats.set(stats.city,2);r.loadAndLaunchMission(51);
   return start;
  },stats);
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='SCRASH3'));
  return {...before,bribes:0};
 };
 const before=await start();
 const read=()=>page.evaluate(({stats,connected})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state();
  if(connected&&!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene();
  const i=(n:number)=>r.missionLocals.getInt32(4*n,true),a=(n:number)=>r.globals.getInt32(4*n,true);
  const ped=(h:number)=>h>1&&m.peds.exists(h)?{...w.pedPosition(h),ride:w.pedVehicle(h),hp:m.peds.healthOf(h)}:undefined;
  const id=a(1867),car=id>0&&m.vehicles.exists(id)?m.vehicles.entity(id):undefined;
  const ride=w.pedVehicle(1);
  return {now:g.gameTimeMs(),active:r.active.some(({thread}:any)=>thread.name==='SCRASH3'),phase:i(65),step:i(72),
   ready:m.playerControl&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0,control:m.playerControl,
   p:w.pedPosition(1),ride,hp:g.sim.player.health,wanted:r.game.wanted.level,bribes:r.game.stats.get(182),alert:i(95),timer:a(7235),cue:r.game.messages.briefs[0]?.key,
   timed:i(67)===1&&r.game.onscreenTimer.clock.varId===28940,
   valet:ped(a(1876)),underground:a(5286)===1,pickup:i(74),uniform:i(73)===1,attorney:ped(i(37)),arrived:i(107)===2&&i(106)===1,
   car:car&&{id,model:car.modelId,...w.vehiclePosition(id),heading:w.vehicleHeading(id),colour:w.vehicleColours(id),hp:car.health,damaged:car.visiblyDamaged},
   pass:r.game.missionPassedKey,progress:r.game.stats.get(stats.progress),passes:r.game.stats.get(stats.passes),
   rewards:[304,336].map(n=>r.game.stats.get(n)),errors:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{stats,connected:!!resume});
 const walkTo=(x:number,y:number,z:number,heading=0)=>page.evaluate(({x,y,z,heading})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
 },{x,y,z,heading});
 const lineUp=(car:number,x:number,y:number,z:number,heading:number)=>page.evaluate(({car,x,y,z,heading})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setVehicleForwardSpeed(car,0);w.setVehicleHeading(car,heading);w.setCarCoordinatesNoOffset(car,x,y,z);g.render().yaw=heading*Math.PI/180;
 },{car,x,y,z,heading});
 const photo=async(name:string)=>{if(process.env.SWEEP_SCENARIO_DIR)await page.screenshot({path:info.outputPath(name+'.png')});};
 let warned=false,cleared=false;
 let arrest=false,hotel=false,follow=false,ramp=false,pickup=false,wait=false,call=false;
 let armed=0,near=0,left=0,side=0,enter=0,garage=0,back=0,park=0,merit=0;
 let dent=0,repairs=0,previous=0,timer=0,droveIn=false;
 const checks={valet:false,uniform:false,arrival:false,boarded:false,garage:false,replaced:false,parked:false,call:false};
 let held='',last='',next=0,finish:Awaited<ReturnType<typeof read>>|undefined;
 try{
  await expect.poll(async()=>{
   const s=await read(),{phase,step,now,ready,p,ride,car,valet}=s;
   const mark=JSON.stringify([phase,step,s.control,ride,s.cue]);
   if(mark!==last||now>=next){console.log('SCRASH3',JSON.stringify(s));last=mark;next=now+10000;}
   if(!s.active||s.errors.length||s.hp<=0||now>390000){finish=s;return true;}
   let key='';
   if(ready&&phase===1&&!hotel){hotel=true;await walkTo(-1748.4,909.75,23.89);}
   if(ready&&phase===2&&resume&&!cleared){
    // The valet will fail the mission if CJ leads the police underground.
    if(!warned){
     await triggerWarning(page);
     console.log('warning',JSON.stringify(await read()));
     warned=true;
     // Closest street bribe in INITIAL, PC offset 251829.
     await walkTo(-2009,1227,31.4);
     return false;
    }
    if(s.wanted||s.bribes===before.bribes||s.alert)return false;
    expect(s.bribes).toBe(before.bribes+1);
    cleared=true;
    console.log('recovered',JSON.stringify(s));
   }
   if(ready&&phase===2&&valet){
    if(!follow){follow=true;await walkTo(-1753.3,954.4,23.89,45);}
    if(valet.ride)checks.valet=true;
    // Wait for the streamed valet to drive down the ramp and leave the customer's car.
    if(s.underground&&!ramp){ramp=true;await walkTo(-1718.5,983.5,16.57,270);}
    if(ramp&&s.underground&&!valet.ride&&valet.hp>0){
     const {x,y,z}=valet,gap=Math.hypot(x-p.x,y-p.y,z-p.z);
     if(!armed){
      armed=now;
      await page.evaluate(connected=>{
       const w=(window as any).__game.missionForProfiling().runtime.world;
       if(!connected)w.givePedWeapon(1,31,400);
       w.setPedCurrentWeapon(1,connected?25:31);
      },!!resume);
     }
     if(gap>8&&now-near>700){near=now;await walkTo(x,y-4.5,z-1);}
     if(gap<8&&now-armed>350)await page.evaluate(({x,y,z})=>(window as any).__game.fireAt(x,z+.09,-y),{x,y,z});
    }
   }
   if(ready&&phase===3&&s.pickup&&!pickup){
    pickup=true;
    await page.evaluate(()=>{
     const r=(window as any).__game.missionForProfiling().runtime,f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
     r.world.setPedCoordinates(1,f(96),f(97),f(98)-.55);r.world.setPedCurrentWeapon(1,0);
    });
   }
   if(ready&&phase===4&&!wait){
    wait=true;checks.uniform=pickup&&s.uniform&&s.wanted===0;await walkTo(-1757.054,960.119,23.89,260);
   }
   if(ready&&phase===6&&car&&s.arrived&&s.attorney&&!s.attorney.ride&&!ride){
    left||=now;
    if(!side&&now-left>1500){
     side=now;merit=car.id;
     checks.arrival=car.model===551&&car.colour.primary===4&&car.colour.secondary===4;
     const theta=car.heading*Math.PI/180;
     await walkTo(car.x-2.35*Math.cos(theta),car.y-2.35*Math.sin(theta),car.z-.71,car.heading-90);
    }
    if(side&&now-side>700&&!enter){enter=now;await photo('merit');await page.keyboard.press('KeyF',{delay:95});}
   }
   // Stage outside each marker. Let the script take over the drive into the garage and replace the Merit.
   if(ready&&phase===7&&ride){
    if(back){
     // A dent on the way back sends CJ to the garage with the clock still running.
     repairs++;
     if(!car?.damaged||ride!==previous||s.timer>=timer||repairs>2){finish=s;return true;}
     await photo('damage');garage=back=park=0;
    }
    if(!garage){
     garage=now;previous=ride;
     if(!repairs)checks.boarded=!!enter&&ride===merit&&(resume?!s.timed&&s.timer===150000:s.timed&&s.timer>0&&s.timer<=150000);
     await lineUp(ride,-2024.05,178.86,28.75,90);
    }
    if(now-garage>850&&p.x>-2033)key='KeyW';
   }
   if(phase===81&&!checks.garage){checks.garage=!s.control&&ride===merit;await photo('garage');}
   if(ready&&phase===8&&ride&&car){
    if(!back){
     if(ride===previous||ride!==car.id||car.model!==551||car.hp!==1000||car.damaged||car.colour.primary!==4||car.colour.secondary!==4||
        !s.timed||s.timer<=0||(timer>0&&s.timer>=timer)){finish=s;return true;}
     back=now;timer=s.timer;previous=ride;checks.replaced=true;
     await lineUp(ride,-1791.3,971.06,24.97,270);
    }
    if(now-back>850&&p.x<-1779){
     // The replacement spawns inside the garage trigger. Dent it out on the street.
     if(repair&&!dent){
      dent=ride;
      await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.damageVehicleDoor(id,4),ride);
     }else if(ride!==dent)key='KeyW';
    }
   }
   if(ready&&phase===9&&ride){
    // A customer's car can already be parked at (-1696.8, 987).
    // Start clear of it, still outside the box beginning at x=-1691.21.
    if(!park){park=now;droveIn=false;await lineUp(ride,-1692.05,984.8,17.4,270);}
    if(now-park>8000){await photo('missed-bay');finish=s;return true;}
    if(now-park>850){
     key=p.x<-1690.6?'KeyW':'Space';
     if(key==='KeyW')droveIn=true;
    }
   }
   if(phase===30&&ready&&!ride&&!call){
    // The garage must issue a 1000 HP car. Delivery checks the parking
    // box (+10251) and visible damage (+11022), not incidental HP loss.
    call=true;checks.parked=droveIn&&s.timer>0&&!s.timed&&car?.id===previous&&!car.damaged&&
     Math.abs(car.x+1688.2136)<=3&&Math.abs(car.y-987.1218)<=3&&Math.abs(car.z-16.5855)<=3;
    await photo('parked');await walkTo(-1742.300,940.811,23.897);
   }
   if(phase===10&&call&&!s.control)checks.call=true;
   if(phase===10&&step===7&&!arrest){arrest=true;await photo('arrest');}
   if(held!==key){if(held)await page.keyboard.up(held);held=key;if(held)await page.keyboard.down(held);}
   return false;
  },{timeout:421000,intervals:[95]}).toBe(true);
 }finally{if(held)await page.keyboard.up(held);}
 console.log('SCRASH3 finish',JSON.stringify({finish,checks,repairs}));
 if(repair)expect(repairs).toBeGreaterThan(0);
 expect(checks).toEqual({valet:true,uniform:true,arrival:true,boarded:true,garage:true,replaced:true,parked:true,call:true});
 expect(finish).toMatchObject({active:false,control:true,pass:'SCRA_1',errors:[],wanted:0,
  progress:before.progress+1,passes:before.passes+1,rewards:[1,1]});
 if(resume){
  expect(warned&&cleared).toBe(true);
  await finishScenario(page);
  const after=await campaign(page);
  expect(after).toMatchObject({pass:'SCRA_1',passes:40,crashStage:1,garageStage:1,valetStats:[1,1],garageMarker:{sprite:15}});
  await checkpoint(page,info,'valet',after.doherty!);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!));
  expect(saved.owned).not.toContain(31);
  expect(saved.ammo.find(([id]:number[])=>id===25)?.slice(1).reduce((a:number,b:number)=>a+b,0)).toBeLessThan(13);
 }
 expect(errors).toEqual([]);
});

test('leading police into the valet garage fails the job and leaves the contact available for a retry',async({page})=>{
 test.skip(!resume||!!process.env.SWEEP_SCENARIO_DIR,'Campaign failure and retry use the Doherty slot outside recorded passes');
 test.setTimeout(165000);
 const saved=await loadCountryside(page,resume!);
 const contact=saved.garageMarker!.position;
 await visit(page,'SCRASH3',contact,51);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  if(r.game.cutscene.running)g.skipCutscene();
  return m.playerControl&&r.missionLocals.getInt32(65*4,true)===1&&!g.state().fadeAlpha;
 },undefined,{timeout:30000});
 await walk(page,{x:-1748.4,y:909.75,z:23.89});
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling();
  return m.playerControl&&m.runtime.missionLocals.getInt32(65*4,true)===2;
 },undefined,{timeout:45000});
 await triggerWarning(page);
 // Inside the six bounds at PC 1406309–1406359. The player still has the star.
 await walk(page,{x:-1718.5,y:983.5,z:16.57});
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.game.messages.briefs.some((b:any)=>b?.key==='VAL_B4')&&r.game.messages.big.flat().some((b:any)=>b?.key==='M_FAIL');
 },undefined,{timeout:15000});
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling();
  return m.playerControl&&!m.runtime.playerOnAMission()&&!m.runtime.active.some(({thread}:any)=>thread.name==='SCRASH3');
 });
 const after=await campaign(page);
 console.log('wanted failure',JSON.stringify(after));
 expect(after).toMatchObject({passes:saved.passes,progress:saved.progress,crashStage:0,garageStage:1,crashContact:1,
  valetStats:[0,0],bribes:saved.bribes,garageMarker:saved.garageMarker,cash:saved.cash,skips:[],faults:[],errors:[]});
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.wantedMultiplier)).toBe(1);
 await walk(page,{x:-2009,y:1227,z:31.4});
 await expect.poll(async()=>(await campaign(page)).bribes,{timeout:15000}).toBe(saved.bribes+1);
 await visit(page,'SCRASH3',contact,51);
});
