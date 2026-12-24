import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** CPed is one object in its car and out of it: a decision maker given on foot and a relationship set while seated
 * (TWAR7 sets OG Loc's hate for Freddy's ped type, MISSION1, with him on CJ's bike) are the ped's when it gets out. */
test('a script ped keeps its decision maker and relationships through a ride',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const w=(fn:string,...args:unknown[])=>page.evaluate(({fn,args})=>(window as any).__game.missionForProfiling().runtime.world[fn](...args),{fn,args});
 const at=await page.evaluate(()=>{const p=(window as any).__game.state().player.position;return {x:p.x,y:-p.z,z:p.y};});
 const made=await page.evaluate(at=>{const m=(window as any).__game.missionForProfiling();
  return {car:m.vehicles.create(400,{x:at.x+6,y:at.y,z:at.z},0),ped:m.peds.create(4,'MALE01',{x:at.x+3,y:at.y+3,z:at.z})};},at);
 await page.waitForFunction(m=>{const g=(window as any).__game.missionForProfiling();return !!g.vehicles.entity(m.car)&&!!g.peds.entity(m.ped);},made,{timeout:60000});
 const own=()=>page.evaluate(m=>{const e=(window as any).__game.missionForProfiling().peds.entity(m.ped);
  return e&&{rider:!!e.rider,decisionMaker:e.decisionMaker,hatesMission1:!!e.acquaintance&&(e.acquaintance.get(4)&(1<<24))!==0};},made);
 // A game decision maker (65536 + 5) on foot, then into the car, and the hate set on the rider.
 await w('setPedDecisionMaker',made.ped,65536+5);
 await w('warpPedIntoCarAsPassenger',made.ped,made.car,0);
 await expect.poll(async()=>(await own())?.rider,{timeout:30000}).toBe(true);
 expect((await own())!.decisionMaker).toBe(5);
 await w('setPedRelationship',made.ped,4,24);
 expect((await own())!.hatesMission1).toBe(true);
 // Out on foot again, he is the same ped.
 await w('warpPedFromCarToCoord',made.ped,at.x+3,at.y-3,at.z);
 await expect.poll(async()=>(await own())?.rider,{timeout:30000}).toBe(false);
 expect(await own()).toEqual({rider:false,decisionMaker:5,hatesMission1:true});
 expect(errors).toEqual([]);
});

test('CAT2 can change both roadblock officers’ relationships immediately after releasing them',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 const made=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.state().player.position;
  const car=m.vehicles.create(599,{x:p.x+6,y:-p.z,z:p.y},0);
  return {car,seats:[m.peds.createInCar(24,283,car,'driver'),m.peds.createInCar(24,283,car,0)]};
 });
 await page.waitForFunction(({seats})=>seats.every(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.rider),made,{timeout:45000});
 await page.evaluate(async({car,seats})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // CAT2 releases the roadblock cars before looping over locals 129–136. For each
  // officer run CLEAR_CHAR_TASKS, MARK_CHAR_AS_NO_LONGER_NEEDED and both relationship edits.
  r.world.markVehicleNoLongerNeeded(car);
  const iteration=bytes.slice(1270828,1270879);
  const code=new Uint8Array([...iteration,...iteration,0x4e,0]);
  const t=r.start(0,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(362*4,0,true);
  seats.forEach((handle,i)=>t.locals.setInt32((129+i)*4,handle,true));
 },made);
 await expect.poll(()=>page.evaluate(({seats})=>{
  const m=(window as any).__game.missionForProfiling();
  return seats.map(h=>{
   const actor=m.peds.entity(h),hate=actor?.acquaintance?.get(4)??0;
   return {rider:!!actor?.rider,player:!!(hate&1),mission:!!(hate&(1<<23))};
  });
 },made),{timeout:6000}).toEqual(made.seats.map(()=>({rider:true,player:true,mission:true})));
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().snapshot().gaveUp)).toEqual([]);
 expect(errors).toEqual([]);
});

test('TWAR7 gives Loc a fifty-unit direct route while he is still on the motorcycle',async({page})=>{
 test.setTimeout(110000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 const made=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.state().player.position;
  const car=m.vehicles.create(461,{x:p.x+6,y:-p.z,z:p.y},0);
  const rider=m.peds.createInCar(25,292,car,0);
  return {rider,x:p.x+3,y:-p.z-3,z:p.y};
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.rider,made.rider);
 await page.evaluate(async h=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const file=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // The last two orders before Loc leaves the bike and starts pursuing Freddy.
  r.globals.setInt32(134*4,h,true);
  r.start(0,[],{space:Uint8Array.from([...file.slice(869319,869336),0x4e,0])});
 },made.rider);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.ranges?.followNodeThreshold===50,made.rider);
 await page.evaluate(({rider,x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.warpPedFromCarToCoord(rider,x,y,z),made);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,made.rider);
 const result=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),ped=m.peds.entity(h);
  const from=ped.actor.player.position,target={x:from.x-40,y:from.y+1,z:from.z};
  const clear=crowd.wanderPathClear;
  let probes=0;
  crowd.wanderPathClear=function(...args:unknown[]){probes++;return clear.apply(this,args);};
  try{
   const path=crowd.planNodeRoute(ped,target);
   const bypass=probes;
   w.setPedIgnoreHeightDifferenceFollowingNodes(h,false);
   crowd.planNodeRoute(ped,target);
   return {range:ped.ranges?.followNodeThreshold,bypass,direct:path.points.length===1&&path.lastIsTarget,checked:probes>bypass};
  }finally{crowd.wanderPathClear=clear;}
 },made.rider);
 expect(result).toEqual({range:50,bypass:0,direct:true,checked:true});
 expect(errors).toEqual([]);
});
