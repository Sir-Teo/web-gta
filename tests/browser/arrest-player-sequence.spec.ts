import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const driver of [true,false])test(`a sequence beginning with ${driver?'072A':'072B'} waits for CJ’s pullout`,async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({driver,perform,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const until=async(done:()=>boolean,ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(!done()&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  };
  const from=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0),to=m.vehicles.create(492,{x:2490,y:-1680,z:-100},0);
  await Promise.all([m.vehicles.whenSettled(from),m.vehicles.whenSettled(to)]);
  const car=m.vehicles.entity(from),owner=m.peds.createInCar(4,'MALE01',from,'driver');
  await entry.clips.load(car.animGroup);
  await until(()=>m.peds.entity(owner)&&car.canStepOut()&&car.wheelGround.some(Boolean),6000);
  if(w.vehicleDriver(from)!==owner||!car.canStepOut())throw Error('Missing parked car or driver');
  w.warpPedIntoCarAsPassenger(1,from,1);
  w.setVehicleDoorLock(from,2);
  const point=car.worldPoint(entry.seatDoorPoint(car,'driver'));
  const officer=m.peds.create(6,'LAPD1',{x:point.x-.6,y:-point.z,z:-100});
  await until(()=>!!m.peds.entity(officer),6000);
  const cop=m.peds.entity(officer);
  g.setWantedLevel(0);
  w.givePedWeapon(officer,3,1);
  w.givePedScriptedTask(officer,{kind:'arrestPed',target:1},arrest);
  await until(()=>cop.order?.refusedCar===car,6000);
  if(cop.order?.refusedCar!==car)throw Error('Expected a lock denial');
  w.setVehicleDoorLock(from,1);
  w.warpPedFromCarToCoord(1,2510,-1680,13.5);
  const start=g.gameTimeMs();
  await until(()=>g.gameTimeMs()>=start+150,1000);
  w.warpPedIntoCarAsPassenger(1,from,1);
  await until(()=>entry.phase==='draggedOut',8000);
  const held=()=>entry.phase==='draggedOut'&&w.pedVehicle(1)===from&&w.pedInPassengerSeat(from,1)===1;
  if(!held())throw Error('Expected CJ still in the rear seat while playing the jacked clip');
  const clip=entry.pose().clip,duration=entry.clipFor().clip.duration;
  const installed=()=>w.pedVehicle(1)===to&&(driver?w.vehicleDriver(to)===1:w.pedInPassengerSeat(to,0)===1);
  // No preceding seat command. The sequence goes straight to PlayerScriptTasks.
  w.givePedSequence(1,[{kind:'warpIntoCar',vehicle:to,seat:driver?'driver':0}],false,perform);
  const issued=held();
  let ticks=0,retained=true,release=-1,followup=0,doorReleasedAt=0;
  const step=entry.step;
  entry.step=(dt:number,input:unknown)=>{
   // The opener's WaitUntilPedIsOutCar observes the set-out on its
   // next control tick. Measure fixed steps, independent of rendering.
   if(release>=0&&!doorReleasedAt){
    followup++;
    if(!entry.isSeatDoorInUse(car,1))doorReleasedAt=followup;
   }
   if(entry.phase!=='draggedOut')return step.call(entry,dt,input);
   ticks++;retained&&=held()&&!installed();
   const time=entry.time+dt,motion=step.call(entry,dt,input);
   if(!held())release=time;
   return motion;
  };
  await until(()=>installed()&&w.scriptTaskStatus(1,perform)===7&&(release<0||doorReleasedAt>0||followup>=2),duration*1000+1000);
  entry.step=step;
  return {clip,duration,issued,ticks,retained,release,doorReleasedAt,installed:installed(),status:w.scriptTaskStatus(1,perform),
   originalDriver:w.vehicleDriver(from)===owner,released:w.pedInPassengerSeat(from,1)===-1,
   busy:entry.isSeatDoorInUse(car,1),collision:g.sim.playerCollider.isEnabled()};
 },{driver,perform:scmOpcode('PERFORM_SEQUENCE_TASK'),arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('pullout sequence',driver,JSON.stringify(result));
 expect(result).toMatchObject({clip:'car_jackedlhs',issued:true,retained:true,originalDriver:true});
 expect(result.release).toBeGreaterThanOrEqual(result.duration);
 expect(result.release).toBeLessThan(result.duration+1/60);
 expect(result.ticks).toBeGreaterThan(1);
 expect([1,2]).toContain(result.doorReleasedAt);
 expect(result).toMatchObject({installed:true,status:7,released:true,busy:false,collision:false});
});
