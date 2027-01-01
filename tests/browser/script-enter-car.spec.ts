import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** TASK_ENTER_CAR_AS_PASSENGER and TASK_ENTER_CAR_AS_DRIVER on a car the script made: the ped runs to the seat's door
 * and gets in, and the timed form sets a ped still on its way into the seat when its time runs out. */
test('script peds get into a script car as passenger and driver',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await expect.poll(async()=>await page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),p=game.state().player.position;
  // The car faces north (a heading of nothing), so its front passenger door is on the east, the rider's side.
  return {car:m.vehicles.create(400,{x:p.x+10,y:-p.z,z:p.y},0),rider:m.peds.create(4,'MALE01',{x:p.x+14,y:-p.z,z:p.y}),
   driver:m.peds.create(4,'MALE01',{x:p.x-25,y:-p.z,z:p.y})};
 });
 await page.waitForFunction(({car,rider,driver}:{car:number;rider:number;driver:number})=>{const m=(window as any).__game.missionForProfiling();return !!(m.vehicles.entity(car)&&m.peds.entity(rider)&&m.peds.entity(driver));},made,{timeout:45000});
 const PASSENGER=0x05ca,DRIVER=0x05cb;
 const status=(handle:number,opcode:number)=>page.evaluate(({handle,opcode})=>(window as any).__game.missionForProfiling().runtime.world.scriptTaskStatus(handle,opcode),{handle,opcode});
 const ride=(handle:number)=>page.evaluate((handle:number)=>(window as any).__game.missionForProfiling().peds.rideOf(handle)??null,handle);
 await page.evaluate(({car,rider,driver,PASSENGER,DRIVER})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  // VCR2 +1102 sets upper-body-only hit reactions before the driver enters his car.
  for(const h of [driver,rider]){
   w.setPedUsesUpperbodyDamageAnimsOnly(h,true);
   w.setPedFlag(h,'notAllowedToDuck',true);
  }
  w.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,time:-1,seat:0},PASSENGER);
  // 25 units off with half a second: the timed task sets it in.
  w.givePedScriptedTask(driver,{kind:'enterCarAsDriver',vehicle:car,time:500},DRIVER);
 },{...made,PASSENGER,DRIVER});
 await expect.poll(()=>ride(made.driver),{timeout:10000}).toEqual({vehicle:made.car,seat:'driver'});
 await expect.poll(()=>ride(made.rider),{timeout:30000}).toEqual({vehicle:made.car,seat:0});
 await expect.poll(()=>status(made.rider,PASSENGER),{timeout:10000}).toBe(7);
 await expect.poll(()=>status(made.driver,DRIVER),{timeout:10000}).toBe(7);
 // TASK_LEAVE_CAR and TASK_LEAVE_ANY_CAR: both are set down on foot beside the car, and the tasks end.
 const LEAVE=0x05cd,LEAVE_ANY=0x0633;
 await page.evaluate(({car,rider,driver,LEAVE,LEAVE_ANY})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedUsesUpperbodyDamageAnimsOnly(rider,false);
  w.setPedFlag(rider,'notAllowedToDuck',false);
  w.givePedScriptedTask(rider,{kind:'leaveCar',vehicle:car},LEAVE);w.givePedScriptedTask(driver,{kind:'leaveAnyCar'},LEAVE_ANY);
 },{...made,LEAVE,LEAVE_ANY});
 await expect.poll(()=>Promise.all([ride(made.rider),ride(made.driver)]),{timeout:10000}).toEqual([null,null]);
 await page.waitForFunction(({rider,driver}:{rider:number;driver:number})=>{const m=(window as any).__game.missionForProfiling(),a=m.peds.entity(rider),b=m.peds.entity(driver);return !!(a?.actor&&b?.actor);},made,{timeout:30000});
 const beside=await page.evaluate(({car,rider,driver})=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.positionOf(car);
  const d=(h:number)=>{const q=m.peds.positionOf(h);return Math.hypot(q.x-c.x,q.y-c.y);};
  return {rider:d(rider),driver:d(driver)};
 },made);
 expect(beside.rider).toBeLessThan(4);expect(beside.driver).toBeLessThan(4);
 expect(beside.rider).toBeGreaterThan(.8);expect(beside.driver).toBeGreaterThan(.8);
 await expect.poll(()=>status(made.rider,LEAVE),{timeout:10000}).toBe(7);
 await expect.poll(()=>status(made.driver,LEAVE_ANY),{timeout:10000}).toBe(7);
 // Only the unprotected passenger goes down from a shotgun hit to the torso.
 const hits=await page.evaluate(({driver,rider})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return [driver,rider].map(h=>{
   const p=m.peds.entity(h),before=p.health;
   g.pedestrians().damageCollider(p.collider.handle,20,{x:0,z:1},'bullet',{weapon:25,piece:3,byPlayer:true});
   return {noDuck:p.flags?.notAllowedToDuck,damaged:p.health<before,down:p.down>0};
  });
 },made);
 expect(hits).toEqual([{noDuck:true,damaged:true,down:false},{noDuck:false,damaged:true,down:true}]);
 expect(errors).toEqual([]);
});

test('automatic passengers prefer a free door and reject a vehicle in the doorway',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),entry=g.carEntry(),p=g.sim.player.position;
  const id=m.vehicles.create(492,{x:p.x+10,y:-p.z,z:p.y},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  m.runtime.world.freezeVehiclePosition(id,true);
  await entry.clips.load(car.animGroup);
  const front=car.worldPoint(entry.seatDoorPoint(car,0));
  const choose=(onlyFront=false)=>entry.nearestPassengerSeat(car,front,(seat:number)=>!onlyFront||seat===0);
  const initial=choose(),saved={car:entry.car,phase:entry.phase,side:entry.side};
  let busy,queue;
  try{
   entry.car=car;entry.phase='open';entry.side='right';
   busy=choose();queue=choose(true);
  }finally{Object.assign(entry,saved);}
  const {CAR_SOLVER_GROUPS}=await import('/src/simulation/solverGroups.ts' as string);
  const world=g.sim.world,body=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(front.x,front.y,front.z));
  try{
   world.createCollider(g.RAPIER.ColliderDesc.ball(.2).setSolverGroups(CAR_SOLVER_GROUPS),body);
   const frame=g.gameFrame();
   while(g.gameFrame()===frame)await new Promise(requestAnimationFrame);
   return {initial,busy,queue,blocked:choose(true)??null,other:choose()};
  }finally{world.removeRigidBody(body);}
 });
 expect(result.initial).toBe(0);
 expect(result.queue).toBe(0);
 expect([1,2]).toContain(result.busy);
 expect(result.blocked).toBeNull();
 expect([1,2]).toContain(result.other);
});

for(const scenario of ['wait','timeout','unloaded'] as const)test(`script passenger at a busy door, ${scenario}`,async({page})=>{
 const timed=scenario!=='wait';
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),p=game.sim.player.position;
  const at={x:p.x+10,y:-p.z,z:p.y};
  return {car:m.vehicles.create(400,at,0),rider:m.peds.create(4,'MALE01',{...at,x:at.x+4})};
 });
 await page.waitForFunction(({car,rider})=>{
  const m=(window as any).__game.missionForProfiling(),vehicle=m.vehicles.entity(car);
  return vehicle&&!vehicle.waitingForCollision&&m.peds.entity(rider)?.actor;
 },made,{timeout:45000});
 const result=await page.evaluate(async({car,rider,timed,scenario})=>{
  const game=(window as any).__game,m=game.missionForProfiling(),crowd=game.pedestrians(),entry=game.carEntry();
  const vehicle=m.vehicles.entity(car),ped=m.peds.entity(rider),door=crowd.resolveScriptVehicle(car).doorPoint(0);
  if(!door)throw new Error('Could not resolve the front passenger door');
  crowd.placeOnGround(ped,door.x,door.z,door.y);
  ped.collisionWait=undefined;
  m.runtime.world.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,time:timed?1000:-1,seat:0},0x05ca);
  const saved={car:entry.car,phase:entry.phase,side:entry.side};
  try{
   entry.car=vehicle;entry.phase='getOut';entry.side='right';
   crowd.beforeStep(1/60,[]);
   await Promise.resolve();
   const order=ped.order;
   const waits=order?.kind==='enterCar'&&order.waitingSeat===0&&!m.peds.rideOf(rider);
   if(scenario==='unloaded'){
    // No geometry to walk on. A finite deadline must still fire exactly once.
    ped.collisionWait={seconds:.5,reground:false};
    order.remaining=.025;
    crowd.beforeStep(1/60,[]);
    await Promise.resolve();
    if(m.peds.rideOf(rider))throw Error('Boarded before the deadline');
   }else if(timed)order.remaining=.01;
   else entry.side='left';
   crowd.beforeStep(1/60,[]);
   await Promise.resolve();
   return {waits,claimed:crowd.entryDoorInUse(vehicle,entry.dragDoor(vehicle,0).door),ride:m.peds.rideOf(rider)??null};
  }finally{Object.assign(entry,saved);}
 },{...made,timed,scenario});
 const seated={vehicle:made.car,seat:0};
 if(timed)expect(result).toEqual({waits:true,claimed:false,ride:seated});
 else{
  // Once the door becomes available the passenger must take ownership
  // immediately, then play the clips before occupying the seat.
  expect(result).toEqual({waits:true,claimed:true,ride:null});
  await expect.poll(()=>page.evaluate(rider=>(window as any).__game.missionForProfiling().peds.rideOf(rider),made.rider),
   {timeout:12000}).toEqual(seated);
 }
});

test('a passenger can reach the door when a standing pedestrian is in the way',async({page})=>{
 test.setTimeout(95000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),p=game.state().player.position;
  const at={x:p.x+10,y:-p.z,z:p.y};
  return {car:m.vehicles.create(400,at,0),rider:m.peds.create(4,'MALE01',{...at,x:at.x+5}),
   bystander:m.peds.create(4,'MALE01',{...at,x:at.x+7})};
 });
 await page.waitForFunction(({car,rider,bystander})=>{
  const m=(window as any).__game.missionForProfiling(),vehicle=m.vehicles.entity(car);
  return vehicle&&!vehicle.waitingForCollision&&m.peds.entity(rider)?.actor&&m.peds.entity(bystander)?.actor;
 },made,{timeout:45000});
 await page.evaluate(async({car,rider,bystander})=>{
  const game=(window as any).__game,m=game.missionForProfiling(),w=m.runtime.world;
  // Stage both pedestrians relative to the authored door. Loading
  // the get-in offset during the walk can move the target past them.
  const vehicle=m.vehicles.entity(car);
  await game.carEntry().clips.load(vehicle.animGroup);
  // Collision loads before the suspension settles. A single low speed
  // reading can catch the top of a bounce and shift the approach.
  const deadline=game.gameTimeMs()+5000;
  let stillSince=game.gameTimeMs();
  while(game.gameTimeMs()-stillSince<250){
   if(game.gameTimeMs()>deadline)throw Error('Passenger car did not settle');
   const v=vehicle.body.linvel(),spin=vehicle.body.angvel();
   if(Math.hypot(v.x,v.y,v.z,spin.x,spin.y,spin.z)>.05)stillSince=game.gameTimeMs();
   await new Promise(requestAnimationFrame);
  }
  const door=game.pedestrians().resolveScriptVehicle(car).doorPoint(0);
  // Approach parallel to the passenger side, with room for the bystander to move past the door.
  const feet=(handle:number)=>m.peds.entity(handle).actor.player.position.y;
  w.setPedCoordinates(bystander,door.x+.08,-door.z-.45,feet(bystander));
  w.setPedCoordinates(rider,door.x,-door.z-2.5,feet(rider));
  w.givePedScriptedTask(bystander,{kind:'standStill',time:-1},0x05ba);
 },made);
 const position=()=>page.evaluate(bystander=>{
  const m=(window as any).__game.missionForProfiling(),ped=m.peds.entity(bystander);
  return {point:m.peds.positionOf(bystander),health:ped.health,task:ped.order?.kind};
 },made.bystander);
 await page.waitForFunction(({rider,bystander})=>{
  const m=(window as any).__game.missionForProfiling();
  return [rider,bystander].every(id=>{
   const p=m.peds.entity(id);
   return !p.collisionWait&&!p.pendingPedPlacement;
  });
 },made);
 const before=await position();
 // Sample from dispatch, while the passenger is still on foot. Under
 // load five seconds of wall time may cover only part of the walk.
 const contact=await page.evaluate(async({car,rider,bystander})=>{
  const game=(window as any).__game,m=game.missionForProfiling(),w=m.runtime.world;
  const start=game.gameTimeMs();
  w.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,time:-1,seat:0},0x05ca);
  while(!m.peds.rideOf(rider)&&game.gameTimeMs()-start<5000){
   // Rapier can carry the blocker along with the approaching capsule
   // before the walker loses enough speed to add a separate impulse.
   const blocker=m.peds.entity(bystander),a=m.peds.entity(rider).actor.player.position,b=blocker.actor.player.position;
   const gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
   const velocityZ=game.pedestrians().velocityOf(blocker).z;
   if(gap<.75&&velocityZ<-.2)return {velocityZ,gap,ms:game.gameTimeMs()-start};
   await new Promise(requestAnimationFrame);
  }
  return {velocityZ:0,gap:Infinity,ms:game.gameTimeMs()-start};
 },made);
 console.log('Door contact',JSON.stringify(contact));
 expect(contact.velocityZ).toBeLessThan(-.2);
 expect(contact.gap).toBeLessThan(.75);
 await expect.poll(()=>page.evaluate(rider=>(window as any).__game.missionForProfiling().peds.rideOf(rider),made.rider),
  {timeout:10000}).toEqual({vehicle:made.car,seat:0});
 const bystander=await position();
 expect(bystander.point.y).toBeGreaterThan(before.point.y+.15);
 expect(bystander).toMatchObject({health:100,task:'standStill'});
});

test('an ambulance passenger walks round a wall before reaching the door',async({page})=>{
 test.setTimeout(95000);
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,cityUnlocked:3,savedLocation:{x:2510,y:-1680,z:13.2,heading:0,timeMinutes:580},
 })));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>{
  const game=(window as any).__game,state=game?.state();
  return game?.pedestrians()?.catalog&&game.missionForProfiling()?.snapshot().started&&state.player.grounded&&!state.terrainHold;
 },undefined,{timeout:30000});
 const car=await page.evaluate(()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),{RAPIER,sim}=game;
  // Isolate the ambulance and its route on a flat surface above the street.
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(22,.2,22).setTranslation(2510,18.8,1680));
  return m.vehicles.create(416,{x:2512,y:-1680,z:19},0);
 });
 await page.waitForFunction(handle=>{
  const car=(window as any).__game.missionForProfiling().vehicles.entity(handle);
  return car?.body.isEnabled()&&Math.abs(car.body.linvel().y)<.05;
 },car,{timeout:15000});
 const rider=await page.evaluate(car=>{
  const game=(window as any).__game,m=game.missionForProfiling(),{RAPIER,sim}=game;
  const door=game.pedestrians().resolveScriptVehicle(car).doorPoint(0);
  // The wall crosses the approach. Its nearer end leaves enough room to go around on foot.
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.1,1.5,3.5).setTranslation(door.x+2.4,20.5,door.z+1.9));
  return m.peds.create(4,'MALE01',{x:door.x+5,y:-door.z+1.8,z:19});
 },car);
 await page.waitForFunction(rider=>!!(window as any).__game.missionForProfiling().peds.entity(rider)?.actor,rider);
 await page.evaluate(({car,rider})=>{
  const world=(window as any).__game.missionForProfiling().runtime.world;
  world.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,seat:0,time:-2},0x05ca);
 },{car,rider});
 await page.waitForFunction(rider=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(rider);
  return p?.walkRound?.phase==='follow'&&!!p.walkRound.route.route.length;
 },rider,{timeout:6000});
 // Keep the same boarding budget in simulation time even on a slow renderer.
 const result=await page.evaluate(async rider=>{
  const g=(window as any).__game,m=g.missionForProfiling(),start=g.gameTimeMs();
  while(!m.peds.rideOf(rider)&&g.gameTimeMs()-start<9500)await new Promise(requestAnimationFrame);
  return {ride:m.peds.rideOf(rider),elapsed:g.gameTimeMs()-start,position:m.runtime.world.pedPosition(rider)};
 },rider);
 expect(result,JSON.stringify(result)).toMatchObject({ride:{vehicle:car,seat:0}});
 expect(result.elapsed).toBeLessThanOrEqual(9500);
});

test('the player and an NPC must reach the floor of the ambulance door before boarding',async({page})=>{
 test.setTimeout(95000);
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,cityUnlocked:3,savedLocation:{x:2510,y:-1680,z:13.2,heading:0,timeMinutes:580},
 })));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state();
  return g?.pedestrians()?.catalog&&g.missionForProfiling()?.snapshot().started&&s.player.grounded&&!s.terrainHold;
 },undefined,{timeout:30000});
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{RAPIER,sim}=g;
  for(const y of [19,24])sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.2,20).setTranslation(2510,y-.2,1680));
  return m.vehicles.create(416,{x:2512,y:-1680,z:24},0);
 });
 await page.waitForFunction(handle=>{
  const c=(window as any).__game.missionForProfiling().vehicles.entity(handle);
  return c?.body.isEnabled()&&Math.abs(c.body.linvel().y)<.05;
 },car,{timeout:15000});
 const actors=await page.evaluate(car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),vehicle=g.pedestrians().resolveScriptVehicle(car);
  const front=vehicle.doorPoint(0),rear=vehicle.doorPoint(1);
  const rider=m.peds.create(4,'MALE01',{x:front.x+.25,y:-front.z,z:19});
  g.placePlayer(rear.x-.25,19,rear.z);
  return {car,rider,front,rear};
 },car);
 await page.waitForFunction(({rider})=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(rider)?.actor?.player;
  return p?.position.y<20&&g.sim.player.grounded&&!g.state().terrainHold;
 },actors,{timeout:15000});
 const order=()=>page.evaluate(({car,rider})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setPlayerControl(0,false);
  w.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,seat:0,time:-2},0x05ca);
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:car,seat:1,time:-2},0x05ca);
  return g.gameTimeMs() as number;
 },actors);
 const start=await order();
 await page.waitForFunction(s=>(window as any).__game.gameTimeMs()>=s+1000,start,{timeout:12000});
 const occupants=()=>page.evaluate(({car})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  return [w.pedInPassengerSeat(car,0),w.pedInPassengerSeat(car,1)];
 },actors);
 expect(await occupants()).toEqual([-1,-1]);

 await page.evaluate(({rider,front,rear})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  g.pedestrians().placeScriptedPed(m.peds.entity(rider),{x:front.x+.25,y:24,z:front.z,recoverFromOverlap:true});
  g.placePlayer(rear.x-.25,24,rear.z);
 },actors);
 await order();
 await expect.poll(occupants,{timeout:8000}).toEqual([actors.rider,1]);
});

test('scripted passengers end their approach when the vehicle is outside the seek range',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g?.pedestrians()?.catalog&&g.state().player.grounded&&!g.state().terrainHold;
 },undefined,{timeout:30000});
 const actors=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  // A flat pad keeps both passengers and the distant ambulance on the same floor.
  g.sim.world.createCollider(g.RAPIER.ColliderDesc.cuboid(45,.2,10).setTranslation(p.x+30,39.8,p.z));
  g.placePlayer(p.x,40,p.z);
  const car=m.vehicles.create(416,{x:p.x+60,y:-p.z,z:40},0);
  const rider=m.peds.create(4,'MALE01',{x:p.x+2,y:-p.z,z:40});
  return {car,rider};
 });
 await page.waitForFunction(({car,rider})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),vehicle=m.vehicles.entity(car);
  return vehicle?.body.isEnabled()&&Math.abs(vehicle.body.linvel().y)<.05&&m.peds.entity(rider)?.actor.player.grounded&&g.sim.player.grounded;
 },actors,{timeout:15000});
 await page.evaluate(({car,rider})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.setPlayerControl(0,false);
  w.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,seat:0,time:-2},0x05ca);
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:car,seat:1,time:-2},0x05ca);
 },actors);
 await expect.poll(()=>page.evaluate(({rider})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  return [w.scriptTaskStatus(rider,0x05ca),w.scriptTaskStatus(1,0x05ca)];
 },actors),{timeout:2400}).toEqual([7,7]);
});

test('timed passenger tasks respect CJ’s seat and claim an empty seat only once',async({page})=>{
 test.setTimeout(95000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const actors=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const car=w.createCar(400,p.x+8,p.y+8,p.z);
  const riders=[0,1,2].map(i=>m.peds.create(4,'MALE01',{x:p.x-8,y:p.y+i*3,z:p.z}));
  return {car,riders};
 });
 await page.waitForFunction(({car,riders})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.vehicles.entity(car)&&riders.every(ped=>!!m.peds.entity(ped));
 },actors);
 const enter=({car,riders}:typeof actors,seat=0)=>page.evaluate(({car,riders,seat})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  for(const rider of riders)w.givePedScriptedTask(rider,{kind:'enterCarAsPassenger',vehicle:car,time:0,seat},0x05ca);
 },{car,riders,seat});
 const status=(riders:number[])=>page.evaluate(riders=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return riders.map(ped=>({task:w.scriptTaskStatus(ped,0x05ca),ride:m.peds.rideOf(ped)??null}));
 },riders);
 await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCarAsPassenger(1,car,0),actors.car);
 const frontPassenger=()=>page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.pedInPassengerSeat(car,0),actors.car);
 expect(await frontPassenger()).toBe(1);
 await enter({...actors,riders:actors.riders.slice(0,1)});
 await expect.poll(()=>status(actors.riders.slice(0,1))).toEqual([{task:7,ride:null}]);
 expect(await frontPassenger()).toBe(1);
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
  w.warpPedFromCarToCoord(1,p.x-5,p.y,p.z-1);
 });
 const competing=actors.riders.slice(1);
 await enter({...actors,riders:competing});
 await expect.poll(async()=>(await status(competing)).map(row=>row.task)).toEqual([7,7]);
 expect((await status(competing)).flatMap(row=>row.ride?[row.ride]:[])).toEqual([{vehicle:actors.car,seat:0}]);
 const front=await frontPassenger();
 expect(competing).toContain(front);
 const remaining=actors.riders.filter(ped=>ped!==front);
 await enter({...actors,riders:remaining},-1);
 await expect.poll(async()=>(await status(remaining)).map(row=>row.ride?.seat).sort()).toEqual([1,2]);
 expect(await frontPassenger()).toBe(front);
 expect(errors).toEqual([]);
});

for(const named of [false,true])test(named
 ?'warping to a named rear seat in a two-seater keeps an unassigned rider until the next valid warp'
 :'automatic passenger warps replace pending requests and reserve the first available seat',async({page})=>{
 test.setTimeout(170000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded,undefined,{timeout:60000});
 await endStoryMission(page);
 const made=await page.evaluate(async named=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  const car=m.vehicles.create(named?411:400,{x:p.x+10,y:p.y,z:p.z},0);
  await m.vehicles.whenSettled(car);
  const riders=Array.from({length:named?1:4},(_,i)=>m.peds.create(4,'MALE01',{x:p.x+4,y:p.y+i,z:p.z}));
  return {car,riders,named};
 },named);
 await page.waitForFunction(({riders})=>riders.every(h=>(window as any).__game.missionForProfiling().peds.entity(h)),made);
 const seats=await page.evaluate(({car,riders,named})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  for(const [i,h] of riders.entries()){
   if(i<2)w.givePedScriptedTask(h,{kind:'enterCarAsPassenger',vehicle:car,time:-2,seat:i*2},0x05ca);
   w.warpPedIntoCarAsPassenger(h,car,named?1:-1);
  }
  return riders.map(h=>m.peds.rideOf(h)?.seat??null);
 },made);
 expect(seats).toEqual(named?[-1]:[0,1,2,-1]);
 const who=made.riders.at(-1)!,capacity=named?1:3;
 // Failed AddPassenger still puts this ped in the vehicle. Verify the
 // rebuilt body as well as the synchronous ride record and seat pointers.
 const snapshot=()=>page.evaluate(({car,riders,who})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,body=m.peds.entity(who);
  if(!riders.every(h=>m.peds.settledFor(h))||!body?.rider)return;
  const capacity=w.vehicleMaximumPassengers(car);
  return {capacity,count:w.vehiclePassengerCount(car),driver:w.vehicleDriver(car),
   pointers:Array.from({length:capacity},(_,i)=>w.pedInPassengerSeat(car,i)),
   ride:m.peds.rideOf(who),car:w.pedVehicle(who),body:body.seat,same:m.peds.handleOf(body)===who,
   sitting:w.pedIsSittingInCar(who,car),sittingAnywhere:w.pedIsSittingInAnyCar(who),
   approaches:riders.map(h=>w.scriptTaskStatus(h,0x05ca))};
 },{...made,who});
 const seated={capacity,driver:-1,car:made.car,same:true,sitting:true,sittingAnywhere:true,approaches:made.riders.map(()=>7)};
 await expect.poll(snapshot).toEqual({...seated,count:named?0:3,pointers:named?[-1]:made.riders.slice(0,3),
  ride:{vehicle:made.car,seat:-1},body:-1});
 const free=named?0:1;
 await page.evaluate(({car,riders,who,named})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  if(!named)w.clearPedTasksImmediately(riders[1]);
  w.warpPedIntoCarAsPassenger(who,car,-1);
 },{...made,who});
 await expect.poll(snapshot).toEqual({...seated,count:capacity,pointers:named?[who]:[made.riders[0],who,made.riders[2]],
  ride:{vehicle:made.car,seat:free},body:free});
});

test('a scripted Vortex driver can board before the player requests the vehicle animations',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-16,-1136,7.066));
 await page.waitForFunction(()=>{
  const p=(window as any).__game.sim.player;
  return p.grounded&&Math.abs(p.position.x+16)<1;
 },null,{timeout:30000});
 // MANSON5's untimed 05CB must reach the door, even with CJ standing still.
 const made=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  return {car:m.vehicles.create(539,{x:-7.031,y:-1111.909,z:6.726},269.4),
   driver:m.peds.create(4,'MALE01',{x:-6.499,y:-1109.111,z:6.544})};
 });
 await page.waitForFunction(({car,driver})=>{
  const m=(window as any).__game.missionForProfiling(),v=m.vehicles.entity(car);
  return v&&!v.waitingForCollision&&m.peds.entity(driver)?.actor;
 },made,{timeout:30000});
 const start=await page.evaluate(({car,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),entry=g.carEntry();
  const initial=entry.seatDoorPoint(m.vehicles.entity(car),'driver').x;
  m.runtime.world.givePedScriptedTask(driver,{kind:'enterCarAsDriver',vehicle:car,time:-2},0x05cb);
  return initial;
 },made);
 expect(start).toBeCloseTo(-.65,3);
 await expect.poll(()=>page.evaluate(driver=>(window as any).__game.missionForProfiling().peds.rideOf(driver),made.driver),
  {timeout:15000}).toEqual({vehicle:made.car,seat:'driver'});
 const end=await page.evaluate(car=>{
  const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(car);
  return {point:g.carEntry().seatDoorPoint(v,'driver').x,active:g.carEntry().active};
 },made.car);
 expect(end.point).toBeCloseTo(-1.5875,3);
 expect(end.active).toBe(false);
});

test('Vertical Bird’s mechanic walks around the barrier and drives on the upper deck beyond 100 m',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true);
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1450,501,1.732));
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return Math.abs(s.player.position.x+1450)<2&&s.player.grounded&&!s.terrainHold;
 });
 // PC 2498405, 2498499 and 2512175. The -2 task has no deadline or warp.
 const pair=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  const car=m.vehicles.create(530,{x:-1312.890,y:503.502,z:10.195},265.629);
  const ped=m.peds.create(24,'WMYMECH',{x:-1346.219,y:497.955,z:10.195});
  return {car,ped};
 });
 await page.waitForFunction(({car,ped})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.vehicles.entity(car)&&!!m.peds.entity(ped);
 },pair);
 const start=await page.evaluate(({car,ped})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.givePedScriptedTask(ped,{kind:'enterCarAsDriver',vehicle:car,time:-2,moveState:4},0x05cb);
  return g.gameTimeMs();
 },pair);
 await page.waitForFunction(({car,ped})=>(window as any).__game.missionForProfiling().runtime.world.vehicleDriver(car)===ped,
  pair,{timeout:60000});
 expect(await page.evaluate(()=>(window as any).__game.gameTimeMs())-start).toBeGreaterThan(20000);
 // The next destination is on the same deck (PC 2517060). A road node at
 // sea level used to take over on the first frame of driving.
 await page.evaluate(({car,ped})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:car,x:-1305.444,y:497.433,z:10.203,speed:2,driveStyle:2,model:0,drivingStyle:2},0x05d1);
 },pair);
 await expect.poll(()=>page.evaluate(({car})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.vehiclePosition(car);
  return {driver:w.vehicleDriver(car),onDeck:p.z>10&&p.z<12,moved:Math.hypot(p.x+1312.89,p.y-503.502)>2};
 },pair),{timeout:12000}).toEqual({driver:pair.ped,onDeck:true,moved:true});
});
