import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const role of ['driver','passenger'] as const)test(`DELETE_CAR restores CJ's saved weapon during a ${role} pull-out`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({role,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const until=async(check:()=>boolean,what:string)=>{
   const end=g.gameTimeMs()+10000;
   while(!check()&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
   if(!check())throw Error('Timed out waiting for '+what);
  };
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),driver=role==='passenger'?m.peds.createInCar(4,'MALE01',id,'driver'):1;
  await entry.clips.load(car.animGroup);
  await until(()=>car.canStepOut()&&car.wheelGround.some(Boolean)&&(driver===1||w.vehicleDriver(id)===driver),'a stopped Greenwood');
  m.runtime.game.playerInfo.canDoDriveBy=true;
  w.givePedWeapon(1,22,45);
  w.givePedWeapon(1,32,60);
  w.givePedWeapon(1,31,120);
  w.setPedCurrentWeapon(1,31);
  const weapon=()=>w.pedActiveWeapon(1).type,original=weapon();
  if(role==='passenger')w.warpPedIntoCarAsPassenger(1,id,1);
  else w.warpPedIntoCar(1,id);
  w.setVehicleDoorLock(id,2);
  const point=car.worldPoint(entry.seatDoorPoint(car,'driver'));
  const actor=m.peds.create(6,'LAPD1',{x:point.x-.6,y:-point.z,z:-100});
  await until(()=>!!m.peds.entity(actor),'the officer');
  const cop=m.peds.entity(actor);
  g.setWantedLevel(0);
  w.givePedWeapon(actor,3,1);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target:1},arrest);
  await until(()=>cop.order?.refusedCar===car,'the lock refusal');
  w.setVehicleDoorLock(id,1);
  await until(()=>entry.phase==='draggedOut'&&entry.time>0,'the paired pull-out');
  w.setPedCurrentWeapon(1,22);
  const before={clip:entry.pose()?.clip,weapon:weapon(),riding:w.pedVehicle(1)===id,collision:g.sim.playerCollider.isEnabled()};
  const sample=()=>({weapon:weapon(),riding:w.pedVehicle(1)!==undefined,active:entry.active,collision:g.sim.playerCollider.isEnabled()});
  const deadline=g.gameTimeMs()+entry.clipFor().clip.duration*1000+100;
  // Read on this same script tick, before the normal weapon update can
  // notice an empty seat. A deferred pistol choice must not win either.
  w.deleteVehicle(id);
  const immediate=sample();
  w.deletePed(actor);
  await until(()=>g.gameTimeMs()>=deadline,'the interrupted clip deadline');
  return {original,before,immediate,after:sample(),down:g.sim.knockdown>0,errors:g.state().subsystemFaults};
 },{role,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('DELETE_CAR',role,JSON.stringify(result));
 expect(result.original).toBe(31);
 expect(result.before).toMatchObject({weapon:32,riding:true,collision:false,clip:expect.stringMatching(/jacked.*lhs/i)});
 expect(result.immediate).toEqual({weapon:31,riding:false,active:false,collision:true});
 expect(result.after).toEqual(result.immediate);
 expect(result.down).toBe(false);
 expect(result.errors).toEqual([]);
 expect(errors).toEqual([]);
});
