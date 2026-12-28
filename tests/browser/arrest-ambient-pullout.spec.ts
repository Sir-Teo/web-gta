import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a pursuit officer retries an unlocked car at CJ’s rear passenger door without a reboard',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),crowd=g.pedestrians();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  await entry.clips.load(car.animGroup);
  const ready=g.gameTimeMs()+6000;
  while((!m.peds.entity(driver)||!car.canStepOut()||!car.wheelGround.some(Boolean))&&g.gameTimeMs()<ready)await frame();
  const body=m.peds.entity(driver);
  if(!body||w.vehicleDriver(id)!==driver||!car.canStepOut())throw Error('Expected a stopped Greenwood with a driver');
  w.warpPedIntoCarAsPassenger(1,id,1);
  w.setVehicleDoorLock(id,2);
  const point=car.worldPoint(entry.seatDoorPoint(car,'driver')),x=point.x-.6;
  g.setWantedLevel(2);
  if(!await g.placeCop(x,g.groundAt(x,point.z,point.y+5)+.05,point.z))throw Error('Missing pursuit officer');
  const seated=()=>w.pedVehicle(1)===id&&w.pedInPassengerSeat(id,1)===1;
  const sample=()=>({
   seated:seated(),door:car.doors.slice(2,6).map((d:any)=>Math.abs(d.ratio)),
   victim:entry.pose()?.clip,active:entry.phase,rearBusy:entry.isSeatDoorInUse(car,1),
   arrested:g.state().wanted.arrested,fall:g.sim.playerSimpleFall,down:g.sim.knockdown>0,
   reaction:g.render().nativeCharacter?.reactionName,
  });
  let locked,refused,pull,released,task,cop,driverKept=true,braked=false,continuous=true;
  let end=g.gameTimeMs()+12000;
  while(g.gameTimeMs()<end){
   driverKept&&=w.vehicleDriver(id)===driver&&m.peds.entity(driver)===body&&!car.driverOut;
   braked||=!!car.arrestedDriver||!!car.exitHandbrake;
   // Observe the original pursuit task through both attempts. No scripted arrest
   // order, seat warp or pursuit replacement is needed after the lock rattles.
   if(!locked&&crowd.carArrestState?.phase==='locked'){
    const door=crowd.carArrestState;
    cop=crowd.people.find((p:any)=>p.id===door.officer);
    task=crowd.pursuitDoors.get(cop);
    locked={...door,stars:g.state().wanted.level,weapon:cop.copWeapon,pursuing:crowd.pursuers.has(cop)};
   }
   if(!refused&&task?.refusedCar===car){
    refused=sample();
    w.setVehicleDoorLock(id,1);
   }
   if(!pull)continuous&&=seated();
   if(!pull&&entry.phase==='draggedOut'){
    pull={...sample(),same:crowd.pursuitDoors.get(cop)===task,clip:cop?.view.reactionName,
     seat:task?.door?.drag?.seat,index:task?.door?.drag?.door};
   }
   if(!released&&!seated()){
    released=sample();
    end=g.gameTimeMs()+150;
   }
   if(g.state().wanted.arrested)break;
   await frame();
  }
  return {locked,refused,pull,released,last:sample(),driverKept,braked,continuous};
 });
 console.log('ambient pullout',JSON.stringify(result));
 expect(result.locked).toMatchObject({stars:2,pursuing:true,weapon:'pistol',side:'left',clip:'car_doorlocked_lhs'});
 expect(result.refused).toMatchObject({seated:true,arrested:false,door:[0,0,0,0]});
 expect(result.continuous).toBe(true);
 expect(result.pull).toMatchObject({same:true,seat:1,index:4,seated:true,clip:'car_pullout_lhs',victim:'car_jackedlhs',rearBusy:true});
 expect(result.released).toMatchObject({arrested:false,seated:false,fall:false,down:true,door:[0,0,1,0]});
 expect(result.last).toMatchObject({arrested:false,fall:false,rearBusy:false,reaction:'getup_front'});
 expect(result.driverKept).toBe(true);
 expect(result.braked).toBe(false);
});
