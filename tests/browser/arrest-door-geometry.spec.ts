import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [seat,title] of [
 ['driver','CJ clears a late obstruction when pulled from the driver seat'],
 [1,'CJ clears a late obstruction when pulled through a missing rear door'],
 [0,'CJ lands on the right when pulled from a rotated Greenwood'],
] as const)test(title,async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({seat,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),sim=g.sim;
  const until=async(done:()=>boolean,ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(!done()&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  };
  const right=seat===0,id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},right?35:0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),owner=seat==='driver'?1:m.peds.createInCar(4,'MALE01',id,'driver');
  await entry.clips.load(car.animGroup);
  await until(()=>(owner===1||m.peds.entity(owner))&&car.canStepOut()&&car.wheelGround.some(Boolean),6000);
  w.freezeVehiclePosition(id,true);
  const board=()=>seat==='driver'?w.warpPedIntoCar(1,id):w.warpPedIntoCarAsPassenger(1,id,seat);
  board();
  w.setVehicleDoorLock(id,2);
  const door=entry.seatDoorPoint(car,'driver'),point=car.worldPoint({...door,x:door.x-.6});
  const officer=m.peds.create(6,'LAPD1',{x:point.x,y:-point.z,z:-100});
  await until(()=>!!m.peds.entity(officer),6000);
  const cop=m.peds.entity(officer);
  g.setWantedLevel(0);
  w.givePedWeapon(officer,3,1);
  w.givePedScriptedTask(officer,{kind:'arrestPed',target:1},arrest);
  await until(()=>cop.order?.refusedCar===car,6000);
  if(cop.order?.refusedCar!==car)throw Error('Expected a lock denial');
  w.setVehicleDoorLock(id,1);
  w.warpPedFromCarToCoord(1,2510,-1680,13.5);
  const start=g.gameTimeMs();
  await until(()=>g.gameTimeMs()>=start+150,1000);
  if(seat===1)w.popVehicleDoor(id,4,false);
  board();
  let opening=false;
  await until(()=>{
   opening||=cop.order?.door?.phase==='open';
   return entry.phase==='draggedOut';
  },15000);
  if(entry.phase!=='draggedOut'||w.pedVehicle(1)!==id||w.vehicleDriver(id)!==owner)throw Error('Expected a seated victim');
  const clip=entry.pose().clip,missing=car.doorMissing(4);
  // ped.ifp CAR_jackedLHS/RHS end keys. GETUP starts at (0,0). The APK
  // probes from the full door offset and places CJ relative to his own pose.
  const landing=(mult:number,probe=false)=>{
   const p=entry.seatDoorPoint(car,seat,mult);
   const x=right?2.275390625:-2.25,y=right?-.3896484375:-.8095703125;
   return car.worldPoint({x:p.x+(right&&probe?-x:x),y:p.y+y,z:p.z});
  };
  // Line-up stops following the car after 1.7 s. The last pose depends
  // on the side's clip duration, rounded to the preceding game tick.
  const base=landing(1.7/(right?206/60:174/60)),probe=landing(1,true);
  const wall=right?undefined:sim.world.createCollider(g.RAPIER.ColliderDesc.cuboid(.8,2,.8)
   .setTranslation((base.x+probe.x)/2,base.y,(base.z+probe.z)/2));
  if(wall&&(!wall.containsPoint(probe)||!wall.containsPoint(base)))throw Error('Obstruction misses the probe or landing');
  // Sample inside the release tick, before the character controller can
  // resolve an initial penetration and disguise an invalid set-out.
  const step=entry.step;
  let released:{x:number;y:number;z:number;heading:number;collision:boolean}|undefined;
  entry.step=(dt:number,input:unknown)=>{
   const was=entry.phase==='draggedOut',motion=step.call(entry,dt,input);
   if(was&&entry.phase!=='draggedOut')released={...sim.player.position,heading:sim.player.heading,collision:sim.playerCollider.isEnabled()};
   return motion;
  };
  await until(()=>!!released,5000);
  entry.step=step;
  if(!released)throw Error('No victim release');
  return {clip,missing,opening,base,probe,released,heading:car.heading(),inside:!!wall?.containsPoint(released),
   offset:Math.hypot(released.x-base.x,released.z-base.z),driver:w.vehicleDriver(id),owner,out:w.pedVehicle(1)!==id};
 },{seat,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('door geometry',seat,JSON.stringify(result));
 expect(result).toMatchObject({clip:seat===0?'car_jackedrhs':'car_jackedlhs',released:{collision:true},out:true});
 if(seat===1)expect(result).toMatchObject({missing:true,opening:false});
 if(seat!=='driver')expect(result.driver).toBe(result.owner);
 if(seat===0){
  expect(Math.abs(Math.sin(result.heading))).toBeGreaterThan(.3);
  expect(result.released.heading).toBeCloseTo(result.heading,3);
  expect(result.offset).toBeLessThan(.02);
 }else{
  expect(result.inside).toBe(false);
  expect(result.offset).toBeGreaterThan(.7);
 }
});
