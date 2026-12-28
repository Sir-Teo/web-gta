import {expect,test,type Page} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {PED_ORIGIN_HEIGHT} from '../../src/simulation/nativeSwim';
import {boardStreetRecruits} from './seatedGroup';

// Hold just the front passenger's model lookup. The original spawn promise tells
// us when the loader finishes, even if deletion has already emptied the seat.
async function holdFrontModel(page:Page,id:number){
 await page.evaluate(id=>{
  const g=(window as any).__game,crowd=g.pedestrians(),catalog=crowd.catalog;
  const spawn=crowd.spawnPassenger,character=catalog.character;
  crowd.spawnPassenger=function(...args:any[]){
   if(args[4]?.id!==id)return spawn.apply(this,args);
   crowd.spawnPassenger=spawn;
   catalog.character=async function(...request:any[]){
    const model=await character.apply(this,request);
    g.__frontModelHeldAt=g.missionForProfiling().clockMs;
    await new Promise<void>(resolve=>{g.__releaseFrontModel=resolve;});
    return model;
   };
   try{return g.__frontRestore=spawn.apply(this,args);}
   finally{catalog.character=character;}
  };
 },id);
}

async function exitWithFrontModelHeld(page:Page,id:number){
 await holdFrontModel(page,id);
 await page.keyboard.press('KeyF');
 // Cross the periodic reference sweep with the front actor still streaming.
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !!g.__releaseFrontModel&&g.missionForProfiling().clockMs>g.__frontModelHeldAt+1500;
 },undefined,{timeout:15000});
}

async function finishFrontRestore(page:Page){
 return page.evaluate(async()=>{
  const g=(window as any).__game;
  g.__releaseFrontModel();
  return await g.__frontRestore;
 });
}

test('a displaced recruit keeps his reference when the car is deleted while his model loads',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {start,boarded,vehicle}=await boardStreetRecruits(page);
 const {front}=boarded;
 await holdFrontModel(page,start.ids[0]);
 const replacement=await page.evaluate(vehicle=>
  (window as any).__game.missionForProfiling().runtime.world.createCharInsideCar(vehicle,4,7,0) as number,vehicle);
 await page.waitForFunction(h=>{
  const g=(window as any).__game;
  return !!g.__releaseFrontModel&&!!g.missionForProfiling().peds.entity(h);
 },replacement,{timeout:15000});
 const exit=await page.evaluate(({vehicle,front})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const spot=g.carEntry().recruitedPosition(m.peds.entity(front).streetPassenger);
  const occupant=w.pedInPassengerSeat(vehicle,0),ride=w.pedVehicle(front)??-1;
  w.deleteVehicle(vehicle);
  return {spot,occupant,ride,at:m.clockMs as number};
 },{vehicle,front});
 expect(exit.occupant).toBe(replacement);
 expect(exit.ride).toBe(-1);
 // The periodic cleanup must distinguish this recruit from one still inside the deleted car.
 await page.waitForFunction(at=>(window as any).__game.missionForProfiling().clockMs>at+1500,exit.at,{timeout:15000});
 const inspect=()=>page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return {exists:w.pedExists(h),retained:m.referencedStreetPeds.has(h),entity:!!m.peds.entity(h)};
 },front);
 expect(await inspect()).toEqual({exists:true,retained:true,entity:true});
 const pending=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  return {slot:w.groupMember(group,0),size:w.groupSize(group).members,health:w.pedHealth(h),
   heading:w.pedHeading(h),position:w.pedPosition(h),vehicle:w.pedVehicle(h)??-1};
 },front);
 expect(pending).toMatchObject({slot:front,size:1,health:81,vehicle:-1});
 expect(Number.isFinite(pending.heading)).toBe(true);
 expect(pending.position.x).toBeCloseTo(exit.spot.x);
 expect(pending.position.y).toBeCloseTo(-exit.spot.z);
 expect(pending.position.z).toBeCloseTo(exit.spot.y+PED_ORIGIN_HEIGHT);
 expect(await finishFrontRestore(page)).toBe(true);
 expect(await inspect()).toEqual({exists:true,retained:true,entity:true});
 expect(await page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const copies=g.pedestrians().people.filter((p:Pedestrian)=>p.id===id);
  return {handles:copies.map((p:Pedestrian)=>m.peds.handleOf(p)),slot:w.groupMember(w.getPlayerGroup(),0)};
 },start.ids[0])).toEqual({handles:[front],slot:front});
 expect(errors).toEqual([]);
});

for(const action of ['disband','remove'] as const)
test(`group membership stays cleared after the exit model arrives (${action})`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {start,boarded,handles}=await boardStreetRecruits(page);
 const {front,rear}=boarded;
 await exitWithFrontModelHeld(page,start.ids[0]);
 const inspect=()=>page.evaluate(({handles,id})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const walkers=g.pedestrians().people.filter((p:Pedestrian)=>p.id===id);
  return {slots:[0,1].map(i=>w.groupMember(group,i)),size:w.groupSize(group).members,
   members:handles.map(h=>w.pedIsInGroup(h,group)),exists:handles.map(h=>w.pedExists(h)),
   walking:walkers.map((p:Pedestrian)=>({handle:m.peds.handleOf(p),follow:p.follow,health:p.health}))};
 },{handles,id:start.ids[0]});
 expect(await inspect()).toEqual({slots:handles,size:2,members:[true,true],exists:[true,true],walking:[]});
 await page.evaluate(({action,front})=>{
  const g=(window as any).__game;
  if(action==='disband')g.pedestrians().disbandGroup();
  else g.missionForProfiling().runtime.world.removePedFromGroup(front);
 },{action,front});
 const alone=action==='disband';
 const remaining={slots:[-1,alone?-1:rear],size:alone?0:1,members:[false,!alone],exists:[true,true]};
 expect(await inspect()).toEqual({...remaining,walking:[]});
 expect(await finishFrontRestore(page)).toBe(true);
 expect(await inspect()).toEqual({...remaining,walking:[{handle:front,follow:false,health:81}]});
 expect(errors).toEqual([]);
});

for(const phase of ['exit delay','model load'] as const)
test(`claiming a seat cannot displace or duplicate the departing recruit (${phase})`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {start,handles,vehicle}=await boardStreetRecruits(page);
 if(phase==='model load')await exitWithFrontModelHeld(page,start.ids[0]);
 const claim=await page.evaluate(({phase,vehicle,handles})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  // Advance the driver's exit without advancing past either passenger's 250+ ms delay.
  if(phase==='exit delay'){entry.abandon();entry.stepPassengers(1/60);}
  const before=handles.map(h=>m.peds.entity(h)),count=w.vehiclePassengerCount(vehicle);
  // Android 0x646468–74 skips SetPedOut for a departing occupant. Indexed AddPassenger
  // refuses the occupied slot (0x6dbce8–f0), but 0x6465a8 keeps CJ aboard without a slot.
  w.warpPedIntoCarAsPassenger(1,vehicle,0);
  return {player:w.pedVehicle(1),playerSeat:m.world.playerPed().vehicle?.passengerSeat,
   sitting:w.pedIsSittingInCar(1,vehicle),countUnchanged:w.vehiclePassengerCount(vehicle)===count,
   seat:w.pedInPassengerSeat(vehicle,0),
   held:handles.map((h,i)=>m.peds.entity(h)===before[i]),members:w.groupSize(w.getPlayerGroup()).members};
 },{phase,vehicle,handles});
 expect(claim).toEqual({player:vehicle,playerSeat:-1,sitting:true,countUnchanged:true,
  seat:handles[0],held:[true,true],members:2});
 if(phase==='model load')expect(await finishFrontRestore(page)).toBe(true);
 await page.waitForFunction(ids=>{
  const g=(window as any).__game;
  return ids.every(id=>g.pedestrians().people.some((p:Pedestrian)=>p.id===id));
 },start.ids,{timeout:15000});
 expect(await page.evaluate(({ids,handles})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  return {copies:ids.map(id=>g.pedestrians().people.filter((p:Pedestrian)=>p.id===id).length),
   identities:handles.map(h=>m.peds.entity(h)?.id),slots:[0,1].map(i=>w.groupMember(group,i))};
 },{ids:start.ids,handles})).toEqual({copies:[1,1],identities:start.ids,slots:handles});
 expect(errors).toEqual([]);
});

for(const scenario of ['seated','restoring','car deleted'] as const)
test(`street passenger references are cleared after deletion (${scenario})`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {start,boarded,handles,vehicle}=await boardStreetRecruits(page);
 const {front,rear}=boarded;
 const inspect=()=>page.evaluate(({handles,vehicle,ids})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  return {slots:[0,1].map(i=>w.groupMember(group,i)),members:w.groupSize(group).members,
   exists:handles.map(h=>w.pedExists(h)),pool:handles.map(h=>m.peds.handles.includes(h)),
   borrowed:handles.map(h=>m.referencedStreetPeds.has(h)),seats:[0,1].map(i=>m.peds.occupantOf(vehicle,i)??-1),
   seated:g.carEntry().recruitedPassengers().length,
   walking:g.pedestrians().people.filter((p:Pedestrian)=>ids.includes(p.id)).map((p:Pedestrian)=>p.id)};
 },{handles,vehicle,ids:start.ids});
 const both=[true,true],neither=[false,false];
 expect(await inspect()).toEqual({slots:handles,members:2,exists:both,pool:both,borrowed:both,seats:handles,seated:2,walking:[]});
 if(scenario==='car deleted'){
  await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.deleteVehicle(h),vehicle);
  await page.waitForFunction(()=>(window as any).__game.carEntry().recruitedPassengers().length===0,undefined,{timeout:10000});
  expect(await inspect()).toEqual({slots:[-1,-1],members:0,exists:neither,pool:neither,borrowed:neither,seats:[-1,-1],seated:0,walking:[]});
 }else{
  if(scenario==='restoring'){
   await exitWithFrontModelHeld(page,start.ids[0]);
   expect(await inspect()).toMatchObject({slots:handles,members:2,exists:both,pool:both,borrowed:both});
  }
  await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.deletePed(h),front);
  const remaining=[false,true];
  const survivor={slots:[-1,rear],members:1,exists:remaining,pool:remaining,borrowed:remaining};
  if(scenario==='seated'){
   expect(await inspect()).toEqual({...survivor,seats:[-1,rear],seated:1,walking:[]});
   expect(await page.evaluate(vehicle=>{
    const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
    return {seats:[0,1].map(i=>w.pedInPassengerSeat(vehicle,i)),passengers:w.vehiclePassengerCount(vehicle),
     crewSeats:g.carEntry().passengers.map((p:{seat:number})=>p.seat),driver:w.pedVehicle(1)};
   },vehicle)).toEqual({seats:[-1,rear],passengers:1,crewSeats:[2],driver:vehicle});
   await page.keyboard.press('KeyF');
  }else{
   expect(await inspect()).toMatchObject(survivor);
   expect(await finishFrontRestore(page)).toBe(false);
  }
  await page.waitForFunction(({rear,id})=>{
   const g=(window as any).__game;
   return !g.carEntry().active&&g.missionForProfiling().peds.entity(rear)?.id===id;
  },{rear,id:start.ids[1]},{timeout:15000});
  expect(await inspect()).toEqual({...survivor,seats:[-1,-1],seated:0,walking:[start.ids[1]]});
 }
 expect(errors).toEqual([]);
});
