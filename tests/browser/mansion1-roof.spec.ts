import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';
import {ENEX} from '../../src/world/nativeEntryExits';

const full=process.env.SWEEP_VERIFY_MANSION1==='full',roof=full||process.env.SWEEP_VERIFY_MANSION1==='roof';
const record=full&&!!process.env.SWEEP_SCENARIO_DIR;
const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};

test(full?'MANSIO1 clears the mansion and stops the getaway car':roof?'MANSIO1 lands both squads and opens the mansion':'MANSIO1 launches all four Triads clear of the ramp',async({page},info)=>{
 test.setTimeout(full?1050000:roof?420000:120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:80000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 if(full)await recordScenario(page,102,'City unlocked and weapons supplied. Keyboard glide, assisted movement and minigun aim after landing.');
 const before=await page.evaluate(stats=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const start={story:r.globals.getInt32(626*4,true),passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect)};
  r.game.stats.set(stats.city,3);r.world.setPedCoordinates(1,2175.412,1681.548,9.820);
  if(stats.roof){r.world.givePedWeapon(1,31,900);r.world.givePedWeapon(1,38,1500);r.world.setPedCurrentWeapon(1,0);}
  r.loadAndLaunchMission(102);
  return start;
 },{...stats,roof});
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='MANSIO1'));

 const touchedDown=new Set<number>(),landed=new Set<number>();
 const checks={launch:false,deployed:false,squad:false,landed:false,reinforcements:false,door:false};
 let last='',key='',skip=0,finish,deadline=0;
 try{
  await expect.poll(async()=>{
   const s=await page.evaluate(access=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
    if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
    const i=(n:number)=>r.missionLocals.getInt32(n*4,true);
    const actor=(n:number)=>{
     const id=i(n);
     if(id<=1||!m.peds.exists(id))return;
     return {p:w.pedPosition(id),hp:m.peds.healthOf(id),wet:w.pedIsInWater(id),air:w.pedIsInAir(id)};
    };
    const door=g.entryExits().pool.find((e:any)=>e.name==='MADDOGS'&&e.area===0);
    const step=i(157),p=w.pedPosition(1);
    // The roof guards keep attacking until the backup squad lands. Defend
    // the roof with the same assisted aim used inside the mansion.
    if(step>=6&&step<9&&m.playerControl&&g.sim.player.grounded&&g.weapons().inventory.selected!==46){
     let target,distance=50;
     for(let slot=170;slot<=175;slot++){
      const guard=actor(slot);
      if(!guard||guard.hp<=0||guard.p.z<93||guard.p.z>101)continue;
      const d=Math.hypot(guard.p.x-p.x,guard.p.y-p.y);
      if(d<distance){distance=d;target=guard.p;}
     }
     if(target){
      const gun=w.pedWeaponAmmo(1,38)>0?38:31;
      if(g.weapons().inventory.selected!==gun)w.setPedCurrentWeapon(1,gun);
      const yaw=Math.atan2(p.x-target.x,target.y-p.y);
      w.setCharHeading(1,yaw*180/Math.PI);g.render().yaw=yaw;
      g.fireAt(target.x,target.z+.28,-target.y);
     }
    }
    return {now:g.gameTimeMs(),step,wave:i(169),zone:i(210),squad:[131,132,133,134].map(actor),
     jumps:[135,136,137,138].map(i),backup:[143,144,145].map(actor),open:!!(door?.flags&access),
     active:r.active.some(({thread}:any)=>thread.name==='MANSIO1'),skip:r.offersSceneSkip&&!r.game.cutscene.running,
     p,control:m.playerControl,ground:g.sim.player.grounded,hp:g.sim.player.health,
     weapon:g.weapons().inventory.selected,chute:r.globals.getInt32(1513*4,true),cue:r.game.messages.briefs[0]?.key,
     failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
   },ENEX.ENABLE_ACCESS);
   if(!record&&s.skip&&s.now>=skip){await page.keyboard.press('Space',{delay:100});skip=s.now+600;}
   // Deploy on fire. Pull back while a neutral glide would fall short of the roof.
   let press='';
   if(s.control&&s.weapon===46){
    if(s.chute===1)press='ControlLeft';
    if(s.chute===3&&s.p.x>1282+.91*(s.p.z-96))press='KeyS';
   }
   if(key!==press){if(key)await page.keyboard.up(key);key=press;if(key)await page.keyboard.down(key);}

   checks.launch||=s.jumps.every(stage=>stage===4)&&s.squad.every(a=>a&&a.air&&a.p.x<1582&&a.p.z<342&&a.hp===100);
   checks.deployed||=s.control&&s.chute===3&&s.weapon===46;
   // At +11493 the first landing activates the guards. Each Triad loses
   // bulletproof status at +11500, before the next one finishes landing.
   s.squad.forEach((a,n)=>{
    if(!a||a.wet||a.p.z<=94.5||a.p.z>=98)return;
    if(s.jumps[n]>=6&&a.hp===100)touchedDown.add(n);
    if(s.jumps[n]===11&&!a.air&&touchedDown.has(n))landed.add(n);
   });
   checks.squad||=landed.size===4;
   checks.landed||=s.step===6&&s.ground&&s.zone>=0&&s.zone<6&&s.hp>0;
   checks.reinforcements||=s.backup.every(a=>a&&a.air&&a.p.x>1070&&a.p.x<1230&&a.p.z<195);
   checks.door||=s.wave===3&&s.step===9&&s.open;
   const phase=JSON.stringify(checks);
   if(phase!==last){
    console.log('ROOF',JSON.stringify({checks,...s}));last=phase;
    if(roof&&(checks.deployed||checks.door))await page.screenshot({path:info.outputPath('flight-'+Object.values(checks).filter(Boolean).length+'.png')});
   }
   finish=s;deadline=s.now+140000;
   return (roof?checks.door:checks.launch)||!s.active||s.hp<=0||!!(errors.length||s.failed.length||s.skipped.length||s.faults.length)||s.now>(record?470000:roof?190000:40000);
  },{timeout:record?720000:roof?380000:85000,intervals:[140]}).toBe(true);
 }finally{if(key)await page.keyboard.up(key);}
 expect(errors).toEqual([]);
 expect(finish).toMatchObject({active:true,failed:[],skipped:[],faults:[]});
 expect(checks.launch).toBe(true);
 if(roof)expect(Object.entries(checks).filter(([,seen])=>!seen)).toEqual([]);
 if(!full)return;

 // Follow the mission's room sequence, with assisted travel and minigun aim.
 // Do not move CJ inside until the actual entrance scene has returned control.
 const halls=[
  [1281.8,-781.5,1088.93],[1282.4,-793.6,1088.93],[1282.3,-801.6,1088.93],[1282.3,-821,1088.93],
  [1263.8,-835,1083.1],[1227.4,-836.8,1083.01],[1227.3,-827.3,1083.01],[1227.4,-814.3,1083.01],
  [1258,-812,1083.01],[1282,-789,1083.01],[1249.4,-770.3,1083.01],[1263.9,-770.3,1083.01],
 ];
 const stages={entering:false,inside:false,exit:false,chase:false,damage:false,victory:false};
 let end,entered=false,nextRoom=0,moveAt=0,leaving=false;
 await expect.poll(async()=>{
  const s=await page.evaluate(({stats,entered,leaving,nextRoom,point,moveAt})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state();
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs();
   const active=r.active.some(({thread}:any)=>thread.name==='MANSIO1');
   const area=r.game.currentArea,ped=w.pedAreaCode(1),p=w.pedPosition(1),step=i(157),chase=i(514);
   const ready=active&&m.playerControl&&!state.terrainHold&&!state.entryExits.active&&!state.entryExits.loading&&state.fadeAlpha===0;
   const inside=ped===5&&i(411)===1;
   const car=i(527),playing=active&&chase===2&&car>0&&m.vehicles.entity(car)&&
    r.game.vehicleRecordings.playbacks.some((v:any)=>v?.vehicle===car&&v.fileNumber===708);
   const health=playing?w.vehicleHealth(car):undefined,driver=!!playing&&w.vehicleDriver(car)===i(328);
   const move=(x:number,y:number,z:number,a=0)=>{
    w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,a);g.render().yaw=a*Math.PI/180;
   };
   if(ready&&area===0&&!entered&&step===9&&i(169)===3){
    move(1259.39,-785.332,91.042,270);entered=true;
   }else if(ready&&inside&&entered){
    if(g.weapons().inventory.selected!==38)w.setPedCurrentWeapon(1,38);
    else if(chase===1&&!leaving){move(1299.08,-796.827,1083.03,180);leaving=true;}
    else if(!moveAt)moveAt=now+1200;
    else if(step===nextRoom&&point&&now>=moveAt){
     move(point[0],point[1],point[2]);nextRoom++;moveAt=now+1200;
    }else{
     // Vagos assigned to the two ambush groups in MANSIO1.
     let closest,distance=18;
     for(const [first,last] of [[226,239],[286,295]])for(let n=first;n<=last;n++){
      const id=i(n);
      if(id<=1||!m.peds.exists(id)||m.peds.healthOf(id)<=0||w.pedAreaCode(id)!==5)continue;
      const q=w.pedPosition(id),d=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
      if(d<distance){distance=d;closest=q;}
     }
     if(closest)g.fireAt(closest.x,closest.z+.12,-closest.y);
    }
   }else if(ready&&ped===0&&leaving&&playing){
    const target=w.vehiclePosition(car),heading=w.vehicleHeading(car),rad=heading*Math.PI/180;
    if(g.weapons().inventory.selected!==38)w.setPedCurrentWeapon(1,38);
    else if(Math.hypot(p.x-target.x,p.y-target.y)>22)move(target.x+Math.sin(rad)*9,target.y-Math.cos(rad)*9,target.z-.3,heading);
    else g.fireAt(target.x,target.z+.2,-target.y);
   }
   return {now,active,area,ped,step,chase,driver,health,entered,inside,leaving,nextRoom,moveAt,
    control:m.playerControl,hp:g.sim.player.health,cue:r.game.messages.briefs[0]?.key,pass:r.game.missionPassedKey,
    story:r.globals.getInt32(626*4,true),passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),
    respect:r.game.stats.get(stats.respect),wanted:r.game.wanted.level,
    failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:state.subsystemFaults};
  },{stats,entered,leaving,nextRoom,point:halls[nextRoom],moveAt});
  ({entered,leaving,nextRoom,moveAt}=s);
  stages.entering||=s.area===5&&s.ped===0&&entered;
  stages.inside||=s.inside&&s.control&&s.step===0;
  stages.exit||=leaving&&s.ped===0&&s.chase===2;
  stages.chase||=s.driver&&s.control&&s.health===1000;
  stages.damage||=s.driver&&s.health>0&&s.health<1000;
  stages.victory||=s.cue==='MAN1_30';
  const phase=JSON.stringify([stages,s.step,s.pass]);
  if(phase!==last){
   console.log('MANSION',JSON.stringify({stages,...s}));last=phase;
   await page.screenshot({path:info.outputPath('mansion-'+Object.values(stages).filter(Boolean).length+'-'+s.step+'.png')});
  }
  end=s;
  return !s.active||!!(errors.length||s.failed.length||s.skipped.length||s.faults.length)||s.hp<=0||s.now>deadline;
 },{timeout:300000,intervals:[110]}).toBe(true);
 expect(errors).toEqual([]);
 expect(nextRoom).toBe(halls.length);
 expect(Object.entries(stages).filter(([,seen])=>!seen)).toEqual([]);
 expect(end).toMatchObject({active:false,control:true,area:0,ped:0,wanted:0,pass:'MAN_1',failed:[],skipped:[],faults:[],
  story:before.story+1,passes:before.passes+1,progress:before.progress+1,respect:before.respect+40});
});
