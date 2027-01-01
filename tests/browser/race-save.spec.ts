import {readFileSync} from 'node:fs';
import {expect,type Page} from '@playwright/test';
import {test,recordScenario,finishScenario} from './recordScenario';
import {play,saveAtDisc,startAtPine} from './angelPine';
import {visitTournament} from './visitTournament';
test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});

// Both the story and tournament races use CPRACE. The assist moves CJ's
// car through live gates after the countdown. Leave the finish and all
// awards to the script, including the different post-race destinations.
async function finishCourse(page:Page,tournament:boolean){
 let last='',moves=0;
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime,t=r.active.find(({thread:t}:any)=>t.name==='CPRACE')?.thread;
   return {stage:t?.locals.getInt32(49*4,true),cp:r.game.checkpoints.all[0]?.position,car:r.world.pedVehicle(1),
    won:r.globals.getInt32(9200+4*r.globals.getInt32(1408,true),true)};
  });
  if(s.cp&&s.car&&s.stage===12&&JSON.stringify(s.cp)!==last){
   last=JSON.stringify(s.cp);moves++;
   await page.evaluate(({car,cp})=>(window as any).__game.missionForProfiling().runtime.world.setVehicleCoordinates(car,cp.x,cp.y,cp.z),s);
  }
  return s.won===1&&s.stage===(tournament?1:undefined);
 },{timeout:48000,intervals:[140]}).toBe(true);
 expect(moves).toBe(tournament?10:11);
 return moves;
}

test('a tournament result survives saving and returning to its contact',async({page},info)=>{
 test.setTimeout(95000);
 await startAtPine(page,13);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,at=(n:number)=>r.globals.getInt32(n,true);
  const t=r.active.find(({thread:t}:any)=>t.name==='CPRACE')?.thread;
  return {stage:t?.locals.getInt32(49*4,true),ms:g.gameTimeMs(),wins:at(9320),won:at(9204),index:at(1408),rank:at(8844),seconds:at(8964),
   stats:[260,261,147,0,181].map(i=>r.game.stats.get(i)),key:r.game.missionPassedKey,unlock:at(5592),trace:r.active.filter(({thread}:any)=>thread.name==='TRACE').length,
   blips:[2112,2116,2120,2124].map(i=>r.game.radar.traces[r.game.radar.index(at(i))]?.sprite),
   disc:r.game.pickups.at(at(3512))?.position,cp:r.game.checkpoints.all[0]?.position,money:g.sim.money,car:w.pedVehicle(1),control:m.playerControl,
   errors:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 });
 const initial=await read();
 expect(initial).toMatchObject({won:0,wins:1,stats:[0,0,27,27,1]});
 const {pt}=await visitTournament(page,1);
 await page.evaluate(async()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const file=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  r.start(0,[],{space:Uint8Array.from([...file.slice(184080,184171),0x4e,0])});
 });
 const button=(s:string)=>page.locator('[data-code="Menu'+s+'"]');
 await button('Select').tap({timeout:15000});
 const moves=await finishCourse(page,true);
 console.log('winner',moves,JSON.stringify(await read()));
 await button('Back').tap();
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling();
  return m.playerControl&&!m.runtime.game.alreadyRunningAMissionScript&&!m.runtime.world.isFading();
 });
 const before=await read();
 await saveAtDisc(page,before.disc);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.campaign?.version)).toBe(1);
 await page.reload();await play(page);
 const after=await read();
 console.log('restored',JSON.stringify(after));
 expect(before.seconds).toBeGreaterThan(0);
 expect(before.seconds).toBeLessThan(999999999);
 expect(before.money).toBe(initial.money+10000);
 expect(after).toMatchObject({wins:2,won:1,rank:1,index:1,seconds:before.seconds,money:before.money,
  stats:[1,before.seconds,28,28,3],key:'RACE01',trace:1,unlock:1,blips:[53,53,53,53],control:true,errors:[],skips:[],faults:[]});
 await page.evaluate(pt=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,...pt),pt);
 await expect(button('Select')).toBeVisible({timeout:12000});
 await expect.poll(read).toMatchObject({stage:1,index:1,rank:1,seconds:before.seconds});
 console.log('revisit',JSON.stringify(await read()));
 await page.screenshot({path:info.outputPath('revisit.png')});
});

test('the Lowrider Race keeps the best result through the Ganton save disc',async({page},info)=>{
 test.skip(process.env.SWEEP_CESAR1!=='1','Full César drive and Lowrider Race');
 test.setTimeout(250000);
 await page.addInitScript(()=>{
  if(localStorage.getItem('web-gta.progress.v1'))return;
  localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true}));
  const intro={stage:11,ryder:3,smoke:4,loc:5,crash:2,tutorial:3,passes:24,progress:24,respect:144,
   flags:['call19','call9','gymTour','housePartyCall','crashContact','cesarContact','dobermanCall','girlfriendTutorial'],
   territory:{zones:[['GLN1',0,0,40,0,0,0,0,0,0,0,0]],taken:1,lost:0,record:18}};
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,savedLocation:{x:1780,y:-2110,z:13.5,heading:0,timeMinutes:690,intro}}));
 });
 await page.goto('/?touch=1');await play(page);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,at=(n:number)=>r.globals.getInt32(n,true);
  const t=r.active.find(({thread:t}:any)=>t.name==='CPRACE')?.thread;
  return {stage:t?.locals.getInt32(49*4,true),ms:g.gameTimeMs(),wins:at(9320),won:at(9200),story:at(1828),rank:at(8840),seconds:at(8960),
   stats:[258,259,147,0].map(i=>r.game.stats.get(i)),key:r.game.missionPassedKey,cesar:r.active.some(({thread:t}:any)=>t.name==='CESAR'),
   cp:r.game.checkpoints.all[0]?.position,money:g.sim.money,car:w.pedVehicle(1),control:m.playerControl,
   errors:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 });
 const initial=await read();
 expect(initial).toMatchObject({story:0,wins:0,cesar:true,stats:[0,0,24,24]});
 await recordScenario(page,36,'Los Santos stage 11 save, provided lowrider, assisted CJ travel behind César to the grid');
 // The contact itself checks the car, plays CESAR1A and assigns the lead driver.

 const car=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const [x,y,z]=[1920,1924,1928].map(a=>r.globals.getFloat32(a,true));
  const playback=r.game.cutscene.onPlayback;
  g.contactScenes=[];
  r.game.cutscene.onPlayback=(scene:unknown)=>{g.contactScenes.push(scene);playback?.(scene);};
  return m.vehicles.create(567,{x:x+10,y,z},270);
 });
 await page.waitForFunction(b=>(window as any).__game.missionForProfiling().vehicles.entity(b)?.body.isEnabled(),car);
 await page.evaluate(b=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,b),car);
 await page.waitForFunction(b=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)===b,car);
 await page.evaluate(car=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const [x,y,z]=[1920,1924,1928].map(a=>r.globals.getFloat32(a,true));
  r.world.setVehicleCoordinates(car,x,y,z);
 },car);
 // Use the previous observed position on the same road deck. Position
 // already includes the height of the lead car above the road.
 let trail:{x:number;y:number;z:number}|undefined;
 await expect.poll(async()=>{
  const lead=await page.evaluate(trail=>{
   const m=(window as any).__game.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread:t}:any)=>t.name==='CESAR1')?.thread,l=(i:number)=>t?.locals.getInt32(i*4,true);
   const cj=w.pedVehicle(1),v=l(125),pos=v&&w.vehiclePosition(v);
   if(l(34)===1&&m.playerControl&&cj&&pos){
    if(Math.hypot(pos.x-1518,pos.y+1869)<25)w.setCarCoordinatesNoOffset(cj,1518.304,-1875.023,13.22);
    else if(trail&&Math.hypot(pos.x-trail.x,pos.y-trail.y)>8&&Math.hypot(pos.x-w.pedPosition(1).x,pos.y-w.pedPosition(1).y)>33)
     w.setCarCoordinatesNoOffset(cj,trail.x,trail.y,trail.z);
   }
   return {ip:t&&t.ip-t.base,stage:l(34),sub:l(36),cj,v,pos,ms:(window as any).__game.gameTimeMs(),handoff:r.globals.getInt32(9344,true),issues:m.gaveUp};
  },trail);
  if(lead.pos)trail=lead.pos;
  expect(lead.issues).toEqual([]);
  if(lead.pos||lead.handoff===2)console.log('lead',JSON.stringify(lead));
  return lead.handoff===2;
 },{timeout:145000,intervals:[850]}).toBe(true);
 await finishScenario(page);
 const scenes=await page.evaluate(()=>(window as any).__game.contactScenes);
 expect(scenes).toMatchObject([{name:'CESAR1A',outcome:'finished'}]);
 expect(scenes[0].timeMs).toBeGreaterThanOrEqual(33000);
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.active.some(({thread:t}:any)=>t.name==='CPRACE'&&t.locals.getInt32(49*4,true)===10);
 },undefined,{timeout:25000});
 const grid=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const t=r.active.find(({thread:t}:any)=>t.name==='CPRACE').thread;
  return Array.from({length:6},(_,i)=>{
   const h=t.locals.getInt32((379+i)*4,true),p=r.world.vehiclePosition(h);
   return {h,x:p.x,y:p.y,z:p.z,waiting:r.world.vehicleIsWaitingForWorldCollision(h)};
  });
 });
 console.log('grid',JSON.stringify(grid));
 expect(new Set(grid.map(c=>c.h)).size).toBe(6);
 expect(grid.every(c=>!c.waiting&&c.z>12&&c.z<15)).toBe(true);
 expect(grid.some(c=>c.h===car)).toBe(true);
 for(const x of [1492.4,1504.9,1517.4])for(const y of [-1869.9,-1874.9])
  expect(grid.filter(c=>Math.hypot(c.x-x,c.y-y)<1)).toHaveLength(1);
 await page.screenshot({path:info.outputPath('grid.png')});
 const moves=await finishCourse(page,false);
 const before=await read();console.log('record',moves,JSON.stringify(before));
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  if(w.pedVehicle(1))w.warpPedFromCarToCoord(1,2495,-1683,13.5);
  else w.setPedCoordinates(1,2495,-1683,12.5);
 });
 await page.waitForFunction(()=>{const g=(window as any).__game;return !g.state().terrainHold&&g.groundAt(2495.33,1690.75,16)!==null;});
 await page.evaluate(()=>{const g=(window as any).__game;g.placePlayer(2495.33,g.groundAt(2495.33,1690.75,16),1690.75);});
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.lighting.area===3&&!s.entryExits.loading&&s.player.grounded&&s.fadeAlpha===0;});
 const disc=await page.evaluate(async()=>{
  const path='/src/assets/scmSavePoints.ts',{readInitialSavePoints}=await import(path);
  const [x,y,z]=readInitialSavePoints(new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer())).find((p:any)=>p.slot===0).pickup;
  return {x,y,z};
 });
 await saveAtDisc(page,disc);
 // A parked mission vehicle requires the full campaign format. Check the
 // same result in the stored bytes before letting MAIN run on reload.
 const saved=await page.evaluate(()=>{
  const {intro,campaign}=JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation;
  if(!campaign)return intro;
  const bytes=Uint8Array.from(atob(campaign.globals),c=>c.charCodeAt(0));
  const globals=new DataView(bytes.buffer),at=(offset:number)=>globals.getInt32(offset-8,true);
  return {version:campaign.version,story:at(1828),lastPassed:campaign.passed,
   lowriderRace:{position:at(8840),seconds:at(8960)}};
 });
 expect(saved).toMatchObject({
  ...(saved?.version===1?{version:1,story:1,lastPassed:'CESAR_1'}:{stage:11}),
  lowriderRace:{position:1,seconds:before.seconds}
 });
 await page.reload();await play(page);
 const after=await read();console.log('loaded',JSON.stringify(after));
 expect(before.seconds).toBeGreaterThan(0);
 expect(before.seconds).toBeLessThan(999999999);
 expect(before.money).toBe(initial.money+1000);
 const record={wins:1,won:1,story:1,rank:1,seconds:before.seconds,stats:[1,before.seconds,25,25],
  key:'CESAR_1',cesar:false,money:before.money,control:true,errors:[],skips:[],faults:[]};
 expect(before).toMatchObject(record);
 expect(after).toMatchObject(record);
});

// Use the unmodified mobile slot exported at the finish by high-stakes-touch.mjs.
// A house slot in the same profile could conceal a failed resume.
test('Resume returns the Lowrider Race winner to the driver seat on the pier',async({page},info)=>{
 const path=process.env.SWEEP_CESAR1_AUTOSAVE;
 test.skip(!path,'Requires pier-autosave.json from the touch replay');
 test.setTimeout(115000);
 const raw=readFileSync(path!,'utf8'),{savedLocation:location,auto,money}=JSON.parse(raw);
 expect(auto).toMatchObject({kind:'mission',script:'CPRACE'});
 const {vehicles,globals}=location.campaign;
 const car=vehicles.rows.find((v:{handle:number})=>v.handle===vehicles.driver);
 const seconds=Buffer.from(globals,'base64').readInt32LE(8960-8);
 expect(seconds).toBeGreaterThan(0);
 expect(seconds).toBeLessThan(999999999);
 await page.addInitScript(text=>localStorage.setItem('web-gta.progress.v1.autosave',text),raw);
 await page.goto('/?touch=1&campaign');
 await page.getByRole('button',{name:'Resume',exact:true}).tap({timeout:40000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling();
  return m?.playerControl&&!g.state().terrainHold&&!g.state().fadeAlpha&&!m.runtime.missionRunning;
 },undefined,{timeout:60000});
 const after=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,ride=w.pedVehicle(1);
  return {ride,p:w.pedPosition(1),driver:ride&&w.vehicleDriver(ride),model:ride&&m.vehicles.modelOf(ride),
   money:g.sim.money,key:r.game.missionPassedKey,record:[1828,8840,8960,9200,9320].map(a=>r.globals.getInt32(a,true)),
   stats:[147,0,258,259].map(a=>r.game.stats.get(a)),faults:g.state().subsystemFaults,skips:[...m.skipped.values()],errors:m.gaveUp};
 });
 console.log('pier',JSON.stringify(after));
 expect(after).toMatchObject({ride:vehicles.driver,driver:1,model:car.model,money,key:'CESAR_1',
  record:[1,1,seconds,1,1],stats:[location.campaign.ints[147-120],location.campaign.floats[0],1,seconds],
  errors:[],skips:[],faults:[]});
 expect(Math.hypot(after.p.x-location.x,after.p.y-location.y)).toBeLessThan(2);
 expect(Math.hypot(after.p.x-370,after.p.y+2030)).toBeLessThan(35);
 await page.screenshot({path:info.outputPath('resumed.png')});
});
