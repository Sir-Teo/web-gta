import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {suspend} from './suspendCampaign';

const sample=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g.missionForProfiling(),f=g.fleet(),s=g.state(),t=f.occupiedTrain??[...f.trains].find((a:any)=>a.carriage.isFront);
 const c=t?.carriage,handle=t&&m.vehicles.handleOf(t),record=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null');
 // Read the seat without asking SCM for the ambient train or driver's handle.
 const crowd=g.pedestrians(),drivers=t?[...crowd.seatedPeds()].filter(p=>p.car===t&&p.seat==='driver'&&!p.offset):[];
 const driverSlots=drivers.map(p=>crowd.pedSlotOf(p)),driverPose=!!t&&!!g.occupants().views.get(`script:${t.body.handle}:driver`)?.view.root.visible;
 const consist:number[]=[];
 for(let a=c;a;a=a.next)consist.push(a.model.model);
 return {model:t?.modelId,handle:handle??null,slot:t?f.vehicleSlot(t):null,driverSlots,driverPose,
  scriptColours:handle===undefined?undefined:m.runtime.world.vehicleColours(handle),
  occupied:!!t?.occupied,engine:!!f.occupiedTrain,collider:g.sim.playerCollider.isEnabled(),playing:m.playerControl,
  consist,track:c?.trackId,rail:c?.railDistance,position:c?.position,speed:c?.speed,health:t?.health,colours:t?.colourIndices,
  cruise:c?.cruiseSpeed,mission:c?.missionTrain,offRail:c?.notOnARailRoad,clockwise:c?.clockwise,
  pending:m.runtime.oddJobPending,quick:record?.quick,savedAt:record?.savedAt,events:g.trainEvents,
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

for(const ambient of [false,true])test('train checkpoint restores the '+(ambient?'ambient Streak after F entry':'scripted Freight driver'),async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/Subsystem fault|Could not capture/.test(m.text()))errors.push(m.text());});
 await page.goto('/?campaign');
 const click=(name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:60000});
 for(const name of ['Start Game','New Game','Start new game'])await click(name);
 await endStoryMission(page);
 await page.waitForFunction(()=>{const g=(window as any).__game,s=g.state();return !s.terrainHold&&!s.fadeAlpha&&s.player.grounded&&g.missionForProfiling().playerControl;});
 await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),fleet=g.fleet(),r=m.runtime,save=r.onPauseSave;
  // Observe the first pad tick before a streamed script can adopt an ambient train.
  g.trainEvents=[];
  r.onPauseSave=(source:string)=>{
   const t=fleet.occupiedTrain,handle=m.vehicles.handleOf(t)??null;
   save(source);
   g.trainEvents.push({source,handle,after:m.vehicles.handleOf(t)??null,slot:fleet.vehicleSlot(t)});
  };
 });
 let handle:number|null=null;
 if(ambient){
  await page.evaluate(async()=>{
   const g=(window as any).__game,f=g.fleet(),r=g.missionForProfiling().runtime;
   r.game.disableRandomTrains=true;
   let i=0;f.trainPopulation.randomInt=()=>[330,1,29][i++%3];
   await f.trainTracks();
   g.placePlayer(1725,24,1932);
  });
  await page.waitForFunction(()=>{
   const g=(window as any).__game,s=g.state(),[x,,z]=s.camera.position;
   return s.player.grounded&&!s.terrainHold&&Math.hypot(x-1725,z-1954)<45;
  },undefined,{timeout:55000});
  await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.disableRandomTrains=false;});
  await expect.poll(()=>sample(page),{timeout:20000}).toMatchObject({model:538,mission:false,handle:null,cruise:44,consist:[538,570,570]});
  const spawn=await sample(page);
  console.log('spawn',JSON.stringify(spawn));
  expect(spawn.driverSlots).toEqual([expect.any(Number)]);
  await page.waitForFunction(()=>{
   const t=[...(window as any).__game.fleet().trains].find((a:any)=>a.carriage.isFront);
   return t?.carriage.stoppedAtStation&&Math.abs(t.carriage.speed)<.0001;
  },undefined,{timeout:100000});
  const arrived=await sample(page);
  console.log('arrived',JSON.stringify(arrived));
  expect(arrived).toMatchObject({handle:null,driverSlots:spawn.driverSlots});
  await page.evaluate(()=>{
   const g=(window as any).__game,t=[...g.fleet().trains].find((a:any)=>a.carriage.isFront),c=t.carriage;
   const [x,y,z]=c.position,side=t.nativeBody.boundsMax.x+1;
   g.placePlayer(x+c.right[0]*side,z+1,-y-c.right[1]*side);
  });
  await page.waitForFunction(()=>{
    const g=(window as any).__game;
    return g.fleet().trainForEntry()?.carriage.model.model===538&&g.sim.player.grounded&&g.missionForProfiling().playerControl;
  },undefined,{timeout:12000});
  await expect.poll(()=>sample(page)).toMatchObject({handle:null,driverPose:true});
  await page.keyboard.press('KeyF');
  await expect.poll(()=>page.evaluate(slot=>{
   const crowd=(window as any).__game.pedestrians();
   return crowd.people.filter((p:any)=>crowd.pedSlotOf(p)===slot).map((p:any)=>crowd.modelNameForRef(p.modelRef)?.toLowerCase());
  },spawn.driverSlots[0]),{timeout:12000}).toEqual(['male01']);
 }else{
  handle=await page.evaluate(async()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const h=w.createMissionTrain(10,1725.55,-1953.278,12.5,true);
   await m.vehicles.whenSettled(h);
   m.vehicles.entity(h).health=783;
   w.setTrainSpeed(h,0);w.setTrainCruiseSpeed(h,0);w.warpPedIntoCar(1,h);
   return h;
  });
  expect(handle).toBeGreaterThan(0);
 }
 const model=ambient?538:537;
 await expect.poll(()=>sample(page),{timeout:10000}).toMatchObject({engine:true,occupied:true,driverSlots:[],driverPose:false,quick:{script:'TRAIN'}});
 const boarded=await sample(page);
 const saved=await page.evaluate(()=>{
  const {quick,savedLocation:l}=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!);
  const v=l.campaign.vehicles;
  return {quick,driver:v.driver,row:v.rows.find((row:any)=>row.handle===v.driver),world:!!v.driverWorldOwned,pending:!!l.oddJobPending};
 });
 console.log('train saved',JSON.stringify({boarded,saved}));
 expect(errors).toEqual([]);
 expect(boarded.events).toEqual([{source:'TRAIN',handle,after:handle,slot:boarded.slot}]);
 expect(saved).toMatchObject({world:ambient,pending:false,quick:{kind:2,script:'TRAIN'},row:{model,slot:boarded.slot,train:{missionTrain:!ambient,trackId:0,clockwise:true}}});
 expect(saved.quick.silent).toBeUndefined();
 if(!ambient)expect(saved.driver).toBe(handle);
 const resume=async()=>{
  await page.reload();
  await click('Resume');
  await page.waitForFunction(()=>{
   const g=(window as any).__game,m=g?.missionForProfiling(),s=g?.state();
   return m?.playerControl&&!s.terrainHold&&!s.fadeAlpha;
  },undefined,{timeout:45000});
  return sample(page);
 };
 const live=await resume();
 console.log('train restored',JSON.stringify(live));
 expect(live).toMatchObject({model,engine:true,occupied:true,collider:false,consist:[model],handle:saved.driver,slot:boarded.slot,driverSlots:[],driverPose:false,
  speed:0,cruise:0,pending:false,mission:!ambient,track:0,clockwise:true,offRail:false,health:boarded.health,
  colours:boarded.colours,scriptColours:saved.row.colours,savedAt:boarded.savedAt,faults:[]});
 expect(live.rail).toBeCloseTo(saved.row.train.railDistance,2);
 await page.keyboard.down('KeyW');
 try{await expect.poll(async()=>Math.abs((await sample(page)).speed),{timeout:30000}).toBeGreaterThan(.003);}
 finally{await page.keyboard.up('KeyW');}
 const driven=await sample(page);
 console.log('train driven',JSON.stringify(driven));
 expect(driven.rail).toBeGreaterThan(live.rail);
 expect(driven.savedAt).toBe(boarded.savedAt);
 if(!ambient){
  // A later background event is independent of the boarding latch.
  const checkpoint=JSON.parse((await suspend(page))!);
  const table=checkpoint.savedLocation.campaign.vehicles;
  const engine=table.rows.find((row:any)=>row.handle===table.driver);
  expect(checkpoint.quick).toMatchObject({script:'SUSPEND',silent:true,kind:2});
  expect(engine.train.railDistance).toBeGreaterThan(live.rail);
  const later=await resume();
  console.log('train suspended',JSON.stringify(later));
  expect(later).toMatchObject({model,engine:true,handle:saved.driver,slot:boarded.slot,speed:0,pending:false,savedAt:checkpoint.savedAt,faults:[]});
  expect(later.rail).toBeCloseTo(engine.train.railDistance,2);
 }
 await page.keyboard.press('KeyF');
 await expect.poll(()=>sample(page)).toMatchObject({model,engine:false,collider:true,driverSlots:[],driverPose:false,faults:[]});
 expect(errors).toEqual([]);
});

test('a saved Streak coach remains a coach when its engine is absent',async({page})=>{
 test.setTimeout(110000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const click=(name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:45000});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await click(name);
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&!s.fadeAlpha&&s.player.grounded&&g.missionForProfiling().playerControl;
 });
 const handle=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const h=w.createMissionTrain(11,1725.55,-1953.278,12.5,true);
  await m.vehicles.whenSettled(h);
  const coach=w.trainCarriage(h,1);
  w.warpPedIntoCar(1,coach);
  return coach;
 });
 await expect.poll(()=>sample(page),{timeout:10000}).toMatchObject({model:570,handle,occupied:true,quick:{script:'TRAIN'}});
 const before=await sample(page);
 const row=await page.evaluate(()=>{
  const v=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!).savedLocation.campaign.vehicles;
  return v.rows.find((row:any)=>row.handle===v.driver);
 });
 console.log('saved coach',JSON.stringify({before,row}));
 expect(row).toMatchObject({handle,model:570,train:{isFront:false,isLast:false,trackId:0}});
 await page.reload();await click('Resume');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g?.fleet()?.occupiedTrain&&g.missionForProfiling()?.playerControl&&!g.state().terrainHold&&!g.state().fadeAlpha;
 },undefined,{timeout:45000});
 const after=await sample(page);
 console.log('resumed coach',JSON.stringify(after));
 expect(after).toMatchObject({model:570,handle,slot:before.slot,occupied:true,collider:false,consist:[570],speed:0,
  pending:false,quick:{script:'TRAIN'},savedAt:before.savedAt,faults:[]});
 expect(after.rail).toBeCloseTo(row.train.railDistance,3);
 const time=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.keyboard.down('KeyW');
 try{await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+1300,time);}
 finally{await page.keyboard.up('KeyW');}
 const idle=await page.evaluate(()=>{
  const g=(window as any).__game,c=g.fleet().occupiedTrain.carriage,r=g.missionForProfiling().runtime;
  return {speed:c.speed,front:c.isFront,rail:c.railDistance,skip:r.trainSkipOffered,phase:new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset).getInt32(38092,true)};
 });
 console.log('idle coach',JSON.stringify(idle));
 expect(idle).toEqual({speed:0,front:false,rail:after.rail,skip:false,phase:0});
 await page.keyboard.press('KeyF');
 await expect.poll(()=>sample(page)).toMatchObject({engine:false,collider:true,faults:[]});
 expect(errors).toEqual([]);
});
