import {expect,test} from '@playwright/test';
import {VEHICLE_ANIM} from '../../src/assets/vehicleAnimGroups';
import {stagePassengers} from './trafficPassengers';

for(const count of [0,1,3])test(`an ordinary Landstalker generates ${count} passengers and reserves their seats before SCM access`,async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,count);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.passengerRefs.every(({body}:any)=>g.occupants().hitSpheresOf(`script:${body.car.car.body.handle}:${body.seat}`)?.length);
 },undefined,{timeout:10000});
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=g.passengerCar,vehicle=g.passengerHandle;
  const w=m.runtime.world,weapons=g.weapons(),occupants=g.occupants(),body=car.car.body;
  const driver=g.traffic().driverOf(car).vitals.health;
  const poses=g.passengerRefs.map(({body:rider}:any)=>{
   const index=rider.seat,key=`script:${body.handle}:${index}`,head=occupants.headOf(key),root=occupants.positionOf(key);
   const local=car.seatPosition(index),seat=car.worldPoint(local),side=Math.sign(local.x);
   const ray=weapons.seatedHit({x:head.x+2*side,y:head.y+.1,z:head.z},{x:-side,y:0,z:0},3,body);
   return {position:root.distanceTo(seat),skinned:!!occupants.boneOf(key,3)&&occupants.hitSpheresOf(key).length>0,
    matched:ray?.target.rider===rider&&ray.target.kind==='script'&&ray.target.seat===index+1};
  });
  // Exercise the shared occupant damage path with a surviving torso hit,
  // then let GET_CHAR_IN_CAR_PASSENGER_SEAT name this ped for the first time.
  const first=g.passengerRefs[0];
  let damage;
  if(first){
   const rider=first.body,health=rider.health;
   const target=weapons.seatedPeds(false,body.handle).find((t:any)=>t.rider===rider);
   const accepted=weapons.damageSeated(target,10,22,false,3,'ped');
   const passive=m.peds.handleOf(rider)===undefined;
   const handle=w.pedInPassengerSeat(vehicle,0);
   damage={accepted,passive,hurt:rider.health>0&&rider.health<health,driverSafe:driver===g.traffic().driverOf(car).vitals.health,
    same:handle>1&&m.peds.entity(handle)===rider&&w.pedInPassengerSeat(vehicle,0)===handle,
    weapon:w.pedLastWeaponDamage(handle),source:w.pedLastDamagedBy(handle)?.ped,count:w.vehiclePassengerCount(vehicle)};
  }
  const automatic=w.createCharInsideCar(vehicle,4,7,-1);
  return {poses,damage,created:automatic>1,seat:m.peds.rideOf(automatic)?.seat,count:w.vehiclePassengerCount(vehicle),
   same:g.passengerRefs.every((r:any)=>m.world.scriptPedCarried(r.body).driveScan===r)};
 });
 console.log('Seated',JSON.stringify(result));
 for(const pose of result.poses){
  expect(pose.position).toBeLessThan(.01);
  expect(pose).toMatchObject({skinned:true,matched:true});
 }
 if(count)expect(result.damage).toEqual({accepted:'hit',passive:true,hurt:true,driverSafe:true,same:true,weapon:22,source:1,count});
 expect(result).toMatchObject({created:true,seat:count===3?-1:count,count:Math.min(count+1,3),same:true});
});

test('ordinary traffic rejects passengers matching the driver model',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3,true);
});

test('a named passenger replacement sets the original rider out and preserves the remaining seats',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const car=g.passengerHandle,refs=g.passengerRefs;
  const before=refs.map((ref:any)=>ref.body);
  // Only the front passenger has been named when these orders arrive.
  const original=w.pedInPassengerSeat(car,0);
  const displaced=[0,2].map(seat=>w.createCharInsideCar(car,4,7,seat));
  const reserved=displaced.map(h=>m.peds.rideOf(h)?.seat);
  const start=g.gameTimeMs(),settled=()=>[...displaced,original].every(h=>m.peds.settledFor(h));
  while((!settled()||!refs[0].body.actor||!refs[2].body.actor)&&g.gameTimeMs()-start<4000)await new Promise(requestAnimationFrame);
  const returned=[0,2].map(i=>refs[i].body);
  return {reserved,count:w.vehiclePassengerCount(car),free:[0,1,2].map(i=>w.vehiclePassengerSeatIsFree(car,i)),
   replaced:[0,2].every((seat,i)=>w.pedInPassengerSeat(car,seat)===displaced[i]&&m.peds.entity(displaced[i])?.car===g.passengerCar),
   walking:returned.every(p=>crowd.hasPed(p)&&p.lastVehicle===g.passengerCar),
   same:returned.every((p,i)=>m.world.scriptPedCarried(p).driveScan===refs[i*2]),
   named:original>1&&m.peds.entity(original)===returned[0]&&!m.peds.rideOf(original),
   untouched:refs[1].body===before[1]&&refs[1].body.seat===1&&m.peds.handleOf(before[1])===undefined};
 });
 console.log('Replacement',JSON.stringify(result));
 expect(result).toEqual({reserved:[0,2],count:3,free:[false,false,false],replaced:true,walking:true,same:true,named:true,untouched:true});
});

for(const mode of ['park','animated','clipless']){
 const scripted=mode!=='park',label=scripted?`TASK_EVERYONE_LEAVE_CAR (${mode} driver)`:'parking without ped handles';
 test(`${label} brings the full traffic crew out under their original identities`,async({page})=>{
  test.setTimeout(90000);
  await stagePassengers(page,3);
  const result=await page.evaluate(async({scripted,clipless,getout})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),view=crowd.playerPedScanner;
   const car=g.passengerCar,vehicle=g.passengerHandle,driver=view.references.find((r:any)=>r?.body?.car===car&&r.body.seat==='driver');
   const refs=[driver,...g.passengerRefs],seats=refs.map(r=>r.body);
   // Withhold only the driver's exit clip. The same task and seat transfer run in both cases.
   const entry=g.carEntry(),slot=entry.slotFor;
   let driverClip='park',driverHandle:number|undefined;
   if(scripted)entry.slotFor=function(target:unknown,id:number){
    const found=slot.call(this,target,id);
    if(target===car&&id===getout){
     if(!found)throw Error('Missing source clip for the driver');
     driverClip=clipless?'clipless':'animated';
     // Without the clip, the seat can disappear before the opcode returns.
     driverHandle??=m.peds.handleOf(seats[0]);
     if(clipless)return;
    }
    return found;
   };
   let handles:(number|undefined)[];
   const deadline=g.gameTimeMs()+8000;
   try{
    if(scripted)w.givePedScriptedTask(-1,{kind:'everyoneLeaveCar',vehicle},0x0822);
    else g.traffic().onParked(car);
    handles=seats.map(p=>m.peds.handleOf(p));
    while(refs.some((r,i)=>r.body===seats[i])&&g.gameTimeMs()<deadline)await new Promise(requestAnimationFrame);
   }finally{entry.slotFor=slot;}
   if(scripted)handles[0]=driverHandle;
   const old=view.references;
   while(view.references===old&&g.gameTimeMs()<deadline+1000)await new Promise(requestAnimationFrame);
   return {driverClip,count:w.vehiclePassengerCount(vehicle),free:[0,1,2].map(i=>w.vehiclePassengerSeatIsFree(vehicle,i)),
    crew:refs.map((ref,i)=>{
     const p=ref.body,index=view.references.indexOf(ref);
     return {walk:p!==seats[i]&&crowd.hasPed(p),same:m.world.scriptPedCarried(p)?.driveScan===ref,
      projected:index>=0&&view.entities[index]===p,
      copies:view.references.filter((r:any)=>r?.body===p||r?.body===seats[i]).length,
      handle:scripted?(handles[i]??0)>1&&m.peds.entity(handles[i])===p&&!m.peds.rideOf(handles[i]):
       handles[i]===undefined&&m.peds.handleOf(p)===undefined};
    })};
  },{scripted,clipless:mode==='clipless',getout:VEHICLE_ANIM.getoutLHS});
  console.log('Crew exit',JSON.stringify(result));
  expect(result).toEqual({driverClip:mode,count:0,free:[true,true,true],crew:Array(4).fill({walk:true,same:true,projected:true,copies:1,handle:true})});
 });
}
