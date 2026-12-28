import {expect,test} from '@playwright/test';
import {publishPassengers} from './trafficPassengers';

const families={index:1,model:'fam1'};
for(const {name,modelId,draws,seats,gang} of [
 {name:'a Taxi skips the front seat without making up the lost fare',modelId:420,draws:3,seats:[1,2]},
 {name:'a Taxi with one successful draw carries no fares',modelId:420,draws:1,seats:[]},
 {name:'a Cabbie attempts the first rear seat after skipping the front',modelId:438,draws:2,seats:[1]},
 {name:'a Stretch keeps its front passenger seat free',modelId:409,draws:3,seats:[1,2]},
 {name:'a Pony caps three successful draws at one passenger',modelId:413,draws:3,seats:[0]},
 // cargrp.dat lists the Greenwood in the Families pool. Keep a single resident
 // choice so that all four CPeds necessarily share a model.
 {name:'a Families Greenwood may repeat its driver in every passenger seat',modelId:492,draws:3,seats:[0,1,2],gang:families},
])test(name,async({page})=>{
 test.setTimeout(90000);
 const initial=await publishPassengers(page,draws,{modelId,gang});
 const slots=[0,1,2];
 expect(initial).toMatchObject({draws:3,capacity:3,count:seats.length,seats,driver:1,passive:true,
  free:slots.map(i=>!seats.includes(i)),held:slots.map(i=>seats.includes(i))});
 if(gang)expect(initial.models).toEqual(Array(4).fill(gang.model));
 else expect(new Set(initial.models).size).toBe(seats.length+1);

 await page.waitForFunction(()=>{
  const g=(window as any).__game,body=g.passengerCar.car.body;
  return g.passengerRefs.every(({body:rider}:any)=>g.occupants().hitSpheresOf(`script:${body.handle}:${rider.seat}`)?.length);
 },undefined,{timeout:10000});
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=g.passengerCar,h=g.passengerHandle;
  const handles=[0,1,2].map(i=>w.pedInPassengerSeat(h,i));
  const passengers=g.passengerRefs.map(({body:rider}:any)=>{
   const i=rider.seat,key=`script:${car.car.body.handle}:${i}`;
   return {same:m.peds.entity(handles[i])===rider,seat:m.peds.rideOf(handles[i])?.seat,type:rider.pedType,
    distance:g.occupants().positionOf(key).distanceTo(car.worldPoint(car.seatPosition(i)))};
  });
  return {handles,distinct:new Set(handles.filter(h=>h>1)).size,
   passengers,count:w.vehiclePassengerCount(h)};
 });
 expect(result).toMatchObject({distinct:seats.length,count:seats.length});
 for(const i of slots)if(!seats.includes(i))expect(result.handles[i]).toBe(-1);
 for(const [i,p] of result.passengers.entries()){
  expect(p).toMatchObject({same:true,seat:seats[i]});
  expect(p.distance).toBeLessThan(.01);
  if(gang)expect(p.type).toBe('GANG2');
 }
});

for(const modelId of [431,437,400])test(`model ${modelId} assigns the right slot after rejecting the first passenger`,async({page})=>{
 test.setTimeout(90000);
 const car=await publishPassengers(page,2,{modelId,duplicateFirst:true});
 const bus=modelId!==400;
 expect(car).toMatchObject({capacity:bus?8:3,draws:bus?8:3,driver:1,passive:true,count:1,
  seats:[bus?0:1],free:[!bus,bus,true],held:[bus,!bus,false]});
});
