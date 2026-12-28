import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('the campaign quarry crane attaches CJ, turns, winds and releases him on foot',async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 // INITIAL owns all three pieces. Approach 0400's offset on the base so MAIN's
 // CRANES can request and start the original streamed script (slot 69).
 const approach=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,705.158,916.008,-19.652));
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects;
  const global=(offset:number)=>r.globals.getInt32(offset,true);
  const [base,cab,arm]=[10960,10964,10968].map(global);
  const tasks=r.active.filter((s:any)=>s.thread.name==='CRANE3'),t=tasks[0]?.thread;
  const local=(i:number)=>t?.locals.getInt32(4*i,true),camera=g.render().fixedCamera;
  const scripts=r.game.streamedScripts,inv=g.weapons().inventory,pistol=inv.ammo.get(22);
  return {time:g.gameTimeMs(),hold:g.state().terrainHold,count:tasks.length,phase:local(3),handles:[0,1,2].map(local),
   script:t?scripts.indexOfMemory(t.scriptSpace):undefined,slot:scripts.properIndexFromScriptIndex(69),weapon:inv.selected,ammo:pistol.clip+pistol.reserve,
   prompted:global(41968),locked:global(41972),base,cab,arm,magno:o.exists(global(10908)),position:w.pedPosition(1),heading:w.pedHeading(1),
   turn:o.getHeading(cab),pitch:o.at(arm).rotation.y*180/Math.PI,armHeading:o.getHeading(arm),height:m.ropes.find(arm)?.height,
   attached:m.world.playerAttachedObject(),frozen:g.sim.playerFrozen,hidden:g.render().scriptPlayerHidden,
   collider:g.sim.playerCollider.isEnabled(),proofs:g.sim.playerProofs,crane:r.game.playerInfo.controlsCrane,mini:r.game.miniGameInProgress,
   camera:camera?.position.toArray(),target:camera?.target().toArray(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 const prompt=async()=>{
  await approach();
  await expect.poll(async()=>{const s=await sample();return [s.hold,s.phase,s.prompted];},{timeout:15000}).toEqual([false,1,1]);
 };
 await prompt();
 const ready=await sample();
 expect(ready.count).toBe(1);
 expect(ready.slot).toBeGreaterThanOrEqual(0);
 expect(ready.script).toBe(ready.slot);
 expect(ready.handles).toEqual([ready.base,ready.cab,ready.arm]);
 expect(ready.magno).toBe(true);
 expect(ready.locked).toBe(0);
 await page.evaluate(()=>{
  const inv=(window as any).__game.weapons().inventory;
  inv.give(22,50);inv.select(22);
 });
 const press=async(key:string,until:(s:Awaited<ReturnType<typeof sample>>)=>boolean)=>{
  await page.keyboard.down(key);
  try{await expect.poll(async()=>until(await sample()),{timeout:5000,intervals:[20,40]}).toBe(true);}
  finally{await page.keyboard.up(key);}
 };
 const enter=async()=>{
  await press('KeyF',s=>s.mini);
  await expect.poll(async()=>(await sample()).phase).toBe(3);
  return sample();
 };
 const exit=async()=>{
  await press('KeyF',s=>!s.mini);
  const state=await sample();
  expect(state.attached).toBeUndefined();
  expect(state.camera).toBeUndefined();
  expect(state).toMatchObject({crane:0,mini:false,hidden:false,frozen:false,collider:true,weapon:22,ammo:50,
   proofs:{bullet:false,fire:false,explosion:false,collision:false,melee:false},faults:[]});
  expect(state.position.x).toBeCloseTo(706.2595,2);
  expect(state.position.y).toBeCloseTo(918.6275,2);
  expect(state.heading).toBeCloseTo(127.184,2);
  await expect.poll(async()=>(await sample()).prompted).toBe(0);
  return state;
 };
 const inside=await enter();
 console.log('entered',JSON.stringify(inside));
 expect(inside).toMatchObject({crane:4,mini:true,hidden:true,frozen:true,turn:135,pitch:45});
 expect(inside.heading).toBeCloseTo(135,3);
 expect(inside.camera).toHaveLength(3);
 expect(inside.target).toHaveLength(3);
 await press('KeyA',s=>s.turn>inside.turn+3);
 await press('KeyW',s=>s.pitch>inside.pitch+2);
 await press('Space',s=>s.height>inside.height+.02);
 const raised=await sample();
 await press('ShiftLeft',s=>s.height<raised.height-.01);
 const moved=await sample();
 console.log('moved',JSON.stringify(moved));
 expect(moved.armHeading).toBeCloseTo(moved.turn,3);
 expect(moved.heading).toBeCloseTo(moved.turn,3);
 expect(moved.camera).not.toEqual(inside.camera);
 expect(moved.target).not.toEqual(inside.target);
 console.log('outside',JSON.stringify(await exit()));
 // Re-use the same still-running CRANE3 with its new cab heading.
 await prompt();
 const again=await enter();
 console.log('re-entered',JSON.stringify(again));
 expect(again.turn).toBeCloseTo(moved.turn,3);
 expect(again.heading).toBeCloseTo(again.turn,3);
 for(const state of [inside,moved,again]){
  expect(state.attached).toBe(state.base);
  expect(state).toMatchObject({count:1,weapon:0,collider:false,proofs:{bullet:true,fire:true,explosion:true,collision:true,melee:true}});
  expect(state.position.x).toBeCloseTo(709.45,3);
  expect(state.position.y).toBeCloseTo(915.93,3);
  expect(state.position.z).toBeCloseTo(-17.66,3);
 }
 await exit();
 // At Android +550 only the attachment depends on the remote dock base.
 // Remove that one object for a final visit. The quarry itself still works.
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.objects.remove(r.globals.getInt32(10908,true));
 });
 await prompt();
 const noDock=await enter();
 console.log('dock absent',JSON.stringify(noDock));
 expect(noDock).toMatchObject({count:1,magno:false,crane:4,weapon:22,mini:true,hidden:true,frozen:true});
 expect(noDock.attached).toBeUndefined();
 expect(noDock.position.x).toBeCloseTo(713.5652,2);
 expect(noDock.position.y).toBeCloseTo(906.2935,2);
 await exit();
 // Once CJ is outside the 100 m box the thread must retire.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2510,-1680,13));
 await expect.poll(async()=>(await sample()).count,{timeout:15000}).toBe(0);
 expect((await sample()).faults).toEqual([]);
 expect(errors).toEqual([]);
});
