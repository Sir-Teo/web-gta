import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('the phone follow camera keeps both PCJ-600 tyres in view after CJ mounts behind a driver',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const sample=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,r=g.render();
  const id=m.vehicles.create(461,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  g.placePlayer(2497,g.groundAt(2497,1680.5,25)+.025,1680.5);
  const deadline=g.gameTimeMs()+15000;
  while(!bike.body.isEnabled()||!g.occupants().views.get(`script:${bike.body.handle}:driver`)?.view.root.visible||!g.sim.player.grounded){
   if(g.gameTimeMs()>deadline)throw Error('Missing bike or script driver');
   await new Promise(requestAnimationFrame);
  }
  w.freezeVehiclePosition(id,true);
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,time:-1,seat:0},0x05ca);
  while(w.pedVehicle(1)!==id){
   if(g.gameTimeMs()>deadline)throw Error('CJ did not board the PCJ-600');
   await new Promise(requestAnimationFrame);
  }
  // Let the follow camera settle beyond the temporary jump-on framing.
  const start=g.gameTimeMs();
  while(g.gameTimeMs()<start+2400)await new Promise(requestAnimationFrame);
  const p=bike.body.translation(),q=bike.body.rotation();
  const tyres=bike.wheelSupports.map(({center,radius}:any)=>{
   const point=r.camera.position.clone().set(center.x,center.z,-center.y).applyQuaternion(q).add(p);
   point.y-=radius;
   return point.project(r.camera).y;
  });
  return {tyres,mode:r.cameraSettings.vehicle,distance:r.followDistance,
   pillion:!bike.occupied&&w.pedInPassengerSeat(id,0)===1&&w.vehicleDriver(id)===driver,
   faults:g.state().subsystemFaults};
 });
 console.log(JSON.stringify(sample));
 await page.screenshot({path:info.outputPath('pillion.png')});
 expect(sample).toMatchObject({mode:'medium',pillion:true,faults:[]});
 expect(sample.tyres).toHaveLength(2);
 for(const y of sample.tyres)expect(Math.abs(y)).toBeLessThan(.9);
});
