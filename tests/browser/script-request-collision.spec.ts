import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {installTerrainReplyGate} from './terrainReplyGate';

const runway={x:321.52,y:2502.31,z:17.5,area:0};
const room={x:958.7,y:2117.2,z:1010.031,area:1};
type Point=typeof runway;

async function start(page:Page){
 await installTerrainReplyGate(page,{watchCollision:true});
 await page.addInitScript(()=>{
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,savedLocation:{x:2495,y:-1665,z:13.5,heading:0,timeMinutes:720}}));
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0',{timeout:45000});
 await expect.poll(()=>page.evaluate(()=>{
  const game=(window as any).__game,s=game.state();
  return !!game.missionForProfiling()&&s.player.grounded&&s.following?.pending===null&&!game.sceneForProfiling().installingScene;
 }),{timeout:45000}).toBe(true);
 await page.evaluate(()=>{
  const game=(window as any).__game,runtime=game.missionForProfiling().runtime,gate=(window as any).terrainReplyGate;
  for(const slot of [...runtime.active])if(slot.thread.base>0)runtime.terminateAllWithName(slot.thread.name);
  gate.holdCollision=true;
  (window as any).originalCollisionScene=game.terrainForProfiling();
  (window as any).originalCollisionHandles=new Set(game.terrainForProfiling().sources.keys());
 });
}

async function request(page:Page,{x,y,area}:Point){
 const command=Buffer.alloc(12);
 command.writeUInt16LE(scmOpcode('REQUEST_COLLISION'));
 for(const [index,value] of [x,y].entries()){command[2+5*index]=6;command.writeFloatLE(value,3+5*index);}
 const opcode=scmOpcode('SET_AREA_VISIBLE'),setArea=(value:number)=>[opcode&255,opcode>>8,4,value];
 return page.evaluate(code=>{
  const runtime=(window as any).__game.missionForProfiling().runtime;
  return runtime.start(0,[],{space:Uint8Array.from(code)}).id as number;
 },[...setArea(area),...command,...setArea(0),1,0,1,0x60,0xea,0,0]); // Leave the thread waiting after REQUEST_COLLISION.
}

const state=(page:Page,{x,y,z}:Point)=>page.evaluate(({x,y,z})=>{
 const game=(window as any).__game,scene=game.terrainForProfiling(),s=game.state(),gate=(window as any).terrainReplyGate;
 return {floor:game.groundAt(x,-y,z+2) as number|null,ready:game.sim.collisionLoaded(x,-y) as boolean,
  sameScene:scene===(window as any).originalCollisionScene,held:s.terrainHold as boolean,area:scene.area as number,
  grounded:s.player.grounded as boolean,clock:game.gameTimeMs() as number,
  replies:gate.replies.map(({id}:{id:number})=>id) as number[],requests:gate.collisionRequests as {id:number;point:{x:number;y:number;area:number}}[]};
},{x,y,z});
const release=(page:Page,error?:string)=>page.evaluate(error=>(window as any).terrainReplyGate.release(error),error);
const move=(page:Page,{x,y,z,area}:Point)=>page.evaluate(({x,y,z,area})=>{
 const runtime=(window as any).__game.missionForProfiling().runtime;
 runtime.game.currentArea=area;runtime.world.setPedAreaVisible(1,area);runtime.world.setPedCoordinates(1,x,y,z);
},{x,y,z,area});

test('REQUEST_COLLISION prepares remote ground without holding gameplay or replacing scenery',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await start(page);
 const get=()=>state(page,runway);
 expect(await get()).toMatchObject({floor:null,ready:false,sameScene:true,area:0,held:false});
 const thread=await request(page,runway);
 await expect.poll(async()=>(await get()).replies.length,{timeout:30000}).toBe(1);
 const before=await get();
 expect(await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.active.find((slot:{id:number})=>slot.id===id)?.thread.ip,thread)).toBeGreaterThan(16);
 await request(page,runway);
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(before.clock+100);
 expect(await get()).toMatchObject({floor:null,ready:false,sameScene:true,held:false,requests:before.requests});

 await release(page,'Collision archive download interrupted.');
 await expect.poll(async()=>(await get()).replies.length,{timeout:20000}).toBe(1);
 const retry=await get();
 expect(retry.replies[0]).toBeLessThan(before.replies[0]);
 expect(retry).toMatchObject({floor:null,sameScene:true,held:false});
 await release(page);
 await expect.poll(async()=>(await get()).ready,{timeout:30000}).toBe(true);
 const loaded=await get();
 expect(loaded).toMatchObject({sameScene:true,held:false,area:0,grounded:true});
 expect(loaded.floor).toBeGreaterThan(14);expect(loaded.floor).toBeLessThan(17);

 // The ordinary scene owns the same runway placements once the player reaches it.
 const supplemental=await page.evaluate(({x,y})=>{
  const w=window as any,scene=w.__game.terrainForProfiling();
  return [...scene.sources].filter(([handle,record])=>!w.originalCollisionHandles.has(handle)&&record.placement&&
   Math.hypot(record.placement.position[0]-x,record.placement.position[1]-y)<=50).map(([handle])=>handle);
 },runway);
 expect(supplemental.length).toBeGreaterThan(0);
 await move(page,runway);
 await expect.poll(async()=>{const s=await get();return !s.sameScene&&!s.held&&s.grounded&&s.floor;},{timeout:30000}).toBeCloseTo(loaded.floor!,2);
 expect(await page.evaluate(handles=>handles.every(handle=>!(window as any).__game.terrainForProfiling().sources.has(handle)),supplemental)).toBe(true);
 expect(errors).toEqual([]);
});

test('collision requested for another area stays out of the active exterior physics',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await start(page);
 const get=()=>state(page,room);
 await request(page,room);
 await expect.poll(async()=>(await get()).replies.length,{timeout:30000}).toBe(1);
 const before=await get();
 expect(before.requests[0].point.area).toBe(room.area);
 await release(page);
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(before.clock+500);
 expect(await get()).toMatchObject({floor:null,ready:false,sameScene:true,held:false,area:0});
 await move(page,room);
 await expect.poll(async()=>{
  const s=await get();return s.area===room.area&&s.grounded&&s.ready&&s.floor!==null&&s.floor>1000;
 },{timeout:30000}).toBe(true);
 expect(errors).toEqual([]);
});

const op=(name:string,...args:number[])=>{const id=scmOpcode(name);return [id&255,id>>8,...args];};
const float=(n:number)=>{const b=Buffer.alloc(4);b.writeFloatLE(n);return [6,...b];};

for(const type of ['CAR','CHAR'] as const)test(`SET_LOAD_COLLISION_FOR_${type}_FLAG cancels and restores a mission wait`,async({page})=>{
 test.setTimeout(90000);
 await start(page);
 const ref=[3,51,0],query=op(`IS_${type}_WAITING_FOR_WORLD_COLLISION`,...ref);
 const create=type==='CAR'?op('CREATE_CAR',5,600&255,600>>8):op('CREATE_CHAR',4,4,4,7);
 const load=(flag:number)=>op(`SET_LOAD_COLLISION_FOR_${type}_FLAG`,...ref,4,flag);
 const run=(code:number[])=>page.evaluate(code=>{
  const runtime=(window as any).__game.missionForProfiling().runtime;
  return runtime.start(0,[],{mission:true,space:Uint8Array.from(code)}).id as number;
 },[...code,...query,...op('WAIT',1,0x60,0xea,0,0)]);
 const result=(id:number)=>page.evaluate(({id,type})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  const t=r.active.find((slot:{id:number})=>slot.id===id)?.thread,h=r.missionLocals.getInt32(51*4,true);
  if(!t?.wakeTime||!(type==='CAR'?m.vehicles:m.peds).entity(h))return null;
  return {condition:t.condition,waiting:type==='CAR'?r.world.vehicleIsWaitingForWorldCollision(h):r.world.pedIsWaitingForCollision(h),errors:m.gaveUp.length};
 },{id,type});
 const disabled=await run([
  ...create,...float(runway.x),...float(runway.y),...float(runway.z),...ref,
  ...load(0)
 ]);
 await expect.poll(()=>result(disabled),{timeout:15000}).toEqual({condition:false,waiting:false,errors:0});
 expect(await state(page,runway)).toMatchObject({ready:false,requests:[],held:false});
 const enabled=await run(load(1));
 await expect.poll(()=>result(enabled)).toEqual({condition:true,waiting:true,errors:0});
 await expect.poll(async()=>(await state(page,runway)).replies.length,{timeout:15000}).toBe(1);
 await release(page);
 await expect.poll(()=>result(enabled),{timeout:15000}).toEqual({condition:true,waiting:false,errors:0});
});

test('a mission waiting on a distant car returns control only after its ground arrives',async({page})=>{
 test.setTimeout(90000);
 await start(page);
 const car=[3,51,0];
 // INTRO1 turns loading off directly after creating the car. The asynchronous model can arrive between script passes.
 const code=[
  ...op('CREATE_CAR',5,600&255,600>>8,...float(runway.x),...float(runway.y),...float(-100),...car),
  ...op('SET_LOAD_COLLISION_FOR_CAR_FLAG',...car,4,0),
  ...op('SET_PLAYER_CONTROL',4,0,4,0),
 ];
 // Exercise the same script predicate and control handoff as the return from the barber.
 const loop=code.length,ready=op('IS_CAR_WAITING_FOR_WORLD_COLLISION',...car);
 ready[1]|=0x80;
 code.push(...op('WAIT',4,0),...ready,...op('GOTO_IF_FALSE',1,loop,0,0,0),
  ...op('SET_PLAYER_CONTROL',4,0,4,1),...op('WAIT',1,0x60,0xea,0,0));
 await page.evaluate(code=>{
  (window as any).__game.missionForProfiling().runtime.start(0,[],{mission:true,space:Uint8Array.from(code)});
 },code);
 const handle=await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),h=m.runtime.missionLocals.getInt32(51*4,true);
  return m.vehicles.entity(h)&&!m.playerControl&&h;
 }).then(h=>h.jsonValue());
 const get=()=>state(page,runway);
 const waiting=()=>page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling();
  return {waiting:m.runtime.world.vehicleIsWaitingForWorldCollision(h),control:m.playerControl,errors:m.gaveUp.length};
 },handle);
 const before=await get();
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(before.clock+600);
 expect(await waiting()).toEqual({waiting:true,control:false,errors:0});
 expect(await get()).toMatchObject({ready:false,floor:null,requests:[],held:false});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setVehicleLoadCollisionFlag(h,true),handle);
 await expect.poll(async()=>(await get()).replies.length,{timeout:7000}).toBe(1);
 const held=await get();
 expect(held.requests).toHaveLength(1);
 expect(held).toMatchObject({ready:false,held:false,sameScene:true,grounded:true});
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(held.clock+300);
 expect(await waiting()).toEqual({waiting:true,control:false,errors:0});
 await release(page);
 await expect.poll(waiting,{timeout:15000}).toEqual({waiting:false,control:true,errors:0});
 const position=await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.vehiclePosition(h),handle);
 expect(position.z).toBeGreaterThan(14);expect(position.z).toBeLessThan(18);
 await expect.poll(get).toMatchObject({floor:null,held:false,sameScene:true,grounded:true,ready:false,requests:held.requests});
});

test.describe('phone streaming',()=>{
 test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
 test('frozen or indoor cars do not request outdoor terrain and a released car drops its pending request',async({page})=>{
  test.setTimeout(90000);
  await start(page);
  const code=[
   ...op('CREATE_CAR',5,412&255,412>>8,...float(runway.x),...float(runway.y),...float(runway.z),3,51,0),
   ...op('FREEZE_CAR_POSITION',3,51,0,4,1),
   ...op('WAIT',1,0x60,0xea,0,0),
  ];
  await page.evaluate(code=>(window as any).__game.missionForProfiling().runtime.start(0,[],{mission:true,space:Uint8Array.from(code)}).id,code);
  const handle=await page.waitForFunction(()=>{
   const m=(window as any).__game.missionForProfiling(),h=m.runtime.missionLocals.getInt32(51*4,true);
   return m.vehicles.entity(h)?.frozen&&h;
  }).then(h=>h.jsonValue());
  const get=()=>state(page,runway);
  const checkIdle=async()=>{
   const {clock}=await get();
   await expect.poll(async()=>(await get()).clock).toBeGreaterThan(clock+350);
   expect(await get()).toMatchObject({held:false,ready:false,floor:null,requests:[]});
  };
  await checkIdle();
  await page.evaluate(h=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setVehicleAreaVisible(h,1);w.freezeVehiclePosition(h,false);
  },handle);
  await checkIdle();
  await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setVehicleAreaVisible(h,0),handle);
  await expect.poll(async()=>(await get()).replies.length,{timeout:15000}).toBe(1);
  const pending=await get();
  await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.markVehicleNoLongerNeeded(h),handle);
  await expect.poll(async()=>(await get()).clock).toBeGreaterThan(pending.clock+250);
  await release(page);
  await expect.poll(async()=>(await get()).clock).toBeGreaterThan(pending.clock+1000);
  expect(await get()).toMatchObject({held:false,sameScene:true,grounded:true,ready:false,floor:null,requests:pending.requests});
 });
});

test('mission actor placement and a later walk use remote terrain only when the script permits loading',async({page})=>{
 test.setTimeout(90000);
 await start(page);
 const actor=[3,49,0],code=[
  ...op('CREATE_CHAR',4,4,4,7,...float(runway.x),...float(runway.y),...float(-100),...actor),
  ...op('SET_LOAD_COLLISION_FOR_CHAR_FLAG',...actor,4,0),
  ...op('WAIT',1,0x60,0xea,0,0),
 ];
 await page.evaluate(code=>(window as any).__game.missionForProfiling().runtime.start(0,[],{mission:true,space:Uint8Array.from(code)}).id,code);
 const handle=await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),h=m.runtime.missionLocals.getInt32(49*4,true);
  return m.peds.entity(h)?.flags?.loadsCollision===false&&h;
 },undefined,{timeout:10000}).then(h=>h.jsonValue());
 const get=()=>state(page,runway);
 const before=await get();
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(before.clock+600);
 expect(await get()).toMatchObject({ready:false,floor:null,requests:[],held:false});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setPedLoadsCollision(h,true),handle);
 await expect.poll(async()=>(await get()).replies.length,{timeout:10000}).toBe(1);
 await release(page);
 const height=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().peds.entity(h).actor.player.position.y,handle);
 await expect.poll(height,{timeout:10000}).toBeLessThan(17);
 await expect.poll(get).toMatchObject({held:false,sameScene:true,ready:false,grounded:true});
 const settled=await get();
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(settled.clock+1000);
 expect((await get()).requests).toHaveLength(1);
 expect(await height()).toBeGreaterThan(14);
 // Start a walk after the placement window has gone. An opted-out actor
 // waits without stopping CJ. Enabling loading should resume the same task.
 await page.evaluate(({handle,runway})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedLoadsCollision(handle,false);
  w.givePedScriptedTask(handle,{kind:'followPathNodesToCoord',x:runway.x+6,y:runway.y,z:runway.z,speed:4,time:-2},0x05f5);
 },{handle,runway});
 const walk=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return {x:w.pedPosition(h).x,walking:m.peds.entity(h).order?.kind==='followNodeRoute',waiting:w.pedIsWaitingForCollision(h)};
 },handle);
 const stopped=await get();
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(stopped.clock+600);
 expect((await get()).requests).toHaveLength(1);
 expect(await walk()).toMatchObject({x:expect.closeTo(runway.x,2),walking:true,waiting:false});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setPedLoadsCollision(h,true),handle);
 await expect.poll(async()=>(await get()).replies.length,{timeout:10000}).toBe(1);
 await release(page);
 await expect.poll(async()=>(await walk()).x,{timeout:10000}).toBeGreaterThan(runway.x+2);
 expect(await get()).toMatchObject({ready:true,held:false,sameScene:true,grounded:true});
 await expect.poll(walk,{timeout:12000}).toMatchObject({walking:false,waiting:false});
 expect((await walk()).x).toBeGreaterThan(runway.x+5);
 await expect.poll(get).toMatchObject({ready:false,requests:[expect.anything(),expect.anything()]});
});

test('a remote mission ped keeps collision until touchdown without extending the script wait',async({page})=>{
 test.setTimeout(90000);
 await start(page);
 const actor=[3,49,0],code=[
  ...op('CREATE_CHAR',4,4,4,7,...float(runway.x),...float(runway.y),...float(runway.z+6),...actor),
  ...op('WAIT',1,0x60,0xea,0,0),
 ];
 await page.evaluate(code=>(window as any).__game.missionForProfiling().runtime.start(0,[],{mission:true,space:Uint8Array.from(code)}).id,code);
 const get=()=>state(page,runway);
 await expect.poll(async()=>(await get()).replies.length,{timeout:10000}).toBe(1);
 await release(page);
 const flight=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,h=r.missionLocals.getInt32(49*4,true),w=r.world;
  if(!m.peds.exists(h))return;
  const p=w.pedPosition(h);
  return {z:p.z,air:w.pedIsInAir(h),waiting:w.pedIsWaitingForCollision(h),loaded:g.sim.collisionLoaded(p.x,-p.y)};
 });
 await expect.poll(flight,{intervals:[30]}).toMatchObject({air:true,waiting:false,loaded:true});
 await expect.poll(flight).toMatchObject({air:false,waiting:false,loaded:false});
 const landed=await flight();
 expect(landed!.z).toBeGreaterThan(14);
 expect(landed!.z).toBeLessThan(runway.z+2);
 expect(await get()).toMatchObject({held:false,sameScene:true,grounded:true,requests:[expect.anything()]});
});

test('CASIN10 reads the taxi spawn flag across model loading, then live collision after WAIT',async({page})=>{
 test.setTimeout(120000);
 await start(page);
 const taxi=[3,51,0],second=[3,52,0];
 const code=[
  ...op('CREATE_CAR',5,420&255,420>>8,...float(2499),...float(-1665),...float(13.5),...taxi),
  ...op('CREATE_CAR',5,405&255,405>>8,...float(2506),...float(-1665),...float(13.5),...second),
  ...op('IS_CAR_WAITING_FOR_WORLD_COLLISION',...second),
  ...op('IS_CAR_WAITING_FOR_WORLD_COLLISION',...taxi),
 ];

 code.push(...op('WAIT',5,0xd0,7));
 const resumed=code.length;
 code.push(...op('IS_CAR_WAITING_FOR_WORLD_COLLISION',...taxi),...op('WAIT',1,0x60,0xea,0,0));
 await page.evaluate(code=>{
  const w=window as any,m=w.__game.missionForProfiling(),spawn=m.world.spawnScriptVehicle.bind(m.world);
  const barrier=new Promise<void>(resolve=>{w.resumeVehicle=resolve;});
  m.world.spawnScriptVehicle=async(model:number,...args:unknown[])=>{
   if(model===405)await barrier;
   return spawn(model,...args);
  };
  w.taxiThread=m.runtime.start(0,[],{mission:true,space:Uint8Array.from(code)}).thread;
 },code);
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),h=m.runtime.missionLocals.getInt32(51*4,true);
  return m.vehicles.entity(h)&&!m.runtime.world.vehicleIsWaitingForWorldCollision(h);
 },undefined,{timeout:30000});
 await page.evaluate(()=>{(window as any).resumeVehicle();});
 await page.waitForFunction(ip=>(window as any).taxiThread.ip>=ip,resumed);
 const flags=await page.evaluate(()=>({ip:(window as any).taxiThread.ip,waiting:(window as any).taxiThread.condition}));
 expect(flags).toEqual({ip:resumed,waiting:true});
 await page.waitForFunction(ip=>(window as any).taxiThread.ip>ip,resumed);
 expect(await page.evaluate(()=>(window as any).taxiThread.condition)).toBe(false);
});

test('a mission aircraft requests its scan origin only while the script allows it',async({page})=>{
 test.setTimeout(90000);
 await start(page);
 const plane=[3,51,0];
 const code=[
  ...op('CREATE_CAR',5,520&255,520>>8,...float(runway.x),...float(runway.y),...float(130),...plane),
  ...op('SET_LOAD_COLLISION_FOR_CAR_FLAG',...plane,4,0),
  ...op('WAIT',1,0x60,0xea,0,0),
 ];
 await page.evaluate(code=>(window as any).__game.missionForProfiling().runtime.start(0,[],{mission:true,space:Uint8Array.from(code)}).id,code);
 const handle=await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),v=m.runtime.missionLocals.getInt32(51*4,true);
  return m.vehicles.entity(v)&&v;
 }).then(h=>h.jsonValue());
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleHeading(h,270);w.setVehicleForwardSpeed(h,65);
  // Supply an active pilot. A direction order alone preserves a parked plane's state.
  w.createCharInsideCar(h,4,43,'driver');
  w.planeStartsInAir(h);w.planeFlyInDirection(h,0,30,130);
 },handle);
 const get=()=>state(page,runway),initial=await get();
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(initial.clock+350);
 expect((await get()).requests).toEqual([]);
 const predicted=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),b=m.vehicles.entity(h).body;
  const at=b.translation(),v=b.linvel();
  m.runtime.world.setVehicleLoadCollisionFlag(h,true);
  return {x:at.x+v.x,y:-at.z-v.z};
 },handle);
 await expect.poll(async()=>(await get()).replies.length,{timeout:15000}).toBe(1);
 const active=await get(),point=active.requests[0].point;
 expect(Math.hypot(point.x-predicted.x,point.y-predicted.y)).toBeLessThan(8);
 expect(active.held).toBe(false);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setVehicleLoadCollisionFlag(h,false),handle);
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(active.clock+250);
 await release(page);
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(active.clock+750);
 expect(await get()).toMatchObject({sameScene:true,held:false,ready:false,requests:active.requests});
});
