import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,seat,role] of [[596,1,'patrol partner'],[416,2,'rear medic'],[407,1,'firefighter in an unlocked cab with lock code 0']] as const)
test(`the ${role} keeps a single passenger seat through the outside door close`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.police()?.paths&&g.emergency()?.snapshot().ready&&g.pedestrians()?.catalog;
 });
 const result=await page.evaluate(async({model,seat,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,police=g.police(),e=g.emergency();
  const host=model===596?police:e,frame=()=>new Promise(requestAnimationFrame);
  const x=2499,z=1680,y=g.groundAt(x,z,30);
  if(y===null)throw Error('Missing Grove Street ground');
  let car;
  if(model===596){
   const {random,canSpawn}=police;
   try{
    police.random=()=>.25;
    police.canSpawn=()=>true;
    car=await police.spawnPatrol({x,y,z},Math.PI/2);
   }finally{police.random=random;police.canSpawn=canSpawn;}
  }else{
   const placement=e.emergencyPlacement,list=model===407?e.trucks:e.units,initial=list.length;
   try{
    e.emergencyPlacement=()=>({position:{x,y:y+.55,z},heading:0});
    e.scriptGenerate(model,{x:x+100,y:-z,z:y});
    const start=g.gameTimeMs();
    while(list.length===initial&&g.gameTimeMs()-start<5000)await frame();
    car=list[initial]?.car;
   }finally{e.emergencyPlacement=placement;}
  }
  if(!car)throw Error('No service vehicle');
  const vehicle=m.vehicles.handleFor(car,model),index=seat-1,door=car.doors[seat+2];
  w.freezeVehiclePosition(vehicle,true);
  await host.clips.load(car.animGroup);
  const key=(model===596?'police':'emergency')+':'+car.car.body.handle+':'+seat;
  const loading=g.gameTimeMs()+5000;
  while(!g.occupants().positionOf(key)&&g.gameTimeMs()<loading)await frame();
  const unit=(model===407?host.trucks:host.units).find((u:any)=>u.car===car);
  const closeKey=host.clips.slot(car.animGroup,29+seat)?.key,getOutKey=host.clips.slot(car.animGroup,22+seat)?.key;
  const passenger=()=>w.pedInPassengerSeat(vehicle,index),free=()=>w.vehiclePassengerSeatIsFree(vehicle,index);
  const list=police.crew.list;
  try{
   if(model===596){
    police.crew.list=()=>[]; // Keep the partner on foot after the handoff.
    police.beginExit(unit,seat);
   }else if(model===416){
    unit.mission='crewOut';
    e.beginExit(unit,unit.medics[1]);
   }else{
    // LeaveCarAndFlee requests skipClose. CARLOCK_NOT_USED, unlike
    // CARLOCK_UNLOCKED, still requires the outside close.
    w.setVehicleDoorLock(vehicle,0);
    e.vehicleOnFire(car);
   }
   const deadline=g.gameTimeMs()+7000;
   let count=0,opened=false,closing=false,rendered=false,single=true,held=true;
   let handle=0,rider,scan;
   while(g.gameTimeMs()<deadline){
    const pose=host.poses().find((p:any)=>p.car===car&&p.seat===seat);
    if(!pose)break;
    opened||=pose.clip===getOutKey&&!door.closed;
    if(pose.crawl&&pose.clip===closeKey){
     count++;
     // First query this seat and issue TASK_LEAVE_CAR during the
     // existing close. No separate script-owned exit should start.
     if(!handle){
      handle=passenger();rider=m.peds.entity(handle);scan=m.world.scriptPedCarried(rider)?.driveScan;
      w.setPedHealth(handle,78);
      w.givePedScriptedTask(handle,{kind:'leaveCar',vehicle},leave);
     }
     const at=g.occupants().positionOf(key),p=pose.crawl.position;
     rendered||=!!at&&Math.hypot(at.x-p.x,at.y-p.y-1,at.z-p.z)<.01;
     closing||=pose.seconds>0;
     held&&=!!rider.populationSeat?.exiting&&pose.insideVehicle&&!free()&&passenger()===handle&&m.peds.entity(handle)===rider&&
      g.carEntry().isSeatDoorInUse(car,index);
     single&&=!g.carEntry().isAnimatingSeatExit(car,seat)&&!g.occupants().positionOf('leaving:'+car.car.body.handle+':'+seat);
    }
    await frame();
   }
   if(!handle)return {opened,count,closeKey,getOutKey,group:car.animGroup.id,missing:car.doorMissing(seat+2),closed:door.closed};
   while(!m.peds.entity(handle)?.actor&&g.gameTimeMs()<deadline)await frame();
   const actor=m.peds.entity(handle);
   return {opened,closing,closed:door.closed,rendered,single,held,free:free()&&w.pedVehicle(handle)==null&&!g.carEntry().isSeatDoorInUse(car,index),
    same:!!scan&&m.world.scriptPedCarried(actor)?.driveScan===scan&&g.pedestrians().hasPed(actor)&&m.peds.handleOf(actor)===handle,
    health:m.peds.healthOf(handle)};
  }finally{police.crew.list=list;}
 },{model,seat,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log(role,JSON.stringify(result));
 expect(result).toEqual({opened:true,closing:true,closed:true,rendered:true,single:true,held:true,free:true,same:true,health:78});
});
