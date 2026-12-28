import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

type Scenario='pull'|'protected'|'interrupt'|'queueDriver'|'queuePassenger';
async function reboard(page:Page,seat:number,mode:Scenario='pull'){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 return page.evaluate(async({seat,mode,arrest,warp})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const frame=()=>new Promise(requestAnimationFrame);
  const until=async(condition:()=>boolean,ms=6000)=>{
   const end=g.gameTimeMs()+ms;
   while(!condition()&&g.gameTimeMs()<end)await frame();
  };
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const queued=mode==='queueDriver'||mode==='queuePassenger';
  const destination=queued?m.vehicles.create(492,{x:2490,y:-1680,z:-100},0):undefined;
  if(queued)await m.vehicles.whenSettled(destination);
  const car=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  await entry.clips.load(car.animGroup);
  await until(()=>m.peds.entity(driver)&&car.canStepOut()&&car.wheelGround.some(Boolean));
  const body=m.peds.entity(driver);
  if(!body||w.vehicleDriver(id)!==driver||!car.canStepOut())throw Error('Expected a stopped Greenwood with its own driver');
  w.warpPedIntoCarAsPassenger(1,id,seat);
  w.setVehicleDoorLock(id,2);
  // 06E4 first tries the driver's lock, even for a passenger suspect.
  const point=car.worldPoint(entry.seatDoorPoint(car,'driver'));
  const actor=m.peds.create(6,'LAPD1',{x:point.x-.6,y:-point.z,z:-100});
  await until(()=>!!m.peds.entity(actor));
  const cop=m.peds.entity(actor);
  g.setWantedLevel(0);
  w.givePedWeapon(actor,3,1);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target:1},arrest);
  const sample=()=>({
   phase:cop.order?.door?.phase,clip:cop.view.reactionName,drag:!!cop.order?.door?.drag,
   seated:w.pedVehicle(1)===id&&w.pedInPassengerSeat(id,seat)===1,weapon:w.pedActiveWeapon(1).type,
   player:entry.pose()?.clip,reaction:g.render().nativeCharacter?.reactionName,exit:entry.phase,seat:car.playerPassengerSeat,
   doors:car.doors.slice(2,6).map((door:any)=>Math.abs(door.ratio)),
   down:g.sim.knockdown>0,simpleFall:g.sim.playerSimpleFall,arrested:g.state().wanted.arrested,
   reserved:entry.isDoorInUse(car,seat+3),collision:g.sim.playerCollider.isEnabled(),
  });
  await until(()=>cop.order?.door?.phase==='locked');
  const locked=sample();
  if(w.pedActiveWeapon(actor).type!==3)throw Error('Expected an officer with a nightstick');
  await until(()=>cop.order?.refusedCar===car);
  const refused=cop.order?.refusedCar===car;
  w.setVehicleDoorLock(id,1);
  w.warpPedFromCarToCoord(1,2510,-1680,13.5);
  const pause=g.gameTimeMs()+150;
  await until(()=>g.gameTimeMs()>=pause);
  const out=sample();
  m.runtime.game.playerInfo.canDoDriveBy=true;
  w.givePedWeapon(1,22,45);
  w.givePedWeapon(1,32,60);
  w.givePedWeapon(1,31,120);
  w.setPedCurrentWeapon(1,31);
  if(mode==='protected')w.setPedCantBeDraggedOut(1,true);
  w.warpPedIntoCarAsPassenger(1,id,seat);
  const back=sample(),started=g.gameTimeMs();
  let pull,released,interrupted,driverKept=true,brake=false,opened=false,wrongDoor=false;
  const during=new Set<number>();
  const transferred=()=>w.pedVehicle(1)===destination&&(mode==='queueDriver'?
   w.vehicleDriver(destination)===1:w.pedInPassengerSeat(destination,0)===1);
  const pending=()=>w.scriptTaskStatus(1,warp)===0&&w.pedVehicle(1)===id&&w.pedInPassengerSeat(id,seat)===1;
  let issued=false,pendingTicks=0,retained=true;
  // A rendering frame can span several fixed steps. Observe the exact
  // CarEntry step where the seat is freed relative to the victim's IFP.
  const step=entry.step;
  let finish:{before:number;after:number;duration:number}|undefined;
  entry.step=(dt:number,input:unknown)=>{
   if(entry.phase!=='draggedOut')return step.call(entry,dt,input);
   if(issued){pendingTicks++;retained&&=pending();}
   const before=entry.time,duration=entry.clipFor().clip.duration;
   const motion=step.call(entry,dt,input);
   if(car.playerPassengerSeat===0)finish={before,after:before+dt,duration};
   return motion;
  };
  let end=started+(mode==='protected'?2500:15000);
  while(g.gameTimeMs()<end){
   const s=sample();
   driverKept&&=w.vehicleDriver(id)===driver&&w.pedVehicle(driver)===id&&m.peds.entity(driver)===body&&!car.driverOut;
   brake||=!!car.arrestedDriver||!!car.exitHandbrake;
   opened||=s.doors[seat+1]>.5;
   wrongDoor||=s.doors.some((ratio:number,index:number)=>index!==seat+1&&ratio>.05);
   if(!pull&&s.exit==='draggedOut'){
    pull={...s,approachMs:g.gameTimeMs()-started};
    w.setPedCurrentWeapon(1,22);
    during.add(w.pedActiveWeapon(1).type);
    end=g.gameTimeMs()+entry.clipFor().clip.duration*1000+250;
    if(mode==='interrupt'){
     w.warpPedFromCarToCoord(1,2510,-1680,13.5);
     interrupted=sample();
    }else if(queued){
     if(mode==='queueDriver')w.taskWarpCharIntoCarAsDriver(1,destination);
     else w.taskWarpCharIntoCarAsPassenger(1,destination,0);
     issued=true;
     retained=pending();
    }
   }
   if(s.exit==='draggedOut')during.add(s.weapon);
   // The jacked clip hands off to GetUp (206). A subsequent nightstick
   // hit could start a different fall, so observe the handoff itself.
   if(!s.seated&&!released){
    released={...s,totalMs:g.gameTimeMs()-started};
    if(mode==='pull')end=g.gameTimeMs()+150;
    if(queued)end=g.gameTimeMs()+500;
   }
   if(s.arrested)break;
   await frame();
  }
  entry.step=step;
  const transfer=queued?{pendingTicks,retained,installed:transferred(),status:w.scriptTaskStatus(1,warp)}:undefined;
  return {locked,refused,out,back,pull,released,finish,interrupted,driverKept,brake,opened,wrongDoor,during:[...during],last:sample(),transfer};
 },{seat,mode,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR'),
    warp:scmOpcode(mode==='queueDriver'?'TASK_WARP_CHAR_INTO_CAR_AS_DRIVER':'TASK_WARP_CHAR_INTO_CAR_AS_PASSENGER')});
}

for(const [seat,label] of ['front right','rear left','rear right'].entries())test(`a returning ${label} passenger gets pulled out and starts getting up`,async({page})=>{
 test.setTimeout(120000);
 const result=await reboard(page,seat);
 console.log('passenger',seat,JSON.stringify(result));
 expect(result.locked).toMatchObject({seated:true,clip:expect.stringMatching(/locked.*lhs/i)});
 expect(result.refused).toBe(true);
 expect(result.out.seated).toBe(false);
 expect(result.back).toMatchObject({seated:true,seat:seat+1,weapon:32});
 expect(result.driverKept).toBe(true);
 expect(result.brake).toBe(false);
 expect(result.pull).toMatchObject({seated:true,seat:seat+1,arrested:false,drag:true,reserved:true,
  clip:expect.stringMatching(seat===1?/pullout.*lhs/i:/pullout.*rhs/i),
  player:expect.stringMatching(seat===1?/jacked.*lhs/i:/jacked.*rhs/i)});
 expect(result.opened).toBe(true);
 expect(result.wrongDoor).toBe(false);
 expect(result.finish).toBeDefined();
 expect(result.finish!.before).toBeLessThan(result.finish!.duration);
 expect(result.finish!.after).toBeGreaterThanOrEqual(result.finish!.duration);
 expect(result.during).toEqual([32]);
 expect(result.released).toMatchObject({seated:false,seat:0,down:true,simpleFall:false,arrested:false,collision:true,weapon:31});
 expect(result.last).toMatchObject({seated:false,arrested:false,reserved:false,reaction:'getup_front'});
});

test('SET_CHAR_CANT_BE_DRAGGED_OUT protects CJ after reboarding an unlocked passenger seat',async({page})=>{
 test.setTimeout(120000);
 const result=await reboard(page,0,'protected');
 expect(result.refused).toBe(true);
 expect(result.out.seated).toBe(false);
 expect(result.back.seated).toBe(true);
 expect(result.pull).toBeUndefined();
 expect(result.opened).toBe(false);
 expect(result.driverKept).toBe(true);
 expect(result.brake).toBe(false);
 expect(result.last).toMatchObject({seated:true,seat:1,arrested:false,reserved:false});
});

test('a coordinate warp interrupts a rear passenger pullout without a late fall or door claim',async({page})=>{
 test.setTimeout(120000);
 const result=await reboard(page,1,'interrupt');
 expect(result.refused).toBe(true);
 expect(result.pull).toMatchObject({seated:true,drag:true,reserved:true});
 expect(result.interrupted).toMatchObject({seated:false,seat:0,collision:true,down:false,weapon:31});
 expect(result.finish).toBeUndefined();
 expect(result.driverKept).toBe(true);
 expect(result.brake).toBe(false);
 expect(result.last).toMatchObject({seated:false,seat:0,collision:true,reserved:false,down:false,arrested:false});
});

for(const driver of [true,false])test(`${driver?'072A':'072B'} waits for the passenger pullout before transferring CJ`,async({page})=>{
 test.setTimeout(120000);
 const result=await reboard(page,1,driver?'queueDriver':'queuePassenger');
 console.log('queued',driver,JSON.stringify(result));
 expect(result.pull).toMatchObject({seated:true,drag:true,reserved:true});
 expect(result.transfer?.pendingTicks).toBeGreaterThan(1);
 expect(result.transfer).toMatchObject({retained:true,installed:true,status:7});
 expect(result.finish).toBeDefined();
 expect(result.finish!.before).toBeLessThan(result.finish!.duration);
 expect(result.finish!.after).toBeGreaterThanOrEqual(result.finish!.duration);
 expect(result.driverKept).toBe(true);
 expect(result.brake).toBe(false);
 expect(result.last).toMatchObject({seated:false,seat:0,collision:false,reserved:false,arrested:false});
});
