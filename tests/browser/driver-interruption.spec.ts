import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const DRIVE=0x05d1,SEQUENCE=0x0618;
test.beforeEach(()=>test.setTimeout(90000));
async function driving(page:Page,sequence:boolean){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const car=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(400,{x:2485,y:-1732.25,z:-100},90));
 await page.waitForFunction(car=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.entity(car);
  return c?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(c);
 },car);
 const ped=await page.evaluate(car=>(window as any).__game.missionForProfiling().peds.createInCar(4,18,car,'driver'),car);
 await page.waitForFunction(ped=>!!(window as any).__game.missionForProfiling().peds.entity(ped),ped);
 const ids={ped,car,opcode:sequence?SEQUENCE:DRIVE};
 await page.evaluate(({ped,car,opcode})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  const task={kind:'carDriveToCoord',vehicle:car,x:2440,y:-1732.25,z:13,speed:13,driveStyle:2,model:-1,drivingStyle:2};
  if(opcode===0x0618)w.givePedSequence(ped,[task,{...task,x:2420,speed:16}],false,opcode);
  else w.givePedScriptedTask(ped,task,opcode);
 },ids);
 await expect.poll(()=>state(page,ids)).toMatchObject({status:1,ride:car,goal:2440,driver:ped});
 return ids;
}

async function state(page:Page,ids:{ped:number;car:number;opcode:number}){
 return page.evaluate(({ped,car,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped);
  const c=m.vehicles.entity(car),drive=c&&g.scriptCars().missions.get(c);
  return {ms:g.gameTimeMs(),ped:w.pedPosition(ped),ride:w.pedVehicle(ped)??null,driver:c&&w.vehicleDriver(car),order:p?.order?.kind,
   selected:p?.order?.vehicle,target:p?.order?.target,goal:drive?.goal.x,cruise:drive?.cruise,style:drive?.style,
   status:w.scriptTaskStatus(ped,opcode),index:w.pedSequenceProgress(ped),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
}

for(const sequence of [false,true])test('a removed driver resumes the current '+(sequence?'sequence point':'coordinate order'),async({page})=>{
 const ids=await driving(page,sequence);
 const start=await page.evaluate(({ped,car})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const seat=m.world.scriptPedMatrix(m.peds.entity(ped)).position;
  w.removePedFromCarMaintainPosition(ped,car);
  const out=w.pedPosition(ped);
  // Let the driver approach a stopped car from outside its footprint.
  w.setCarCoordinatesNoOffset(car,2475,-1732.25,13.5);
  w.setVehicleForwardSpeed(car,0);
  return {seat,out};
 },ids);
 console.log('removed',sequence,JSON.stringify(start));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,ids.ped,{timeout:5000});
 const foot=await state(page,ids);
 console.log('back on foot',sequence,JSON.stringify(foot));
 expect(foot.ped.z).toBeLessThan(start.seat.z+.35);
 await expect.poll(()=>state(page,ids),{timeout:3800}).toMatchObject({ride:null,status:1,order:'enterCar',selected:ids.car,...sequence?{index:0}:{}});
 await expect.poll(()=>state(page,ids),{timeout:14000}).toMatchObject({
  ride:ids.car,driver:ids.ped,goal:2440,cruise:13,style:2,status:1,...sequence?{index:0}:{},errors:[],faults:[]
 });
 console.log('resumed',sequence,JSON.stringify(await state(page,ids)));
 if(sequence){
  await expect.poll(()=>state(page,ids),{timeout:17000}).toMatchObject({ride:ids.car,goal:2420,cruise:16,index:1,errors:[],faults:[]});
  console.log('next',JSON.stringify(await state(page,ids)));
 }
 expect(start.out.x).toBeCloseTo(start.seat.x,3);
 expect(start.out.y).toBeCloseTo(start.seat.y,3);
 expect(start.out.z).toBeCloseTo(start.seat.z,3);
});

test('warping a driver out cancels the entire sequence before its next task',async({page})=>{
 const ids=await driving(page,true);
 const immediate=await page.evaluate(({ped,opcode})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.warpPedFromCarToCoord(ped,2495,-1732.25,-100);
  return [w.scriptTaskStatus(ped,opcode),w.pedSequenceProgress(ped)];
 },ids);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,ids.ped);
 const early=await state(page,ids);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+1500,early.ms);
 const later=await state(page,ids);
 console.log('warped',immediate,JSON.stringify(later));
 expect(immediate).toEqual([7,-1]);
 expect(later).toMatchObject({status:7,index:-1,ride:null,errors:[],faults:[]});
 expect(later.order).not.toBe('enterCar');
 expect(Math.hypot(later.ped.x-2495,later.ped.y+1732.25)).toBeLessThan(.3);
});

test('deleting the empty car during removal keeps the same destination on foot',async({page})=>{
 const ids=await driving(page,true);
 await page.evaluate(({ped,car})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.removePedFromCarMaintainPosition(ped,car);
  w.deleteVehicle(car);
 },ids);
 await expect.poll(()=>state(page,ids),{timeout:5000}).toMatchObject({ride:null,index:0,status:1,order:'followNodeRoute',errors:[],faults:[]});
 const foot=await state(page,ids);
 console.log('without car',JSON.stringify(foot));
 expect(foot.target.x).toBeCloseTo(2440,1);
 await expect.poll(async()=>(await state(page,ids)).ped.x,{timeout:6500}).toBeLessThan(foot.ped.x-4);
 expect(await state(page,ids)).toMatchObject({index:0,status:1,ride:null,errors:[],faults:[]});
});

test('the TORENO2 removal and INTRO2 warp commands preserve and then flush a drive',async({page})=>{
 const ids=await driving(page,true);
 // Exercise the two original instructions with one staged driver, not the surrounding missions.
 const run=async(remove:boolean)=>page.evaluate(async({remove,ped,car})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const instruction=remove?bytes.slice(1932080,1932088):bytes.slice(490987,491007);
  const addr=remove?532:528,saved=m.globals.getInt32(addr,true);
  m.globals.setInt32(addr,ped,true);
  try{
   const t=r.start(0,[],{space:new Uint8Array([...instruction,0x4e,0]),mission:true}).thread;
   t.usesMissionCleanup=false;
   t.locals.setInt32(36*4,car,true);
   while(r.active.some((a:any)=>a.thread===t))await new Promise(resolve=>requestAnimationFrame(resolve));
   if(remove){
    r.world.setCarCoordinatesNoOffset(car,2475,-1732.25,13.5);
    r.world.setVehicleForwardSpeed(car,0);
   }
  }finally{m.globals.setInt32(addr,saved,true);}
 },{...ids,remove});
 await run(true);
 await expect.poll(()=>state(page,ids)).toMatchObject({ride:null,index:0,status:1,order:'enterCar'});
 await run(false);
 const result=await state(page,ids);
 console.log('INTRO2 after TORENO2',JSON.stringify(result));
 expect(result).toMatchObject({status:7,index:-1,ride:null,errors:[],faults:[]});
 expect(result.ped.x).toBeCloseTo(2467.3447,1);
 expect(result.ped.y).toBeCloseTo(-1688.2196,1);
 expect(result.ped.z).toBeCloseTo(13.5156,1);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+1200,result.ms);
 expect((await state(page,ids)).order).not.toBe('enterCar');
});

test('a removed driver can reach the door with the car still over the seat position',async({page})=>{
 const ids=await driving(page,true);
 await page.evaluate(({ped,car})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleForwardSpeed(car,0);
  w.removePedFromCarMaintainPosition(ped,car);
 },ids);
 await expect.poll(()=>state(page,ids),{timeout:3000}).toMatchObject({order:'enterCar',ride:null,index:0,status:1});
 await expect.poll(()=>state(page,ids),{timeout:7500}).toMatchObject({
  driver:ids.ped,ride:ids.car,goal:2440,cruise:13,style:2,status:1,index:0,errors:[],faults:[]
 });
});

test('deleting a car with the driver inside retires the driver and the route',async({page})=>{
 const ids=await driving(page,true);
 await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.deleteVehicle(car),ids.car);
 await expect.poll(()=>page.evaluate(ped=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return {exists:m.peds.exists(ped),dead:m.peds.isDead(ped),runner:m.runners.has(ped),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids.ped)).toEqual({exists:false,dead:true,runner:false,errors:[],faults:[]});
});

test('an overturned driver crawls out before continuing the same sequence point on foot',async({page})=>{
 const ids=await driving(page,true);
 await page.evaluate(({car})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.freezeVehiclePosition(car,true);
  w.setUpsideDownVehicleNotDamaged(car,true);
  w.setVehicleQuaternion(car,0,1,0,0);
 },ids);
 await page.waitForFunction(({car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(car);
  return g.carEntry().npcPoses().some(({pose}:any)=>pose.car===c&&pose.crawl&&pose.insideVehicle);
 },ids,{timeout:12000});
 const during=await state(page,ids);
 console.log('crawl',JSON.stringify(during));
 expect(during).toMatchObject({ride:ids.car,status:1,index:0,errors:[],faults:[]});
 await expect.poll(()=>state(page,ids),{timeout:12000}).toMatchObject({ride:null,status:1,index:0,order:'followNodeRoute',errors:[],faults:[]});
 const walked=await state(page,ids);
 expect(walked.target.x).toBeCloseTo(2440,1);
 await expect.poll(async()=>(await state(page,ids)).ped.x,{timeout:10000}).toBeLessThan(walked.ped.x-3);
 console.log('after crawl',JSON.stringify(await state(page,ids)));
});

for(const delayScan of [false,true])test('an overturned driver can see and board a replacement after crawling out'+
 (delayScan?' when the runner ticks before the first scan':''),async({page})=>{
 const ids=await driving(page,true);
 const other=await page.evaluate(({car})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.freezeVehiclePosition(car,true);w.setUpsideDownVehicleNotDamaged(car,true);
  return m.vehicles.create(400,{x:2475,y:-1732.25,z:-100},90);
 },ids);
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.entity(h);
  return c?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(c);
 },other);
 await page.evaluate(({car,ped,other,delayScan})=>{
  const m=(window as any).__game.missionForProfiling();
  if(delayScan){
   // A new on-foot actor can run a mission tick before its first 30 Hz AI update.
   // Force that ordering once, then leave all subsequent scanning to the game.
   const recovering=m.world.scriptPedRecoveringFromCrash;
   m.world.scriptPedRecoveringFromCrash=(p:any)=>{
    if(p===m.peds.entity(ped)&&p.actor&&!p.air&&!p.down&&!p.collisionWait){
     p.vehicleScanner=undefined;
     m.world.scriptPedRecoveringFromCrash=recovering;
    }
    return recovering(p);
   };
  }
  m.vehicles.markNoLongerNeeded(other);
  m.runtime.world.setVehicleQuaternion(car,0,1,0,0);
 },{...ids,other,delayScan});
 await page.waitForFunction(({ped})=>(window as any).__game.missionForProfiling().peds.entity(ped)?.order?.kind==='enterCar'||
  (window as any).__game.missionForProfiling().peds.entity(ped)?.order?.kind==='followNodeRoute',ids,{timeout:18000});
 const onFoot=await state(page,ids);
 console.log('after rollover',JSON.stringify(onFoot));
 expect(onFoot).toMatchObject({ride:null,index:0,status:1,selected:other,order:'enterCar',errors:[],faults:[]});
 const resumed=()=>state(page,{...ids,car:other});
 await expect.poll(resumed,{timeout:22000}).toMatchObject({ride:other,driver:ids.ped,status:1,index:0,goal:2440,cruise:13,style:2,errors:[],faults:[]});
 await expect.poll(async()=>(await resumed()).ped.x,{timeout:7000}).toBeLessThan(2471);
 console.log('after replacement',JSON.stringify(await resumed()));
});
