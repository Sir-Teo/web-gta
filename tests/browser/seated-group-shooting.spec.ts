import {expect,test} from '@playwright/test';
import {boardStreetRecruits} from './seatedGroup';

test('a seated street recruit reports group shots and accepts a replacement script drive-by',async({page})=>{
 test.setTimeout(180000);
 const {boarded:{front},vehicle}=await boardStreetRecruits(page);
 const foe=await page.evaluate(async({front,vehicle})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const seat=m.peds.entity(front).streetPassenger,at=w.vehiclePosition(vehicle);
  // Boarding can precede the recruitment weapon's asynchronous load.
  seat.keep.weapon=await crowd.catalog.armedWith(22,false,1);
  return m.peds.create(7,'BALLAS1',{x:at.x+12,y:at.y,z:-100}) as number;
 },{front,vehicle});
 await page.waitForFunction(h=>{
  const g=(window as any).__game;
  return !!g.driveby()?.gun&&!!g.missionForProfiling().peds.entity(h)?.actor;
 },foe,{timeout:30000});
 const idle=await page.evaluate(({front,foe})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const seat=m.peds.entity(front).streetPassenger,before=crowd.beforeStep;
  // IS_CHAR_SHOOTING pulses for one physics step. Sample just after the passenger's gun steps.
  crowd.beforeStep=function(this:any,...args:any[]){
   if(seat.driveBy?.shotThisStep){
    crowd.beforeStep=before;
    g.seatedShot={shooting:w.pedIsShooting(front),threat:m.peds.entity(front).groupDriveBy,shots:seat.driveBy.shots};
   }
   return before.apply(this,args);
  };
  w.givePedScriptedTask(foe,{kind:'killPedOnFoot',target:1,time:-1,flags:0,actionDelay:0,actionChance:0,mustBeOnFoot:true},0x05e2);
  return w.pedIsShooting(front);
 },{front,foe});
 expect(idle).toBe(false);
 await page.waitForFunction(()=>(window as any).__game.seatedShot,undefined,{timeout:20000});
 expect(await page.evaluate(()=>(window as any).__game.seatedShot)).toEqual({shooting:true,threat:`ped:${foe}`,shots:1});
 const order=await page.evaluate(({front,vehicle})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const seat=m.peds.entity(front).streetPassenger,at=w.vehiclePosition(vehicle);
  w.givePedScriptedTask(front,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:at.x+10,y:at.y,z:at.z,radius:30,
   type:8,rightHandCarSeat:true,fireRate:100},0x0713);
  const target=seat.driveBy?.target.kind,group=seat.groupDriveBy;
  w.clearPedTasks(front);
  return {target,group,cleared:!seat.driveBy,shooting:w.pedIsShooting(front)};
 },{front,vehicle});
 expect(order).toEqual({target:'point',group:undefined,cleared:true,shooting:false});
});
