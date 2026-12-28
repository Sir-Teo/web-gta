import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const seat of [0,1])test(`0713 aims the equipped rifle from car seat ${seat} independently of the driver drive-by flag`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const actors=await page.evaluate(async seat=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  await g.carEntry().clips.load(car.animGroup);
  const deadline=g.gameTimeMs()+7000;
  while(!car.car.body.isEnabled()||!m.peds.entity(driver)){
   if(g.gameTimeMs()>deadline)throw Error('Missing Greenwood or driver');
   await new Promise(requestAnimationFrame);
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,true);
  m.runtime.game.playerInfo.canDoDriveBy=false;
  w.removeAllPedWeapons(1);
  w.givePedWeapon(1,31,150);
  w.setPedCurrentWeapon(1,31);
  w.warpPedIntoCarAsPassenger(1,id,seat);
  // Deliberately supply the wrong side. A player uses the actual seat.
  w.givePedScriptedTask(1,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:0,y:0,z:0,radius:300,type:8,rightHandCarSeat:seat!==0,fireRate:100},0x0713);
  return {id,driver,seat,start:w.pedWeaponAmmo(1,31)};
 },seat);
 expect(actors.start).toBeGreaterThan(30);
 await page.keyboard.down('ControlLeft');
 const result=await page.evaluate(async({id,driver,seat,start})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,render=g.render(),gun=g.weapons();
  const car=m.vehicles.entity(id),original=m.peds.entity(driver),info=m.runtime.game.playerInfo;
  const q=car.car.body.rotation(),forward=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
  const frame=()=>new Promise(requestAnimationFrame);
  const ammo=()=>w.pedWeaponAmmo(1,31);
  let seated=true,rifle=true;
  const directions=[];
  for(const quarter of [0,1,2,3]){
   // Vehicle forward, left, back, right. Only change the camera heading,
   // leaving the game to select and play the matching animation.
   render.yaw=forward+quarter*Math.PI/2;
   const until=g.gameTimeMs()+850;
   while(g.gameTimeMs()<until){
    await frame();
    seated&&=!car.occupied&&w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original&&w.pedInPassengerSeat(id,seat)===1&&w.vehiclePassengerCount(id)===1;
    rifle&&=gun.inventory.selected===31&&[28,29,32].every(type=>!gun.inventory.owned.has(type));
   }
   directions.push({clip:render.nativeCharacter.snapshot().vehicleClip,aim:render.passengerAim,driverAllowed:info.canDoDriveBy,ammo:ammo()});
  }
  w.clearPedTasks(1);
  const until=g.gameTimeMs()+500;
  while(g.gameTimeMs()<until)await frame();
  return {seated,rifle,directions,start,after:{ammo:ammo(),aim:render.passengerAim,driverAllowed:info.canDoDriveBy,
   ride:w.pedVehicle(1),driver:w.vehicleDriver(id)},faults:g.state().subsystemFaults};
 },actors);
 await page.keyboard.up('ControlLeft');
 console.log(seat,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({seated:true,rifle:true,faults:[]});
 const expected=seat===0?['rhs_fwd','top_rhs','rhs_bwd','rhs']:['lhs_fwd','lhs','lhs_bwd','top_lhs'];
 let ammo=result.start;
 for(const [i,d] of result.directions.entries()){
  expect(d).toMatchObject({clip:'gang_driveby'+expected[i],aim:true,driverAllowed:false});
  expect(d.ammo).toBeLessThan(ammo);
  ammo=d.ammo;
 }
 expect(result.after).toEqual({ammo,aim:false,driverAllowed:true,ride:actors.id,driver:actors.driver});
});
