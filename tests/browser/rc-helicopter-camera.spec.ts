import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('the RC Goblin gets its built-in camera pitch and the RC Raider keeps the regular view',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const shots=[];
 for(const model of [501,465]){
  const shot=await page.evaluate(async model=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.runtime.game.camera;
   const id=m.vehicles.create(model,{x:model===501?2500:2520,y:-1680,z:35},0);
   const heli=await m.vehicles.whenSettled(id);
   if(!heli)throw Error('Missing remote helicopter');
   w.freezeVehiclePosition(id,true);
   // Slot 4 loses to the Goblin's slot 0, and cannot spill into the next vehicle.
   c.setVehicleCameraTweak(501,2,1,.1);
   c.setCarZoom(3);
   w.takeRemoteControlOfCar(0,id);
   const until=g.gameTimeMs()+1600;
   while(g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   const camera=g.render().camera,p=heli.body.translation(),position=camera.position;
   const direction=camera.getWorldDirection(position.clone());
   let extent=0;
   const point=position.clone();
   heli.root.traverseVisible((mesh:any)=>{
    if(!mesh.isMesh)return;
    const vertices=mesh.geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
     point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).project(camera);
     extent=Math.max(extent,Math.abs(point.x),Math.abs(point.y));
    }
   });
   return {model,remote:heli.remoteControlled,mode:c.modeToGoTo,zoom:c.carZoom,pitch:Math.asin(-direction.y),
    radius:position.distanceTo(p),minY:heli.assets.collision.bounds.min[1],extent,faults:g.state().subsystemFaults};
  },model);
  console.log(shot);
  shots.push(shot);
  await page.screenshot({path:info.outputPath(`remote-${model}.png`)});
 }
 for(const shot of shots){
  expect(shot).toMatchObject({remote:true,mode:18,zoom:3,faults:[]});
  expect(shot.pitch).toBeCloseTo(shot.model===501?.478997:.3,5);
  expect(shot.radius).toBeCloseTo(1+.65+2*Math.abs(shot.minY),4);
  expect(shot.extent).toBeGreaterThan(0);
  expect(shot.extent).toBeLessThan(1);
 }
});
