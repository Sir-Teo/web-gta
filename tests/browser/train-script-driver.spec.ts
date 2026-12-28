import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const left of [true,false])test('a 0129 Streak driver '+(left?'resists F until 039E clears':'leaves when CJ shuffles across from the right'),async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.disableRandomTrains=true;
  r.game.pedDensityMultiplier=0;
  g.placePlayer(1725,24,1946);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.state().terrainHold&&Math.abs(g.sim.player.position.x-1725)<3;
 });
 const ids=await page.evaluate(async left=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const decoder='/src/assets/scm.ts',{decodeScmInstruction}=await import(decoder);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const h=w.createMissionTrain(15,1725.55,-1953.278,12.5,true);
  await m.vehicles.whenSettled(h);
  w.setTrainSpeed(h,0);w.setTrainCruiseSpeed(h,0);
  const first=w.vehicleDriver(h),train=m.vehicles.entity(h);
  // Use the original 0129 operands and result local, then terminate only this tiny thread.
  const cmd=decodeScmInstruction(bytes,2815824);
  if(cmd.name!=='CREATE_CHAR_INSIDE_CAR')throw Error(cmd.name);
  const code=new Uint8Array(cmd.end-cmd.offset+2);
  code.set(bytes.subarray(cmd.offset,cmd.end));code[code.length-2]=0x4e;
  const t=r.start(0,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;t.locals.setInt32(37*4,h,true);t.run(g.gameTimeMs(),100,1);
  const replacement=t.locals.getInt32(39*4,true);
  const at=train.exitFoot(g.sim.world,left?-1:1);
  g.placePlayer(at.x,at.y+.05,at.z);
  return {h,first,replacement};
 },left);
 expect(ids.first).toBeGreaterThan(1);
 expect(ids.replacement).toBeGreaterThan(1);
 expect(ids.first).not.toBe(ids.replacement);
 const sample=()=>page.evaluate(({h,first,replacement})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,f=g.fleet(),crowd=g.pedestrians();
  const train=m.vehicles.entity(h),ped=m.peds.entity(replacement);
  return {owner:w.vehicleDriver(h),ready:g.sim.player.grounded&&m.playerControl&&f.trainForEntry()===train,
   entering:f.entryTrain===train,aboard:f.occupiedTrain===train,collider:g.sim.playerCollider.isEnabled(),
   firstOut:crowd.people.includes(m.peds.entity(first)),replacementOut:crowd.people.includes(ped)&&m.peds.handleOf(ped)===replacement,
   ride:w.pedVehicle(replacement)??-1,drivers:[...crowd.seatedPeds()].filter(p=>p.car===train&&p.seat==='driver').map(p=>m.peds.handleOf(p)),
   seats:g.weapons().seatedPeds(false,train.body.handle).length,errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },ids);
 const seated={owner:ids.replacement,drivers:[ids.replacement],firstOut:true,replacementOut:false,ride:ids.h,seats:1,
  entering:false,aboard:false,collider:true,errors:[]};
 await expect.poll(sample,{timeout:12000}).toMatchObject({...seated,ready:true});
 if(left){
  const protect=(value:boolean)=>page.evaluate(({id,value})=>{
   const g=(window as any).__game;
   g.missionForProfiling().runtime.world.setPedCantBeDraggedOut(id,value);
   return g.gameTimeMs();
  },{id:ids.replacement,value});
  const start=await protect(true);
  await page.keyboard.press('KeyF');
  await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+1200,start);
  console.log('protected',JSON.stringify(await sample()));
  expect(await sample()).toMatchObject({...seated,ready:false});
  await protect(false);
  await expect.poll(sample).toMatchObject({...seated,ready:true});
 }
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(async({h,replacement})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),f=g.fleet(),t=m.vehicles.entity(h);
  const start=g.gameTimeMs(),clips=new Set<string>();
  while(g.gameTimeMs()-start<12000&&(f.occupiedTrain!==t||t.cabEntry)){
   await new Promise(requestAnimationFrame);
   const view=g.occupants().views.get(`script:${t.body.handle}:driver`)?.view;
   if(view?.root.visible&&m.runtime.world.pedVehicle(replacement)===h)clips.add(view.snapshot().vehicleClip);
  }
  return [...clips];
 },ids);
 console.log('handoff',JSON.stringify({result,state:await sample()}));
 await expect.poll(sample).toMatchObject({owner:1,aboard:true,collider:false,entering:false,drivers:[],replacementOut:true,ride:-1,seats:0,errors:[]});
 expect(result).toContain(left?'truck_jackedlhs':'truck_getout_lhs');
});
