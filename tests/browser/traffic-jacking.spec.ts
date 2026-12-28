import {expect,test} from '@playwright/test';
import {stagePassengers} from './trafficPassengers';

for(const side of ['left','right'] as const)test(`CJ takes a traffic car through the ${side} door and its passengers leave with their original identities`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',err=>errors.push(err.message));
 await stagePassengers(page,3);
 const result=await page.evaluate(async side=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const car=g.passengerCar,vehicle=g.passengerHandle,entry=g.carEntry(),occupants=g.occupants();
  const refs=g.passengerRefs,original=refs.map((ref:any)=>ref.body);
  // Name one passenger through SCM. The other two keep their population identities alone.
  const known=w.pedInPassengerSeat(vehicle,0);
  for(const rider of original)rider.health=81+rider.seat;
  // Let CarEntry handle the approach, jack, get-in and door clips at the normal simulation rate.
  const door=car.worldPoint(entry.doorPoint(car,side));
  g.placePlayer(door.x,g.groundAt(door.x,door.z,30)+.025,door.z);
  const held=(seat:number)=>!w.vehiclePassengerSeatIsFree(vehicle,seat)&&entry.passengerSeatTaken(car,seat+1);
  const samples=Array.from({length:3},()=>({delay:-1,started:-1,clip:'',seconds:0,rendered:false,held:true}));
  let gotIn=-1;
  // Observe the actual get-in marker, before the close-door and shuffle clips.
  const entered=entry.onGotIn,exit=entry.exitScriptOccupant;
  entry.onGotIn=function(target:any){
   entered.call(this,target);
   if(target!==car)return;
   gotIn=g.gameTimeMs();
   for(const rider of original)if(rider.leaveTrafficAt!==undefined)samples[rider.seat].delay=rider.leaveTrafficAt-gotIn;
  };
  entry.exitScriptOccupant=function(target:any,seat:number,...args:any[]){
   if(target===car&&typeof seat==='number')samples[seat].started=g.gameTimeMs()-gotIn;
   return exit.call(this,target,seat,...args);
  };
  try{
   const start=g.gameTimeMs();
   if(!entry.enter(car)||entry.side!==side)throw Error('Requested entry door is unavailable');
   while(g.gameTimeMs()-start<12000){
    await new Promise(requestAnimationFrame);
    for(const rider of original)if(!rider.gone)samples[rider.seat].held&&=held(rider.seat);
    for(const {pose} of entry.npcPoses()){
     if(pose.car!==car||!pose.seat||!pose.insideVehicle)continue;
     const sample=samples[pose.seat-1],key=`leaving:${car.car.body.handle}:${pose.seat}`;
     sample.held&&=held(pose.seat-1);
     sample.clip=pose.clip;sample.seconds=Math.max(sample.seconds,pose.seconds);
     sample.rendered||=!!occupants.headOf(key)&&!occupants.headOf(`script:${car.car.body.handle}:${pose.seat-1}`);
    }
    if(entry.seated&&refs.every((ref:any)=>ref.body?.actor))break;
   }
   const walkers=refs.map((ref:any)=>ref.body);
   return {entered:gotIn>=0,seated:entry.seated&&car.occupied,phase:entry.phase,samples,
    count:w.vehiclePassengerCount(vehicle),free:[0,1,2].every(i=>w.vehiclePassengerSeatIsFree(vehicle,i)&&!entry.passengerSeatTaken(car,i+1)),
    same:walkers.every((p:any,i:number)=>p?.actor&&crowd.hasPed(p)&&p.lastVehicle===car&&p.health===81+i&&m.world.scriptPedCarried(p).driveScan===refs[i]),
    unique:new Set(walkers).size,named:known>1&&m.peds.entity(known)===walkers[0]&&!m.peds.rideOf(known),
    passive:walkers.slice(1).every((p:any)=>m.peds.handleOf(p)===undefined)};
  }finally{entry.onGotIn=entered;entry.exitScriptOccupant=exit;}
 },side);
 console.log('Passenger exits',side,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({entered:true,seated:true,count:0,free:true,same:true,unique:3,named:true,passive:true});
 for(const [seat,sample] of result.samples.entries()){
  expect(sample).toMatchObject({held:true,rendered:true});
  expect(sample.seconds).toBeGreaterThan(.2);
  if(side==='right'&&seat===0){
   expect(sample.clip).toBe('car_jackedrhs');
   expect(sample).toMatchObject({delay:-1,started:-1});
  }else{
   expect(sample.clip).toBe(seat===1?'car_getout_lhs':'car_getout_rhs');
   expect(sample.delay).toBeGreaterThanOrEqual(300);
   expect(sample.delay).toBeLessThanOrEqual(599);
   expect(sample.started).toBeGreaterThanOrEqual(sample.delay);
   // The first 30 Hz game frame at or after the deadline starts the leave task.
   expect(sample.started-sample.delay).toBeLessThanOrEqual(34);
  }
 }
});
