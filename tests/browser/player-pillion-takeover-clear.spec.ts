import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const action of ['clear','immediate clear','delete'] as const)
test(`05CA ${action} before the occupied pillion reacts to the elbow`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async action=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame),sim=g.sim,cj=g.render().nativeCharacter;
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver'),rear=m.peds.createInCar(4,'WMYBU',id,0);
  await mount.clips.load(bike.assets.animGroup);
  const deadline=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!m.peds.entity(driver)||!m.peds.entity(rear)){
   if(g.gameTimeMs()>deadline)throw Error('Missing script riders');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  const door=mount.exitPoint(bike,'left',true,1,true);
  g.placePlayer(door.x,g.groundAt(door.x,door.z,door.y+4)+.025,door.z);
  await frame();
  const original=m.peds.entity(driver),victim=m.peds.entity(rear);
  w.setPlayerControl(0,false);
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,seat:0,time:-1},0x05ca);
  while(mount.phase!=='pullout'||mount.time<.05){
   if(g.gameTimeMs()>deadline)throw Error('Missing 820 pullout');
   await frame();
  }
  const player=()=>({phase:mount.phase??null,pinned:mount.pinned,collider:sim.playerCollider.isEnabled(),
   reserved:mount.reservesEntry(bike,0),seated:w.pedVehicle(1)===id});
  const exit=victim.bikeExit;
  const before={...player(),time:mount.time,elbow:mount.pose()?.clip,exit:exit?.phase,
   held:w.pedInPassengerSeat(id,0)===rear&&exit?.pose()===undefined};
  if(action==='clear')w.clearPedTasks(1);
  if(action==='immediate clear')w.clearPedTasksImmediately(1);
  if(action==='delete')w.deleteVehicle(id);
  const after=player();
  let elapsed=0,end:number|undefined,hitAt:number|undefined,fall:string|undefined;
  let jumpOn=false,boarded=false,driverKept=true,heldForHit=false;
  // Scripted 826 runs before CJ's mount each tick. An immediate clear
  // removes its opener, so it must start the hit on the very next tick.
  const step=mount.step;
  mount.step=function(dt:number,...args:any[]){
   elapsed+=dt;
   const pulling=mount.phase==='pullout',until=mount.time+dt;
   const out=step.call(this,dt,...args);
   if(pulling&&mount.phase!=='pullout')end=until;
   if(exit?.pose()?.clip==='bikes_hit'){
    hitAt??=elapsed;
    heldForHit=w.pedInPassengerSeat(id,0)===rear;
   }
   if(!bike.disposed)driverKept&&=!bike.occupied&&w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original;
   const ped=m.peds.entity(rear);
   if(ped?.down>0)fall=ped.fallClip;
   jumpOn||=mount.phase==='mount';
   boarded||=w.pedVehicle(1)===id;
   return out;
  };
  try{
   // Observe beyond both full clips, including callbacks that would
   // otherwise re-seat CJ or start a second fall after cancellation.
   while(elapsed<2.5)await frame();
  }finally{mount.step=step;}
  return {before,after,end,hitAt,heldForHit,fall,jumpOn,boarded,driverKept,disposed:bike.disposed,
   done:w.scriptTaskStatus(1,0x05ca)===7,final:player(),pose:cj.snapshot().vehicleClip,
   clean:!mount.bike&&!exit?.active&&!victim.bikeExit&&!victim.exitingSeat,
   victimReleased:m.peds.rideOf(rear)===undefined,driverReleased:m.peds.rideOf(driver)===undefined,
   seat:bike.disposed?null:w.pedInPassengerSeat(id,0),faults:g.state().subsystemFaults};
 },action);
 console.log('Pillion interrupt',action,JSON.stringify(result));
 expect(errors).toEqual([]);
 const pulling={phase:'pullout',pinned:true,reserved:true,collider:false,seated:false};
 const free={phase:null,pinned:false,reserved:false,collider:true,seated:false};
 const finish=action==='clear';
 expect(result.before).toMatchObject({...pulling,elbow:'bike_elbowl',exit:'jacked',held:true});
 expect(result.before.time).toBeLessThan(.3);
 expect(result.after).toEqual(finish?pulling:free);
 expect(result).toMatchObject({done:true,clean:true,disposed:action==='delete',victimReleased:true,
  driverReleased:action==='delete',driverKept:true,jumpOn:finish,boarded:finish,pose:finish?'bikes_passenger':null,
  final:{...free,seated:finish,collider:!finish},seat:action==='delete'?null:finish?1:-1,faults:[]});
 if(action==='delete'){
  expect(result.hitAt).toBeUndefined();
  expect(result.fall).toBeUndefined();
 }else{
  expect(result).toMatchObject({heldForHit:true,fall:'bike_fall_off'});
  if(finish){
   expect(result.before.time+result.hitAt!).toBeCloseTo(.3,1);
   expect(result.end).toBeCloseTo(58/60,2);
  }else expect(result.hitAt).toBeCloseTo(1/60,4);
 }
});
