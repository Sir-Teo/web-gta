import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// 0x634b2c checks the destination's CFire before 0x634c4c can start
// LeaveCar in the original vehicle. Exercise both fire sources.
for(const passenger of [false,true])test((passenger?'05CA':'05CB')+' keeps a seated NPC in the original car when the destination is burning',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async passenger=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,weapons=g.weapons();
  const frame=()=>new Promise(requestAnimationFrame);
  const ids=[2501,2493].map(x=>m.vehicles.create(492,{x,y:-1680,z:-100},0));
  await Promise.all(ids.map(id=>m.vehicles.whenSettled(id)));
  const [a,b]=ids,[original,destination]=ids.map(id=>m.vehicles.entity(id));
  const occupant=m.peds.createInCar(4,'MALE01',a,passenger?0:'driver');
  const seat=()=>passenger?w.pedInPassengerSeat(a,0):w.vehicleDriver(a);
  const end=g.gameTimeMs()+8000;
  while(seat()!==occupant||!m.peds.entity(occupant)||!w.pedIsSittingInCar(occupant,a)||
   [original,destination].some(car=>!car.car.body.isEnabled()||!car.canStepOut()||m.world.scriptVehicleWaitingForCollision(car))){
   if(g.gameTimeMs()>end)throw Error('Greenwoods or seated actor did not settle');
   await frame();
  }
  ids.forEach(id=>w.freezeVehiclePosition(id,true));
  const rider=m.peds.entity(occupant),op=passenger?0x05ca:0x05cb;
  if(passenger){
   const p=destination.car.body.translation();
   weapons.fires.startFireOn({kind:'vehicle',key:destination},{x:p.x,y:-p.z,z:p.y},3000,0,{nowMs:weapons.nowMs,random:Math.random});
  }else w.startVehicleFire(b);
  // The script fire has not yet been mirrored to the live fire pool.
  w.givePedScriptedTask(occupant,passenger?{kind:'enterCarAsPassenger',vehicle:b,seat:0,time:-1}:
   {kind:'enterCarAsDriver',vehicle:b,time:-1},op);
  let retained=true,empty=true,active=false,unlit=true;
  const start=g.gameTimeMs();
  do{
   retained&&=seat()===occupant&&m.peds.entity(occupant)===rider&&!rider.exitingSeat&&
    w.pedVehicle(occupant)===a&&w.pedIsSittingInCar(occupant,a);
   empty&&=w.vehicleDriver(b)===-1&&w.vehiclePassengerCount(b)===0;
   active||=weapons.fires.fireOn(destination)?.script===!passenger;
   unlit&&=!weapons.fires.fireOn(original);
   await frame();
  }while(g.gameTimeMs()-start<1500);
  return {retained,empty,active,unlit,status:w.scriptTaskStatus(occupant,op),
   seated:m.peds.entity(occupant)===rider&&seat()===occupant&&w.pedIsSittingInCar(occupant,a),
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },passenger);
 console.log('NPC transfer to burning vehicle',passenger?'05CA':'05CB',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toEqual({retained:true,empty:true,active:true,unlit:true,status:7,seated:true,faults:[]});
});
