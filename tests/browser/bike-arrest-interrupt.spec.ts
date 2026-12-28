import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('replacing a pillion during the arrest elbow cancels only that rider’s pending hit',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({arrest,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const wait=async(check:()=>boolean,label:string)=>{
   const end=g.gameTimeMs()+6500;
   while(!check()&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
   if(!check())throw Error('Timed out waiting for '+label);
  };
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),p=bike.body.translation(),x=p.x-2;
  w.freezeVehiclePosition(id,true);
  await mount.clips.load(bike.assets.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',id,'driver'),rear=m.peds.createInCar(4,'WMYBU',id,0);
  const other=m.peds.create(4,'MALE01',{x:p.x+5,y:-p.z,z:g.groundAt(p.x+5,p.z,p.y+5)});
  const officer=m.peds.create(6,'LAPD1',{x,y:-p.z,z:g.groundAt(x,p.z,p.y+5)});
  const seat=()=>w.pedInPassengerSeat(id,0),busy=()=>m.world.scriptVehicleExitDoor(bike,0).busy;
  await wait(()=>[officer,other,driver,rear].every(h=>!!m.peds.entity(h))&&seat()===rear&&w.vehicleDriver(id)===driver,'both riders and the officer');
  const cop=m.peds.entity(officer),original=m.peds.entity(rear);
  g.setWantedLevel(0);
  w.setPedHealth(other,71);
  w.givePedScriptedTask(officer,{kind:'arrestPed',target:driver},arrest);
  // Sample fixed steps so a slow browser frame cannot skip the elbow delay.
  const step=mount.step;
  let before:{time:number;clip:string;phase?:string;waiting:boolean;held:boolean}|undefined;
  let exit:typeof mount,swapAt:number|undefined,driverAt:number|undefined;
  mount.step=function(...args:any[]){
   const value=step.apply(this,args),opener=cop.order?.bike;
   if(!before&&opener?.phase==='pullout'&&opener.time>=.05){
    exit=original.bikeExit;
    before={time:opener.time,clip:cop.view.reactionName,phase:exit?.phase,waiting:!exit?.pose(),held:seat()===rear};
    w.deletePed(rear);
    w.warpPedIntoCarAsPassenger(other,id,0);
   }
   if(before&&swapAt===undefined&&seat()===other)swapAt=opener?.time;
   if(before&&driverAt===undefined&&w.vehicleDriver(id)!==driver)driverAt=opener?.time;
   return value;
  };
  try{
   await wait(()=>!!before&&m.peds.entity(driver)?.fallClip==='bike_fall_off'&&cop.order?.bike?.phase!=='pullout','completed driver pullout');
  }finally{mount.step=step;}
  const rider=m.peds.entity(other);
  const after={removed:!m.peds.entity(rear),active:exit?.active,oldBound:!!original.bikeExit,busy:busy(),
   seated:seat()===other&&w.pedVehicle(other)===id&&w.pedIsSittingInCar(other,id),health:w.pedHealth(other),
   exiting:!!(rider?.exitingSeat||rider?.bikeExit)};
  w.givePedScriptedTask(other,{kind:'leaveCar',vehicle:id},leave);
  await wait(()=>!!m.peds.entity(other)?.actor&&seat()===-1,'replacement leaving the pillion seat');
  return {before,swapAt,driverAt,after,free:!busy(),faults:g.state().subsystemFaults};
 },{arrest:scmOpcode('TASK_CHAR_ARREST_CHAR'),leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log('Bike arrest interruption',JSON.stringify(result));
 expect(result.before).toMatchObject({clip:'bike_elbowl',phase:'jacked',waiting:true,held:true});
 expect(result.swapAt).toBeLessThan(.3);
 expect(result.driverAt).toBeGreaterThan(.3);
 expect(result.after).toEqual({removed:true,active:false,oldBound:false,busy:false,seated:true,health:71,exiting:false});
 expect(result.free).toBe(true);
 expect(result.faults).toEqual([]);
 expect(errors).toEqual([]);
});
