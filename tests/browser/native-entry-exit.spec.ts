import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {endStoryMission} from './freeRoam';
import {captureTerrainDeadlines,deadlineActive,expireDeadline,holdTerrainDependencies,installTerrainReplyGate} from './terrainReplyGate';

/** Interiors stream from MODELS\GTA_INT.IMG, published beside gta3.img only when the world manifest lists it. */
const interiorsPublished=(JSON.parse(readFileSync('public/play/world/manifest.json','utf8')).archives??[]).some((a:{name:string})=>a.name==='gta_int.img');
const state=(page:Page)=>page.evaluate(()=>(window as any).__game.state());
async function atCarlsDoor(page:Page,path='/'){
 await page.goto(path);await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await expect.poll(async()=>(await state(page)).entryExits?.count,{timeout:90000}).toBe(376);
 // INTRO would take CJ off to the alley part way through the walk.
 await endStoryMission(page);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:60000}).toBe(true);
 // The CARLS door: native (2495.33, -1690.75), under the porch roof.
 const ground=await page.evaluate(()=>(window as any).__game.groundAt(2495.33,1690.75,16));
 expect(ground).toBeCloseTo(13.77,1);
 await page.evaluate(g=>(window as any).__game.placePlayer(2495.33,g,1690.75),ground);
}
const enterPublishedDoor=(page:Page,name:string)=>page.evaluate(name=>{
 const g=(window as any).__game;
 g.missionForProfiling().runtime.world.switchEntryExit(name,true);
 const e=g.entryExits().pool.find((entry:any)=>entry.name===name&&entry.area===0);
 g.placePlayer((e.rect[0]+e.rect[2])/2,e.entranceZ-.95,-(e.rect[1]+e.rect[3])/2);
},name);

test('a slow touch frame stops stepping when an entrance requests its interior',async({browser})=>{
 test.skip(!interiorsPublished,'Requires published interiors.');test.setTimeout(120000);
 const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:844,height:390},baseURL:test.info().project.use.baseURL});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
  await installTerrainReplyGate(page,{interiors:[3]});
  await atCarlsDoor(page,'/?touch=1');
  await page.evaluate(()=>{
   const g=(window as any).__game,doors=g.entryExits(),finish=doors.finishStep.bind(doors),render=g.render(),draw=render.beforeRender;
   doors.finishStep=(fading:boolean)=>{
    const result=finish(fading);
    if(result==='teleport'){
     (window as any).entranceRequestedAt=g.gameTimeMs();
     render.beforeRender=draw;
    }
    return result;
   };
   render.beforeRender=(...args:unknown[])=>{
    draw?.(...args);
    // A real delayed render leaves several 60 Hz physics steps due at the next frame.
    const until=performance.now()+65;
    while(performance.now()<until){}
   };
  });
  await page.waitForFunction(()=>(window as any).terrainReplyGate.replies.length===1,undefined,{timeout:30000});
  const duringHold=await page.evaluate(()=>{
   const g=(window as any).__game;
   return {elapsed:g.gameTimeMs()-(window as any).entranceRequestedAt,loading:g.state().entryExits.loading,area:g.sceneForProfiling().area};
  });
  expect(duringHold).toEqual({elapsed:0,loading:true,area:0});
  await page.evaluate(()=>(window as any).terrainReplyGate.release());
  await expect.poll(async()=>{
   const s=await state(page);return {loading:s.entryExits.loading,grounded:s.player.grounded,area:s.lighting.area};
  },{timeout:30000}).toEqual({loading:false,grounded:true,area:3});
  expect(errors).toEqual([]);
 }finally{await page.close();}
});

test('an expired entrance reply cannot complete a different entrance or change door history',async({page},testInfo)=>{
 test.skip(!interiorsPublished,'Requires published interiors.');test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,savedLocation:{x:2495,y:-1665,z:13.5,heading:0,timeMinutes:720},
 })));
 await installTerrainReplyGate(page,{interiors:[2,3],firstEntranceTimeoutMs:2000});
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,s=g.state(),scene=g.sceneForProfiling();
  return {door:s.entryExits,area:scene.area,scriptArea:g.missionForProfiling()?.runtime.game.currentArea,
   grounded:s.player.grounded,position:s.player.position,fade:s.fadeAlpha,holding:s.terrainHold,pending:s.following?.pending,
   replies:(window as any).terrainReplyGate.replies.map((r:{id:number})=>r.id) as number[]};
 });
 await expect.poll(async()=>{
  const s=await read();return s.door?.count>0&&s.grounded&&s.fade===0&&s.pending===null;
 },{timeout:45000}).toBe(true);
 await enterPublishedDoor(page,'CARLS');
 await expect.poll(async()=>(await read()).replies.length,{timeout:30000}).toBe(1);
 await page.evaluate(()=>{(window as any).__game.placePlayer(2495,12.5,1665.5);});
 await expect.poll(async()=>{
  const s=await read();return s.area===0&&!s.door.loading&&s.door.state===0&&s.fade===0;
 },{timeout:10000}).toBe(true);
 expect((await read()).door.stack).toEqual([]);
 await page.evaluate(()=>{
  const game=(window as any).__game;
  game.missionForProfiling().runtime.world.setPedCoordinates(1,2063,-1796,-100);
 });
 await expect.poll(async()=>{
  const s=await read();
  return s.grounded&&!s.holding&&s.pending===null&&Math.hypot(s.position.x-2063,s.position.z-1796)<8
   ? 'on the barber street' : JSON.stringify(s);
 },{timeout:45000}).toBe('on the barber street');
 await enterPublishedDoor(page,'BARBERS');
 await expect.poll(async()=>(await read()).replies.length,{timeout:30000}).toBe(2);
 const [expired,current]=(await read()).replies;
 expect(current).not.toBe(expired);
 const release=()=>page.evaluate(()=>{(window as any).terrainReplyGate.release();});
 await release();
 await page.evaluate(()=>new Promise<void>(resolve=>{
  let frames=0;const tick=()=>{if(++frames===12)resolve();else requestAnimationFrame(tick);};requestAnimationFrame(tick);
 }));
 const waiting=await read();
 expect(waiting).toMatchObject({area:0,scriptArea:0,door:{active:'BARBERS',loading:true,stack:[]},replies:[current]});
 await release();
 await expect.poll(async()=>{
  const s=await read();return {area:s.area,scriptArea:s.scriptArea,stack:s.door.stack,loading:s.door.loading,grounded:s.grounded};
 },{timeout:30000}).toEqual({area:2,scriptArea:2,stack:['BARBERS'],loading:false,grounded:true});
 await expect.poll(async()=>(await read()).fade,{timeout:8000}).toBe(0);
 expect(errors).toEqual([]);
 await page.screenshot({path:testInfo.outputPath('barber-entrance.png')});
});

test('a stalled entrance installation returns to the street and the door can be used again',async({page})=>{
 test.skip(!interiorsPublished,'Requires published interiors.');test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,savedLocation:{x:2495,y:-1665,z:13.5,heading:0,timeMinutes:720},
 })));
 await captureTerrainDeadlines(page);
 await holdTerrainDependencies(page);
 await installTerrainReplyGate(page,{holdFollowing:true,interiors:[3]});
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 const read=()=>page.evaluate(()=>{
  const host=window as any,g=host.__game,s=g.state(),scene=g.sceneForProfiling();
  return {area:scene.area,scriptArea:g.missionForProfiling()?.runtime.game.currentArea,door:s.entryExits,
   installing:scene.installingScene,grounded:s.player.grounded,fade:s.fadeAlpha,clock:g.gameTimeMs(),
   sameTerrain:g.terrainForProfiling()===host.outdoorTerrain,
   replies:(host.terrainReplyGate.replies as {id:number}[]).map(reply=>reply.id).filter(id=>id<0)};
 });
 await expect.poll(async()=>{
  const s=await read();return s.door?.count>0&&s.scriptArea===0&&s.grounded&&s.fade===0;
 },{timeout:45000}).toBe(true);
 await page.evaluate(()=>{const host=window as any;host.outdoorTerrain=host.__game.terrainForProfiling();});
 const releaseEntrance=()=>page.evaluate(()=>{
  const gate=(window as any).terrainReplyGate;
  while(gate.replies[0]?.id>0)gate.release();
  gate.release();
 });
 await enterPublishedDoor(page,'CARLS');
 await expect.poll(async()=>(await read()).replies.length,{timeout:30000}).toBe(1);
 const [expired]=(await read()).replies;
 await releaseEntrance();
 await page.waitForFunction(()=>{
  const host=window as any;
  return host.resumeTerrainHandoff&&host.__game.sceneForProfiling().installingScene;
 });
 const held=await read();
 expect(held).toMatchObject({area:0,scriptArea:0,door:{active:'CARLS',loading:true,stack:[]},sameTerrain:true});
 expect(await expireDeadline(page,'install')).toBe(true);
 const recovered={area:0,scriptArea:0,door:{active:null,state:3,loading:false,stack:[]},
  installing:false,grounded:true,fade:0,sameTerrain:true};
 await expect.poll(read,{timeout:10000}).toMatchObject(recovered);
 expect((await read()).clock).toBeGreaterThan(held.clock);
 await page.evaluate(()=>{(window as any).resumeTerrainHandoff();});
 expect(await read()).toMatchObject(recovered);

 // The trigger rearms after the player leaves its rectangle.
 await page.evaluate(()=>{(window as any).__game.placePlayer(2495,12.5,1665.5);});
 await expect.poll(async()=>(await read()).door.state).toBe(0);
 await enterPublishedDoor(page,'CARLS');
 await expect.poll(async()=>(await read()).replies.length,{timeout:30000}).toBe(1);
 const waiting=await read();
 expect(waiting.replies[0]).toBeLessThan(expired);
 expect(waiting).toMatchObject({area:0,scriptArea:0,door:{active:'CARLS',loading:true,stack:[]},sameTerrain:true});
 await releaseEntrance();
 await expect.poll(read,{timeout:30000}).toMatchObject({area:3,scriptArea:3,door:{loading:false,stack:['CARLS']},
  installing:false,grounded:true,fade:0,sameTerrain:false});
 expect(await deadlineActive(page,'install')).toBe(false);
 expect(errors).toEqual([]);
});

test('a door into an interior that cannot stream stays shut',async({page})=>{
 test.skip(interiorsPublished,'Interiors are published.');test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await atCarlsDoor(page);await page.waitForTimeout(2000);
 const s=await state(page);expect(s.entryExits).toMatchObject({state:0,active:null,loading:false});expect(s.lighting.area).toBe(0);expect(s.fadeAlpha).toBe(0);
 expect(errors).toEqual([]);
});

// CEntryExitManager::Update and CEntryExit::TransitionStarted/TransitionFinished: CJ's front door (CARLS) warps him into
// area 3 above Grove Street, and the interior door brings him back out.
test('CJ walks into his house and back out through the entry exits',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await atCarlsDoor(page);
 const entryGate=await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.entryExits()?.active&&{blocked:g.missionForProfiling().runtime.world.playerMissionGates(0).nonDrivePrimaryTask};
 });
 expect(await entryGate.jsonValue()).toEqual({blocked:true});
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:120000}).toBe(3);
 await expect.poll(async()=>(await state(page)).entryExits.loading,{timeout:60000}).toBe(false);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:30000}).toBe(true);
 const inside=await state(page);
 // The interior CARLS exit (2496.05, -1692.93, 1013.75): CJ lands on the floor of his house.
 expect(Math.hypot(inside.player.position.x-2496.05,inside.player.position.z-1692.93)).toBeLessThan(2.1);
 expect(inside.player.position.y).toBeGreaterThan(1012);expect(inside.player.position.y).toBeLessThan(1015);
 expect(inside.entryExits.stack).toEqual(['CARLS']);
 await expect.poll(async()=>(await state(page)).fadeAlpha,{timeout:10000}).toBe(0);
 await page.screenshot({path:'artifacts/native-entry-exit-inside.png'});
 // Leave: step off the arrival exit, then into the interior door.
 await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;g.placePlayer(2497.5,p.y,1694.5);});
 await expect.poll(async()=>(await state(page)).entryExits.state,{timeout:10000}).toBe(0);
 const floor=await page.evaluate(()=>(window as any).__game.groundAt(2496.05,1692.73,1016));
 await page.evaluate(g=>(window as any).__game.placePlayer(2496.05,g,1692.73),floor);
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:120000}).toBe(0);
 await expect.poll(async()=>(await state(page)).entryExits.loading,{timeout:60000}).toBe(false);
 const outside=await state(page);
 expect(Math.hypot(outside.player.position.x-2495.33,outside.player.position.z-1690.25)).toBeLessThan(2.1);
 expect(outside.player.position.y).toBeLessThan(20);expect(outside.entryExits.stack).toEqual([]);
 await expect.poll(async()=>(await state(page)).fadeAlpha,{timeout:10000}).toBe(0);
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.playerMissionGates(0).nonDrivePrimaryTask)).toBe(false);
 expect(errors).toEqual([]);
});

test('police cars waiting outside a shop use the exit’s road paths',async({page})=>{
 test.skip(!interiorsPublished,'Requires published interiors.');test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2063,-1796,-100));
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold&&Math.abs(s.player.position.x-2063)<8;
 },undefined,{timeout:30000});
 await enterPublishedDoor(page,'BARBERS');
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:30000}).toBe(2);
 await expect.poll(async()=>(await state(page)).fadeAlpha,{timeout:12000}).toBe(0);
 await page.evaluate(()=>{const g=(window as any).__game,p=g.sim.player.position;g.placePlayer(p.x+2.8,p.y,p.z);});
 await expect.poll(async()=>(await state(page)).entryExits.state).toBe(0);
 await page.waitForFunction(()=>{
  const paths=(window as any).__game.traffic()?.paths;
  return paths?.areas.size>0&&!paths.hasArea(2074,1794);
 },undefined,{timeout:10000});
 const dispatchStarted=await page.evaluate(()=>{
  const w=window as any,g=w.__game,fleet=g.fleet(),spawn=fleet.spawnTrafficCar;
  w.waitingCars=[];
  w.indoorDispatches=[];
  fleet.spawnTrafficCar=async function(model:number,at:{x:number;y:number;z:number},...args:unknown[]){
   if(g.render().lighting.area===2&&[427,596,597,598,599].includes(model))w.indoorDispatches.push(model);
   const car=await spawn.call(this,model,at,...args);
   if(car&&model===596&&Math.hypot(at.x-2074,at.z-1794)<30)w.waitingCars.push(car);
   return car;
  };
  g.setWantedLevel(4);
  return g.gameTimeMs() as number;
 });
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()-start>2600,dispatchStarted);
 expect(await page.evaluate(()=>(window as any).indoorDispatches)).toEqual([]);
 await page.evaluate(()=>{
  const g=(window as any).__game;
  const exit=g.entryExits().pool.find((e:any)=>e.name==='BARBERS'&&e.area===2),[x0,y0,x1,y1]=exit.rect;
  g.placePlayer((x0+x1)/2,exit.entranceZ-.95,-(y0+y1)/2);
 });
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:30000}).toBe(0);
 await expect.poll(()=>page.evaluate(()=>(window as any).waitingCars.some((car:{driverless:boolean})=>car.driverless)),{timeout:10000}).toBe(true);
 expect(errors).toEqual([]);
});

// RestorePlayerStuffDuringResurrection: CJ killed in his house wakes at a Los Santos hospital in the normal world,
// the door stack empty; CGameLogic picked that hospital from outside his front door, not the interior's height.
test('dying indoors respawns CJ outside with the door stack cleared',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await atCarlsDoor(page);
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:120000}).toBe(3);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:30000}).toBe(true);
 await page.evaluate(()=>(window as any).__game.sim.damagePlayer(1000,true));
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:60000}).toBe(0);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:60000}).toBe(true);
 const out=await state(page);
 expect(out.player.health).toBeGreaterThan(0);expect(out.entryExits.stack).toEqual([]);
 // Nowhere near the interior's hidden place above Grove Street: on the ground at a hospital.
 expect(out.player.position.y).toBeLessThan(200);
 expect(errors).toEqual([]);
});
