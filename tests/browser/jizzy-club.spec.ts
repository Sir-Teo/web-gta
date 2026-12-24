import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
const fromPhoto=process.env.SWEEP_JIZZY_FROM;
test('Jizzy moves to the club after the garage introduction without awarding the mission',async({page},info)=>{
 test.skip(!fromPhoto,'Supply the Photo Opportunity disc save');
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,fromPhoto!);
 expect(start).toMatchObject({passes:42,pass:'SYND_1',syndStage:1,clubIntro:0,jizzyStat:0});
 await visit(page,'SYN2',start.garageMarker!.position,59,'First visit after Photo Opportunity. Assisted travel and cutscene skip.');
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  if(r.game.cutscene.running)g.skipCutscene();
  return !r.playerOnAMission()&&!r.active.some(({thread}:any)=>thread.name==='SYN2');
 },undefined,{timeout:65000});
 await finishScenario(page);
 const after=await campaign(page);console.log('club intro',JSON.stringify(after));
 expect(after).toMatchObject({passes:start.passes,pass:start.pass,cash:start.cash,respect:start.respect,progress:start.progress,
  syndStage:2,clubIntro:1,jizzyStat:0,syndContact:1});
 expect(after.garageMarker).toBeUndefined();
 expect(after.clubMarker).toBeTruthy();
 await checkpoint(page,info,'club',after.doherty!);
 expect(errors).toEqual([]);
});

const club=process.env.SWEEP_CLUB_FROM;
test('Jizzy from the club through the Broadway jobs and the convoy',async({page},info)=>{
 test.skip(!club,'Supply the club introduction save');
 test.setTimeout(530000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,club!);
 expect(start).toMatchObject({passes:42,syndStage:2,clubIntro:1,jizzyStat:0,clubMarker:{sprite:23}});
 await visit(page,'SYN2',start.clubMarker!.position,59,'Second visit. Skip cutscene. Assisted travel, combat positioning, aiming and vehicle transfers.');
 const failure=process.env.SWEEP_CLUB_FAIL;
 if(failure&&!['timer','rescue'].includes(failure))throw Error('SWEEP_CLUB_FAIL must be timer or rescue');
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n,true);
  if(r.game.cutscene.running)g.skipCutscene();
  const ped=(n:number)=>{
   const id=i(n);
   if(id>1&&m.peds.exists(id))return {id,hp:w.pedHealth(id),p:w.pedPosition(id),car:w.pedVehicle(id)};
  };
  const car=(n:number)=>{
   const id=i(n);
   if(id>1&&m.vehicles.entity(id))return {id,hp:w.vehicleHealth(id),p:w.vehiclePosition(id),driver:w.vehicleDriver(id),f:w.vehicleMatrix(id).forward};
  };
  const t=r.active.find(({thread}:any)=>thread.name==='SYN2')?.thread;
  const timer=r.game.onscreenTimer;
  return {now:g.gameTimeMs(),active:!!t,ip:t&&t.ip-t.base,phase:i(34),step:i(35),failed:i(37),control:m.playerControl,
   held:g.state().terrainHold,ride:w.pedVehicle(1),p:w.pedPosition(1),hp:g.sim.player.health,weapon:g.weapons().inventory.selected,fp:g.weapons().firstPerson,grounded:g.sim.player.grounded,
   ammo:[25,28,35].map(n=>w.pedWeaponAmmo(1,n)),car:car(59),passenger:ped(67),rival:ped(71),protected:ped(69),a:ped(75),b:ped(76),
   limo:car(244),escort:car(256),preacher:ped(246),guard:ped(248),driver:ped(260),
   clockLabel:document.querySelector('.mission-timers .timer-label')?.textContent,
   clock:timer.clock.varId,countdown:a(29204),bar:timer.counters[0].varId,health:a(29208),cue:r.game.messages.briefs[0]?.key,
   faults:g.state().subsystemFaults,errors:m.gaveUp,skips:[...m.skipped.values()]};
 });
 const drive=(id:number,x:number,y:number,z:number,heading:number)=>page.evaluate(({id,x,y,z,heading})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleHeading(id,heading);w.setVehicleCoordinates(id,x,y,z);
 },{id,x,y,z,heading});
 const move=(x:number,y:number,z:number)=>page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  if(w.pedVehicle(1))w.warpPedFromCarToCoord(1,x,y,z);
  else w.setPedCoordinatesNoOffset(1,x,y,z);
 },{x,y,z});
 let last='',log=0,board=0,shot=0,placed=0,armed=0,entered=false;
 const traveled=new Set<number>(),checks=new Set<string>();
 await expect.poll(async()=>{
  const s=await read(),{now,phase,step,ride,car}=s;
  const mark=[phase,step,s.failed,s.control,ride,s.cue,s.clock,s.bar].join('/');
  if(last!==mark||log<now){last=mark;log=now+4000;console.log('clubrun',JSON.stringify(s));}
  if(s.errors.length||s.skips.length||s.faults.length||errors.length)throw Error(JSON.stringify({s,errors}));
  if(!s.active)return true;
  if(s.clock===29204&&s.countdown>0){
   checks.add('timer');
   if(s.clockLabel==='Time')checks.add('label');
  }
  if(s.bar===29208&&s.health>0)checks.add('health');
  if(s.held||!s.control||!car||phase<3||s.failed)return false;
  if(failure==='timer'&&phase===4||failure==='rescue'&&phase===5)return false;
  if(phase===3&&s.passenger?.car===car.id)checks.add('passenger');
  if(phase===3&&ride===car.id&&step>=2&&s.ammo[1]===250)checks.add('smg');
  const target=phase===4?s.rival:phase===5?(s.a?.hp>0?s.a:s.b):undefined;
  if((phase===4||phase===5)&&traveled.has(phase)&&target&&target.hp>0){
   const {x,y,z}=target.p;
   if(ride||Math.hypot(x-s.p.x,y-s.p.y)>10&&now-placed>1000){
    await move(x+5,y,z);placed=now;armed=0;return false;
   }
   if(now-placed<350)return false;
   const weapon=s.ammo[0]?25:28;
   if(!armed||s.weapon!==weapon){
    await page.evaluate(weapon=>(window as any).__game.missionForProfiling().runtime.world.setPedCurrentWeapon(1,weapon),weapon);
    armed=now;return false;
   }
   if(now-armed>350&&now-shot>(weapon===25?950:150)){
    const fired=await page.evaluate(({x,y,z})=>(window as any).__game.fireAt(x,z+.1,-y),{x,y,z});
    console.log('shot',phase,target.id,target.hp,fired);shot=now;
   }
   return false;
  }
  if(phase===7){
   const victim=[s.guard,s.driver,s.preacher].find(p=>p?.hp>0);
   if(!victim||step<1)return false;
   const vehicle=victim.car&&victim.car===s.limo?.id?s.limo:victim.car&&victim.car===s.escort?.id?s.escort:undefined;
   const {x,y,z}=vehicle?.p??victim.p;
   const dist=Math.hypot(s.p.x-x,s.p.y-y);
   if(ride||(dist>49||dist<12||Math.abs(s.p.z-z)>9)&&now-placed>1100){
    // Follow on the road behind the convoy. Check terrain at the firing point.
    await page.evaluate(({x,y,z,f})=>{
     const w=(window as any).__game.missionForProfiling().runtime.world;
     const px=x-17*f.x,py=y-17*f.y,h=w.groundZFor3DCoord(px,py,z+6);
     const ground=Number.isFinite(h)&&Math.abs(h-z)<8?h:z;
     if(w.pedVehicle(1))w.warpPedFromCarToCoord(1,px,py,ground+1);
     else w.setPedCoordinatesNoOffset(1,px,py,ground+1);
    },{x,y,z,f:vehicle?.f??{x:1,y:0}});
    placed=now;return false;
   }
   if(!s.grounded)return false;
   if(s.weapon!==35){
    await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCurrentWeapon(1,35));
    await page.touchscreen.tap(554,181);armed=now;return false;
   }
   if(s.fp!=='rocket'){
    if(now-armed>400){
     await page.locator('.touch-button.aim').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:72});
     armed=now;
    }
    return false;
   }
   if(now-shot>1350){
    const fired=await page.evaluate(({x,y,z})=>(window as any).__game.fireAt(x,z,-y),{x,y,z});
    console.log('rocket',victim.id,vehicle?.id,fired);shot=now;
   }
   return false;
  }
  if(ride!==car.id){
   if(now-board>3500){
    if(!entered){
     await page.evaluate(id=>{
      const w=(window as any).__game.missionForProfiling().runtime.world,p=w.vehiclePosition(id),d=w.vehicleMatrix(id).right;
      w.setPedCoordinates(1,p.x-2*d.x,p.y-2*d.y,p.z-.4);
     },car.id);
     await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
     await page.keyboard.press('KeyF',{delay:150});
    }else await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,id),car.id);
    board=now;
   }
   return false;
  }
  entered=true;
  if(!traveled.has(phase)){
   if(phase===3&&checks.has('smg'))await drive(car.id,-1929.95,724.06,44.9,270);
   else if(phase===4&&s.rival&&s.clock)await drive(car.id,-2417,-132,35,90);
   else if(phase===5&&s.protected&&s.bar)await drive(car.id,-1900,-631,24.3,90);
   else if(phase===6&&step>0)await drive(car.id,-1964.37,724.4,44.95,270);
   else return false;
   traveled.add(phase);
  }
  return false;
 },{intervals:[150],timeout:480000}).toBe(true);

 await finishScenario(page);
 const after=await campaign(page);console.log('result',JSON.stringify(after),[...checks]);
 const end=await read();
 expect(end).toMatchObject({clock:0,bar:0,control:true});
 if(failure){
  expect(end.cue).toBe(failure==='timer'?'SYN_F_6':'SYN_F_5');
  expect([...checks]).toEqual(['passenger','smg','timer','label',...(failure==='timer'?[]:['health'])]);
  if(failure==='timer')expect(end.countdown).toBe(0);
  else expect(end.health).toBe(1);
  expect(after).toMatchObject({busy:false,jizzyStat:0,syndStage:2,pass:start.pass,cash:start.cash,passes:start.passes,progress:start.progress});
  await visit(page,'SYN2',after.clubMarker!.position,59,'Restart at the club after the failed objective.');
  expect(errors).toEqual([]);
  return;
 }
 expect([...traveled]).toEqual([3,4,5,6]);
 expect([...checks]).toEqual(['passenger','smg','timer','label','health']);
 expect(after).toMatchObject({pass:'SYND_2',passes:43,progress:41,syndStage:3,cash:start.cash+3000,respect:start.respect+20,jizzyStat:1});
 await checkpoint(page,info,'jizzy',after.doherty!);
 expect(errors).toEqual([]);
});

test('the club starts T-Bone Mendez once after reloading Jizzy',async({page})=>{
 const resume=process.env.SWEEP_TBONE_FROM;
 test.skip(!resume,'Supply the disc save after Jizzy');
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'SYND_2',passes:43,jizzyStat:1,syndStage:3,progress:41,syndContact:1});
 await visit(page,'DRIV2',start.clubMarker!.position,65,'Doherty save after Jizzy. Assisted travel to the club.');
 expect(await campaign(page)).toMatchObject({busy:true,passes:start.passes,faults:[],errors:[],skips:[]});
 expect(errors).toEqual([]);
});
