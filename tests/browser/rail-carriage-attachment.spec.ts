import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const release of ['ordinary','detach then thaw','thaw then detach'])test(`a flat car returns to rail control on release: ${release}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async release=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // Use the engine as the carrier and the existing rail offset. No placement
  // correction or unrelated parent velocity is needed when the load detaches.
  const engine=w.createMissionTrain(10,1880.06,-1953.67,12.44,true);
  if(!await m.vehicles.whenSettled(engine))throw Error('Train failed to stream');
  const child=w.trainCarriage(engine,1),flat=m.vehicles.entity(child),body=flat.body;
  const frame=async(count:number)=>{
   const from=g.gameFrame();
   while(g.gameFrame()-from<count)await new Promise(requestAnimationFrame);
  };
  const state=()=>({mode:g.RAPIER.RigidBodyType[body.bodyType()],enabled:body.isEnabled(),attached:w.isVehicleAttached(child),
   frozen:flat.frozen,derailed:w.hasTrainDerailed(child)});
  w.setTrainSpeed(engine,0);w.setTrainCruiseSpeed(engine,0);
  await frame(2);
  const initial=state();
  w.attachVehicleToVehicle(child,engine,{x:-1000,y:0,z:0},{x:0,y:0,z:0});
  if(release!=='ordinary')w.freezeVehiclePosition(child,true);
  await frame(2);
  const attached=state();
  const detach=()=>w.detachVehicle(child,0,0,0,false);
  if(release==='thaw then detach')w.freezeVehiclePosition(child,false);
  else detach();
  const first=state();
  if(release==='thaw then detach')detach();
  if(release==='detach then thaw')w.freezeVehiclePosition(child,false);
  const released=state(),start=body.translation();
  w.setTrainSpeed(engine,9);w.setTrainCruiseSpeed(engine,9);
  await frame(20);
  const end=body.translation(),[x,y,z]=flat.carriage.position;
  return {initial,attached,first,released,final:state(),travel:Math.hypot(end.x-start.x,end.z-start.z),
   error:Math.hypot(end.x-x,end.y-z,end.z+y),faults:[...g.state().subsystemFaults,...m.gaveUp]};
 },release);
 console.log('Rail attachment',release,JSON.stringify(result));
 const rail={mode:'KinematicPositionBased',enabled:true,attached:false,frozen:false,derailed:false};
 expect(result.faults).toEqual([]);
 expect(result.initial).toEqual(rail);
 expect(result.attached).toEqual({...rail,attached:true,frozen:release!=='ordinary'});
 expect(result.first).toEqual({...rail,attached:release==='thaw then detach',frozen:release==='detach then thaw'});
 expect(result.released).toEqual(rail);
 expect(result.final).toEqual(rail);
 expect(result.travel).toBeGreaterThan(3);
 expect(result.error).toBeLessThan(.01);
});
