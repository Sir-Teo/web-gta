import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('car, boat and bike fire audio follows the live emitter through repair and particle cleanup',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.fx()?.manager&&g.state().audio.native?.fires===0;
 });
 for(const model of [492,452,522])await test.step('vehicle '+model,async()=>{
  const result=await page.evaluate(async model=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,fx=g.fx().manager;
   const x=2500,y=-1680,z=g.groundAt(x,-y,25)+1.5,cam=m.runtime.game.camera;
   // Keep the spawn in view, including the stern of the boat.
   cam.setCamPositionForFixedMode({x:x+6,y:y-2,z:z+1.5},{x:0,y:0,z:0});
   cam.takeControlNoEntity({x,y,z},2,2);
   const id=m.vehicles.create(model,{x,y,z},0);
   await m.vehicles.whenSettled(id);
   const vehicle=m.vehicles.entity(id);
   if(model===452)w.freezeVehiclePosition(id,true);
   const wait=async(done:()=>boolean,ms:number)=>{
    const start=g.gameTimeMs();
    while(!done()&&g.gameTimeMs()-start<ms)await new Promise(requestAnimationFrame);
   };
   const name=model===522?'fire_bike':'fire_car';
   const current=()=>fx.systems.find((s:any)=>s.name===name);
   const particles=(system:any)=>system.emitters.some((e:any)=>e.prim.particles.some((p:any)=>p.system===system));
   const sources=()=>g.state().audio.native.fireSources;
   try{
    w.setVehicleHealth(id,249);
    const litAt=g.gameTimeMs();
    await wait(()=>g.gameTimeMs()-litAt>=350&&current()&&particles(current())&&sources()?.[0]?.voices>0,3500);
    const system=current();
    if(!system)throw Error('No '+name+' on model '+model);
    const matrix=system.composite(),position={x:matrix[9],y:matrix[10],z:matrix[11]};
    const playing=system.playStatus===0&&particles(system),start=sources();
    let retained;
    if(model===452){
     // CBoat stops its timer at 250 but retains the fire through 460 health.
     w.setVehicleHealth(id,460);
     const at=g.gameTimeMs();await wait(()=>g.gameTimeMs()-at>=300,1200);
     retained={burning:vehicle.onFire,same:current()===system&&system.playStatus===0,voices:sources()?.[0]?.voices};
    }
    w.setVehicleHealth(id,model===452?461:250);
    await wait(()=>system.playStatus!==0,1500);
    const tail=particles(system)&&sources()?.length===1;
    await wait(()=>!current()&&g.state().audio.native.fires===0,8000);
    return {position,playing,start,retained,tail,cleared:!current()&&sources()?.length===0};
   }finally{m.vehicles.delete(id);}
  },model);
  expect(result.playing).toBe(true);
  expect(result.start).toHaveLength(1);
  const source=result.start[0];
  expect(source.event).toBe(model===522?134:133);
  expect(source.voices).toBeGreaterThan(0);
  for(const axis of ['x','y','z'] as const)expect(source.position[axis]).toBeCloseTo(result.position[axis],3);
  if(model===452){
   expect(result.retained).toMatchObject({burning:false,same:true});
   expect(result.retained?.voices).toBeGreaterThan(0);
  }
  expect(result.tail).toBe(true);
  expect(result.cleared).toBe(true);
 });
 expect(errors).toEqual([]);
});
