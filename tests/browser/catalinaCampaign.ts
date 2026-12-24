import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {writeFileSync} from 'node:fs';
import {expect,type Page,type TestInfo} from '@playwright/test';
import {play,saveAtDisc} from './angelPine';
import {STAT_VEHICLE_RESPRAYS} from '../../src/engine/ScmGarages';
import {visitCatalina} from './badlands';
import {finishScenario,recordScenario} from './recordScenario';

export async function chooseRobbery(page:Page,info:TestInfo,id:41|42|43|44){
 const start=await page.evaluate(({id,resprays})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const jobs=r.globals.getInt32(256,true);
  if(id===44&&!jobs)r.game.money=100;
  return {robbery:r.globals.getInt32(6080,true),resprays:r.game.stats.get(resprays),passes:r.game.stats.get(147),progress:r.game.stats.get(0),money:r.game.money,jobs,remaining:[2856,2860,2864,2868].map(n=>1-r.globals.getInt32(n,true))};
 },{id,resprays:STAT_VEHICLE_RESPRAYS});
 expect(start.passes).toBe(start.jobs?29+start.jobs:28);
 expect(start.remaining[id-41]).toBe(1);
 const contact=()=>page.evaluate(block=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const t=r.active.find(({thread:t}:any)=>t.name==='CATALIN')?.thread,id=r.globals.getInt32(588,true);
  return {ms:g.gameTimeMs(),ip:t&&t.ip-t.base,control:m.playerControl,scene:r.game.cutscene.name,cat:m.peds.exists(id)&&w.pedPosition(id),
   cj:w.pedPosition(1),car:w.pedVehicle(1),passenger:m.peds.exists(id)&&w.pedVehicle(id),calls:t?.locals.getInt32(232*4,true),
   flags:t&&[238,239,240,241].map(i=>t.locals.getInt32(i*4,true)),launched:r.active.some(({thread:t}:any)=>t.name==='CAT'+(block-40)),
   errors:m.gaveUp,skipped:[...m.skipped.values()],faults:g.state().subsystemFaults};
 },id);
 await expect.poll(async()=>{
  const s=await contact();
  if(start.jobs&&s.scene)await page.evaluate(()=>{
   const g=(window as any).__game;
   if(g.missionForProfiling().runtime.game.cutscene.running)g.skipCutscene();
  });
  return s.control&&s.ip&&!!s.cat;
 },{timeout:210000,intervals:[2000]}).toBe(true);
 const car=await page.evaluate(({model,jobs})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.create(model,jobs?{x:863.4,y:-31,z:62.85}:{x:682,y:-483,z:16},270);
 },{model:id===44?507:400,jobs:start.jobs});
 await page.waitForFunction(b=>(window as any).__game.missionForProfiling().vehicles.entity(b)?.body.isEnabled(),car);
 await page.evaluate(b=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,b),car);
 await expect.poll(async()=>{
  const s=await contact();
  return s.car===car&&s.passenger===car&&s.flags?.every((value:number,i:number)=>value===start.remaining[i]);
 },{timeout:95000,intervals:[1100]}).toBe(true);
 const choices=await contact();
 console.log('CAT choices',JSON.stringify(choices));
 expect(choices).toMatchObject({flags:start.remaining,car,passenger:car,errors:[],skipped:[],faults:[]});
 await page.screenshot({path:info.outputPath('choices.png')});
 await finishScenario(page);
 await recordScenario(page,id,(start.jobs?'Later cabin job with assisted travel. ':'First Catalina contact with assisted travel. ')+{
  41:'Quad positioning and pickups assisted. Catalina fires under script control.',
  42:'Aim and motorcycle remounts assisted.',
  43:'Truck alignment and approach to the depot assisted.',
  44:(start.jobs?'Supplied car. ':'Supplied $100 and car. ')+'Assisted heading and weapon selection. Paid respray.',
 }[id]);
 await page.evaluate(({car,id})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const [x,y,z]=[2028,2052,2076].map(i=>r.globals.getFloat32(i+4*(id-41),true));
  r.world.setVehicleCoordinates(car,x,y,z);
 },{car,id});
 await expect.poll(async()=>{
  const s=await contact();console.log('CAT handoff',JSON.stringify(s));return s.launched;
 },{timeout:25000,intervals:[500]}).toBe(true);
 return {...start,car};
}

export async function startRobbery(page:Page,info:TestInfo,id:41|43|44){
 await visitCatalina(page,info,'reward');
 return chooseRobbery(page,info,id);
}

export async function saveFirstChoice(page:Page,info:TestInfo,id:41|42|43|44){
 await finishScenario(page);
 const read=()=>page.evaluate(resprays=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,at=(n:number)=>r.globals.getInt32(n,true);
  const {stats,pickups,radar}=r.game;
  const count=(n:string)=>r.active.filter(({thread:t}:any)=>t.name===n).length;
  const marker=(i:number)=>{const t=radar.traces[radar.index(at(i))];return t?.tracking&&{sprite:t.sprite,position:t.position};};
  return {title:r.game.missionPassedKey,passes:stats.get(147),progress:stats.get(0),cash:g.sim.money,
   jobs:at(256),choices:[2856,2860,2864,2868].map(at),robberies:at(6080),
   bank:stats.get(315),liquor:stats.get(318),photos:stats.get(166),resprays:stats.get(resprays),busy:r.playerOnAMission(),control:m.playerControl,
   contact:count('CAT'),trucks:count('TRUCKS'),disc:pickups.at(at(3512))?.position,depot:marker(88),cat:marker(1932),truthMarker:marker(1944),truthThreads:count('TRU'),
   countryside:at(5436),truth:at(1964),call:at(5648),pending:at(5652),next:at(2876),cabin:at(8652),
   faults:g.state().subsystemFaults,errors:m.gaveUp,skipped:[...m.skipped.values()]};
 },STAT_VEHICLE_RESPRAYS);
 const before=await read();
 console.log('first choice complete',JSON.stringify(before));
 const tanker=id===43;
 expect(before).toMatchObject({title:'CAT_'+(id-40),passes:29,progress:29,jobs:1,choices:[41,42,43,44].map(n=>+(n===id)),
  robberies:tanker?0:1,bank:+(id===42),liquor:+(id===41),contact:1,trucks:+tanker,truthThreads:0,busy:false,control:true,faults:[],skipped:[],errors:[]});
 if(id===42)expect(before.photos).toBeGreaterThan(0);
 if(tanker)expect(before.depot).toMatchObject({sprite:51});
 if(!tanker){
  await page.evaluate(()=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   if(w.pedVehicle(1))w.warpPedFromCarToCoord(1,-2032,-2525,30.3);
   else w.setPedCoordinates(1,-2032,-2525,30.3);
  });
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return !g.missionForProfiling().runtime.world.pedVehicle(1)&&!g.state().terrainHold&&g.sim.player.grounded&&g.groundAt(-2032,2525,33)!==null;
  },undefined,{timeout:30000});
 }
 const reload=async(name:string)=>{
  const state=await read();
  await saveAtDisc(page,state.disc);
  const slot=await page.evaluate(()=>localStorage.getItem('web-gta.progress.v1')!);
  expect(JSON.parse(slot).savedLocation.campaign?.version).toBe(1);
  const path=info.outputPath(name.replaceAll(' ','-')+'.json');
  writeFileSync(path,slot);
  await info.attach(name,{path,contentType:'application/json'});
  await page.reload();await play(page);
  console.log(name,JSON.stringify(await read()));
  await expect.poll(read).toMatchObject({...state,call:expect.any(Number),pending:expect.any(Number)});
 };
 await reload('First choice reload');
 // MOB_CAT offers call 24 before call 15. The latter starts TRU and creates its contact.
 for(const call of [24,15]){
  const button=page.getByRole('button',{name:'Action',exact:true});
  await expect(button).toBeVisible({timeout:40000});
  console.log('countryside call',JSON.stringify(await read()));
  expect((await read()).call).toBe(call);
  await button.tap();
  await expect.poll(read,{timeout:90000,intervals:[500]}).toMatchObject({countryside:1,truthThreads:call===15?1:0,control:true,busy:false});
 }
 const after=await read();
 expect(after.truthMarker?.position).toBeTruthy();
 await reload('Truth contact reload');
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),after.truthMarker.position);
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.playerOnAMission()&&r.active.filter(({thread:t}:any)=>t.name==='TRUTH1').length===1;
 },undefined,{timeout:25000});
 expect(await read()).toMatchObject({jobs:1,passes:29,trucks:+tanker,errors:[],skipped:[],faults:[]});
}

export async function startCabinJob(page:Page,path:string,id:41|42|44,info:TestInfo){
 const start=await loadCountryside(page,path);
 console.log('cabin arrival',JSON.stringify(start));
 expect(start).toMatchObject({cabin:1,truth:1,stage:2,contact:1,trucks:1,errors:[],skips:[],faults:[]});
 expect(start.choices[id-41]).toBe(0);
 if((start.jobs===2&&!start.cesarCall)||(start.jobs===3&&!start.territoryCall)){
  const button=page.getByRole('button',{name:'Action',exact:true});
  await expect(button).toBeVisible({timeout:50000});
  const call=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.globals.getInt32(5648,true));
  console.log('cabin phone',call);
  expect(call).toBe(start.jobs===2?10:0);
  await button.tap();
  await expect.poll(()=>campaign(page),{timeout:130000,intervals:[500]}).toMatchObject({
   control:true,busy:false,cesarCall:1,cesarThreads:1,cesar:{position:expect.any(Object)},territoryCall:+(start.jobs===3),
   ...(start.jobs===3?{gangs:[[40,0,0],[40,0,0],[30,0,0],[30,0,0]]}:{}),
  });
  await checkpoint(page,info,'called-'+start.jobs,start.hideout!);
 }
 await visit(page,'CATALIN',start.cat!.position,40);
 return chooseRobbery(page,info,id);
}

export async function saveCabinJob(page:Page,info:TestInfo,id:41|42|44,before:{jobs:number;remaining:number[]}){
 await finishScenario(page);
 const jobs=before.jobs+1;
 const choices=before.remaining.map((value,i)=>i===id-41?1:1-value);
 const after=await campaign(page);
 console.log('returned to cabin',JSON.stringify(after));
 await expect.poll(()=>campaign(page),{timeout:12000}).toMatchObject({
  pass:'CAT_'+(id-40),passes:29+jobs,progress:29+jobs,jobs,choices,robberies:jobs-1,truth:1,cabin:1,
  bank:choices[1],liquor:choices[0],resprays:choices[3],trucks:1,contact:jobs===4?0:1,control:true,busy:false,
  combines:Array(8).fill(65535),errors:[],skips:[],faults:[]});
 await checkpoint(page,info,'job-'+jobs,after.hideout!);
}
