import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const swap of [true,false])
test(`05CA on a 522 when the passenger ${swap?'is replaced during the elbow':'has already begun getting off'}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({swap,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame),sim=g.sim;
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver'),rear=m.peds.createInCar(4,'WMYBU',id,0);
  const other=swap?m.peds.create(4,'MALE01',{x:2506,y:-1681,z:-100}):rear;
  await mount.clips.load(bike.assets.animGroup);
  const deadline=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!m.peds.entity(driver)||!m.peds.entity(rear)||!m.peds.entity(other)){
   if(g.gameTimeMs()>deadline)throw Error('Missing riders or bike');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,false);
  const driverActor=m.peds.entity(driver),rider=m.peds.entity(rear);
  w.setPedHealth(other,71);
  w.addArmourToPed(other,19);
  if(swap)w.setPedCantBeDraggedOut(other,true);
  else w.givePedScriptedTask(rear,{kind:'leaveCar',vehicle:id},leave);
  const door=mount.exitPoint(bike,'left',true,1,true);
  g.placePlayer(door.x,g.groundAt(door.x,door.z,door.y+4)+.025,door.z);
  await frame();
  if(!swap&&rider.bikeExit?.phase!=='getOff')throw Error('Expected 704 to own the rear door');
  const seat=()=>w.pedInPassengerSeat(id,0),status=()=>w.scriptTaskStatus(1,0x05ca);
  const step=mount.step;
  let elapsed=0,oldExit=rider.bikeExit,driverKept=true,clean=true,held=true;
  let elbowAt:number|undefined,swapAt:number|undefined,mountAt:number|undefined,unseatAt:number|undefined;
  let seatedAt:number|undefined,finishedAt:number|undefined,waited=false,occupiedDuringElbow=false,occupiedDuringMount=false;
  let getOff:string|undefined,jump:string|undefined;
  let actorPublished=false;
  mount.step=function(dt:number,...args:any[]){
   elapsed+=dt;
   const out=step.call(this,dt,...args);
   driverKept&&=!bike.occupied&&w.vehicleDriver(id)===driver&&m.peds.entity(driver)===driverActor;
   if(mount.phase==='pullout'){
    elbowAt??=elapsed;
    // The original BikeJacked task is waiting for the .3 s hit marker.
    // A replacement must not inherit that task or be set out before 811.
    if(swap&&swapAt===undefined&&mount.time>=.05&&rider.bikeExit?.phase==='jacked'&&seat()===rear){
     oldExit=rider.bikeExit;
     w.deletePed(rear);
     w.warpPedIntoCarAsPassenger(other,id,0);
     swapAt=elapsed;
    }
   }
   if(mount.phase==='mount'){
    mountAt??=elapsed;
    jump=mount.pose()?.clip;
    finishedAt??=elapsed+mount.clipFor().clip.duration-mount.time;
   }
   const actor=m.peds.entity(other),occupant=seat();
   if(swapAt!==undefined||!swap){
    if(occupant!==other)unseatAt??=elapsed;
    clean&&=actor?.bikeExit?.phase!=='jacked'&&!(actor?.down>0)&&!actor?.fallClip;
    if(swap){
     // 0432 and the ride update synchronously. The replacement model
     // arrives asynchronously, then has to stay protected through 807.
     actorPublished||=!!actor;
     const present=!!actor?.cantBeDraggedOut&&!actor.exitingSeat;
     if(mount.phase==='pullout'||mount.phase==='mount')
      held&&=occupant===other&&w.pedVehicle(other)===id&&(!actorPublished||present);
     if(mount.phase==='pullout'&&mount.time>.4)occupiedDuringElbow||=!!present;
     if(mount.phase==='mount'&&mount.time>.6)occupiedDuringMount||=!!present;
    }else if(oldExit?.phase==='getOff'){
     getOff=oldExit.pose()?.clip;
     held&&=occupant===other&&!mount.active;
     if(elapsed>.15&&status()!==7&&sim.playerCollider.isEnabled())waited=true;
    }
   }
   if(w.pedVehicle(1)===id)seatedAt??=elapsed;
   return out;
  };
  try{
   w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,seat:0,time:-1},0x05ca);
   while(elapsed<5&&(elapsed<3||status()!==7||!m.peds.entity(other)?.actor))await frame();
  }finally{mount.step=step;}
  const foot=m.peds.entity(other);
  return {driverKept,clean,held,elbowAt,swapAt,mountAt,unseatAt,seatedAt,finishedAt,waited,
   occupiedDuringElbow,occupiedDuringMount,getOff,jump,complete:status()===7&&!mount.active,
   exitCleared:oldExit?.active===false&&!rider.bikeExit,passenger:seat()===1&&w.pedVehicle(1)===id,
   count:w.vehiclePassengerCount(id),riding:g.render().nativeCharacter.snapshot().vehicleClip,
   onFoot:!!foot?.actor&&foot.collider.isEnabled()&&!m.peds.rideOf(other),health:w.pedHealth(other),
   armour:m.peds.armourOf(other),faults:g.state().subsystemFaults};
 },{swap,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log('Pillion handoff',swap,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({driverKept:true,clean:true,held:true,exitCleared:true,health:71,armour:19,
  onFoot:true,jump:'bikes_jumponr',complete:true,passenger:true,count:1,riding:'bikes_passenger',faults:[]});
 expect(result.seatedAt).toBeCloseTo(result.finishedAt!,2);
 if(swap){
  expect(result.swapAt!-result.elbowAt!).toBeLessThan(.3);
  expect(result).toMatchObject({occupiedDuringElbow:true,occupiedDuringMount:true});
  expect(result.unseatAt).toBe(result.seatedAt);
 }else{
  expect(result.waited).toBe(true);
  expect(result.getOff).toMatch(/^bikes_getoff/);
  expect(result.elbowAt).toBeUndefined();
  expect(result.mountAt).toBeGreaterThanOrEqual(result.unseatAt!);
 }
});
