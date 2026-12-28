import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const interrupt of ['same-seat warp','delayed leave','vehicle deletion'] as const)
test(`repeated 0713 keeps firing until a ${interrupt}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const actors=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  await g.bikeMount().clips.load(bike.assets.animGroup);
  const until=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!m.peds.entity(driver)||!bike.canStepOut()){
   if(g.gameTimeMs()>until)throw Error('Driver or bike unavailable');
   await new Promise(requestAnimationFrame);
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,true);
  m.runtime.game.playerInfo.canDoDriveBy=true;
  w.givePedWeapon(1,28,100);
  w.setPedCurrentWeapon(1,28);
  w.warpPedIntoCarAsPassenger(1,id,0);
  return {id,driver};
 });
 await page.keyboard.down('ControlLeft');
 const result=await page.evaluate(async({id,driver,interrupt})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,gun=g.weapons(),render=g.render();
  const frame=()=>new Promise(requestAnimationFrame);
  const status=()=>w.scriptTaskStatus(1,0x0713);
  const issue=()=>w.givePedScriptedTask(1,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:0,y:0,z:0,radius:300,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
  const original=m.peds.entity(driver);
  const snapshot=()=>({shots:gun.inventory.shots,ammo:w.pedWeaponAmmo(1,28),status:status(),leave:w.scriptTaskStatus(1,0x068b),
   seated:w.vehicleExists(id)&&w.pedInPassengerSeat(id,0)===1&&w.pedVehicle(1)===id,
   driver:w.vehicleExists(id)&&w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original,
   onFoot:w.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled(),exists:w.vehicleExists(id),
   aim:render.passengerAim,allowed:m.runtime.game.playerInfo.canDoDriveBy,clip:render.nativeCharacter.snapshot().vehicleClip});
  const start=snapshot(),step=m.step;
  let ticks=0,repeats=0,kept=true;
  render.yaw=0;
  issue();
  // Repeat the same targetless order every two SCM ticks (~67 ms),
  // well inside the .3 s startup of a fresh firing association.
  m.step=function(...args:unknown[]){
   const result=step.apply(this,args);
   if(++ticks%2===0){
    issue();
    kept&&=status()===1;
    repeats++;
   }
   return result;
  };
  try{
   const until=g.gameTimeMs()+1300;
   while(g.gameTimeMs()<until)await frame();
  }finally{m.step=step;}
  const before=snapshot();
  // Held Ctrl can legitimately fire on foot after DELETE_CAR. Count only
  // attempts from the passenger animation after the vehicle is gone.
  let staleMarkers=0;
  if(interrupt==='same-seat warp')w.warpPedIntoCarAsPassenger(1,id,0);
  else if(interrupt==='vehicle deletion'){
   const fire=gun.firePassengerDriveby.bind(gun);
   gun.firePassengerDriveby=(...args:unknown[])=>{staleMarkers++;return fire(...args);};
   w.deleteVehicle(id);
  }
  else{
   // Dispatch only CJ's delayed 068B suborder (250–749 ms in seat 0),
   // keeping the NPC driver seated so his exit cannot cancel the drive-by.
   w.givePedScriptedTask(1,{kind:'leaveCar',vehicle:id,delay:700},0x068b);
  }
  const issued=snapshot(),until=g.gameTimeMs()+400;
  while(g.gameTimeMs()<until)await frame();
  return {start,repeats,kept,before,issued,after:snapshot(),staleMarkers,faults:g.state().subsystemFaults};
 },{...actors,interrupt});
 await page.keyboard.up('ControlLeft');
 console.log(interrupt,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 expect(result.repeats).toBeGreaterThan(10);
 expect(result.kept).toBe(true);
 expect(result.before).toMatchObject({seated:true,driver:true,status:1,aim:true,allowed:false,clip:'pass_driveby_fwd'});
 const fired=result.before.shots-result.start.shots;
 expect(fired).toBeGreaterThan(2);
 expect(result.before.ammo).toBe(result.start.ammo-fired);
 if(interrupt==='vehicle deletion'){
  expect(result.issued).toMatchObject({exists:false,onFoot:true,shots:result.before.shots,ammo:result.before.ammo});
  expect(result.after).toMatchObject({exists:false,onFoot:true,status:7,aim:false,allowed:true,clip:null});
  expect(result.staleMarkers).toBe(0);
  return;
 }
 expect(result.after).toMatchObject({seated:true,driver:true,status:7,leave:interrupt==='delayed leave'?1:7,aim:false,allowed:true,
  shots:result.before.shots,ammo:result.before.ammo,clip:'bikes_passenger'});
 if(interrupt==='delayed leave'){
  await page.waitForFunction(()=>{const w=(window as any).__game.missionForProfiling().runtime.world;return w.pedVehicle(1)==null&&w.scriptTaskStatus(1,0x068b)===7;},undefined,{timeout:6000});
 }
});
