import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('stopped opcodes read completed physical travel while speed commands take effect immediately',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const id=m.vehicles.create(492,{x:2484,y:-1675,z:22},0);
  const car=await m.vehicles.whenSettled(id);
  const driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const tick=()=>new Promise(requestAnimationFrame),start=g.gameTimeMs();
  while(!m.peds.entity(driver)||!car.body.isEnabled()){
   if(g.gameTimeMs()-start>5000)throw Error('Unable to stage car and driver');
   await tick();
  }
  w.warpPedIntoCarAsPassenger(1,id,0);
  const frame=async()=>{
   const stamp=g.gameFrame();
   while(g.gameFrame()===stamp)await tick();
  };
  const local=[3,0,0];
  const run=(op:number,h:number,tail:number[]=[])=>{
   const {thread}=r.start(0,[],{space:Uint8Array.of(op&255,op>>8,...local,...tail,0x4e,0)});
   thread.locals.setInt32(0,h,true);
   if(thread.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Motion command '+op);
   return thread;
  };
  const read=()=>({
   vehicle:run(0x1c1,id).condition,driver:run(0x2a0,driver).condition,passenger:run(0x2a0,1).condition,
   speed:run(0x2e3,id,[3,1,0]).locals.getFloat32(4,true),
  });
  const freeze=(on:boolean)=>run(0x519,id,[4,+on]);
  const forward=(speed:number)=>run(0x4ba,id,[6,...new Uint8Array(new Float32Array([speed]).buffer)]);
  freeze(true);await frame();await frame();
  const held=read();
  forward(12);
  const queued=read();
  freeze(false);
  const released=read();
  const p=car.body.translation();
  await frame();await frame();
  const moving=read(),q=car.body.translation();
  freeze(true);
  const justHeld=read();
  await frame();await frame();
  const settled=read();
  return {held,queued,released,moving,justHeld,settled,travel:Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z),
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 });
 console.log('Physical travel',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 expect(result.travel).toBeGreaterThan(.2);
 const stopped={vehicle:true,driver:true,passenger:true},moving={vehicle:false,driver:false,passenger:false};
 expect(result.held).toEqual({...stopped,speed:0});
 for(const row of [result.queued,result.released]){
  expect(row).toMatchObject(stopped);
  expect(row.speed).toBeCloseTo(10,4);
 }
 expect(result.moving).toMatchObject(moving);
 expect(result.justHeld).toEqual({...moving,speed:0});
 expect(result.settled).toEqual({...stopped,speed:0});
});

for(const model of [492,523])test(`099A disables collision travel and gravity without clearing speed on ${model}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  // Clear of terrain and traffic so a change of contact cannot explain a stop.
  const id=m.vehicles.create(model,{x:2484,y:-1675,z:35},0);
  const car=await m.vehicles.whenSettled(id);
  w.warpPedIntoCar(1,id);
  w.setVehicleForwardSpeed(id,12);
  const run=(op:number,h:number,tail:number[]=[])=>{
   const {thread}=r.start(0,[],{space:Uint8Array.of(op&255,op>>8,3,0,0,...tail,0x4e,0)});
   thread.locals.setInt32(0,h,true);
   if(thread.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Collision command '+op);
   return thread;
  };
  const read=()=>({vehicle:run(0x1c1,id).condition,driver:run(0x2a0,1).condition});
  const sample=async(enabled:boolean)=>{
   run(0x99a,id,[4,+enabled]);
   const immediate=read(),at=car.body.translation(),vy=car.body.linvel().y,frame=g.gameFrame();
   while(g.gameFrame()-frame<2)await new Promise(requestAnimationFrame);
   const now=car.body.translation();
   return {immediate,completed:read(),collider:car.body.collider(0).isEnabled(),aboard:w.pedVehicle(1)===id,
    deltaVy:car.body.linvel().y-vy,travel:Math.hypot(now.x-at.x,now.z-at.z),speed:run(0x2e3,id,[3,1,0]).locals.getFloat32(4,true)};
  };
  return {before:await sample(true),disabled:await sample(false),restored:await sample(true),
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },model);
 console.log('099A travel',model,JSON.stringify(result));
 expect(result.faults).toEqual([]);
 for(const row of [result.before,result.disabled,result.restored]){
  expect(row.aboard).toBe(true);
  // ProcessControlCollisionCheck(true) advances the chassis without adding to +120.
  expect(row.travel).toBeGreaterThan(.2);
  expect(row.speed).toBeGreaterThan(5);
 }
 const moving={vehicle:false,driver:false},stopped={vehicle:true,driver:true};
 expect(result.before).toMatchObject({collider:true,completed:moving});
 // 4a2c98–a4 resets +120 at the next collision pass before testing UsesCollision.
 expect(result.disabled).toMatchObject({collider:false,immediate:moving,completed:stopped});
 expect(result.restored).toMatchObject({collider:true,immediate:stopped,completed:moving});
 // 099A also changes the gravity flag. Air resistance can still slow an existing fall.
 expect(result.before.deltaVy).toBeLessThan(-.3);
 expect(result.disabled.deltaVy).toBeGreaterThan(-.05);
 expect(result.restored.deltaVy).toBeLessThan(-.3);
});
