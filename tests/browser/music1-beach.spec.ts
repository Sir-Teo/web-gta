import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {tapDanceCues} from './danceInput';
import {endStoryMission} from './freeRoam';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const touch=process.env.MUSIC1_TOUCH==='1';
if(touch)test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('MUSIC1 answers the DJ, plays the dance track and delivers the sound van',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_MUSIC1!=='1','Whole beach mission with dialogue, rhythm inputs and van delivery');
 test.setTimeout(480000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(touch?'/?touch=1':'/');
 const explore=page.getByRole('button',{name:'Explore San Andreas',exact:true});
 if(touch)await explore.tap({timeout:90000});else await explore.click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await recordScenario(page,31,`direct launch, staged travel to beach and garage, Yes replies and ${touch?'touchscreen':'keyboard'} taps timed to the dance, assisted van entry`);
 const stats={pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
 const before=await page.evaluate(({pass,progress,respect})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  const start={passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),loc:r.globals.getInt32(455*4,true)};
  r.loadAndLaunchMission(31);
  return start;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='MUSIC1'));
 let last='',next=0,answer=0,finished:any,boarded=false,departed=false,scriptedDrive=false;
 let touchTaps=0;
 const shots=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(({pass,progress,respect,touch})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='MUSIC1')?.thread;
   const dance=r.active.find(({thread}:any)=>thread.name==='DANCE')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true);
   const d=(n:number)=>dance?.locals.getInt32(n*4,true);
   const van=i(47),dj=i(55),v=w.pedVehicle(1),p=w.pedPosition(1),c=r.game.conversations;
   const alive=(ped:number)=>ped>1&&m.peds.exists(ped);
   const hp=(ped:number)=>alive(ped)?m.peds.healthOf(ped):undefined;
   const target=alive(dj)?w.pedPosition(dj):undefined;
   const flags=Array.from({length:17},(_,k)=>i(k+193)).join('');
   const hold=g.state().terrainHold;
   let action='';
   if(t&&m.playerControl&&!hold&&!i(268)){
    // The beach crowd and sound van only spawn when CJ is within 200 units.
    if(!i(193)&&Math.hypot(p.x-809.582,p.y+1630.573)<5){
     w.setPedCoordinates(1,544,-1886,-100);action='beach';
    }else if(i(194)&&!i(195)&&!i(197)&&!v&&Math.hypot(p.x-f(58),p.y-f(59))>.65){
     w.setPedCoordinates(1,f(58),f(59),2.3);action='dj';
    }else if(i(202)&&!i(207)&&!v){
     w.warpPedIntoCar(1,van);action='van';
    }else if(i(207)&&v===van&&!i(203)&&p.x<552){
     // Cross the beach boundary so the DJ leaves at the beach, before travel.
     w.setCarCoordinatesNoOffset(van,559,-1890,3.45);w.setVehicleForwardSpeed(van,0);action='leave';
    }else if(i(207)&&i(205)&&v===van&&(!alive(dj)||w.pedVehicle(dj)!==van)&&Math.hypot(p.x-f(52),p.y-f(53))>3){
     w.setCarCoordinatesNoOffset(van,f(52),f(53),f(54)+.8);w.setVehicleForwardSpeed(van,0);action='deliver';
    }
   }
   if(!touch&&dance&&!g.danceInput){
    const tap=g.danceInput={last:-1,held:'',count:0,release:0};
    const tick=()=>{
     const thread=r.active.find(({thread}:any)=>thread.name==='DANCE')?.thread;
     const send=(type:string,code:string)=>document.body.dispatchEvent(new KeyboardEvent(type,{key:code,code,bubbles:true,cancelable:true}));
     if(tap.held&&(!thread||performance.now()>=tap.release)){send('keyup',tap.held);tap.held='';}
     if(!thread)return;
     const b=r.game.cutsceneTrack.beatProximity(0),key=['','ArrowDown','ArrowLeft','ArrowUp','ArrowRight'][b.key];
     if(key&&!tap.held&&b.number>tap.last&&b.time<=38&&b.time>=-100){
      tap.last=b.number;tap.held=key;tap.release=performance.now()+72;tap.count++;send('keydown',key);
     }
     requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
   }
   const car=t&&i(207)&&v===van?m.vehicles.entity(van):undefined;
   const grip=car?.input.tires.vehicleGrip;
   const drive=car?{step:i(179),status:i(178),q:car.car.body.rotation(),driver:car.scriptDriven,physics:grip.physicsStatus,traction:grip.carTraction}:undefined;
   return {active:!!t,control:m.playerControl,hold,action,flags,ip:t?.ip,waiting:c.waitingForInput,p,v,van,dj,hp:hp(dj),target,drive,
    hurt:Array.from({length:21},(_,n)=>i(62+n)).filter(h=>(hp(h)??100)<=0),disrupted:i(268),boarding:alive(dj)?w.pedVehicle(dj):undefined,
    dance:dance?.ip,beat:[d(13),d(14),d(15),d(18),d(22)],stick:a(9534),score:a(5296),taps:g.danceInput?.count,won:i(199),
    passed:r.game.missionPassedKey,passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),loc:a(455),
    failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },{...stats,touch});
  if(touch&&s.dance&&!touchTaps){
   await expect(page.locator('.rhythm-up')).toBeVisible({timeout:20000});
   touchTaps=await tapDanceCues(page,Infinity,async()=>{
    await expect(page.getByRole('button',{name:'Hold to quit'})).toBeVisible();
    await page.screenshot({path:info.outputPath('dance.png')});
   });
   expect(touchTaps).toBeGreaterThan(5);
  }
  if(s.van&&s.boarding===s.van)boarded=true;
  if(s.action==='deliver'&&s.boarding!==s.van)departed=true;
  if(s.drive?.driver&&s.drive.physics&&s.drive.traction===2)scriptedDrive=true;
  if(s.waiting&&Date.now()>answer){
   if(touch)await page.locator('.reply-yes').tap({timeout:5000});
   else await page.keyboard.press('y',{delay:100});
   answer=Date.now()+800;
  }
  const key=[s.flags,s.control,s.waiting,!!s.dance,s.disrupted,s.drive?.step,s.drive?.driver].join('-');
  if(last!==key||s.action||Date.now()>next||!s.active){console.log('MUSIC1',JSON.stringify(s));last=key;next=Date.now()+5000;}
  const shot=s.dance&&s.taps>5?'dance':s.waiting?'conversation':s.disrupted?'disrupted':s.drive?.driver?'garage':s.won?'won':'';
  if(shot&&!shots.has(shot)){shots.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finished=s;
  return !s.active||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:380000,intervals:[180]}).toBe(true);
 expect(errors).toEqual([]);
 expect({boarded,departed,scriptedDrive}).toEqual({boarded:true,departed:true,scriptedDrive:true});
 expect(finished).toMatchObject({active:false,control:true,failed:[],skipped:[],passed:'STRAP_1',won:1,disrupted:0,
  passes:before.passes+1,progress:before.progress+1,respect:before.respect+3,loc:before.loc+1});
 expect(finished.score).toBeGreaterThanOrEqual(2500);
 expect(touch?touchTaps:finished.taps).toBeGreaterThan(0);
 await page.screenshot({path:info.outputPath('delivered.png')});
});
