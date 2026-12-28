import {readFileSync} from 'node:fs';
import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {installTerrainReplyGate} from './terrainReplyGate';

const main=readFileSync('public/play/world/files/scripts/main.scm');
const pause=[1,0,1,0x60,0xea,0,0];

async function start(page:Page,code:number[]){
 await installTerrainReplyGate(page,{watchCollision:true});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&g.state().following?.pending===null&&!g.sceneForProfiling().installingScene;
 });
 await page.evaluate(code=>{
  const win=window as any,g=win.__game;
  win.terrainReplyGate.holdCollision=true;
  win.freezeThread=g.missionForProfiling().runtime.start(0,[],{mission:true,space:Uint8Array.from(code)}).thread;
 },code);
 await page.waitForFunction(()=>!!(window as any).freezeThread.wakeTime);
}

for(const {name,create,end,release,local,model,x,y,fixed,late} of [
 {name:'MUSIC3 convoy 0574',create:998182,end:998259,release:1004062,local:72,model:507,x:1297.6,y:-1137.2,fixed:false},
 {name:'MUSIC3 convoy 0574 with independent 0587 writes',create:998182,end:998259,release:1004062,local:72,model:507,x:1297.6,y:-1137.2,fixed:false,late:true},
 {name:'FARLIE4 0519',create:1473030,end:1473070,release:1473282,local:34,model:410,x:-1425.51245,y:-21.2813,fixed:true},
])test(name+' defers remote terrain while preserving placement',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 // Use the original creation block and thaw instruction. Keep CJ away
 // from the remote car, replacing the intervening mission logic with WAIT.
 // The MUSIC3 control inserts 0587 off before thaw and on afterwards.
 const load=[0x87,5,3,local,0,4];
 await start(page,[...main.subarray(create,end),...pause,...(late?[...load,0,...pause]:[]),
  ...main.subarray(release,release+7),...pause,...(late?[...load,1,...pause]:[])]);
 const sample=()=>page.evaluate(local=>{
  const win=window as any,g=win.__game,m=g.missionForProfiling(),gate=win.terrainReplyGate;
  const id=win.freezeThread.locals.getInt32(local*4,true),v=m.vehicles.entity(id);
  if(!v)return;
  const p=v.body.translation();
  return {model:v.modelId,x:p.x,y:-p.z,z:p.y,frozen:v.frozen,fixed:v.fixedPedCollision,waiting:m.runtime.world.vehicleIsWaitingForWorldCollision(id),
   requests:gate.collisionRequests.length,replies:gate.replies.length,point:gate.collisionRequests[0]?.point,
   loaded:g.sim.collisionLoaded(p.x,p.z),enabled:v.body.isEnabled(),held:g.state().terrainHold,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },local);
 const advance=async()=>{
  await page.evaluate(()=>{(window as any).freezeThread.wakeTime=0;});
  await page.waitForFunction(()=>!!(window as any).freezeThread.wakeTime);
 };
 await page.evaluate(async()=>{
  const g=(window as any).__game,until=g.gameTimeMs()+500;
  while(g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
 });
 const held=(await sample())!;
 if(late)await advance();
 const disabled=late?await sample():undefined;
 await advance();
 const thawed=await sample();
 if(late)await advance();
 await expect.poll(async()=>(await sample())?.replies,{timeout:15000}).toBe(1);
 const pending=(await sample())!;
 await page.evaluate(()=>{(window as any).terrainReplyGate.release();});
 await expect.poll(sample,{timeout:15000}).toMatchObject({waiting:false,loaded:false});
 const settled=await sample();
 console.log(name,JSON.stringify({held,disabled,thawed,pending,settled}));
 expect(errors).toEqual([]);
 expect(held).toMatchObject({model,frozen:true,fixed,waiting:true,requests:0,loaded:false,enabled:false,held:false,faults:[]});
 expect(held.x).toBeCloseTo(x,2);
 expect(held.y).toBeCloseTo(y,2);
 if(late){
  expect(disabled).toMatchObject({frozen:true,waiting:false,requests:0});
  expect(thawed).toMatchObject({frozen:false,waiting:false,requests:0});
 }
 expect(pending).toMatchObject({x:held.x,y:held.y,z:held.z,frozen:false,fixed:false,waiting:true,requests:1,loaded:false,enabled:false,held:false,faults:[]});
 expect(pending.point).toMatchObject({x:held.x,y:held.y});
 expect(settled).toMatchObject({x:held.x,y:held.y,waiting:false,frozen:false,requests:1,held:false,faults:[]});
});

test('SWEET1 releases a parked Greenwood with the 0574 rest counter reset',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 // Use the Grove Street creation block and Sweet's later freeze/thaw commands.
 await start(page,[...main.subarray(496141,496190),...pause,...main.subarray(505887,505894),...pause,
  ...main.subarray(505970,505977),...pause]);
 const result=await page.evaluate(async()=>{
  const win=window as any,g=win.__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=m.runtime.globals.getInt32(544,true),car=await m.vehicles.whenSettled(id);
  const read=()=>({frozen:car.frozen,rest:car.fakeFrames,enabled:car.body.isEnabled(),sleep:car.body.isSleeping(),
   waiting:w.vehicleIsWaitingForWorldCollision(id),requests:win.terrainReplyGate.collisionRequests.length});
  const until=g.gameTimeMs()+8000;
  while(!car.body.isSleeping()||car.fakeFrames<10){
   if(g.gameTimeMs()>until)throw Error('Greenwood did not settle '+JSON.stringify(read()));
   await new Promise(requestAnimationFrame);
  }
  const parked=read(),events:ReturnType<typeof read>[]=[];
  const original=w.freezeVehiclePositionAndDontLoadCollision;
  try{
   w.freezeVehiclePositionAndDontLoadCollision=(...args:unknown[])=>{original(...args);events.push(read());};
   for(let n=1;n<=2;n++){
    win.freezeThread.wakeTime=0;
    while(events.length<n)await new Promise(requestAnimationFrame);
   }
   return {model:car.modelId,parked,events,faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
  }finally{w.freezeVehiclePositionAndDontLoadCollision=original;}
 });
 console.log('SWEET1 freeze',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({model:492,parked:{frozen:false,enabled:true,rest:10,waiting:false,requests:0},faults:[]});
 expect(result.events[0]).toMatchObject({frozen:true,enabled:true,waiting:false,requests:0});
 expect(result.events[1]).toMatchObject({frozen:false,enabled:true,rest:0,waiting:false,requests:0});
});

test('SWEET7 freezes the Greenwood after a stopped frame in the arrival box',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async code=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const id=m.vehicles.create(492,{x:2460.5,y:-1656.57,z:-100},90);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  w.warpPedIntoCar(1,id);
  const wait=async(done:()=>boolean)=>{
   const end=g.gameTimeMs()+5000;
   while(!done()){
    if(g.gameTimeMs()>end)throw Error('Greenwood did not reach the expected state');
    await new Promise(requestAnimationFrame);
   }
  };
  await wait(()=>w.vehicleDriver(id)===1&&car.wheelsOnGround===4&&w.vehicleIsStopped(id));
  // Keep both the original arrival checks and the mission-relative branches.
  // End just before CLEAR_AREA on success, or at the failed gate's label.
  const gate=()=>{
   const space=new Uint8Array(8600);
   space.set(code,8317);
   space[8414]=space[8598]=0x4e;
   const t=r.start(8317,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(78*4,id,true);
   t.run(g.gameTimeMs(),100,1);
   return {end:t.currentInstruction.offset,frozen:car.frozen,fixed:car.fixedPedCollision,driver:w.vehicleDriver(id)};
  };
  const origin=car.body.translation(),travel=()=>{
   const p=car.body.translation();
   return Math.hypot(p.x-origin.x,p.z-origin.z);
  };
  w.setVehicleForwardSpeed(id,4);
  await wait(()=>travel()>.15);
  const moved=travel(),moving=gate();
  // A velocity write cannot change how far the preceding frame travelled.
  w.setVehicleForwardSpeed(id,0);
  const immediate=gate(),now=g.gameTimeMs();
  await wait(()=>g.gameTimeMs()>now&&w.vehicleIsStopped(id));
  return {moved,moving,immediate,stopped:gate(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },Array.from(main.subarray(654240,654337)));
 console.log('SWEET7 arrival',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 expect(result.moving).toEqual({end:8598,frozen:false,fixed:false,driver:1});
 expect(result.immediate).toEqual(result.moving);
 expect(result.stopped).toEqual({end:8414,frozen:true,fixed:true,driver:1});
});

for(const early of [false,true])test('QUARRY '+(early?'detaching the frozen load keeps it held':'unfreezing the load leaves it on the moving Dumper until 0684'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({early,code})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const truck=m.vehicles.create(406,{x:2480,y:-1732,z:-100},90),bike=m.vehicles.create(523,{x:2465,y:-1732,z:-100},90);
  await Promise.all([truck,bike].map(h=>m.vehicles.whenSettled(h)));
  const parent=m.vehicles.entity(truck),body=m.vehicles.entity(bike).body;
  const wait=async(done:()=>boolean)=>{
   const end=g.gameTimeMs()+5000;
   while(!done()){
    if(g.gameTimeMs()>end)throw Error('Quarry vehicle did not reach expected state');
    await new Promise(requestAnimationFrame);
   }
  };
  await wait(()=>parent.wheelsOnGround>=4&&body.isEnabled()&&w.vehicleIsStopped(truck));
  // Stage the bike on the Dumper at the mission's l93 marker. The
  // original 01B0 checks this box and 0683 -1000 preserves the offset.
  const {position,forward,up}=w.vehicleMatrix(truck);
  const deck=['x','y','z'].map(axis=>position[axis]-1.7*forward[axis]+1.5*up[axis]);
  const run=(from:number,to:number)=>{
   const space=new Uint8Array(5900);
   space.set(code.slice(from-3231,to-3231),from);
   space[to]=0x4e;
   const t=r.start(from,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(88*4,truck,true);
   t.locals.setInt32(89*4,bike,true);
   deck.forEach((n,i)=>t.locals.setFloat32((59+i)*4,n,true));
   t.run(g.gameTimeMs(),100,1);
   return t;
  };
  const read=()=>{
   const {position:p,forward:f,up:u}=w.vehicleMatrix(truck),b=w.vehiclePosition(bike);
   const offsetError=Math.hypot(...['x','y','z'].map(axis=>p[axis]-1.7*f[axis]+1.5*u[axis]-b[axis]));
   return {offsetError,attached:w.isVehicleAttached(bike),frozen:m.vehicles.entity(bike).frozen,
    dynamic:body.isDynamic(),collision:body.collider(0).isEnabled(),speed:w.getCarSpeedVector(bike),truckSpeed:w.getCarSpeedVector(truck)};
  };
  run(3231,3245);
  w.setCarCoordinatesNoOffset(bike,...deck);
  const held=read();
  await wait(()=>w.vehicleIsStopped(bike));
  const loaded=run(4256,4369).locals.getInt32(233*4,true);
  const attached=read();
  w.setVehicleForwardSpeed(truck,6);
  await wait(()=>Math.abs(w.vehiclePosition(truck).x-position.x)>.3);
  const moving=read();
  // Stock order thaws before tipping. The control repeats 0519 while
  // attached, then detaches before thawing to check who owns the hold.
  let refrozen;
  if(early){
   run(3231,3238);
   refrozen=read();
   const now=g.gameTimeMs();
   await wait(()=>g.gameTimeMs()>now);
  }else run(4663,4677);
  const beforeDrop=read();
  run(5837,5875);
  const detached=read();
  if(early)run(4663,4677);
  return {held,loaded,attached,moving,refrozen,beforeDrop,detached,free:read(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{early,code:Array.from(main.subarray(2788303,2790947))});
 console.log('QUARRY load',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 expect(result.held).toMatchObject({attached:false,frozen:true,dynamic:false,collision:false});
 expect(result.loaded).toBe(1);
 for(const state of [result.attached,result.moving,result.beforeDrop]){
  expect(state).toMatchObject({attached:true,dynamic:false});
  expect(state.offsetError).toBeLessThan(.005);
 }
 expect(result.moving.frozen).toBe(true);
 expect(Math.abs(result.moving.speed.x)).toBeGreaterThan(1);
 expect(result.beforeDrop).toMatchObject({frozen:early,collision:!early});
 expect(result.detached).toMatchObject({attached:false,frozen:early,dynamic:!early});
 if(early){
  expect(result.refrozen).toMatchObject({frozen:true,attached:true,dynamic:false});
  for(const {speed} of [result.refrozen!,result.detached,result.free])expect(Math.hypot(speed.x,speed.y,speed.z)).toBe(0);
  expect(Math.abs(result.beforeDrop.speed.x)).toBeGreaterThan(1);
 }else{
  expect(result.beforeDrop.speed).toEqual(result.moving.speed);
  expect(result.detached.speed).toEqual(result.detached.truckSpeed);
 }
 expect(result.free).toMatchObject({attached:false,frozen:false,dynamic:true,collision:true});
});
