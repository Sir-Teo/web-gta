import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function start(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
}

for(const name of ['SWEET3','TWAR7'] as const)test(name+' applies the original passenger commands in script order',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await start(page);
 const sweet=name==='SWEET3';
 // The full mission streams the pickup area during SMOKE1B. Load the ground
 // before replaying its isolated instructions so the car is supported.
 if(!sweet){
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1525,-1673,13.5));
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return !g.state().terrainHold&&g.sim.player.grounded&&g.groundAt(1532.8,1672.9,16)!==null;
  });
 }
 // Original model loads, creation, entry tasks and immediate warps. Leave out
 // unrelated weapon grants and decision makers initialized earlier in the missions.
 const ranges=sweet?[[534019,534070],[534457,534571],[534634,534688],[534751,534805]]:
  [[854589,854804],[854812,854892],[854900,854990]];
 await page.evaluate(async({ranges,sweet})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const space=new Uint8Array([...ranges.flatMap(([a,b])=>[...bytes.slice(a,b)]),0x4e,0]);
  const history:any[]=g.passengerHistory=[];
  const give=w.givePedScriptedTask,warp=w.warpPedIntoCarAsPassenger;
  w.givePedScriptedTask=(h:number,task:any,opcode:number)=>{
   if(task.kind==='enterCarAsPassenger')history.push({enter:task.seat,actor:h,prior:m.peds.rideOf(h)?.seat});
   return give.call(w,h,task,opcode);
  };
  w.warpPedIntoCarAsPassenger=(h:number,v:number,seat:number)=>{
   const result=warp.call(w,h,v,seat);
   history.push({warp:seat,actor:h,reserved:m.peds.rideOf(h)?.seat});
   return result;
  };
  const t=r.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  g.boardingTest=()=>{
   const actors=[520,524,sweet?528:536].map(n=>r.globals.getInt32(n,true));
   if(r.active.some((s:any)=>s.thread===t)||!actors.every(h=>m.peds.entity(h)))return;
   const car=m.peds.rideOf(actors[0])?.vehicle;
   return {history,actors,car,seats:actors.map(h=>m.peds.rideOf(h)?.seat),statuses:actors.map(h=>w.scriptTaskStatus(h,0x05ca)),
    occupants:[0,1,2].map(i=>w.pedInPassengerSeat(car,i)),count:w.vehiclePassengerCount(car),faults:g.state().subsystemFaults};
  };
 },{ranges,sweet});
 await page.waitForFunction(()=>(window as any).__game.boardingTest(),undefined,{timeout:35000});
 const result=await page.evaluate(()=>(window as any).__game.boardingTest());
 console.log(name,JSON.stringify(result));
 const [a,b,c]=result.actors;
 expect(result.history).toEqual(sweet?[
  {actor:a,enter:1,prior:2},{actor:b,enter:2,prior:1},{actor:c,enter:0,prior:0}
 ]:[
  {actor:a,enter:0},{actor:a,warp:-1,reserved:0},{actor:b,enter:2},{actor:b,warp:-1,reserved:1},{actor:c,warp:-1,reserved:2}
 ]);
 expect(result).toMatchObject({seats:sweet?[2,1,0]:[0,1,2],occupants:sweet?[c,b,a]:[a,b,c],count:3,statuses:[7,7,7],faults:[]});
 expect(errors).toEqual([]);
});

test('an automatic player warp shares the first free seat search with scripted passengers',async({page})=>{
 test.setTimeout(120000);
 await start(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const car=m.vehicles.create(400,{x:p.x+6,y:p.y,z:p.z},0);
  await m.vehicles.whenSettled(car);
  const front=m.peds.createInCar(4,'MALE01',car,0);
  w.warpPedIntoCarAsPassenger(1,car,-1);
  return {front,occupants:[0,1,2].map(i=>w.pedInPassengerSeat(car,i)),count:w.vehiclePassengerCount(car)};
 });
 expect(result.occupants).toEqual([result.front,1,-1]);
 expect(result.count).toBe(2);
});

test('forced passenger warps set out the previous occupant, including the player',async({page})=>{
 test.setTimeout(120000);
 await start(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const car=m.vehicles.create(400,{x:p.x+6,y:p.y,z:p.z},0);
  await m.vehicles.whenSettled(car);
  const original=m.peds.createInCar(4,'MALE01',car,0);
  const next=m.peds.create(4,'MALE01',p);
  return {car,original,next};
 });
 await page.waitForFunction(({original,next})=>{
  const pool=(window as any).__game.missionForProfiling().peds;
  return pool.entity(original)&&pool.entity(next);
 },ids);
 const result=await page.evaluate(({car,original,next})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.warpPedIntoCarAsPassenger(next,car,0);
  return {seat:w.pedInPassengerSeat(car,0),count:w.vehiclePassengerCount(car),displaced:!m.peds.rideOf(original)};
 },ids);
 expect(result).toEqual({seat:ids.next,count:1,displaced:true});
 await page.waitForFunction(({original,next})=>{
  const pool=(window as any).__game.missionForProfiling().peds;
  return pool.entity(original)&&pool.entity(next);
 },ids);
 const after=await page.evaluate(({car,next})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.warpPedIntoCarAsPassenger(1,car,0);
  return {seat:w.pedInPassengerSeat(car,0),count:w.vehiclePassengerCount(car),displaced:!m.peds.rideOf(next)};
 },ids);
 expect(after).toEqual({seat:1,count:1,displaced:true});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),ids.original);
 const playerExit=await page.evaluate(({car,original})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.warpPedIntoCarAsPassenger(original,car,0);
  return {seat:w.pedInPassengerSeat(car,0),count:w.vehiclePassengerCount(car),out:!w.pedVehicle(1),
   collider:g.sim.playerCollider.isEnabled()};
 },ids);
 expect(playerExit).toEqual({seat:ids.original,count:1,out:true,collider:true});
});
