import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

/** ATTACH_CAR_TO_CAR and DETACH_CAR (DRUGS1's car carrier, DES10's tank on a train, TORENO2, HEIST4, QUARRY):
 * CPhysical::AttachEntityToEntity and PositionAttachedEntity. Neither command had a world hook. */
test('a script car attached to another rides on it, and comes off when detached',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const [carrier,load]=await page.evaluate(()=>{const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);return [w.createCar(443,p.x+10,p.y+6,p.z),w.createCar(560,p.x+16,p.y+6,p.z)];});
 await page.waitForFunction(([a,b])=>{const m=(window as any).__game.missionForProfiling();return !!m.vehicles.entity(a)&&!!m.vehicles.entity(b);},[carrier,load],{timeout:60000});
 await page.waitForTimeout(1000);
 // On the carrier's back, 2 up and tilted 15 degrees nose up, as DRUGS1 loads its packer.
 await page.evaluate(([a,b])=>(window as any).__game.missionForProfiling().runtime.world.attachVehicleToVehicle(b,a,{x:0,y:-4.6,z:2},{x:15,y:0,z:0}),[carrier,load]);
 const where=()=>page.evaluate(([a,b])=>{const w=(window as any).__game.missionForProfiling().runtime.world;return {a:w.vehiclePosition(a),b:w.vehiclePosition(b),pitch:w.getCarPitch?.(b)};},[carrier,load]);
 await page.waitForTimeout(500);
 const first=await where();
 // Moved 12 north: the load goes with it.
 await page.evaluate(([a])=>{const w=(window as any).__game.missionForProfiling().runtime.world,q=w.vehiclePosition(a);w.setVehicleCoordinates(a,q.x,q.y+12,q.z);},[carrier]);
 await page.waitForTimeout(1500);
 const moved=await where();
 expect(moved.b.y-first.b.y).toBeCloseTo(moved.a.y-first.a.y,0);
 expect(moved.b.z-moved.a.z).toBeGreaterThan(1);
 // Detached: it falls back to the carrier or the street.
 await page.evaluate(([b])=>(window as any).__game.missionForProfiling().runtime.world.detachVehicle(b,0,0,0,false),[load]);
 await page.waitForTimeout(3000);
 const dropped=await where();expect(dropped.b.z).toBeLessThan(moved.b.z);
 expect(errors).toEqual([]);
});

test('an attached motorcycle inherits motion at its deck position, even when frozen',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const pair=await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
  return [w.createCar(443,p.x+8,p.y+6,p.z),w.createCar(523,p.x+14,p.y+6,p.z)];
 });
 await page.waitForFunction(ids=>ids.every(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h)),pair);
 const observed=await page.evaluate(([truck,h])=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const parent=m.vehicles.entity(truck).car.body,bike=m.vehicles.entity(h);
  const before=w.vehicleIsStopped(h);
  w.setVehicleForwardSpeed(truck,22);
  parent.setAngvel({x:0,y:.7,z:0},true);
  w.attachVehicleToVehicle(h,truck,{x:-.6,y:-2.5,z:1.2},{x:16,y:0,z:0});
  const at=parent.velocityAtPoint(bike.body.translation()),speed=w.getCarSpeedVector(h);
  w.freezeVehiclePositionAndDontLoadCollision(h,true);
  const held={speed:w.getCarSpeedVector(h),canStep:bike.canStepOut(),canJump:bike.canJumpOut(),stopped:w.vehicleIsStopped(h)};
  w.freezeVehiclePositionAndDontLoadCollision(h,false);
  const free=w.getCarSpeedVector(h);
  w.detachVehicle(h,0,0,0,false);
  w.setVehicleForwardSpeed(truck,0);
  return {before,speed,expected:{x:at.x,y:-at.z,z:at.y},held,free,attached:w.isVehicleAttached(h),after:w.vehicleSpeed(h)};
 },pair);
 expect(observed.speed).toEqual(observed.expected);
 expect(observed.held.speed).toEqual(observed.expected);
 expect(observed.held.canStep).toBe(false);
 expect(observed.held.canJump).toBe(true);
 expect(observed.held.stopped).toBe(observed.before);
 expect(observed.free).toEqual(observed.expected);
 expect(observed.attached).toBe(false);
 expect(observed.after).toBeGreaterThan(18);
});

test('a frozen attachment blocks detach impulses, retains collision and restores its mode only on thaw',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const truck=w.createCar(443,p.x+10,p.y+6,p.z+3),id=w.createCar(560,p.x+16,p.y+6,p.z+3);
  const [carrier,load]=await Promise.all([m.vehicles.whenSettled(truck),m.vehicles.whenSettled(id)]);
  const parent=carrier.body,body=load.body;
  const read=()=>({attached:w.isVehicleAttached(id),fixed:load.fixedPedCollision,held:load.frozen,
   dynamic:body.isDynamic(),spin:body.angvel().y,speed:w.vehicleSpeed(id),rest:load.fakeFrames});
  const attach=()=>w.attachVehicleToVehicle(id,truck,{x:0,y:-4.6,z:2},{x:15,y:0,z:0});
  w.setVehicleForwardSpeed(truck,14);
  parent.setAngvel({x:0,y:.7,z:0},true);
  w.freezeVehiclePosition(id,true);
  load.fakeFrames=8;
  attach();
  const attached=read();
  w.detachVehicle(id,0,0,1,false);
  const held=read();
  w.freezeVehiclePositionAndDontLoadCollision(id,false);
  const thawed=read();
  w.freezeVehiclePosition(id,false);
  attach();
  w.freezeVehiclePositionAndDontLoadCollision(id,true);
  const preserved=read();
  w.freezeVehiclePosition(id,true);
  const zeroed=read();
  w.setVehicleForwardSpeed(id,8);
  w.detachVehicle(id,0,0,1,false);
  const heldAgain=read();
  w.freezeVehiclePosition(id,false);
  const released=read();
  load.fakeFrames=6;
  attach();
  w.detachVehicle(id,0,0,0,false);
  const detached=read();
  return {attached,held,thawed,preserved,zeroed,heldAgain,released,detached,faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 });
 console.log('Frozen detach',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 // 4aad1c skips the +e8 reset for a vehicle child. A later 0574 off does clear it.
 expect(result.attached).toMatchObject({attached:true,fixed:false,held:true,dynamic:false,rest:8});
 expect(result.held.rest).toBe(8);
 expect(result.thawed.rest).toBe(0);
 expect(result.attached.speed).toBeGreaterThan(13);
 expect(result.preserved.speed).toBeCloseTo(result.attached.speed,4);
 expect(result.zeroed).toMatchObject({attached:true,fixed:true,held:true,speed:0});
 for(const phase of [result.held,result.heldAgain]){
  expect(phase).toMatchObject({attached:false,fixed:true,held:true,dynamic:false,spin:0,speed:0});
 }
 expect(result.thawed).toMatchObject({attached:false,fixed:true,held:false,dynamic:true,speed:0});
 expect(result.released).toMatchObject({attached:false,fixed:false,held:false,dynamic:true,speed:0});
 expect(result.detached.rest).toBe(6);
 expect(result.detached.speed).toBeCloseTo(14,4);
 expect(result.detached.spin).toBeCloseTo(.7,5);
});
