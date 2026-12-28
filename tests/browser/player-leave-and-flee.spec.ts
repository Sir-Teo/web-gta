import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const {name,model,passenger,clip,lock=1} of [
 {name:'Greenwood driver',model:492,passenger:false,clip:'car_getout_lhs'},
 {name:'Greenwood passenger',model:492,passenger:true,clip:'car_getout_rhs'},
 {name:'Greenwood driver at lock 0',model:492,passenger:false,clip:'car_getout_lhs',lock:0},
 {name:'Greenwood passenger at lock 2',model:492,passenger:true,clip:'car_getout_rhs',lock:2},
 {name:'moving NRG-500 pillion',model:522,passenger:true,clip:'bikes_getoffback'},
])test('05CF exits and sprints away as a '+name,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,passenger,opcode,lock})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount(),entry=g.carEntry();
  const frame=()=>new Promise(requestAnimationFrame),bike=model===522;
  const h=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(h);
  if(!bike)w.freezeVehiclePosition(h,true);
  const vehicle=m.vehicles.entity(h),driver=passenger?m.peds.createInCar(4,'MALE01',h,'driver'):1;
  if(bike)await mount.clips.load(vehicle.assets.animGroup);
  else await entry.clips.load(vehicle.animGroup);
  const deadline=g.gameTimeMs()+6000;
  while((passenger&&!m.peds.entity(driver))||(bike&&!vehicle.canStepOut())){
   if(g.gameTimeMs()>deadline)throw Error('The mission driver did not settle');
   await frame();
  }
  if(passenger)w.warpPedIntoCarAsPassenger(1,h,0);
  else w.warpPedIntoCar(1,h);
  const boarded=g.gameFrame();
  while(g.gameFrame()-boarded<3)await frame();
  if(!w.pedIsSittingInCar(1,h)||w.pedVehicle(1)!==h)throw Error('CJ did not board');
  if(!bike)w.setVehicleDoorLock(h,lock);
  // At 5 m/s a normal scripted exit waits. 05CF must jump instead.
  if(bike){
   const yaw=vehicle.heading();
   vehicle.body.setLinvel({x:5*Math.sin(yaw),y:0,z:5*Math.cos(yaw)},true);
   vehicle.body.setAngvel({x:0,y:0,z:0},true);
  }
  const pos=w.vehiclePosition(h),threat={x:pos.x+(passenger?-10:10),y:pos.y,z:pos.z};
  const distance=()=>Math.hypot(g.sim.player.position.x-threat.x,g.sim.player.position.z+threat.y);
  w.givePedScriptedTask(1,{kind:'leaveCarAndFlee',vehicle:h,...threat},opcode);
  const until=g.gameTimeMs()+9000;
  let exitClip='',closing=false,roll=false,open=false,origin:number|undefined;
  while(g.gameTimeMs()<until){
   await frame();
   if(w.scriptTaskStatus(1,opcode)===7)throw Error('05CF ended before CJ was safe');
   if(entry.phase==='getOut'||mount.phase==='jumpOff')exitClip=g.render().nativeCharacter.snapshot().vehicleClip;
   closing||=entry.phase==='closeOutside';
   roll||=mount.rolling&&w.pedVehicle(1)==null;
   if(entry.active||mount.active||w.pedVehicle(1)!=null)continue;
   if(origin===undefined){
    origin=distance();
    open=!bike&&!vehicle.doors[passenger?3:2].closed;
   }
   if(distance()-origin>8)break;
  }
  return {exitClip,closing,roll,open,retained:!passenger||w.vehicleDriver(h)===driver,away:origin===undefined?0:distance()-origin};
 },{model,passenger,lock,opcode:scmOpcode('TASK_LEAVE_CAR_AND_FLEE')});
 console.log('05CF',name,JSON.stringify(result));
 expect(result).toMatchObject({exitClip:clip,closing:lock!==1,retained:true,open:model!==522&&lock===1,roll:model===522});
 expect(result.away).toBeGreaterThan(8);
});
