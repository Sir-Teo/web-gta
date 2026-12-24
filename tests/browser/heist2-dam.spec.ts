import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

test('HEIST2 reaches the Nevada jump checkpoint and the dam',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_HEIST2!=='1','Dam and Blast');
 test.setTimeout(500000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await recordScenario(page,98,'Assisted runway travel, boarding, jump approach, shore and dam travel. Keyboard bailout, parachute and all five plant inputs.');
 const stats={city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
 const before=await page.evaluate(({city,pass,progress})=>{
  const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime;
  b.__dam={};
  const state={cash:r.game.money,passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),story:r.globals.getInt32(600*4,true)};
  r.game.stats.set(city,3);r.game.stats.set(223,600);r.world.setPedCoordinates(1,2030.103,1020.79,9.813);
  r.loadAndLaunchMission(98);return state;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='HEIST2'));
 let finish:any,key='';
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,mem=b.__dam;
   const t=r.active.find(({thread}:any)=>thread.name==='HEIST2')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true);
   const ms=g.gameTimeMs(),hold=g.state().terrainHold,p=w.pedPosition(1),v=w.pedVehicle(1),stage=i(123),control=m.playerControl;
   const h=i(168),e=h>0?m.vehicles.entity(h):null;
   const step=i(107),count=i(34),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
   const generators=Array.from({length:5},(_,n)=>({x:f(89+n),y:f(94+n),z:f(99+n),planted:i(108+n)}));
   const plane=e?{h,pos:w.vehiclePosition(h),speed:w.vehicleSpeed(h),hp:w.vehicleHealth(h),head:w.vehicleHeading(h),driver:w.vehicleDriver(h),
    air:e.flying,exit:e.exitPending,mode:e.leaveMode?.(),grounded:e.grounded,play:r.game.vehicleRecordings.isPlaybackGoingOn(h)}:undefined;
   let act='',press='';
   const go=(k:string,x:number,y:number,z:number)=>{
    if(mem[k])return;
    mem[k]=1;w.setPedCoordinates(1,x,y,z);act=k;
   };
   const msg=r.game.messages;
   const cues=[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean);
   if(t&&!hold&&control){
    if(stage===1)go('runway',1477.4,1657.4,9.84);
    if(stage===2&&plane&&!mem.board){w.warpPedIntoCar(1,h);mem.board=ms;act='board';}
    if(stage===3&&v===h&&plane){
     if(!mem.flight&&ms-mem.board>1800){
      mem.flight=ms;w.setCarCoordinatesNoOffset(h,-592.42,1700,751);w.setVehicleForwardSpeed(h,45);act='flight';
     }
     if(mem.flight&&ms-mem.flight>400&&i(137)===1&&!mem.tried){mem.tried=ms;act='locked';}
     if(mem.tried&&ms-mem.tried<180)press='KeyF';
     if(mem.flight&&i(137)===0&&cues.includes('HEI2_15')&&!mem.exit){mem.exit=ms;act='exit';}
     if(mem.exit&&ms-mem.exit<250)press='KeyF';
    }
    if(stage===5&&p.z<500&&a(1513)!==3)press='ControlLeft';
    if(stage===5&&a(1513)===3&&p.z<402)go('shore',-811.07,1816.08,6.0);
    if(stage===7)go('knife',-819,1929,6);
    if(stage===8)go('entrance',-830.266,1982.124,7.25);
    if(stage===12&&step===4&&count<5){
     const target=generators[4-count];
     if(!mem['plant'+count])go('plant'+count,target.x-2.5,target.y,target.z-.05);
     else if(i(122)===1)press='KeyF';
    }
    if(stage===12&&step===5&&r.game.currentArea===17)go('escape',-959.595,1953.122,8.008);
   }
   return {active:!!t,ms,ip:t&&t.ip-t.base,control,area:r.game.currentArea,fade:g.state().fadeAlpha,hold,hp:g.sim.player.health,
    p,v,stage,step,count,act,press,plane,extra:g.state().lighting.extraColour.on,lock:i(137),jump:i(138),fall:a(1511),chute:a(1513),parach:a(1510),weapon:g.weapons().inventory.weapon?.id,
    sitting:h>0&&w.pedIsSittingInCar(1,h),locked:h>0&&!!e&&w.vehicleDoorLockStatus(h),ground:g.sim.player.grounded,cues,wanted:r.game.wanted.level,pass:r.game.missionPassedKey,passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),
    story:a(600),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
  },stats);
  if(s.act==='locked'){
   expect(s.locked).toBe(4);
   expect(s.extra).toBe(false);
   expect(s.sitting).toBe(true);
  }
  if(s.act==='exit')expect(s.locked).toBe(1);
  if(s.stage===3&&seen.has('locked')&&!seen.has('exit'))expect(s.v).toBe(s.plane?.h);
  if(s.stage===3&&s.jump===1)seen.add('jump');
  if(s.stage===5&&s.weapon===46&&s.chute===3)seen.add('deployed');
  if(s.act||!s.active)console.log('HEIST2',s.ms,s.stage,s.act,s.pass,s.cues,s.count);
  if(key!==s.press){if(key)await page.keyboard.up(key);if(s.press)await page.keyboard.down(s.press);key=s.press;}
  const shot=s.act||s.stage===5&&s.chute===3&&'canopy'||s.stage===3&&s.plane?.play&&'playback'||s.stage===5&&'freefall';
  if(shot&&!seen.has(shot)){seen.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||!!(s.failed.length||s.skipped.length||s.faults.length||errors.length)||s.hp<=0||s.ms>406000;
 },{timeout:440000,intervals:[60]}).toBe(true);
 if(key)await page.keyboard.up(key);
 expect(errors).toEqual([]);
 expect([...seen]).toEqual(expect.arrayContaining(['locked','exit','jump','playback','freefall','deployed','shore','knife','entrance','plant0','plant1','plant2','plant3','plant4','escape']));
 expect(finish).toMatchObject({active:false,control:true,count:5,pass:'HEIST_2',passes:before.passes+1,progress:before.progress+1,story:before.story+1,failed:[],skipped:[],faults:[]});
});
