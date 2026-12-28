import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

for(const queried of [false,true])
test(`a dismounting traffic motorcyclist retains the scanned ped and health ${queried?'after GET_DRIVER_OF_CAR':'without a script handle'}`,async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,461);
 const result=await page.evaluate(async queried=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const bike=g.scanVehicle,ref=g.scanDriver,seat=ref.body,view=crowd.playerPedScanner;
  if(!bike.exitFoot())throw Error('No clear ground beside the motorcycle');
  const vehicle=queried?m.vehicles.handleFor(bike,bike.modelId):undefined;
  const handle=queried?w.vehicleDriver(vehicle):undefined;
  if(queried){
   if(!(handle>1)||m.peds.entity(handle)!==seat)throw Error('GET_DRIVER_OF_CAR did not return the scanned motorcyclist');
   w.setPedHealth(handle,61);
   m.peds.setArmour(handle,24);
  }else if(g.traffic().motorcyclistShot(bike,27,22,'remote',false)!=='hit')throw Error('Motorcyclist was not wounded');
  const before={health:seat.health,armour:seat.armour??0};
  bike.releaseAmbientRider();
  const start=g.gameTimeMs();
  while(ref.body===seat&&g.gameTimeMs()-start<6000)await new Promise(requestAnimationFrame);
  const walker=ref.body,old=view.references;
  while(view.references===old)await new Promise(requestAnimationFrame);
  const index=view.references.indexOf(ref);
  return {before,after:{health:walker.health,armour:walker.armour??0},
   exited:!bike.ambientRider&&walker!==seat&&crowd.hasPed(walker)&&walker.lastVehicle===bike,
   same:m.world.scriptPedCarried(walker)?.driveScan===ref,
   projected:index>=0&&view.entities[index]===walker,
   count:view.references.filter((r:any)=>r?.body===walker||r?.body===seat).length,
   handle:m.peds.handleOf(walker)===handle,
   script:queried?{same:m.peds.entity(handle)===walker,ride:w.pedVehicle(handle)??null,driver:w.vehicleDriver(vehicle),
    health:m.peds.healthOf(handle),armour:m.peds.armourOf(handle)}:null};
 },queried);
 console.log(JSON.stringify(result));
 const vitals=queried?{health:61,armour:24}:{health:73,armour:0};
 expect(result).toEqual({before:vitals,after:vitals,exited:true,same:true,projected:true,count:1,handle:true,
  script:queried?{same:true,ride:null,driver:-1,...vitals}:null});
});
