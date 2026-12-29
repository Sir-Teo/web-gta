import {expect} from '@playwright/test';
import {test,recordScenario,finishScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_RESPECT_MISSION,STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

test('HEIST4 accepts four distinct police motorcycles on the moving Packer',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_HEIST4!=='1','Cop Wheels');
 test.setTimeout(370000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='warning'&&m.text().includes('Terrain window installed without support confirmation'))errors.push(m.text());
 });
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await recordScenario(page,99,'City access, travel to each original bike, F to board, line up 11 m behind the moving truck at its speed plus 8, W to ride the ramps. F to dismount. Script handles loading, departure and award.');
 const stats={respect:STAT_RESPECT_MISSION,city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
 const before=await page.evaluate(({city,pass,progress,respect})=>{
  const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime;
  b.__bikes={};
  const state={respect:r.game.stats.get(respect),passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),story:r.globals.getInt32(600*4,true)};
  r.game.stats.set(city,3);r.world.setPedCoordinates(1,2033.974,1017.29,9.82);
  r.loadAndLaunchMission(99);return state;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='HEIST4'));
 let last='',next=0,finish:any,throttle=false;
 const seen=new Set<string>(),boarded=new Set<number>(),carried=new Set<number>(),exits=new Set<number>();
 let moving=false,finalLoad=false;
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,mem=b.__bikes;
   const t=r.active.find(({thread}:any)=>thread.name==='HEIST4')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
   const ms=g.gameTimeMs(),hold=g.state().terrainHold,p=w.pedPosition(1),v=w.pedVehicle(1),stage=i(60),control=m.playerControl;
   const loaded=i(273),handoff=i(114),ending=i(102);
   const car=(h:number)=>{
    const e=h>0&&m.vehicles.entity(h);
    return e?{h,model:e.modelId,pos:w.vehiclePosition(h),speed:w.vehicleSpeed(h),hp:w.vehicleHealth(h),head:w.vehicleHeading(h),driver:w.vehicleDriver(h),attached:w.isVehicleAttached(h),wait:e.waitingForCollision,dead:w.isVehicleDead?.(h)}:undefined;
   };
   const truck=car(i(244));
   const bikes=Array.from({length:4},(_,k)=>({phase:i(266+k),live:i(262+k),handle:i(279+k),vehicle:car(i(279+k))}));
   const mount=g.bikeMount().phase;
   let act='';
   const msg=r.game.messages;
   const cues=[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean);
   if(t&&truck&&!hold&&control&&stage>=2&&stage<=4&&loaded<4&&!handoff){
    // Travel between pickups, leaving the actual mount, delivery and dismount to the game.
    const index=[0,3,2,1][loaded],target=bikes[index],bike=target.vehicle;
    if(v&&!mount&&bikes.some(k=>k.handle===v&&k.phase===2)){
     if(ms-(mem.exit??-5000)>1800){mem.exit=ms;act='leave';}
    }else if(!v&&!mount&&!mem['go'+index]){
     // The hospital officer rides away as soon as he reaches the bike.
     // Stage CJ beside its seat so F does not start a chase after the officer.
     w.setPedCoordinates(1,f(246+index)+(index===3?.95:1.7),f(250+index),f(254+index));mem['go'+index]=ms;act='go'+index;
    }else if(!v&&!mount&&bike&&ms-mem['go'+index]>(index===3?150:650)&&ms-(mem.board??-5000)>1800){
     if(Math.hypot(p.x-bike.pos.x,p.y-bike.pos.y)>4)throw Error('Assigned police bike left the pickup '+index);
     mem.board=ms;act='board'+index;
    }else if(bike&&v===bike.h&&target.phase===1&&ms-mem.board>800&&ms-(mem.approach??-5000)>2400){
     // Start on the road, outside both PC 2352846 loading zones. The
     // wheels need to climb one of the two narrow rails under throttle.
     const {position,forward,right}=w.vehicleMatrix(truck.h),rail=loaded%2?-.82:.82;
     w.setCarCoordinatesNoOffset(v,position.x-11*forward.x+rail*right.x,position.y-11*forward.y+rail*right.y,position.z-.55);
     w.setVehicleHeading(v,truck.head);w.setVehicleForwardSpeed(v,truck.speed+8);
     mem.approach=ms;act='approach'+index;
    }
   }
   return {active:!!t,ms,ip:t&&t.ip-t.base,control,area:r.game.currentArea,fade:g.state().fadeAlpha,hold,hp:g.sim.player.health,
    p,v,mount,stage,act,truck,bikes,loaded,handoff,ending,clock:a(7927),way:i(47),scene:i(275),cues,wanted:r.game.wanted.level,pass:r.game.missionPassedKey,passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),
    story:a(600),respect:r.game.stats.get(stats.respect),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
  },stats);
  const phase=[s.stage,s.control,s.v,s.loaded,s.handoff,s.ending,s.hold,s.scene,s.cues,s.bikes.map(b=>b.phase)].join('-');
  if(!s.active||s.act||phase!==last||Date.now()>next){last=phase;next=Date.now()+1200;console.log('BIKE',JSON.stringify(s));}
  if(!s.loaded&&s.truck&&s.truck.pos.y<1527&&s.truck.speed>5&&!s.truck.wait)moving=true;
  if(s.v&&s.bikes.some(b=>b.handle===s.v&&b.phase===1))boarded.add(s.v);
  const cargo=s.bikes.filter(b=>b.phase===2&&b.vehicle?.attached&&b.vehicle.model===523);
  if(s.truck&&s.truck.speed>5){
   for(const b of cargo)if(b.vehicle!.speed>1)carried.add(b.handle);
  }
  if(cargo.length===4&&s.loaded===4)finalLoad=true;
  if(throttle&&(!s.control||!s.v||s.handoff||s.loaded===4||!s.active)){
   await page.keyboard.up('KeyW');throttle=false;
  }
  if(s.act.startsWith('approach')&&!throttle){await page.keyboard.down('KeyW');throttle=true;}
  if(s.act==='leave'||s.act.startsWith('board'))await page.keyboard.press('KeyF');
  if(!s.v&&s.act.startsWith('go')&&s.loaded>0)exits.add(s.loaded);
  const shot=s.act==='leave'?'leave'+s.loaded:s.act||s.handoff===3&&'load'+s.loaded||s.ending===10&&!s.hold&&s.fade===0&&'stop'||s.ending===30&&'farewell'||s.ending===45&&'depart'||s.pass==='HEIST_4'&&'award';
  // Take the screenshot on the ramp, after the bike has left the approach point.
  if(s.act.startsWith('approach')&&!seen.has(s.act))await page.waitForTimeout(720);
  if(shot&&!seen.has(shot)){seen.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||!!(s.failed.length||s.skipped.length||s.faults.length||errors.length)||s.hp<=0||s.ms>180000;
 },{timeout:330000,intervals:[90]}).toBe(true);
 expect(errors).toEqual([]);
 expect(moving).toBe(true);
 expect(boarded.size).toBe(4);
 expect(carried).toEqual(boarded);
 expect([...exits]).toEqual([1,2,3]);
 expect(finalLoad).toBe(true);
 expect(finish).toMatchObject({active:false,control:true,wanted:0,pass:'HEIST_4',passes:before.passes+1,progress:before.progress+1,story:before.story+1,respect:before.respect+20,failed:[],skipped:[],faults:[]});
 await finishScenario(page);
 // CHud pauses the previous title through widescreen. Once it has faded,
 // the drop-off at (1014, 1902) must show the current zone (WWE).
 const zone=page.locator('.location');
 await expect(zone).toHaveText('Whitewood Estates',{timeout:15000});
 await expect(zone).toBeVisible();
 await page.screenshot({path:info.outputPath('neighborhood.png')});
 expect(errors).toEqual([]);
});
