import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a four-star Vortex driver draws a Hydra despite using road vehicle physics',async({page})=>{
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.police()?.snapshot().ready);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const fleet=g.fleet(),scheduler=fleet.ambientAircraft,p=g.sim.player.position;
  const x=p.x+4,ground=g.groundAt(x,p.z,20);
  if(ground===null)throw Error('No road under the Vortex');
  // CREATE_CAR adds the model base offset. Align both axles before freezing.
  const h=m.vehicles.create(539,{x,y:-p.z,z:ground},0);
  if(!await m.vehicles.whenSettled(h))throw Error('Vortex did not spawn');
  const car=m.vehicles.entity(h);
  fleet.placeScriptVehicleOnRoad(car);
  w.freezeVehiclePosition(h,true);
  w.warpPedIntoCar(1,h);
  if(fleet.occupied!==car||w.pedVehicle(1)!==h)throw Error('CJ did not take the Vortex');
  r.game.setMaximumWantedLevel(6);
  g.police().law.setLevel(4);
  // Only backdate the shared cooldown. No pending model or pilot is injected.
  scheduler.lastGeneration=(g.gameTimeMs()-60001)>>>0;
  const until=g.gameFrame()+180;
  let selected:number|undefined;
  while(g.gameFrame()<until){
   selected??=scheduler.pendingModel;
   const jet=[...fleet.planes].find(v=>v.ambientFlight);
   if(jet)return {selected,model:jet.modelId,mission:jet.planePilot?.mission,
    driving:fleet.occupied===car&&w.pedVehicle(1)===h,faults:g.state().subsystemFaults};
   await new Promise(requestAnimationFrame);
  }
  throw Error('No interceptor '+JSON.stringify({selected,wanted:g.police().law.level,faults:g.state().subsystemFaults}));
 });
 console.log('Vortex interceptor',JSON.stringify(result));
 expect(result).toEqual({selected:520,model:520,mission:59,driving:true,faults:[]});
 expect(errors).toEqual([]);
});
