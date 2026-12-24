import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {test,recordScenario,finishScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
const resume=process.env.SWEEP_DECON_FROM;
if(resume)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
test('DECON demolishes six cabins, pushes the toilet into the open pit and fills it with the mixer',async({page},info)=>{
 test.skip(!resume&&process.env.SWEEP_VERIFY_DECON!=='full','Plays the construction site, demolition and mixer scenes');
 test.setTimeout(320000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=async()=>{
  if(resume){
   const saved=await loadCountryside(page,resume);
   console.log('valet',JSON.stringify(saved));
   expect(saved).toMatchObject({pass:'SCRA_1',passes:40,crashStage:1,garageStage:1,syndContact:0,schoolStat:0});
   await visit(page,'DECON',saved.garageMarker!.position,50,
    'Valet save. Opening skipped. Assisted approaches, vehicle speeds and mixer alignment. The same object is repositioned for a second physical push if needed.');
   return saved;
  }
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
  await recordScenario(page,50,'City access supplied. Assisted vehicle approaches, heading, initial speed and mixer parking. Keyboard boarding and driving. The dozer dislodges the original load. When needed the same toilet is staged on solid ground outside the pit for a second physical push. No counter or timer writes.');
  const before=await page.evaluate(stats=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   const start={passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress)};
   r.game.stats.set(stats.city,2);r.loadAndLaunchMission(50);
   return start;
  },stats);
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='DECON'));
  return before;
 };
 const before=await start();
 const read=()=>page.evaluate(({stats,connected})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state();
  if(connected&&r.game.cutscene.running)g.skipCutscene();
  const i=(n:number)=>r.missionLocals.getInt32(4*n,true),a=(n:number)=>r.globals.getInt32(4*n,true);
  const object=(id:number)=>id>0&&r.game.objects.exists(id)?r.game.objects.at(id):undefined;
  const box=object(i(73)),ride=w.pedVehicle(1);
  return {active:r.active.some(({thread}:any)=>thread.name==='DECON'),phase:i(34),step:i(35),now:g.gameTimeMs(),
   control:m.playerControl,ready:m.playerControl&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0,
   ride,p:w.pedPosition(1),hp:g.sim.player.health,dozer:i(84),mixer:i(89),selected:i(90),num:i(140),timer:a(7234),running:i(141)===1,
   broken:Array.from({length:6},(_,n)=>!!object(a(2671+n))?.broken),
   box:box&&{...box.position,solid:box.usesCollision,still:box.isStatic,id:box.handle},
   uprooted:ride?m.vehicles.entity(ride)?.propsUprooted:0,model:g.buildingSwaps().tracked.find((s:any)=>s.original==='hubhole1_sfse')?.current,
   pass:r.game.missionPassedKey,progress:r.game.stats.get(stats.progress),passes:r.game.stats.get(stats.passes),school:r.game.stats.get(324),
   errors:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{stats,connected:!!resume});
 const walkTo=(x:number,y:number,z:number,heading:number)=>page.evaluate(({x,y,z,heading})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
 },{x,y,z,heading});
 const lineUp=(car:number,[x,y,z,heading]:number[],speed=0)=>page.evaluate(({car,x,y,z,heading,speed})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setVehicleForwardSpeed(car,0);w.setVehicleHeading(car,heading);w.setCarCoordinatesNoOffset(car,x,y,z);
  g.render().yaw=heading*Math.PI/180;
  if(speed)w.setVehicleForwardSpeed(car,speed);
 },{car,x,y,z,heading,speed});
 const starts=[[-2090,155,35.55,90],[-2078.5,171,35.4,90],[-2087,229,35.54,270],
  [-2077.04,269.25,35.93,0],[-2115.25,261,36.35,270],[-2129,325.75,35.93,180]];
 const checks={pit:false,timer:false,cabins:false,pushed:false,landed:false,mixer:false,pour:false};
 let boarded=false;
 let board=0,leave=0,exit=0,pick=0,mix=0,park=0,ram=0,target=-1,push=0,attempts=0,braking=false;
 let stageTime=0,lastUprooted=0;
 let key='',last='',finish:Awaited<ReturnType<typeof read>>|undefined;
 const photo=async(name:string)=>{if(process.env.SWEEP_SCENARIO_DIR)await page.screenshot({path:info.outputPath(name+'.png')});};
 try{
  await expect.poll(async()=>{
   const s=await read(),{phase,step,now,box,ride,p}=s;
   if(!s.active||s.errors.length||s.hp<=0||now>220000||attempts===4&&now-push>10500){finish=s;return true;}
   let press='';
   checks.pit||=s.model==='hubhole2_sfse';
   if(s.ready&&phase===2){
    if(!board){await walkTo(-2091.16,189.32,34.19,270);board=now;}
    if(!ride&&now-board>750&&!boarded){boarded=true;await page.keyboard.press('KeyF',{delay:95});}
    if(ride===s.dozer&&s.running&&s.timer>0){
     checks.timer=true;
     if(s.num===6&&s.broken.every(Boolean)&&!checks.cabins){checks.cabins=true;await photo('cabins');}
     if(s.num<6&&s.num===s.broken.filter(Boolean).length){
      const next=[1,0,2,3,4,5].find(n=>!s.broken[n])!;
      if(next!==target||now-ram>4400){target=next;ram=now;await lineUp(ride,starts[next],9);}
      press='KeyW';
     }
    }
   }
   if(s.ready&&phase===4&&ride===s.dozer&&step<=1&&box?.solid){
    if(!push){
     await lineUp(ride,[-2054.474,211.55,35.98,0],8.45);push=now;
    }
    if(!checks.pushed&&s.uprooted>0&&!box.still&&box.y>225){checks.pushed=true;await photo('push');}
    if(!checks.pushed&&now-push>6000&&box.still){
     await lineUp(ride,[box.x,box.y-9,36,0],9);push=now;braking=false;
    }
    if(checks.pushed&&now-push>6200&&box.still&&box.z>34.52&&!stageTime&&attempts<4){
     // The pipe stack makes long rolls depend on frame timing. Test the final
     // impact separately, using the same settled object on solid ground 8.8 m
     // from the target. The dozer must hit it again and it must fall into the hole.
     const x=-2049.15,y=241.85;
     await lineUp(ride,[x,233.75,36.12,0]);
     const floor=await page.evaluate(({id,x,y})=>{
      const r=(window as any).__game.missionForProfiling().runtime,objects=r.game.objects;
      const ground=r.world.groundZFor3DCoord(x,y,65);
      if(ground<34||ground>35.5||!objects.at(id).isStatic)throw Error('Expected a settled load and solid staging ground');
      objects.setPosition(id,{x,y,z:ground+1.35});objects.setRotation(id,0,0,0);
      return ground;
     },{id:box.id,x,y});
     expect(floor).toBeGreaterThan(34);
     lastUprooted=s.uprooted;stageTime=now;attempts++;braking=false;
     await photo('lineup'+attempts);
    }
    if(stageTime&&now-stageTime>550){
     expect(box.y).toBeCloseTo(241.85,1);
     expect(box.z).toBeGreaterThan(35);
     await page.evaluate(({ride,speed})=>(window as any).__game.missionForProfiling().runtime.world.setVehicleForwardSpeed(ride,speed),
      {ride,speed:[6.4,7.5,5.6,8][attempts-1]});
     push=now;stageTime=0;
    }
    if(!stageTime&&now-push<3600){
     if(now>push&&p.y>(attempts?238.95:227))braking=true;
     press=braking?'Space':'KeyW';
    }
   }
   // Read the same position test the mission uses before the off-camera placement.
   if(phase===4&&box&&Math.abs(box.x+2048.886)<2.898&&Math.abs(box.y-250.661)<5.05&&Math.abs(box.z-32.518)<2){
    if(!checks.landed){expect(s.uprooted).toBeGreaterThan(lastUprooted);checks.landed=true;await photo('pit');}
   }
   if(s.ready&&phase===4&&step>=2&&step<=3&&checks.landed){
    if(ride===s.dozer&&!leave){await lineUp(ride,[-2087,229,36.1,270]);leave=now;}
    if(ride===s.dozer&&now-leave>1150&&!exit){exit=now;await page.keyboard.press('KeyF',{delay:95});}
    if(!ride&&!pick){await walkTo(-2034.8,269.68,35.2,90);pick=now;}
    if(!ride&&now-pick>1350&&!mix){mix=now;await page.keyboard.press('KeyF',{delay:95});}
    if(ride===s.mixer&&s.selected===ride&&!park){
     checks.mixer=true;park=now;await lineUp(ride,[-2049.71,240.48,36.35,180]);
    }
   }
   if(key!==press){if(key)await page.keyboard.up(key);key=press;if(key)await page.keyboard.down(key);}
   if(phase===5&&step===4&&!s.control&&!checks.pour){checks.pour=true;await photo('mixer');}
   const label=[phase,step,s.num,ride,key,attempts,checks.landed].join('/');
   if(label!==last){last=label;console.log('DECON',JSON.stringify({s,checks,key,attempts}));}
   return false;
  },{timeout:280000,intervals:[95]}).toBe(true);
 }finally{if(key)await page.keyboard.up(key);}
 console.log('DECON finish',JSON.stringify(finish));
 expect(checks).toEqual({pit:true,timer:true,cabins:true,pushed:true,landed:true,mixer:true,pour:true});
 expect(finish).toMatchObject({active:false,control:true,pass:'GAR_2',model:'hubhole4_sfse',errors:[],
  progress:before.progress+1,passes:before.passes+1,school:1});
 if(resume){
  await finishScenario(page);
  const after=await campaign(page);
  console.log('site',JSON.stringify(after));
  expect(after).toMatchObject({pass:'GAR_2',passes:41,garageStage:2,schoolStat:1,crashStage:1,syndContact:1,garageMarker:{sprite:43}});
  await checkpoint(page,info,'site',after.doherty!);
  expect(await page.evaluate(()=>(window as any).__game.buildingSwaps().tracked.some((s:any)=>
   s.original==='hubhole1_sfse'&&s.current==='hubhole4_sfse'))).toBe(true);
 }
 expect(errors).toEqual([]);
});
