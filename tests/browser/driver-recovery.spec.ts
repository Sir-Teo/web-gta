import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function stage(page:Page,visible=false){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ped=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.peds.create(4,18,{x:2485,y:-1732.25,z:g.sim.player.position.y});
 });
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(h)&&m.world.carPathAreas()?.size>0;
 },ped);
 await camera(page,ped,visible);
 return ped;
}

async function camera(page:Page,ped:number,visible:boolean){
 await page.evaluate(visible=>{
  const r=(window as any).__game.missionForProfiling().runtime,c=r.game.camera;
  c.setCamPositionForFixedMode({x:2504,y:-1732.25,z:17},{x:0,y:0,z:0});
  // Establish the requested view before a hidden actor is allowed to create a car.
  c.takeControlNoEntity({x:visible?2485:2520,y:-1732.25,z:14},2,1);
 },visible);
 await page.waitForFunction(({ped,visible})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const p=w.pedPosition(ped),node=w.closestVehicleNode(p.x,p.y,p.z);
  return !m.runtime.game.camera.startInterScript&&w.pedIsOnScreen(ped)===visible&&w.isSphereVisible(node,3)===visible;
 },{ped,visible},{timeout:6000});
}

async function order(page:Page,ped:number,model:number){
 return page.evaluate(({ped,model})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const p=w.pedPosition(ped),node=w.closestVehicleNode(p.x,p.y,p.z);
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:-1,x:2435,y:-1732.25,z:13,speed:14,driveStyle:2,model,drivingStyle:2},0x05d1);
  return {ms:g.gameTimeMs(),p,node};
 },{ped,model});
}

async function read(page:Page,ped:number,opcode=0x05d1){
 return page.evaluate(({ped,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,h=w.pedVehicle(ped);
  const car=h&&m.vehicles.entity(h),drive=car&&g.scriptCars().missions.get(car);
  return {ms:g.gameTimeMs(),ped:w.pedPosition(ped),car:h,driver:car&&w.vehicleDriver(h),model:car&&w.vehicleModel(h),
   owned:car&&m.vehicles.scriptOwned(h),order:m.peds.entity(ped)?.order?.kind,goal:drive?.goal,cruise:drive?.cruise,style:drive?.style,
   status:w.scriptTaskStatus(ped,opcode),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{ped,opcode});
}

test.beforeEach(()=>test.setTimeout(95000));
for(const model of [415,481])test('a stranded driver gets vehicle '+model+' off screen and continues to the original target',async({page})=>{
 const ped=await stage(page),start=await order(page,ped,model);
 console.log('start',model,JSON.stringify(start),JSON.stringify(await read(page,ped)));
 await expect.poll(()=>read(page,ped),{timeout:8500}).toMatchObject({driver:ped,model,owned:false,goal:{x:2435,z:1732.25},cruise:14,style:2,errors:[],faults:[]});
 const ready=await read(page,ped);
 console.log('ready',model,JSON.stringify(ready));
 expect(Math.hypot(ready.ped.x-start.node.x,ready.ped.y-start.node.y)).toBeLessThan(5);
 await expect.poll(async()=>{const s=await read(page,ped);return Math.hypot(s.ped.x-ready.ped.x,s.ped.y-ready.ped.y);},{timeout:12000}).toBeGreaterThan(4);
 const moved=await read(page,ped);
 console.log('moved',model,JSON.stringify(moved));
 expect(moved).toMatchObject({car:ready.car,driver:ped,model,errors:[],faults:[]});
});

test('a visible driver walks first and retries after three seconds out of view',async({page})=>{
 const ped=await stage(page,true),start=await order(page,ped,415);
 await expect.poll(()=>read(page,ped)).toMatchObject({order:'followNodeRoute'});
 await camera(page,ped,false);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t,start.ms+2000);
 const early=await read(page,ped);
 console.log('walking',JSON.stringify(early));
 expect(early.car).toBeFalsy();
 await expect.poll(()=>read(page,ped),{timeout:8000,intervals:[100]}).toMatchObject({driver:ped,model:415,owned:false,goal:{x:2435,z:1732.25},style:0,errors:[],faults:[]});
 const seated=await read(page,ped);
 console.log('retry',JSON.stringify(seated));
 expect(seated.ms-start.ms).toBeGreaterThanOrEqual(3000);
});

test('missing road nodes delay creation for two seconds then release the driver to walk',async({page})=>{
 const ped=await stage(page);
 await page.evaluate(()=>{(window as any).__game.missionForProfiling().world.carPathAreas=()=>undefined;});
 const start=await order(page,ped,415);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t,start.ms+1300);
 const waiting=await read(page,ped);
 expect(waiting.status).toBe(1);
 expect(waiting.car).toBeFalsy();
 expect(waiting.order).not.toBe('followNodeRoute');
 await expect.poll(()=>read(page,ped),{intervals:[50]}).toMatchObject({order:'followNodeRoute',errors:[],faults:[]});
 const walking=await read(page,ped);
 console.log('node timeout',walking.ms-start.ms,JSON.stringify(walking));
 expect(walking.ms-start.ms).toBeGreaterThanOrEqual(1980);
 expect(walking.ms-start.ms).toBeLessThan(2600);
});

for(const cancel of [false,true])test(cancel?'clearing a drive task during streaming drops its pending vehicle':
 'a camera turn during streaming prevents a visible vehicle from appearing',async({page})=>{
 const ped=await stage(page);
 const before=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),host=m.world,spawn=host.spawnScriptVehicle.bind(host);
  const gate=new Promise<void>(resolve=>{g.resumeDriverLoad=resolve;});
  host.spawnScriptVehicle=async(...args:any[])=>{
   if(args[0]!==415)return spawn(...args);
   g.driverLoadStarted=true;
   await gate;
   const car=await spawn(...args);
   g.driverCarBuilt=!!car;
   return car;
  };
  return m.vehicles.handles;
 });
 await order(page,ped,415);
 await page.waitForFunction(()=>(window as any).__game.driverLoadStarted);
 const pending=await page.evaluate(before=>{
  const pool=(window as any).__game.missionForProfiling().vehicles;
  return pool.handles.filter((h:number)=>!before.includes(h)&&pool.modelOf(h)===415);
 },before);
 expect(pending).toHaveLength(1);
 if(cancel)await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasksImmediately(h),ped);
 else await camera(page,ped,true);
 await page.evaluate(()=>(window as any).__game.resumeDriverLoad());
 await page.waitForFunction(()=>(window as any).__game.driverCarBuilt!==undefined);
 expect(await page.evaluate(()=>(window as any).__game.driverCarBuilt)).toBe(false);
 await expect.poll(()=>page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.handles.includes(h),pending[0])).toBe(false);
 const result=await read(page,ped);
 console.log('delayed load',cancel,JSON.stringify(result));
 expect(result.car).toBeFalsy();
 expect(result).toMatchObject({errors:[],faults:[],...cancel?{status:7}:{order:'followNodeRoute'}});
});

test('a nearby pedestrian blocks vehicle creation even when both positions are hidden',async({page})=>{
 const ped=await stage(page);
 const other=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.peds.create(4,7,{x:2486.5,y:-1732.25,z:g.sim.player.position.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),other);
 await order(page,ped,415);
 const result=await read(page,ped);
 expect(result).toMatchObject({order:'followNodeRoute',errors:[],faults:[]});
 expect(result.car).toBeFalsy();
});

test('SWEET3 keeps the same recovered Voodoo as its sequence advances',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.world.setPedCoordinates(1,2360,-1985,13.5);
  r.game.camera.setCamPositionForFixedMode({x:2360,y:-1985,z:16},{x:0,y:0,z:0});
  r.game.camera.takeControlNoEntity({x:2340,y:-1985,z:14},2,1);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.missionForProfiling().runtime.game.camera.startInterScript&&!g.state().terrainHold&&g.groundAt(2410,1985,17)!==null;
 });
 // The mission normally seats actor 89 in model 412. Start that actor on foot to exercise
 // the vehicle-loss path, then run the original eight drive tasks and sequence commands.
 const ped=await page.evaluate(()=>(window as any).__game.missionForProfiling().peds.create(25,103,{x:2410,y:-1985,z:-100}));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),ped);
 const start=await page.evaluate(async h=>{
  const r=(window as any).__game.missionForProfiling().runtime,w=r.world;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const space=new Uint8Array([...bytes.slice(534168,534442),...bytes.slice(535113,535126),0x4e,0]);
  const t=r.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(89*4,h,true);
  const p=w.pedPosition(h),node=w.closestVehicleNode(p.x,p.y,p.z);
  return {p,node,seen:w.pedIsOnScreen(h),visible:w.isSphereVisible(node,3)};
 },ped);
 console.log('SWEET3 node',JSON.stringify(start));
 expect(start).toMatchObject({seen:false,visible:false});
 const progress=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.pedSequenceProgress(h),ped);
 const seen=new Set<number>();
 let car:number|undefined,next=0;
 await expect.poll(async()=>{
  const i=await progress(),s=await read(page,ped,0x0618);
  if(s.ms>=next){console.log('SWEET3',i,JSON.stringify(s));next=s.ms+2000;}
  if(s.driver===ped&&s.goal){
   car??=s.car;
   expect(s.car).toBe(car);
   expect(s).toMatchObject({model:412,status:1,owned:false,errors:[],faults:[]});
   if(i===0&&s.cruise===13&&Math.abs(s.goal.x-2410.739)<.01)seen.add(0);
   if(i===1&&s.cruise===15&&Math.abs(s.goal.x-2326.903)<.01)seen.add(1);
  }
  return [...seen];
 },{timeout:32000,intervals:[150]}).toEqual([0,1]);
 console.log('second destination',JSON.stringify(await read(page,ped,0x0618)));
});

test('a car acquired on the walking retry is left at the destination',async({page})=>{
 const ped=await stage(page,true);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(h,{kind:'carDriveToCoord',vehicle:-1,x:2480,y:-1716,z:13,speed:14,driveStyle:2,model:415,drivingStyle:2},0x05d1);
 },ped);
 expect((await read(page,ped)).order).toBe('followNodeRoute');
 await camera(page,ped,false);
 let drove=false,exited=false,walked=false,previous='',next=0;
 await expect.poll(async()=>{
  const s=await read(page,ped),key=JSON.stringify([s.car,s.order,s.status]);
  if(previous!==key||s.ms>=next){console.log('arrival',JSON.stringify(s));previous=key;next=s.ms+2000;}
  if(s.driver===ped&&s.model===415&&s.goal?.x===2480)drove=true;
  if(drove&&!s.car){
   exited=true;
   if(s.order==='goToPoint')walked=true;
  }
  return {drove,exited,walked,finished:s.status===7,near:Math.hypot(s.ped.x-2480,s.ped.y+1716)<2,errors:s.errors,faults:s.faults};
 },{timeout:30000,intervals:[75]}).toEqual({drove:true,exited:true,walked:true,finished:true,near:true,errors:[],faults:[]});
});

async function stageVehicleChange(page:Page){
 const ped=await stage(page);
 const cars=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  return [2485,2475].map(x=>m.vehicles.create(400,{x,y:-1732.25,z:-100},90));
 });
 await page.waitForFunction(cars=>{
  const m=(window as any).__game.missionForProfiling();
  return cars.every(h=>m.vehicles.entity(h)?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(m.vehicles.entity(h)));
 },cars);
 const [original,requested]=cars;
 await page.evaluate(({ped,original})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(ped,original),{ped,original});
 await expect.poll(()=>read(page,ped)).toMatchObject({car:original,driver:ped});
 return {ped,original,requested};
}

test('a driver seated in a different car leaves it and drives the named one',async({page})=>{
 const {ped,original,requested}=await stageVehicleChange(page);
 await page.evaluate(({ped,requested})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:requested,x:2435,y:-1732.25,z:13,speed:14,driveStyle:2,model:-1,drivingStyle:2},0x05d1);
 },{ped,requested});
 const issued=await read(page,ped);
 console.log('change cars',original,requested,JSON.stringify(issued));
 expect([0,1]).toContain(issued.status);
 await expect.poll(()=>read(page,ped),{timeout:18000}).toMatchObject({
  car:requested,driver:ped,goal:{x:2435,z:1732.25},cruise:14,style:2,errors:[],faults:[]
 });
 expect(await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.vehicleDriver(h),original)).not.toBe(ped);
 console.log('driving named car',JSON.stringify(await read(page,ped)));
});

test('losing the explicitly named bike to CJ preserves the walking destination',async({page})=>{
 const ped=await stage(page,true);
 const bike=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(481,{x:2478,y:-1732.25,z:-100},90));
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.body.isEnabled(),bike);
 const selected=await page.evaluate(({ped,bike})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:bike,x:2450,y:-1732.25,z:13,speed:14,driveStyle:2,model:-1,drivingStyle:2},0x05d1);
  const order=m.peds.entity(ped)?.order;
  w.warpPedIntoCar(1,bike);
  // Without 039E the driver can elbow CJ off and finish 05D1 on the bike.
  w.setPedCantBeDraggedOut(1,true);
  return order?.vehicle;
 },{ped,bike});
 expect(selected).toBe(bike);
 await expect.poll(()=>read(page,ped),{timeout:7000}).toMatchObject({order:'followNodeRoute',status:1});
 const after=await read(page,ped);
 console.log('lost named bike',JSON.stringify(after));
 expect(after).toMatchObject({status:1,errors:[],faults:[]});
 const actual=await page.evaluate(ped=>{
  const m=(window as any).__game.missionForProfiling();
  return {target:m.peds.entity(ped).order?.target,player:m.runtime.world.pedVehicle(1)};
 },ped);
 expect(actual).toMatchObject({target:{x:2450,z:1732.25},player:bike});
});

test('the CPRACE route advances to its second point after changing cars',async({page})=>{
 const {ped,requested}=await stageVehicleChange(page);
 await page.evaluate(async({ped,requested})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  // Use the original CPRACE command and local slots, with two nearby points on the test street.
  r.game.route.splice(0,r.game.route.length,...[2463,2443].map(x=>({x,y:-1732.25,z:13})));
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const space=new Uint8Array([...bytes.slice(1088731,1088750),0x4e,0]);
  const t=r.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(740*4,ped,true);
  t.locals.setInt32(738*4,requested,true);
 },{ped,requested});
 for(const x of [2463,2443]){
  await expect.poll(()=>read(page,ped,0x07e7),{timeout:18000,intervals:[125]}).toMatchObject({
   car:requested,driver:ped,goal:{x,z:1732.25},style:3,status:1,errors:[],faults:[]
  });
  console.log('CPRACE point',x,JSON.stringify(await read(page,ped,0x07e7)));
 }
 await expect.poll(()=>read(page,ped,0x07e7),{timeout:15000}).toMatchObject({status:7,car:requested,driver:ped});
});

test('a long walk with no model preference can use a newly available bike',async({page})=>{
 const ped=await stage(page,true);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(h,{kind:'carDriveToCoord',vehicle:-1,x:2370,y:-1732.25,z:13,speed:14,driveStyle:2,model:-1,drivingStyle:2},0x05d1);
 },ped);
 expect((await read(page,ped)).order).toBe('followNodeRoute');
 const bike=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),bike=m.vehicles.create(481,{x:2476,y:-1732.25,z:-100},90);
  await m.vehicles.whenSettled(bike);
  m.runtime.world.markVehicleNoLongerNeeded(bike);
  return bike;
 });
 await expect.poll(()=>read(page,ped),{timeout:15000}).toMatchObject({
  car:bike,driver:ped,goal:{x:2370,z:1732.25},style:0,status:1,errors:[],faults:[]
 });
 console.log('long route',JSON.stringify(await read(page,ped)));
});
