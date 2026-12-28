import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,job] of [[416,'medic'],[407,'firefighter']] as const)
test(`TASK_LEAVE_CAR keeps the ${job} driver's existing exit and handle`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.emergency()?.snapshot().ready);
 const result=await page.evaluate(async({model,leave})=>{
  const g=(window as any).__game,e=g.emergency(),m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise(requestAnimationFrame),crews=model===416?e.units:e.trucks;
  const x=2480,z=1668,y=g.groundAt(x,z,50)+.6,old=new Set(crews),placement=e.emergencyPlacement;
  g.placePlayer(x+10,g.groundAt(x+10,z+10,50)+.025,z+10);
  // Keep the actual service crew close enough to observe the handoff on foot.
  e.emergencyPlacement=()=>({position:{x,y,z},heading:0});
  const deadline=g.gameTimeMs()+12000;
  let unit;
  try{
   e.scriptGenerate(model,{x:x+30,y:-z,z:y});
   while(!(unit=crews.find((u:any)=>!old.has(u)))&&g.gameTimeMs()<deadline)await frame();
  }finally{e.emergencyPlacement=placement;}
  if(!unit)throw Error('No service vehicle');
  const car=unit.car,vehicle=m.vehicles.handleFor(car,model),entry=g.carEntry();
  w.freezeVehiclePosition(vehicle,true);
  await Promise.all([e.clips.load(car.animGroup),entry.clips.load(car.animGroup)]);
  while(!car.canStepOut()&&g.gameTimeMs()<deadline)await frame();
  e.vehicleOnFire(car);
  const exit=()=>unit.medics?.[0].clip??unit.driverExit;
  const clip=exit();
  if(!clip||!car.canStepOut())throw Error('Expected a stationary crew exit');
  // GET_DRIVER_OF_CAR first observes this driver while the service task is underway.
  const driver=w.vehicleDriver(vehicle),rider=m.peds.entity(driver);
  if(driver<=1||!rider?.populationSeat)throw Error('Missing borrowed driver');
  w.setPedHealth(driver,78);
  w.givePedScriptedTask(driver,{kind:'leaveCar',vehicle},leave);
  let duplicate=false,kept=true,advanced=false;
  const end=g.gameTimeMs()+7000;
  while(g.gameTimeMs()<end&&exit()===clip){
   duplicate||=entry.isAnimatingDriverExit(car);
   kept&&=!car.driverOut&&w.vehicleDriver(vehicle)===driver&&w.pedVehicle(driver)===vehicle&&m.peds.entity(driver)===rider;
   advanced||=clip.time>0;
   await frame();
  }
  while(g.gameTimeMs()<end&&!m.peds.entity(driver)?.actor)await frame();
  const actor=m.peds.entity(driver);
  return {duplicate,kept,advanced,foot:!!actor?.actor&&g.pedestrians().hasPed(actor),same:m.peds.handleOf(actor)===driver,
   released:w.vehicleDriver(vehicle)===-1&&w.pedVehicle(driver)==null,health:m.peds.healthOf(driver)};
 },{model,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log(job,'script exit during crew exit',JSON.stringify(result));
 expect(result).toEqual({duplicate:false,kept:true,advanced:true,foot:true,same:true,released:true,health:78});
});
