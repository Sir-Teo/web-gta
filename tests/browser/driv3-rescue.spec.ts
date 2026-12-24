import {expect} from '@playwright/test';
import {test,recordScenario,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const resume=process.env.SWEEP_TORENO_FROM;
const outrider=process.env.SWEEP_OUTRIDER_FROM;
if(resume||outrider)test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('DRIV3 clears the airport convoy, destroys the van and brings T-Bone and Toreno home',async({page},info)=>{
 test.skip(!resume&&process.env.SWEEP_VERIFY_DRIV3!=='1','Mike Toreno airport rescue');
 test.setTimeout(460000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const stats={city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION,gun:resume?28:31};
 const before=await (async()=>{
  if(resume){
   const start=await loadCountryside(page,resume);
   expect(start).toMatchObject({pass:'FAR_2',passes:44,syndStage:4,clubMarker:{sprite:23}});
   await visit(page,'DRIV3',start.clubMarker!.position,66,'T-Bone save. Assisted driving, boarding, convoy camera and aim. Saved Micro SMG.');
   return {...start,story:start.syndStage};
  }
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
  await recordScenario(page,66,'direct launch with San Fierro unlocked, $100 for the respray and a rifle with 600 rounds, assisted travel, convoy camera and aim at convoy guards and van');
  return page.evaluate(({city,pass,progress,respect})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
   const state={cash:100,passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),story:r.globals.getInt32(545*4,true)};
   r.game.stats.set(city,1);r.game.money=100;
   r.world.setPedCoordinates(1,-2623.64,1403.9,6.2);
   g.weapons().inventory.give(31,600);
   r.loadAndLaunchMission(66);return state;
  },stats);
 })();
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='DRIV3'));
 const seen=new Set<string>();
 let last='',next=0,finish:any,arrivalCash=0,returnCash=0;
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='DRIV3')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
   const point=(n:number)=>({x:f(n),y:f(n+1),z:f(n+2)}),now=g.gameTimeMs(),hold=g.state().terrainHold;
   // Read the PC script's mission locals. 90 starts the gunfight, 99 releases
   // the van after FARL_3B, and 100 marks the airport exit.
   const ally=i(53),mike=i(40),v=w.pedVehicle(1),p=w.pedPosition(1),car=i(38),van=i(35);
   const ped=(h:number)=>h>0&&m.peds.exists(h)?{h,hp:m.peds.healthOf(h),dead:w.pedIsDeadForScript(h),car:w.pedVehicle(h),pos:w.pedPosition(h)}:undefined;
   const ride=(h:number)=>h>0&&m.vehicles.entity(h)?{h,hp:w.vehicleHealth(h),dead:w.vehicleIsDeadForScript(h),pos:w.vehiclePosition(h)}:undefined;
   const dist=(q:any)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
   const tb=ped(ally),tor=ped(mike),lead=ride(van),contact=ride(car);
   const enemies=[41,42,43,44,51,52].map(k=>ped(i(k)));
   const search=point(71),home=point(59),spray=point(80),exit={x:-1734.05,y:-579.94,z:15.56};
   const inv=g.weapons().inventory;
   let action='';
   const move=(q:{x:number;y:number;z:number},how:string)=>{
    // The airport exit is a road marker. Other targets already supply the car centre.
    if(how==='airport')w.setVehicleCoordinates(v,q.x,q.y,q.z+.1);
    else w.setCarCoordinatesNoOffset(v,q.x,q.y,q.z);
    w.setVehicleForwardSpeed(v,0);action=how;g.rescueNext=now+650;
   };
   const garage=r.game.garages.garages.find(({box:b}:any)=>Math.hypot(b.base[0]-spray.x,b.base[1]-spray.y)<25);
   const b=garage?.box;
   const bay=b&&{x:b.base[0]+(b.dirA[0]*b.width+b.dirB[0]*b.depth)/2,y:b.base[1]+(b.dirA[1]*b.width+b.dirB[1]*b.depth)/2,z:b.base[2]+1.15};
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   if(t&&m.playerControl&&!hold&&g.sim.player.health>0&&now>=(g.rescueNext??0)){
    if(i(99)&&i(94)&&lead&&!lead.dead&&!v){
     if(inv.selected!==stats.gun)inv.select(stats.gun);
     const q=lead.pos;
     if(g.fireAt(q.x,q.z+.2,-q.y))action='van';
    }else if(i(99)&&!i(92)&&!v&&contact&&tb&&tor&&(!lead||lead.dead)){
     w.warpPedIntoCar(1,car);action='board';g.rescueNext=now+1300;
    }else if(v&&i(99)&&tb?.car===v&&tor?.car===v&&!i(92)){
     if(!i(100)&&dist(exit)>10)move(exit,'airport');
     else if(i(100)&&r.game.wanted.level>0&&bay&&dist(bay)>5){
      move(bay,'spray');w.setVehicleHeading(v,Math.atan2(-b.dirA[0],b.dirA[1])*180/Math.PI);
     }else if(i(100)&&!i(104)&&r.game.wanted.level===0&&dist(home)>4)move({...home,z:home.z+1},'club');
    }else if(!v&&contact&&tb&&!lead&&!i(91)&&!i(94)&&!i(93)&&dist(contact.pos)<15){
     w.warpPedIntoCar(1,car);action='enter';g.rescueNext=now+1000;
    }else if(v&&tb?.car===v&&!lead&&!i(91)&&!i(94)&&!i(93)&&dist(search)>20)move(search,'search');
    else if(lead&&v&&i(89)&&!i(98)&&(!g.rescueCam||dist(lead.pos)>24)){
     const at=lead.pos;
     // Approach directly behind the convoy on the runway, then move
     // alongside it for a clear sightline once the escorts have joined.
     const first=!g.rescueCam;
     move({...at,x:at.x-(first?2:8),y:at.y-(first?21:20)},'approach');
     w.setVehicleHeading(v,first?355:337);
     if(!g.rescueCam){
      r.game.camera.setCamPositionForFixedMode({x:at.x-10,y:at.y-12,z:at.z+12},{x:0,y:0,z:0});
      w.pointCameraAtVehicle(van,15,2);g.rescueCam=true;
     }
    }
    else if(lead&&i(90)&&v&&dist(lead.pos)<60){
     r.game.camera.restoreWithJumpCut(w.playerCameraState());
     w.warpPedFromCarToCoord(1,p.x+1.8,p.y,p.z-.35);action='exit';g.rescueNext=now+350;
    }else if(lead&&i(90)&&!v){
     const target=enemies.filter(c=>c&&c.hp>0&&!c.car).sort((a,b)=>dist(a!.pos)-dist(b!.pos))[0];
     if(target){
      if(inv.selected!==stats.gun)inv.select(stats.gun);
      const q=target.pos;
      if(g.fireAt(q.x,q.z+.38,-q.y))action='fire';
     }
    }
   }
   const msg=r.game.messages;
   return {active:!!t,ms:now,ip:t&&t.ip-t.base,control:m.playerControl,hold,p,hp:g.sim.player.health,v,tb,tor,car:contact,lead,
    enemies:enemies.map(e=>e&&[e.hp,e.car]),inventory:[inv.selected,inv.ammo.get(stats.gun)],stage:[89,90,94,91,92,93,95,98,99,100,104,109,110,96,108].map(i),bay,garage:garage&&[garage.name,garage.doorState,b.dirA],action,
    cues:[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean),wanted:r.game.wanted.level,pass:r.game.missionPassedKey,money:r.game.money,
    passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect),story:a(545),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },stats);
  const key=[s.stage,s.v,s.control,s.hp,s.tb?.hp,s.tb?.car,s.tor?.hp,s.cues,s.enemies].join('-');
  if(last!==key||s.action&&!['van','fire'].includes(s.action)||Date.now()>next||!s.active){console.log('RESCUE',JSON.stringify(s));next=Date.now()+2500;last=key;}
  if(s.action==='airport'){
   expect(s.tb?.car).toBe(s.v);expect(s.tor?.car).toBe(s.v);
   expect(s.tb?.hp).toBeGreaterThan(0);expect(s.tor?.hp).toBeGreaterThan(0);
  }
  if(s.action==='spray'&&!seen.has('spray')){arrivalCash=s.money;expect(s.wanted).toBe(3);}
  if(s.action==='club'){returnCash=s.money;expect(s.wanted).toBe(0);}
  if(s.action&&!seen.has(s.action)){seen.add(s.action);await page.screenshot({path:info.outputPath(s.action+'.png')});}
  finish=s;
  return !s.active||s.hp<=0||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:340000,intervals:[85]}).toBe(true);
 expect(errors).toEqual([]);
 expect([...seen]).toEqual(expect.arrayContaining(['enter','search','approach','exit','fire','van','board','airport','spray','club']));
 expect(returnCash).toBe(arrivalCash-100);
 expect(finish).toMatchObject({wanted:0,money:returnCash+7000,active:false,control:true,failed:[],skipped:[],pass:'FAR_3',
  passes:before.passes+1,progress:before.progress+1,respect:before.respect+25,story:before.story+1});
 await page.screenshot({path:info.outputPath('passed.png')});
 if(resume){
  await finishScenario(page);
  // FAR_3 first moves the club blip to Doherty. MAIN replaces it with
  // the garage contact on its next pass (PC 96035..96062).
  await expect.poll(()=>campaign(page),{timeout:20000}).toMatchObject({garageMarker:{sprite:43},clubMarker:undefined});
  const after=await campaign(page);
  expect(after).toMatchObject({cash:before.cash+6900,passes:45,syndStage:5,pass:'FAR_3'});
  await checkpoint(page,info,'toreno',after.doherty!);
 }
});

test('Doherty starts Outrider from the Mike Toreno disc save',async({page})=>{
 test.skip(!outrider,'Supply the disc save after Mike Toreno');
 test.setTimeout(140000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,outrider!);
 expect(start).toMatchObject({pass:'FAR_3',passes:45,progress:43,syndStage:5,garageMarker:{sprite:43},clubMarker:undefined});
 await visit(page,'SYN3',start.garageMarker!.position,60,'Mike Toreno save. Assisted travel to Doherty. Play the phone call.');
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  const t=r.active.find(({thread}:any)=>thread.name==='SYN3')?.thread;
  return t&&m.playerControl&&r.game.messages.briefs.some((msg:any)=>msg?.key==='SYN3_18')&&
   m.vehicles.entity(r.missionLocals.getInt32(34*4,true))?.modelId===421;
 },undefined,{timeout:85000});
 const next=await campaign(page);
 console.log('outrider',JSON.stringify(next));
 expect(next).toMatchObject({busy:true,passes:start.passes,cash:start.cash,skips:[],errors:[],faults:[]});
 expect(errors).toEqual([]);
});
