import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const action of ['clear','immediate clear','clear then immediate','delete','timeout on approach','timeout while mounting'] as const)
test(`05CA player pillion on an NRG-500 • ${action}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async action=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const cj=g.render().nativeCharacter,sim=g.sim,frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  await mount.clips.load(bike.assets.animGroup);
  const ready=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!m.peds.entity(driver)||!bike.canStepOut()){
   if(g.gameTimeMs()>ready)throw Error('NRG or driver not ready');
   await frame();
  }
  const original=m.peds.entity(driver);
  w.freezeVehiclePosition(id,true);
  const far=action==='timeout on approach',time=far?200:action==='timeout while mounting'?350:20000;
  if(!far){
   // Seat request 0 explicitly chooses the rear left approach.
   const door=mount.exitPoint(bike,'left',true,1,true);
   g.placePlayer(door.x,g.groundAt(door.x,door.z,door.y+4)+.025,door.z);
   await frame();
  }
  const start=g.gameTimeMs(),from={...sim.player.position};
  const distance=()=>Math.hypot(from.x-sim.player.position.x,from.z-sim.player.position.z);
  const status=()=>w.scriptTaskStatus(1,0x05ca);
  const seated=()=>w.pedVehicle(1)===id;
  const driving=()=>w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original&&!bike.occupied;
  w.setPlayerControl(0,false);
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,seat:0,time},0x05ca);
  let during,interrupted,ordinary,afterTimeout=false,mounted=false,driverKept=true,walked=0,boarded:number|undefined;
  const state=()=>({elapsed:g.gameTimeMs()-start,status:status(),phase:mount.phase??null,pinned:mount.pinned,
   collider:sim.playerCollider.isEnabled(),seat:seated(),clip:cj.snapshot().vehicleClip});
  while(g.gameTimeMs()-start<4500){
   await frame();
   const elapsed=g.gameTimeMs()-start;
   if(!bike.disposed)driverKept&&=driving();
   if(seated())boarded??=elapsed;
   else if(!mount.active)walked=Math.max(walked,distance());
   if(mount.phase==='mount'&&mount.bike===bike){
    mounted=true;
    if(elapsed>time&&!seated()&&mount.pinned&&!sim.playerCollider.isEnabled())afterTimeout=true;
    if(!during&&mount.time>.12&&cj.inVehiclePose){
     during={...state(),clipEnds:elapsed+1000*(mount.clipFor().clip.duration-mount.time),
      count:w.vehiclePassengerCount(id),rear:mount.reservesEntry(bike,0),
      front:mount.reservesEntry(bike,'driver')};
     if(action==='delete')w.deleteVehicle(id);
     if(action==='clear'||action==='clear then immediate')w.clearPedTasks(1);
     if(action==='immediate clear')w.clearPedTasksImmediately(1);
     interrupted=state();
    }else if(action==='clear then immediate'&&during&&!ordinary&&elapsed>during.elapsed+100){
     // The previous clear already removed the script order. Flush the physical mount too.
     ordinary=state();
     w.clearPedTasksImmediately(1);
     interrupted=state();
    }
   }
   // Observe beyond the original clip so a stale callback cannot re-seat CJ.
   if(elapsed>=(during?during.clipEnds+300:1500)&&status()===7&&!mount.active)break;
  }
  return {mounted,during,interrupted,ordinary,afterTimeout,driverKept,walked,boarded,end:state(),
   disposed:bike.disposed,released:!mount.bike&&!mount.active&&!mount.reservesEntry(bike,0),
   passenger:bike.disposed?null:w.pedInPassengerSeat(id,0),faults:g.state().subsystemFaults};
 },action);
 console.log(action,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({driverKept:true,released:true,disposed:action==='delete',faults:[]});
 expect(result.end).toMatchObject({status:7,phase:null,pinned:false});
 if(action==='timeout on approach'){
  expect(result.mounted).toBe(false);
  expect(result.walked).toBeGreaterThan(0);
  expect(result.walked).toBeLessThan(2);
  expect(result.boarded!).toBeGreaterThanOrEqual(180);
  expect(result.boarded!).toBeLessThan(500);
 }else{
  expect(result.during).toMatchObject({status:1,phase:'mount',pinned:true,collider:false,seat:false,
   clip:expect.stringMatching(/^bikes_jumpon[lr]$/),rear:true,front:false,count:0});
 }
 // CarGetIn::MakeAbortable (0x645480) accepts only immediate priority.
 if(action==='delete'||action==='immediate clear'||action==='clear then immediate'){
  if(action==='clear then immediate')expect(result.ordinary).toMatchObject({phase:'mount',pinned:true,seat:false});
  expect(result.interrupted).toMatchObject({phase:null,collider:true,pinned:false,seat:false});
  expect(result.end).toMatchObject({collider:true,seat:false,clip:null});
  expect(result.boarded).toBeUndefined();
  if(action!=='delete')expect(result.passenger).toBe(-1);
 }else{
  if(action==='clear')expect(result.interrupted).toMatchObject({phase:'mount',pinned:true,collider:false,seat:false});
  if(action==='timeout while mounting')expect(result.afterTimeout).toBe(true);
  if(action!=='timeout on approach'){
   expect(result.boarded!).toBeGreaterThanOrEqual(result.during!.clipEnds-1);
   expect(result.boarded!).toBeLessThan(result.during!.clipEnds+200);
  }
  expect(result.end).toMatchObject({collider:false,seat:true,clip:'bikes_passenger'});
  expect(result.passenger).toBe(1);
 }
});
