import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const model of [452,553,487])test(`099A suspends gravity without stopping airborne vehicle ${model}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  // Above dry terrain, clear of wheel contacts and waves. The airborne
  // Maverick still has rotor lift, and a newly created boat starts anchored.
  const id=m.vehicles.create(model,{x:2484,y:-1675,z:35},0);
  const v=await m.vehicles.whenSettled(id);
  if(!v)throw Error('Vehicle failed to stream');
  if(model===452)w.anchorBoat(id,false);
  w.setVehicleForwardSpeed(id,6);
  const sample=async(enabled:boolean)=>{
   const {thread}=r.start(0,[],{space:Uint8Array.of(0x9a,9,3,0,0,4,+enabled,0x4e,0)});
   thread.locals.setInt32(0,id,true);
   if(thread.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('099A did not complete');
   const b=v.body,at=b.translation(),vy=b.linvel().y,frame=g.gameFrame();
   while(g.gameFrame()-frame<2)await new Promise(requestAnimationFrame);
   const end=b.translation();
   return {collision:b.collider(0).isEnabled(),travel:Math.hypot(end.x-at.x,end.z-at.z),vy:b.linvel().y,delta:b.linvel().y-vy};
  };
  return {before:await sample(true),disabled:await sample(false),restored:await sample(true),
    faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },model);
 console.log('099A motion',model,JSON.stringify(result));
 expect(result.faults).toEqual([]);
 for(const state of [result.before,result.disabled,result.restored]){
  expect(state.travel).toBeGreaterThan(.1);
  if(model!==487)expect(state.vy).toBeLessThan(-.3);
 }
 expect(result.before.collision).toBe(true);
 expect(result.disabled.collision).toBe(false);
 expect(result.restored.collision).toBe(true);
 if(model===487){
  // With gravity suspended the rotor accelerates the helicopter upward.
  expect(result.disabled.delta).toBeGreaterThan(.5);
  expect(result.before.delta).toBeLessThan(.2);
  expect(result.restored.delta).toBeLessThan(.2);
 }else{
  expect(result.before.delta).toBeLessThan(-.3);
  expect(Math.abs(result.disabled.delta)).toBeLessThan(.1);
  expect(result.restored.delta).toBeLessThan(-.3);
 }
});
