import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {stageBehaviorVehicle} from './behaviorSetup';
import {prepareCesarRace} from './cesarRaceSave';
import {resumeScriptSave} from './campaignReload';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

const fromCabin=process.env.SWEEP_RACES_FROM;
if(fromCabin)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});

async function state(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,at=(addr:number)=>r.globals.getInt32(addr,true);
  const marker=r.game.radar.traces[r.game.radar.index(at(1940))];
  return {visit:at(1968),story:at(256),index:at(1408),passes:r.game.stats.get(147),wins:at(9320),
   stats:[322,342].map(i=>r.game.stats.get(i)),key:r.game.missionPassedKey,
   races:[7,8].map(i=>({won:at(9200+i*4),place:at(8840+i*4),seconds:at(8960+i*4)})),
   contact:r.active.filter(({thread:t}:any)=>t.name==='BCESAR').length,marker:marker?.sprite,
   money:g.sim.money,active:r.missionRunning,control:m.playerControl,errors:m.gaveUp,skips:[...m.skipped.values()],
   faults:g.state().subsystemFaults};
 });
}

async function course(page:Page,index:7|8,initial:{passes:number;money:number;wins:number}){
 const entry=await page.evaluate(index=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=r.world,car=w.pedVehicle(1);
  const marker=r.game.radar.traces[r.game.radar.index(r.globals.getInt32(1940,true))];
  const [x,y,z]=index===7?[2012,2016,2020].map(a=>r.globals.getFloat32(a,true)):
   [marker.position.x,marker.position.y,marker.position.z];
  if(car)w.setVehicleCoordinates(car,x,y,z);
  else w.setPedCoordinates(1,x,y,z);
  return {x,y,z,car};
 },index);
 console.log('entry',index,entry);
 let last='',previous='',moves=0,logAt=0;
 const keys=new Set<string>();
 const drive=async(wanted:string[])=>{
  for(const key of keys)if(!wanted.includes(key)){await page.keyboard.up(key);keys.delete(key);}
  for(const key of wanted)if(!keys.has(key)){await page.keyboard.down(key);keys.add(key);}
 };
 let start:number|undefined;
 let grid:number[][]=[],distances:number[]=[];
 const passes=new Set<string>();
 const gates=new Set<string>();
 const until=Date.now()+(fromCabin?370000:260000);
 while(Date.now()<until){
  const s=await page.evaluate(skip=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,at=(addr:number)=>r.globals.getInt32(addr,true);
   if(skip&&r.game.cutscene.running&&r.game.cutscene.time>1000)g.skipCutscene();
   const t=r.active.find(({thread:t}:any)=>t.base>0&&t.thisMustBeTheOnlyMissionRunning)?.thread;
   const loc=(i:number)=>t?.locals.getInt32(i*4,true);
   const stage=t?.name==='CPRACE'?loc(49):undefined;
   const cars=stage===12?Array.from({length:4},(_,i)=>{
    const car=loc(379+i);
    if(!car||!m.vehicles.entity(car))return;
    const p=w.vehiclePosition(car);
    return [car,loc(257+i),Math.round(p.x),Math.round(p.y),Math.round(p.z),w.vehicleDriver(car)];
   }):undefined;
   const car=w.pedVehicle(1);
   const player=stage===12&&car?{...w.vehiclePosition(car),fx:w.vehicleForwardX(car),fy:w.vehicleForwardY(car),
    spin:m.vehicles.entity(car).car.body.angvel().y}:undefined;
   return {ms:g.gameTimeMs(),player,name:t?.name,stage,cars,visit:at(1968),course:at(1408),control:m.playerControl,
    cp:r.game.checkpoints.all[0]?.position,car,pass:r.game.missionPassedKey,hold:g.state().terrainHold,
    errors:m.gaveUp,faults:g.state().subsystemFaults};
  },!!fromCabin);
  const key=[s.visit,s.name,s.stage,s.pass].join('/');
  if(key!==previous||s.ms>=logAt){console.log('race',JSON.stringify(s));previous=key;logAt=s.ms+(s.stage===12?2000:15000);}
  if(s.errors.length||s.faults.length)throw Error(JSON.stringify(s));
  if(s.pass)passes.add(s.pass);
  // Start with keyboard controls so CPRACE's distance catch-up cannot mask a stalled grid.
  // Use checkpoint assistance after twelve seconds of game time.
  if(s.stage===12&&s.car&&s.cp&&s.player&&s.cars){
   if(start===undefined){
    start=Number(s.ms);
    grid=s.cars.filter((c):c is number[]=>!!c);
    expect(grid).toHaveLength(4);
    expect(grid.filter(c=>c[5]===1)).toHaveLength(1);
   }
   if(s.ms-start<12000){
    const p=s.player,dx=s.cp.x-p.x,dy=s.cp.y-p.y;
    const turn=Math.atan2(p.fx*dy-p.fy*dx,p.fx*dx+p.fy*dy)-p.spin*.23;
    await drive(Math.abs(turn)<.08?['KeyW']:['KeyW',turn>0?'KeyA':'KeyD']);
    distances=grid.map(([h,,x,y])=>{
     const c=s.cars?.find(c=>c?.[0]===h);
     return c?Math.round(Math.hypot(c[2]-x,c[3]-y)):0;
    });
    gates.add(JSON.stringify(s.cp));
    await page.waitForTimeout(80);
    continue;
   }
  }
  if(keys.size){
   await drive([]);
   console.log('keyboard',index,JSON.stringify({distances,drivers:grid.map(c=>c[5]),cleared:gates.size-1}));
  }
  if(s.stage===12&&s.car&&s.cp&&!s.hold&&JSON.stringify(s.cp)!==last){
   expect(s.course).toBe(index);
   last=JSON.stringify(s.cp);moves++;
   await page.evaluate(({car,cp})=>(window as any).__game.missionForProfiling().runtime.world.setVehicleCoordinates(car,cp.x,cp.y,cp.z),s);
  }
  if(s.visit===(index===7?5:10)&&s.control&&!s.name)break;
  await page.waitForTimeout(180);
 }
 await drive([]);
 console.log('assisted gates',index,moves);
 expect(passes.has(index===7?'RACE07':'RACE08')).toBe(true);
 expect(distances).toHaveLength(4);
 expect(distances[grid.findIndex(c=>c[5]===1)]).toBeGreaterThan(10);
 expect(distances.some((d,i)=>d>10&&grid[i][5]!==1)).toBe(true);
 await page.waitForTimeout(600);
 const result=await state(page);
 console.log('result',JSON.stringify(result));
 expect(result).toMatchObject({visit:index===7?5:10,story:5,passes:initial.passes+(index===7?2:4),control:true,active:false,
  wins:initial.wins+(index===7?1:2),money:initial.money+5000,stats:index===7?[0,0]:[1,1],marker:index===7?13:undefined,
  key:index===7?'BCESAR4':'BCES4_2',contact:index===7?1:0,errors:[],faults:[],skips:[]});
 expect(result.races[index-7]).toMatchObject({won:1,place:1});
 return result;
}

test('both countryside races advance from one save and persist together',async({page},info)=>{
 test.skip(!fromCabin&&process.env.SWEEP_CESAR_CHAIN!=='1','Supply a four-job campaign or select both courses with full cutscenes');
 test.setTimeout(fromCabin?990000:620000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 if(fromCabin){
  const saved=await loadCountryside(page,fromCabin);
  expect(saved).toMatchObject({jobs:4,choices:[1,1,1,1],passes:33,cesarThreads:1,cesarCall:1,territoryCall:1,contact:0});
 }else{
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  // Catalina's jobs are complete before the first race. Only MAIN can move the marker.
  await prepareCesarRace(page,false,4);
 }
 await stageBehaviorVehicle(page,48,true);
 await page.evaluate(()=>{
  const w=window as any,r=w.__game.missionForProfiling().runtime;
  w.__raceScenes=[];
  r.game.cutscene.onPlayback=(scene:any)=>w.__raceScenes.push(scene);
 });
 const initial=await state(page);
 console.log('initial',JSON.stringify(initial));
 expect(initial).toMatchObject({story:4,visit:0,passes:fromCabin?33:27,wins:fromCabin?1:0,races:[{won:0},{won:0}],money:fromCabin?expect.any(Number):0,contact:1});
 const first=await course(page,7,initial);
 const second=await course(page,8,initial);
 expect(second.races[0]).toEqual(first.races[0]);
 const scenes=await page.evaluate(()=>(window as any).__raceScenes);
 console.log('playback',JSON.stringify(scenes));
 expect(scenes).toMatchObject(['BCESAR4','BCESA4W','BCESAR5','BCESA5W'].map(name=>({name,outcome:fromCabin?'skipped':'finished'})));
 if(fromCabin){
  const end=await campaign(page);
  await checkpoint(page,info,'races',end.hideout!);
 }else{
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.activateSaveMenu());
  await resumeScriptSave(page);
 }
 await expect.poll(()=>state(page),{timeout:45000}).toEqual(second);
 console.log('restored',JSON.stringify(await state(page)));
 if(fromCabin){
  const answer=page.getByRole('button',{name:'Action',exact:true});
  await expect(answer).toBeVisible({timeout:55000});
  expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.globals.getInt32(5648,true))).toBe(16);
  await answer.tap();
  await expect.poll(()=>campaign(page),{timeout:130000,intervals:[500]}).toMatchObject({
   nextTruth:1,truthMarker:{position:expect.any(Object)},maxWanted:5,busy:false,control:true,
   passes:37,cesarThreads:0,contact:0,choices:[1,1,1,1],errors:[],skips:[],faults:[],
  });
  await checkpoint(page,info,'truth2',(await campaign(page)).hideout!);
  await visit(page,'TRUTH2',(await campaign(page)).truthMarker!.position,47);
 }
 expect(errors).toEqual([]);
});
