import {expect,test} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {boardStreetRecruits} from './seatedGroup';

for(const command of ['CREATE_CHAR_AS_PASSENGER','CREATE_RANDOM_CHAR_AS_PASSENGER'] as const)
test(`${command} picks a free seat and displaces only a passenger who is staying`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {start,boarded,handles,vehicle}=await boardStreetRecruits(page);
 const {front,rear}=boarded;
 const create=async(seat:number,exiting=false)=>{
  const created=await page.evaluate(({command,vehicle,seat,exiting})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   if(exiting){
    // Trigger the exit without advancing past the rear passenger's departure timer.
    const entry=g.carEntry();
    entry.abandon();entry.stepPassengers(1/60);
   }
   const h=command==='CREATE_CHAR_AS_PASSENGER'?w.createCharInsideCar(vehicle,4,7,seat):w.createRandomCharInCar(vehicle,seat);
   return {handle:h as number,seats:[0,1,2].map(i=>w.pedInPassengerSeat(vehicle,i)),count:w.vehiclePassengerCount(vehicle)};
  },{command,vehicle,seat,exiting});
  expect(created.handle).toBeGreaterThan(1);
  await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.settledFor(h),created.handle,{timeout:15000});
  return created;
 };
 const inspect=()=>page.evaluate(({vehicle,handles,ids})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const walking=g.pedestrians().people.filter((p:Pedestrian)=>ids.includes(p.id));
  return {driver:w.pedVehicle(1)??-1,seats:[0,1,2].map(i=>w.pedInPassengerSeat(vehicle,i)),
   count:w.vehiclePassengerCount(vehicle),group:[0,1].map(i=>w.groupMember(group,i)),members:w.groupSize(group).members,
   health:handles.map(h=>w.pedHealth(h)),identity:handles.map(h=>{
    const p=m.peds.entity(h);
    return p?.streetPassenger?.keep.id??p?.id;
   }),walking:walking.map((p:Pedestrian)=>p.id).sort((a:number,b:number)=>a-b),
   crew:g.carEntry().recruitedPassengers().map((p:{seat:number})=>p.seat)};
 },{vehicle,handles,ids:start.ids});
 const same={group:handles,members:2,health:[81,67],identity:start.ids};
 // ARM64 AddPassenger(CPed*) scans up to m_nMaxPassengers. Reserve the last
 // free seat first so a displaced follower cannot simply board again.
 const automatic=await create(-1);
 const last=automatic.handle;
 expect(automatic.seats).toEqual([front,rear,last]);
 expect(automatic.count).toBe(3);
 expect(await inspect()).toEqual({...same,driver:vehicle,seats:[front,rear,last],count:3,walking:[],crew:[1,2]});
 const full=await create(-1);
 expect(full.seats).toEqual([front,rear,last]);
 expect(full.count).toBe(3);

 const explicit=await create(0);
 const replacement=explicit.handle;
 expect(explicit.seats).toEqual([replacement,rear,last]);
 expect(explicit.count).toBe(3);
 await page.waitForFunction(({front,id})=>(window as any).__game.missionForProfiling().peds.entity(front)?.id===id,
  {front,id:start.ids[0]},{timeout:15000});
 expect(await inspect()).toEqual({...same,driver:vehicle,seats:[replacement,rear,last],count:3,walking:[start.ids[0]],crew:[2]});

 // ARM64 ProcessPed skips the forced exit for an occupant already leaving.
 // AddPassenger(CPed*,slot) then fails, but both commands still return the new ped.
 const blocked=await create(1,true);
 expect(blocked.seats).toEqual([replacement,rear,last]);
 expect(blocked.count).toBe(3);
 const created=[last,full.handle,replacement,blocked.handle];
 expect(new Set([...handles,...created]).size).toBe(6);
 expect(await page.evaluate(created=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return created.map(h=>({exists:w.pedExists(h),car:w.pedVehicle(h),handle:m.peds.handleOf(m.peds.entity(h))}));
 },created)).toEqual(created.map(handle=>({exists:true,car:vehicle,handle})));
 await page.waitForFunction(({rear,id})=>(window as any).__game.missionForProfiling().peds.entity(rear)?.id===id,
  {rear,id:start.ids[1]},{timeout:15000});
 expect(await inspect()).toEqual({...same,driver:-1,seats:[replacement,-1,last],count:2,walking:[...start.ids].sort((a,b)=>a-b),crew:[]});
 expect(errors).toEqual([]);
});
