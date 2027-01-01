import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const [model,offset,hour] of [[532,11472,7],[531,11452,21],[532,11472,22],[531,11452,6]] as const)
test(`farm generator ${model} at ${hour}:00`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const setup=await page.evaluate(({offset,hour})=>{
  const g=(window as any).__game,f=g.fleet(),r=g.missionForProfiling().runtime;
  const slot=r.globals.getInt32(offset,true),id='script:'+slot;
  const record=f.records.find((r:any)=>r.id===id);
  const [x,y,z]=record.position;
  r.game.carGenerators.switch(slot,0,g.gameTimeMs());
  g.sim.timeMinutes=hour*60;
  g.placePlayer(x+24,z+.5,-y);
  return {slot,id,x,y,model:record.modelId};
 },{offset,hour});
 expect(setup.model).toBe(model);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded&&g.groundAt(x,-y,135)!=null&&g.traffic().paths?.areas.has(18);
 },setup,{timeout:30000});
 await page.evaluate(({slot,hour})=>{
  const g=(window as any).__game;
  g.sim.timeMinutes=hour*60;
  g.missionForProfiling().runtime.game.carGenerators.switch(slot,101,g.gameTimeMs());
  g.fleet().generateEvenIfClose();
 },{slot:setup.slot,hour});
 await page.waitForFunction(id=>[...(window as any).__game.fleet().generated.values()].includes(id),setup.id,{timeout:22000});
 const state=await page.evaluate(async id=>{
  const g=(window as any).__game,f=g.fleet(),t=g.traffic();
  const car=[...f.generated.keys()].find(v=>f.generated.get(v)===id),driver=t.driverRecord(car);
  const p=car.body.translation(),start=g.gameTimeMs();
  const initial={from:driver?.current.from.address.node,to:driver?.current.to.address.node,speed:driver?.cruiseSpeed,
   wait:f.generatorState.get(id).waitUntilFarFromPlayer,traffic:car.trafficOrigin,occupied:!!t.driverOf(car)};
  while(g.gameTimeMs()-start<4500)await new Promise(requestAnimationFrame);
  const q=car.body.translation();
  const same=f.generated.get(car)===id;
  // Isolate retirement from camera and streaming. Check both ranges
  // before the next physics tick so a moving car cannot cross the boundary.
  f.generationMultiplier=()=>1;f.cameraFrontZ=()=>0;
  f.canChangePopulation=()=>true;f.vehicleOnScreen=()=>false;
  const at=(distance:number)=>{
   const focus=g.sim.worldFocus;
   car.body.setTranslation({x:focus.x+distance,y:focus.y,z:focus.z},true);
   f.nextCheck=0;f.update(g.gameTimeMs(),true);
   return !car.disposed&&f.generated.get(car)===id;
  };
  const kept=at(169),far=at(171),extended=far&&at(254),expired=!far||!at(256);
  return {...initial,distance:Math.hypot(p.x-q.x,p.z-q.z),same,kept,far,extended,expired,faults:g.state().subsystemFaults};
 },setup.id);
 console.log('farm',model,hour,JSON.stringify(state));
 const daytime=hour>=7&&hour<=21;
 expect(state).toMatchObject({traffic:daytime,occupied:daytime,same:true,kept:true,far:daytime,extended:daytime,expired:true,faults:[]});
 if(daytime){
  expect(state).toMatchObject({from:model===532?76:104,to:model===532?72:92,speed:7,wait:true});
  expect(state.distance).toBeGreaterThan(1);
 }else expect(state.distance).toBeLessThan(1);
});
