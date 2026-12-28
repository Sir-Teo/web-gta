import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {publishPassengers} from './trafficPassengers';

async function cluckinBell(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.entryExits()?.pool?.length&&g.sim.player.grounded&&g.pedestrians()?.catalog;
 });
 await page.evaluate(()=>{
  const g=(window as any).__game,e=g.entryExits().pool.find((p:any)=>p.name==='FDCHICK'&&p.area===0);
  g.missionForProfiling().runtime.world.setPedCoordinates(1,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-1);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),r=g.missionForProfiling().runtime;
  return s.lighting.area===9&&!s.entryExits.loading&&s.entryExits.state===0&&s.fadeAlpha===0&&s.player.grounded&&
   r.hasNamedThread('PSHOP')&&r.hasNamedThread('JFUD')&&g.pedestrians().scriptCandidates().filter((p:any)=>p.areaCode===9).length>=2;
 },undefined,{timeout:45000});
}

test('Cluckin’ Bell assigns distinct customers to duck and raise their hands after a shot, then releases them on exit',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await cluckinBell(page);
 const initial=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const shop=r.active.find((a:any)=>a.thread.name==='PSHOP').thread;
  const customers=g.pedestrians().scriptCandidates().filter((p:any)=>p.areaCode===9);
  r.world.givePedWeapon(1,22,1);
  return {customers:customers.map((p:any)=>p.id) as number[],clerk:shop.locals.getInt32(40,true),
   alarm:r.globals.getInt32(2708,true),panic:r.hasNamedThread('FFPNC'),shots:g.weapons().inventory.shots};
 });
 expect(initial).toMatchObject({alarm:0,panic:false});
 await page.waitForFunction(()=>{
  const weapons=(window as any).__game.weapons();
  return weapons.ready&&weapons.inventory.selected===22;
 });
 await page.keyboard.down('ControlLeft');
 try{await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.globals.getInt32(2708,true)===1);}
 finally{await page.keyboard.up('ControlLeft');}

 // The shot alone can trigger event-driven ducking. Require customer_panic.scm's
 // matching live task record on each of the two actors from the population.
 const panic=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const read=()=>r.active.filter((a:any)=>a.thread.name==='FFPNC').map(({thread}:any)=>{
   const handle=thread.locals.getInt32(0,true),number=thread.locals.getInt32(4,true),ped=m.peds.entity(handle);
   return {number,handle,id:ped?.id,kind:ped?.order?.kind,action:ped?.view.action,clip:ped?.view.reactionName,
    duck:ped?.actor.player.crouched,status:r.world.scriptTaskStatus(handle,number%2?0x5c5:0x5c4)};
  });
  let actors=read();
  const until=g.gameFrame()+90;
  const ready=()=>[1,2].every(n=>actors.some((p:any)=>p.number===n&&p.status===1&&
   (n===1?p.duck&&p.action==='crouchIdle'&&p.clip==='duck_cower':p.clip==='handsup')));
  while(g.gameFrame()<until&&!ready()){
   await new Promise(requestAnimationFrame);
   actors=read();
  }
  return {actors,shots:g.weapons().inventory.shots,flags:r.globals.getInt32(2708,true),
   output:r.active.find((a:any)=>a.thread.name==='PSHOP')?.thread.locals.getInt32(4,true)};
 });
 console.log('Customer panic',JSON.stringify({initial,panic}));
 expect(panic.shots).toBe(initial.shots+1);
 expect(panic.actors).toEqual(expect.arrayContaining([
  expect.objectContaining({number:1,status:1,kind:'duckFor',duck:true,action:'crouchIdle',clip:'duck_cower'}),
  expect.objectContaining({number:2,status:1,kind:'playAnim',clip:'handsup'}),
 ]));
 const handles=panic.actors.map((p:any)=>p.handle);
 expect(new Set(handles).size).toBe(handles.length);
 expect(handles).not.toContain(initial.clerk);
 for(const actor of panic.actors.filter((p:any)=>p.number<=2))expect(initial.customers).toContain(actor.id);

 await page.evaluate(()=>{
  const g=(window as any).__game,e=g.entryExits().pool.find((p:any)=>p.name==='FDCHICK'&&p.area===9);
  g.placePlayer((e.rect[0]+e.rect[2])/2,e.entranceZ-.95,-(e.rect[1]+e.rect[3])/2);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),r=g.missionForProfiling().runtime;
  return !s.lighting.area&&!s.entryExits.loading&&!r.hasNamedThread('PSHOP')&&!r.hasNamedThread('FFPNC');
 },undefined,{timeout:40000});
 const out=await page.evaluate(handles=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {alarm:r.globals.getInt32(2708,true),retained:handles.filter((h:number)=>m.peds.entity(h)?.mission),
   gaveUp:m.snapshot().gaveUp,faults:g.state().subsystemFaults};
 },handles);
 expect(out).toEqual({alarm:0,retained:[],gaveUp:[],faults:[]});
 expect(errors).toEqual([]);
});

// A 10 cm sphere isolates one live ped, including a seat on a crowded road.
const sphereCommand=(page:Page)=>page.evaluateHandle(()=>(x:number,y:number,z:number)=>{
 const g=(window as any).__game,r=g.missionForProfiling().runtime;
 const float=(n:number)=>[6,...new Uint8Array(new Float32Array([n]).buffer)];
 const space=new Uint8Array([0xe5,8,...[x,y,z,.1].flatMap(float),3,0,0,0x4e,0]);
 const {thread}=r.start(0,[],{space});
 thread.run(g.gameTimeMs(),100,0);
 return thread.locals.getInt32(0,true);
});

test('08E5 skips a customer with an active ped brain and reuses the existing handle when it ends',async({page})=>{
 test.setTimeout(90000);
 await cluckinBell(page);
 const result=await page.evaluate(async sphere=>{
  const path='/src/engine/ScmScriptBrains.ts',{BRAIN_RANDOM_PED}=await import(path);
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  // Borrow a reference through the no-save box command. The tiny sphere
  // isolates the same customer without deleting any neighbours.
  const candidates=m.world.randomStreetPeds().filter((c:any)=>c.ped.areaCode===9);
  const c=candidates.find((c:any)=>candidates.every((d:any)=>c===d||
   Math.hypot(c.position.x-d.position.x,c.position.y-d.position.y)>.25));
  if(!c)throw Error('No isolated customer');
  const {x,y,z}=c.position;
  const known=w.randomPedInBox(x,y,z,.1,.1,.1);
  if(known<0||m.peds.entity(known)!==c.ped||r.hasPedBrain(known))throw Error('Expected one unowned reference');
  const query=()=>sphere(x,y,z);
  // The external thread owns local 0 until TERMINATE_THIS_SCRIPT runs.
  const brain=r.startStreamed(Uint8Array.of(0x4e,0),BRAIN_RANDOM_PED,[known]);
  const active=r.hasPedBrain(known),skipped=query();
  brain.thread.run(g.gameTimeMs(),100,0);
  const ended=!r.hasPedBrain(known),claimed=query();
  return {known,active,skipped,ended,claimed,same:m.peds.entity(claimed)===c.ped,again:query()};
 },await sphereCommand(page));
 console.log('Brain guard',JSON.stringify(result));
 expect(result).toMatchObject({active:true,skipped:-1,ended:true,claimed:result.known,same:true,again:-1});
});

test('08E5 with KEEP_TASK can release and reclaim the same passenger at the seat origin of a traffic Greenwood',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const initial=await publishPassengers(page,1,{modelId:492});
 expect(initial).toMatchObject({passive:true,count:1,seats:[0],driver:1});
 const result=await page.evaluate(async sphere=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const car=g.passengerCar,vehicle=g.passengerHandle,ref=g.passengerRefs[0],person=ref.body;
  const seat=car.worldPoint(car.seatPosition(0)),center=car.car.body.translation();
  const query=()=>sphere(seat.x,-seat.z,seat.y);
  const known=w.pedInPassengerSeat(vehicle,0),offset=seat.distanceTo(center);
  const atCenter=sphere(center.x,-center.z,center.y);
  const first=query(),held=m.peds.isMissionRider(known),again=query();
  w.setPedKeepTask(known,true);
  w.markPedNoLongerNeeded(known);
  const released=!m.peds.isMissionRider(known),second=query(),claimed=m.peds.isMissionRider(known);
  w.markPedNoLongerNeeded(known);
  const end=g.gameFrame()+20;
  while(g.gameFrame()<end)await new Promise(requestAnimationFrame);
  const same=m.peds.entity(known)===person&&w.pedInPassengerSeat(vehicle,0)===known&&
   m.world.scriptPedCarried(person).driveScan===ref&&g.pedestrians().playerPedScanner.references.includes(ref);
  return {offset,atCenter,known,first,held,again,released,second,claimed,same,free:!m.peds.isMissionRider(known),
   exiting:g.carEntry().isSeatDoorInUse(car,0)||!!person.passengerExit?.running(),
   passengers:w.vehiclePassengerCount(vehicle),driver:!!g.traffic().driverOf(car),faults:g.state().subsystemFaults};
 },await sphereCommand(page));
 console.log('Seat selection',JSON.stringify(result));
 expect(result.offset).toBeGreaterThan(.1);
 expect(result.known).toBeGreaterThan(1);
 expect(result).toMatchObject({atCenter:-1,first:result.known,held:true,again:-1,released:true,second:result.known,
  claimed:true,same:true,free:true,exiting:false,passengers:1,driver:true,faults:[]});
 expect(errors).toEqual([]);
});

test('08E5 first claims an unnamed Greenwood passenger and release sends the same actor out through the door',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const initial=await publishPassengers(page,1,{modelId:492});
 expect(initial).toMatchObject({passive:true,count:1,seats:[0],driver:1});
 const result=await page.evaluate(async sphere=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const car=g.passengerCar,vehicle=g.passengerHandle,ref=g.passengerRefs[0],person=ref.body;
  const seat=car.worldPoint(car.seatPosition(0));
  if(m.peds.handleOf(person)!==undefined)throw Error('Passenger already referenced before 08E5');
  const handle=sphere(seat.x,-seat.z,seat.y);
  if(handle<=1||m.peds.entity(handle)!==person||!m.peds.isMissionRider(handle))throw Error('08E5 did not claim the passenger');
  w.markPedNoLongerNeeded(handle);
  let door=false;
  const until=g.gameTimeMs()+7000;
  while(g.gameTimeMs()<until&&!ref.body?.actor){
   await new Promise(requestAnimationFrame);
   if(entry.npcPoses().some(({pose}:any)=>pose.car===car&&pose.seat===1&&pose.seconds>0))
    door||=entry.isSeatDoorInUse(car,0)&&!w.vehiclePassengerSeatIsFree(vehicle,0)&&
     !!g.occupants().headOf(`leaving:${car.car.body.handle}:1`);
  }
  const walker=ref.body;
  return {handle,door,passengers:w.vehiclePassengerCount(vehicle),driver:!!g.traffic().driverOf(car),
   free:w.vehiclePassengerSeatIsFree(vehicle,0)&&!entry.isSeatDoorInUse(car,0),
   same:!!walker&&m.peds.entity(handle)===walker&&m.peds.handleOf(walker)===handle&&!m.peds.rideOf(handle),
   onFoot:!!walker?.actor&&g.pedestrians().hasPed(walker)&&m.world.scriptPedCarried(walker).driveScan===ref,
   faults:g.state().subsystemFaults};
 },await sphereCommand(page));
 console.log('First seat claim',JSON.stringify(result));
 expect(result).toMatchObject({door:true,passengers:0,driver:true,free:true,same:true,onFoot:true,faults:[]});
 expect(errors).toEqual([]);
});
