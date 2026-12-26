import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a guard switching weapons and moving in the same script tick uses the new weapon',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state().player.grounded);
 await endStoryMission(page);
 const handles=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const guard=m.peds.create(4,'MALE01',{x:p.x+5,y:-p.z,z:p.y});
  const target=m.peds.create(4,'MALE01',{x:p.x+90,y:-p.z,z:p.y});
  m.peds.setInvulnerable(guard,true);
  return {guard,target};
 });
 await page.waitForFunction(({guard,target})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(guard)&&!!m.peds.entity(target);
 },handles);
 const waitForWeapon=(type:number)=>page.waitForFunction(({guard,type})=>{
  return (window as any).__game.missionForProfiling().peds.entity(guard)?.weapon?.info.type===type;
 },{guard:handles.guard,type});
 // VCRASH1 changes the weapon and sends the guard for the dropped briefcase
 // without yielding. The target is outside the rifle's engagement range.
 const changeAndMove=(type:number)=>page.evaluate(({guard,target,type})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,q=w.pedPosition(guard);
  w.givePedWeapon(guard,type,9999);
  w.givePedScriptedTask(guard,{kind:'goToCoordWhileShooting',x:q.x+5,y:q.y,z:q.z,speed:6,
   turnRadius:1,stopRadius:.5,target},0x0637);
  return {branch:m.peds.entity(guard).order?.aimBranch,x:q.x as number};
 },{...handles,type});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.givePedWeapon(h,30,100),handles.guard);
 await waitForWeapon(30);
 const start=await changeAndMove(28);
 expect(start.branch).toBe('arm');
 await waitForWeapon(28);
 await expect.poll(()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.pedPosition(h).x,
  handles.guard),{timeout:8000}).toBeGreaterThan(start.x+3);
 expect((await changeAndMove(30)).branch).toBe('gunControl');
});

test('a guard upgrading the same MP5 uses its new range before the weapon animation loads',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state().player.grounded);
 await endStoryMission(page);
 const guard=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(4,'MALE01',{x:p.x+42,y:-p.z,z:p.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),guard);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedWeaponSkill(h,0);
  w.givePedWeapon(h,29,100);
 },guard);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.weapon?.info.weaponRange===40,guard);
 const result=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,ped=m.peds.entity(h);
  const q=w.pedPosition(h),p=w.pedPosition(1);
  const distance=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
  w.setPedWeaponSkill(h,1);
  w.givePedScriptedTask(h,{kind:'goToCoordWhileShooting',x:q.x+5,y:q.y,z:q.z,speed:6,
   turnRadius:1,stopRadius:.5,target:1},0x0637);
  // An extra physics step can run in the same frame before the asset promise resolves.
  g.pedestrians().beforeStep(1/60,[]);
  return {distance,loadedRange:ped.weapon.info.weaponRange,branch:ped.order?.aimBranch};
 },guard);
 expect(result.distance).toBeGreaterThan(40);
 expect(result.distance).toBeLessThan(45);
 expect(result.loadedRange).toBe(40);
 expect(result.branch).toBe('gunControl');
});
