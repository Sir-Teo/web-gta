import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({viewport:{width:844,height:390}});
test('parked car and bike detail follows the mobile camera lens',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const observations=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,r=g.render(),camera=r.camera;
  const cars=[];
  for(const model of [400,521]){
   const handle=m.vehicles.create(model,{x:model===400?2497:2503,y:-1680,z:35},0);
   const v=await m.vehicles.whenSettled(handle);
   if(!v)throw Error('Missing model '+model);
   w.freezeVehiclePosition(handle,true);
   const target=model===400?v.car:v,method=target.setViewDistance;
   target.setViewDistance=function(squared:number,scale:number){
    const lod=method.call(this,squared,scale);
    this.sample={distance:Math.sqrt(squared),scale,detail:lod.detail};
    return lod;
   };
   cars.push(target);
  }
  const samples=[];
  const origin=camera.position.clone().set(2500,35,1680);
  for(const [distance,fov] of [[30,70],[80,70],[160,70],[160,35],[80,35]]){
   const position=origin.clone();position.z+=distance;
   r.fixedCamera={position,target:()=>origin,fov};
   const deadline=performance.now()+3000;
   while(performance.now()<deadline){
    await new Promise(requestAnimationFrame);
    if(Math.abs(r.fov-fov)<.1&&cars.every(t=>Math.abs((t.sample?.distance??0)-distance)<1))break;
   }
   samples.push({fov:r.fov,distance,draw:r.drawFov,cars:cars.map(t=>t.sample)});
  }
  return {samples,faults:g.state().subsystemFaults};
 });
 console.log('vehicle lod',JSON.stringify(observations));
 expect(observations.faults).toEqual([]);
 for(const [i,sample] of observations.samples.entries()){
  for(const car of sample.cars){
   expect(car.scale).toBeCloseTo(.875*70/sample.draw,5);
   expect(car.detail).toBe(['high','low','culled','low','high'][i]);
  }
 }
});
