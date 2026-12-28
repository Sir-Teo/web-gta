import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('LOWR status selects the hydraulic controller independently of the driver seat',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(534,{x:2470,y:-1664,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),frame=()=>new Promise(requestAnimationFrame);
  const tick=async(ms:number)=>{
   const until=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<until)await frame();
  };
  const until=g.gameTimeMs()+8000;
  while(car.wheelsOnGround<4||!car.body.isEnabled()){
   if(g.gameTimeMs()>until)throw Error('Remington failed to settle');
   await frame();
  }
  const read=()=>({left:car.hydraulicWheels.frontLeft,driver:w.vehicleDriver(id),occupied:car.occupied,
   abandoned:car.abandoned,physics:car.input.tires.vehicleGrip.physicsStatus,
   gas:car.gasPedal,handbrake:car.audio.handbrake,brake:car.audio.brakePedal,roll:w.vehicleRoll(id)});
  // LOWR assigns status 3 before it warps a driver. Hold the seat
  // vacant to isolate what controls 07F5 consumption in that interval.
  w.setVehicleHydraulics(id,true);
  const slot=()=>w.controlVehicleHydraulics(id,1,1,0,0);
  w.setVehicleStatus(id,4);slot();await tick(180);const parked=read();
  w.setVehicleStatus(id,3);await tick(180);const active=read();
  for(let n=0;n<24;n++){slot();await tick(50);}
  const raised=read();
  w.setVehicleStatus(id,2);slot();await tick(180);const simple=read();
  w.setVehicleStatus(id,3);await tick(180);const restored=read();
  w.setVehicleStatus(id,4);slot();await tick(180);const ended=read();
  return {parked,active,raised,simple,restored,ended,faults:[...g.state().subsystemFaults,...m.gaveUp]};
 });
 console.log('LOWR',JSON.stringify(result));
 const empty={occupied:false,driver:-1,gas:0};
 expect(result.parked).toMatchObject({...empty,left:1,physics:false,abandoned:true,handbrake:false});
 expect(result.active).toMatchObject({...empty,left:0,physics:true,abandoned:false,brake:.5,handbrake:true});
 expect(Math.abs(result.raised.roll-result.parked.roll)).toBeGreaterThan(2);
 expect(result.simple).toMatchObject({...empty,left:1,physics:false,abandoned:false});
 expect(result.restored).toMatchObject({...empty,left:0,physics:true,abandoned:false});
 expect(result.ended).toMatchObject({...empty,left:1,physics:false,abandoned:true,handbrake:false});
 expect(result.faults).toEqual([]);
 expect(errors).toEqual([]);
});
