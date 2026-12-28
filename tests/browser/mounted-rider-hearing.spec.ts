import {test,expect} from '@playwright/test';
import {stageTraffic} from './ambientDriver';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('0541 raises 0855 at the vehicle, reaches seated drivers and a lone passenger, and 49 bypasses the driver check',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page); // Keep unrelated footsteps and traffic door sounds out of the wildcard reading.
 const vehicles=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  // One isolated horizontal shot above three roofs. The third car's front
  // seats straddle the 2 m horizontal miss threshold on the left of the ray.
  const spawn=(model:number,x:number,y:number,z:number)=>{
   const at={x:p.x+20+x,y:p.y+y,z:p.z+50+z};
   return {handle:m.vehicles.create(model,at,0) as number,at};
  };
  return [spawn(425,0,0,5),...[6,-6,-2].map(dx=>spawn(492,dx,15,0))];
 });
 await page.waitForFunction(vehicles=>{
  const m=(window as any).__game.missionForProfiling();
  return vehicles.every(v=>m.vehicles.entity(v.handle));
 },vehicles,{timeout:45000});
 const listeners=await page.evaluate(vehicles=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  for(const {handle,at} of vehicles){
   const body=m.vehicles.entity(handle).body;
   w.freezeVehiclePosition(handle,true);
   body.setTranslation({x:at.x,y:at.z,z:-at.y},true);
   body.setRotation({x:0,y:0,z:0,w:1},true);
  }
  const seat=(index:number,role:'driver'|0)=>m.peds.createInCar(4,'MALE01',vehicles[index].handle,role) as number;
  return [seat(1,'driver'),seat(1,0),seat(2,0),seat(3,'driver'),seat(3,0)];
 },vehicles);
 await page.waitForFunction(ids=>ids.every(h=>(window as any).__game.missionForProfiling().peds.entity(h)),listeners,{timeout:45000});
 const result=await page.evaluate(async({hunter,listeners})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,guns=g.weapons();
  const seats=listeners.map(h=>m.peds.rideOf(h).seat);
  for(const h of listeners)w.setPedSenseRange(h,25);
  const hp=()=>listeners.map(h=>m.peds.entity(h).health);
  const before=hp(),shots=guns.aircraftShots,random=guns.vehicleGunRandom;
  // An actual script pass fires 0541, then reads 080E for each handle before
  // delivery and after each WAIT 0. The record only survives one script pass.
  const code=[0x41,5,3,0,0];
  for(let frame=0;frame<3;frame++){
   if(frame)code.push(1,0,4,0);
   listeners.forEach((_,i)=>code.push(0x0e,8,3,1+i,0,3,10+frame*listeners.length+i,0));
   // 0855 reads the current global event group, before the world dispatches
   // to individual listeners. Query any source (-1) and CJ (1) at the same point.
   // Keep all results below TIMERA and TIMERB in local slots 32 and 33.
   for(const [index,source] of [-1,1].entries())
    code.push(0x55,8,4,source,3,6,0,3,7,0,3,8,0,3,25+2*frame+index,0);
  }
  const thread=m.runtime.start(0,[],{space:Uint8Array.from([...code,0x4e,0]),mission:true}).thread;
  thread.usesMissionCleanup=false;
  [hunter,...listeners].forEach((h,i)=>thread.locals.setInt32(i*4,h,true));
  const p=m.vehicles.entity(hunter).body.translation();
  [p.x,-p.z,p.y].forEach((v,i)=>thread.locals.setFloat32(4*(6+i),v,true));
  for(let slot=25;slot<31;slot++)thread.locals.setFloat32(4*slot,-1,true);
  const sound=(frame:number)=>[0,1].map(i=>thread.locals.getFloat32(4*(25+2*frame+i),true));
  const read=(frame:number)=>listeners.map((_,i)=>thread.locals.getInt32(4*(10+frame*listeners.length+i),true));
  thread.locals.setInt32(4*(10+3*listeners.length-1),-1,true);
  guns.vehicleGunRandom=()=>.5; // Keep the right front seat just inside the 2 m whizz radius.
  try{
   const end=g.gameTimeMs()+1000;
   while(read(2).at(-1)===-1&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
   return {shots:guns.aircraftShots-shots,seats,events:[read(0),read(1),read(2)],levels:[sound(0),sound(1),sound(2)],
    before,after:hp(),faults:g.state().subsystemFaults};
  }finally{guns.vehicleGunRandom=random;}
 },{hunter:vehicles[0].handle,listeners});
 console.log('Hunter seated events',JSON.stringify(result));
 expect(errors).toEqual([]);expect(result.faults).toEqual([]);
 expect(result.seats).toEqual(['driver',0,0,'driver',0]);
 expect(result.shots).toBe(1);expect(result.before).toEqual([100,100,100,100,100]);expect(result.after).toEqual(result.before);
 expect(result.events).toEqual([[0,0,0,0,0],[15,0,15,15,49],[0,0,0,0,0]]);
 // Combined level of 15 and 49 at the source, including the 0.01 dB distance term.
 expect(result.levels).toEqual([[expect.closeTo(163.000305,3),0],[0,0],[0,0]]);
});

test('046C keeps a borrowed traffic driver on ambient hearing even with a one-metre script sense range',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await stageTraffic(page,400);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,guns=g.weapons();
  const car=g.scanVehicle,driver=g.scanDriver.body,vehicle=m.vehicles.handleFor(car,car.modelId),q=car.body.translation();
  const hunter=m.vehicles.create(425,{x:q.x+6,y:-q.z-15,z:q.y+12},0);
  await m.vehicles.whenSettled(hunter);
  w.freezeVehiclePosition(hunter,true);
  const body=m.vehicles.entity(hunter).body,hp=driver.health,shots=guns.aircraftShots,random=guns.vehicleGunRandom;
  const fire=async(offset:number)=>{
   // Fire above the roof, at first off-axis, then down the centre line. The
   // ambient 45 m hearing radius must survive GET_DRIVER_OF_CAR and SET_SENSE_RANGE.
   const p=car.body.translation();
   body.setTranslation({x:p.x+offset,y:p.y+12,z:p.z+15},true);
   body.setRotation({x:0,y:0,z:0,w:1},true);
   const code=[0x6c,4,3,0,0,3,2,0, 0x0f,6,3,2,0,6,0,0,128,63, 0x41,5,3,1,0];
   for(let i=0;i<3;i++){
    if(i)code.push(1,0,4,0);
    code.push(0x0e,8,3,2,0,3,3+i,0);
   }
   const t=m.runtime.start(0,[],{space:Uint8Array.from([...code,0x4e,0]),mission:true}).thread;
   t.usesMissionCleanup=false;
   [vehicle,hunter,-1,-1,-1,-1].forEach((v,i)=>t.locals.setInt32(4*i,v,true));
   const read=(slot:number)=>t.locals.getInt32(4*slot,true);
   const limit=g.gameTimeMs()+1000;
   while(read(5)===-1&&g.gameTimeMs()<limit)await new Promise(requestAnimationFrame);
   const h=read(2);
   return {h,same:m.peds.entity(h)===driver,mission:m.peds.isMissionRider(h),sense:driver.ranges?.sense,events:[read(3),read(4),read(5)]};
  };
  guns.vehicleGunRandom=()=>.5;
  try{
   const side=await fire(6);
   // 0541 uses a strict 150 ms firing interval.
   const ready=g.gameTimeMs()+200;
   while(g.gameTimeMs()<ready)await new Promise(requestAnimationFrame);
   const overhead=await fire(0);
   return {side,overhead,shots:guns.aircraftShots-shots,unhurt:driver.health===hp&&hp>0,faults:g.state().subsystemFaults};
  }finally{guns.vehicleGunRandom=random;}
 });
 console.log('Hunter borrowed driver',JSON.stringify(result));
 expect(errors).toEqual([]);expect(result.faults).toEqual([]);expect(result.unhurt).toBe(true);expect(result.shots).toBe(2);
 const h=result.side.h;
 expect(h).toBeGreaterThan(1);
 expect(result.side).toEqual({h,same:true,mission:false,sense:1,events:[0,15,0]});
 expect(result.overhead).toEqual({h,same:true,mission:false,sense:1,events:[0,49,0]});
});
