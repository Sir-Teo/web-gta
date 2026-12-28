import {expect,test} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {boardStreetRecruits} from './seatedGroup';

for(const scenario of ['remove seated','remove on foot','mission member first'] as const)
test(`GET_GROUP_MEMBER keeps both street recruits through a ride (${scenario})`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {mission,offset,start,boarded,handles,vehicle}=await boardStreetRecruits(page,{
  missionFirst:scenario==='mission member first',waitForSweep:scenario==='remove on foot',
 });
 const inspect=()=>page.evaluate(({handles,vehicle})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  return {slots:[0,1,2].map(i=>w.groupMember(group,i)),size:w.groupSize(group).members,
   followers:w.pedFollowerCount(1),protected:m.playerGroup.countFollowers(),
   members:handles.map(h=>w.pedIsInGroup(h,group)),exists:handles.map(h=>w.pedExists(h)),
   health:handles.map(h=>w.pedHealth(h)),cars:handles.map(h=>w.pedVehicle(h)??-1),
   seats:[0,1].map(i=>w.pedInPassengerSeat(vehicle,i)),sitting:handles.map(h=>w.pedIsSittingInCar(h,vehicle)),
   passengers:w.vehiclePassengerCount(vehicle),seatedFollowers:g.carEntry().recruitedPassengers().length};
 },{handles,vehicle});
 const slots=(front:number,rear:number)=>mission===undefined?[front,rear,-1]:[mission,front,rear];
 const riding={slots:slots(boarded.front,boarded.rear),size:2+offset,followers:2+offset,protected:offset,
  members:[true,true],exists:[true,true],health:[81,67],cars:[vehicle,vehicle],seats:handles,sitting:[true,true],passengers:2,seatedFollowers:2};
 expect(await inspect()).toEqual(riding);
 // GET_CHAR_COORDINATES resolves the vehicle origin for a seated character.
 expect(await page.evaluate(({handles,vehicle})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,q=w.vehiclePosition(vehicle);
  return handles.every(h=>{const p=w.pedPosition(h);return Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<.01;});
 },{handles,vehicle})).toBe(true);
 const remove=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.removePedFromGroup(h),start.first);
 const remaining={slots:slots(-1,boarded.rear),members:[false,true],size:1+offset,followers:1+offset};
 // Changing the previously unknown passenger's health must affect the
 // actual occupant and the pedestrian who steps out of the car.
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setPedHealth(h,51),boarded.rear);
 const wounded={...riding,health:[81,51]};
 if(scenario!=='remove on foot'){
  await remove();
  expect(await inspect()).toEqual({...wounded,...remaining,seatedFollowers:1});
  if(mission!==undefined){
   await page.evaluate(h=>{
    const w=(window as any).__game.missionForProfiling().runtime.world;
    w.setGroupMember(w.getPlayerGroup(),h);
   },start.first);
   expect(await inspect()).toEqual(wounded);
  }
 }
 await page.keyboard.press('KeyF');
 await page.waitForFunction(ids=>{
  const g=(window as any).__game;
  return !g.carEntry().active&&ids.every(id=>g.pedestrians().people.some((p:Pedestrian)=>p.id===id));
 },start.ids,{timeout:15000});
 expect(await page.evaluate(handles=>{
  const m=(window as any).__game.missionForProfiling();
  return handles.map(h=>m.peds.entity(h)?.id);
 },handles)).toEqual(start.ids);
 const walking={...wounded,cars:[-1,-1],seats:[-1,-1],sitting:[false,false],passengers:0,seatedFollowers:0};
 if(scenario!=='remove seated'){
  expect(await inspect()).toEqual(walking);
  await remove();
 }
 expect(await inspect()).toEqual({...walking,...remaining});
 await page.evaluate(()=>(window as any).__game.pedestrians().disbandGroup());
 expect(await inspect()).toEqual({...walking,slots:slots(-1,-1),members:[false,false],size:offset,followers:offset});
 expect(errors).toEqual([]);
});
