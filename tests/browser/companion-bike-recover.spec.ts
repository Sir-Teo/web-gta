import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('Smoke walks back to the moved NRG and restarts his jump-on after a knockdown',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const wait=async(done:()=>boolean,label:string)=>{
   const end=g.gameTimeMs()+10000;
   while(!done()){
    if(g.gameTimeMs()>end)throw Error('Timed out waiting for '+label);
    await new Promise(requestAnimationFrame);
   }
  };
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  const ped=m.peds.create(24,'SMOKE',{x:2498,y:-1680,z:-100});
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id);
  await wait(()=>bike.body.isEnabled()&&m.peds.entity(ped)?.actor.player.grounded,'actor and bike');
  const walker=m.peds.entity(ped),entry=()=>walker.order?.bikeEntry;
  const reserved=()=>crowd.bikeEntryInUse(bike,'driver');
  const clip=()=>walker.view.snapshot().vehicleClip;
  const seated=()=>w.pedVehicle(ped)===id&&w.vehicleDriver(id)===ped;
  w.givePedScriptedTask(ped,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
  await wait(()=>entry()?.phase==='mount'&&entry().time>=entry().clip.clip.duration/2&&walker.view.inVehiclePose,'half of the first jump-on');
  const first=entry(),before={clip:clip(),time:first.time,reserved:reserved(),seat:!!m.peds.rideOf(ped)};
  crowd.hit(walker,-1,1,2,'ko_skid_front',1000);
  if(!(walker.down>0))throw Error('Knockdown did not start');
  const from=bike.body.translation();
  bike.place({...from,z:from.z-5},bike.body.rotation());
  const observe=g.gameTimeMs()+250;
  await wait(()=>g.gameTimeMs()>=observe,'fall animation');
  const down={fallen:walker.down>0,entry:!!entry(),clip:clip(),reserved:reserved(),seat:!!m.peds.rideOf(ped),
   order:walker.order?.kind,moved:from.z-bike.body.translation().z};
  await wait(()=>walker.down===0,'standing up');
  const position=()=>walker.actor.player.position,origin={...position()};
  const travel=()=>Math.hypot(position().x-origin.x,position().z-origin.z);
  let walking=false,restart:{fresh:boolean;time:number;distance:number;clip:string;reserved:boolean;seat:boolean}|undefined;
  await wait(()=>{
   if(seated())return true;
   if(!entry()&&walker.order?.kind==='enterCar'&&travel()>2&&travel()<4)walking=true;
   if(entry()?.phase==='mount'&&walker.view.inVehiclePose)restart??={fresh:entry()!==first,time:entry().time,
    distance:travel(),clip:clip(),reserved:reserved(),seat:!!m.peds.rideOf(ped)};
   return false;
  },'driver seat after recovery');
  return {before,down,walking,restart,driver:w.vehicleDriver(id)===ped,reserved:reserved(),faults:g.state().subsystemFaults};
 });
 console.log('Bike entry recovery',JSON.stringify(result));
 expect(result.before).toMatchObject({clip:expect.stringMatching(/^bikes_jumpon/),reserved:true,seat:false});
 expect(result.down).toMatchObject({fallen:true,entry:false,clip:null,reserved:false,seat:false,order:'enterCar'});
 expect(result.down.moved).toBeCloseTo(5,1);
 expect(result.walking).toBe(true);
 expect(result.restart).toMatchObject({fresh:true,clip:expect.stringMatching(/^bikes_jumpon/),reserved:true,seat:false});
 expect(result.restart!.distance).toBeGreaterThan(4);
 expect(result.restart!.time).toBeLessThan(.25);
 expect(result).toMatchObject({driver:true,reserved:false,faults:[]});
 expect(errors).toEqual([]);
});
