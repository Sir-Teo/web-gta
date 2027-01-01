import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('an attack wave crew takes the wheel of its freshly spawned car',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.driveby()?.snapshot().ready);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  g.sim.playerCanBeDamaged=false;
  // Use the wave's script car factory. An ambient drive-by instead starts with
  // a traffic car that already has a driver.
  const car=await g.fleet().spawnScriptCar(492,{x:2470,y:-100,z:1664},-Math.PI/2);
  const until=g.gameTimeMs()+8000;
  while(!car.body.isEnabled()||car.wheelsOnGround!==4){
   if(g.gameTimeMs()>until)throw Error('Wave car failed to settle');
   await new Promise(requestAnimationFrame);
  }
  car.missionCar=false;
  const status=car.scriptStatus,origin=car.body.translation();
  if(!g.driveby().adoptAttackCar(car,0))throw Error('No native attack crew');
  const issued=car.scriptStatus,deadline=g.gameTimeMs()+3000;
  let distance=0,gas=0,demand=0;
  while(g.gameTimeMs()<deadline&&distance<2){
   await new Promise(requestAnimationFrame);
   const p=car.body.translation();
   distance=Math.hypot(p.x-origin.x,p.z-origin.z);
   gas=Math.max(gas,car.gasPedal);
   demand=Math.max(demand,car.autopilot?.native?.gas??0);
  }
  return {status,issued,distance,gas,demand,mission:g.scriptCars().mission(car),
   physics:car.input.tires.vehicleGrip.physicsStatus,occupied:car.occupied,abandoned:car.abandoned,
   faults:[...g.state().subsystemFaults,...m.gaveUp]};
 });
 console.log('Wave drive',result);
 expect(result).toMatchObject({status:4,issued:3,physics:true,occupied:false,abandoned:false,faults:[]});
 expect(result.mission).toMatch(/^driveBy(Close|Far)$/);
 expect(result.demand).toBeGreaterThan(0);
 expect(result.gas).toBeGreaterThan(0);
 expect(result.distance).toBeGreaterThanOrEqual(2);
});

test('the wave passenger pauses between drive-by bursts while CJ stays in sight',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.driveby()?.snapshot().ready);
 const trace=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),crew=g.driveby(),p=g.sim.player.position;
  const h=m.vehicles.create(492,{x:p.x+10,y:-p.z,z:p.y+.5},0);
  await m.vehicles.whenSettled(h);
  m.runtime.world.freezeVehiclePosition(h,true);
  g.sim.playerCanBeDamaged=false;
  const car=m.vehicles.entity(h);
  if(!crew.adoptAttackCar(car,0))throw Error('Missing wave crew');
  const unit=crew.units.find((u:any)=>u.car===car),random=crew.random;
  const sample=async(time:number)=>{
   while(unit.seconds<time){
    if(!crew.units.includes(unit))throw Error('Wave disappeared');
    await new Promise(requestAnimationFrame);
   }
   return {shots:unit.shooter.shots,rounds:unit.shooter.gunState.rounds,pose:unit.shooter.seconds};
  };
  try{
   // Midpoint draws give a 2.6 s delay, then 14 shots from the
   // 50-round Micro SMG. The next burst starts after 7.4 seconds.
   crew.random=()=>.5;
   return [await sample(2),await sample(5.2),await sample(7),await sample(8.5)];
  }finally{crew.random=random;}
 });
 expect(trace[0]).toEqual({shots:0,rounds:50,pose:.2667});
 expect(trace[1]).toEqual({shots:14,rounds:36,pose:.2667});
 expect(trace[2]).toEqual(trace[1]);
 expect(trace[3].shots).toBeGreaterThan(14);
});

test('a wave gunner stays in the right seat and fires from his animated weapon in each sector',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.driveby()?.snapshot().ready);
 const samples=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crew=g.driveby(),p=g.sim.player.position;
  const h=m.vehicles.create(492,{x:p.x+9,y:-p.z,z:p.y+.5},0);
  await m.vehicles.whenSettled(h);
  w.freezeVehiclePosition(h,true);
  g.sim.playerCanBeDamaged=false;
  const car=m.vehicles.entity(h),key='driveby-shooter:'+car.body.handle;
  if(!crew.adoptAttackCar(car,0))throw Error('Missing wave crew');
  const random=crew.random,onShot=crew.onShot,results:any[]=[];
  let shot:any;
  try{
   crew.random=()=>.05;
   crew.onShot=(from:any,_to:any,_weapon:number,_hit:boolean,pose:any)=>{
    if(pose.parent!==car.body)return;
    const hand=g.occupants().bonePoseOf(key,24);
    if(!hand)return;
    const expected=from.clone().set(...crew.gun.info.fireOffset).applyMatrix4(hand.matrix);
    shot={clip:hand.clip,gap:from.distanceTo(expected),offset:from.distanceTo(pose.start)};
   };
   for(const [dx,dy] of [[9,0],[0,-9],[-9,0],[0,9]]){
    w.setVehicleCoordinates(h,p.x+dx,-p.z+dy,p.y+.5);
    const start=g.gameTimeMs();
    shot=undefined;
    while(!shot||g.gameTimeMs()<start+600){
     if(g.gameTimeMs()>start+4000)throw Error('No shot from '+dx+','+dy+' '+JSON.stringify(results));
     await new Promise(requestAnimationFrame);
     if(g.gameTimeMs()<start+600)shot=undefined;
    }
    results.push(shot);
   }
   const unit=crew.units.find((u:any)=>u.car===car);
   const before={shots:unit.shooter.shots,ammo:unit.shooter.ammo};
   // Break contact after entering the 100 m radius. Returning the
   // same car to firing distance must not create a fresh task.
   const settle=async(dx:number,ms:number)=>{
    const start=g.gameTimeMs();
    w.setVehicleCoordinates(h,p.x+dx,-p.z,p.y+.5);
    while(g.gameTimeMs()<start+ms)await new Promise(requestAnimationFrame);
   };
   await settle(120,200);
   const returning=crew.poses().find((o:any)=>o.key===key);
   const tail={clip:returning?.clip,seat:returning?.overlay?.clip,armed:!!returning?.gun,torso:!!returning?.passengerTorso};
   await settle(9,1500);
   const pose=crew.poses().find((o:any)=>o.key===key);
   return {results,before,tail,after:{shots:unit.shooter.shots,ammo:unit.shooter.ammo},
    pose:pose?.clip,gun:!!pose?.gun,finished:unit.wave.finished,driver:g.scriptCars().mission(car)};
  }finally{crew.onShot=onShot;crew.random=random;}
 });
 console.log('Wave sectors',JSON.stringify(samples));
 expect(samples.results.map(s=>s.clip)).toEqual(['gang_drivebytop_rhs','gang_drivebyrhs_fwd','gang_drivebyrhs','gang_drivebyrhs_bwd']);
 for(const s of samples.results)expect(s.gap).toBeLessThan(.001);
 expect(samples.results.some(s=>s.offset>.1)).toBe(true);
 expect(samples.before.ammo).toBe(1500-samples.before.shots);
 expect(samples.tail).toEqual({clip:'gang_drivebyrhs_bwd',seat:'car_sitp',armed:true,torso:false});
 expect(samples.after).toEqual(samples.before);
 expect(samples).toMatchObject({finished:true,pose:'car_sitp',gun:false,driver:expect.stringMatching(/^driveBy/)});
});

for(const model of [492,461])test(`the wave keeps CJ as its target when he boards model ${model} as passenger`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.driveby()?.snapshot().ready);
 const trace=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crew=g.driveby(),p=g.sim.player.position;
  const frame=()=>new Promise(requestAnimationFrame);
  const spawn=async(dx:number,id=492)=>{
   const h=m.vehicles.create(id,{x:p.x+dx,y:-p.z,z:g.groundAt(p.x+dx,p.z,20)+.65},0);
   await m.vehicles.whenSettled(h);
   w.freezeVehiclePosition(h,true);
   return h;
  };
  const h=await spawn(2),target=await spawn(-9,model);
  const car=m.vehicles.entity(h),other=m.vehicles.entity(target);
  const driver=m.peds.createInCar(4,'MALE01',target,'driver');
  const deadline=g.gameTimeMs()+5000;
  while(!m.peds.settledFor(driver)&&g.gameTimeMs()<deadline)await frame();
  if(!m.peds.entity(driver))throw Error('Missing driver');
  w.warpPedIntoCarAsPassenger(1,target,0);
  const seated=g.gameTimeMs();
  while(g.gameTimeMs()<seated+500)await frame();
  if(w.pedInPassengerSeat(target,0)!==1||g.sim.playerCollider.isEnabled())throw Error('Missing CJ passenger');
  const onShot=crew.onShot,random=crew.random,initial=other.health,health=g.sim.player.health;
  const errors:number[]=[];
  try{
   if(!crew.adoptAttackCar(car,0))throw Error('Missing wave crew');
   crew.random=()=>.5;
   crew.onShot=(from:any,to:any,weapon:number,hit:boolean,pose:any)=>{
    if(pose.parent!==car.body)return;
    const spine=g.render().nativeCharacter.bonePosition(3);
    errors.push(spine.distanceTo(pose.aim));
    onShot?.(from,to,weapon,hit,pose);
   };
   const start=g.gameTimeMs();
   while(g.gameTimeMs()-start<4200&&errors.length<3)await frame();
   const shots=errors.length,after=g.sim.player.health,damage=initial-other.health;
   if(model===461){
    // The next rounds in the same burst must honour the passenger flag.
    w.setPedCanBeShotInVehicle(1,false);
    while(g.gameTimeMs()-start<5300&&errors.length<shots+2)await frame();
   }
   return {shots,errors,damage,wound:health-after,protectedLoss:after-g.sim.player.health,
    seat:w.pedInPassengerSeat(target,0),faults:g.state().subsystemFaults};
  }finally{crew.random=random;crew.onShot=onShot;}
 },model);
 console.log('Passenger target',model,trace);
 expect(trace.shots).toBeGreaterThanOrEqual(3);
 expect(Math.max(...trace.errors)).toBeLessThan(.001);
 expect(trace.seat).toBe(1);
 if(model===492){
  expect(trace.damage).toBeGreaterThan(0);
  expect(trace.wound).toBe(0);
 }else{
  expect(trace.wound).toBeGreaterThan(0);
  expect(trace.damage).toBe(0);
  expect(trace.errors.length).toBeGreaterThanOrEqual(trace.shots+2);
  expect(trace.protectedLoss).toBe(0);
 }
 expect(trace.faults).toEqual([]);
});
