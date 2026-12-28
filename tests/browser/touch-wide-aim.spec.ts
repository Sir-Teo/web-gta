import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true});
test('touch aim steers an offscreen priority target onto the crosshair',async({page})=>{
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.placePlayer(2470,g.groundAt(2470,1676,20)+.025,1676);
 });
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const id=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  w.givePedWeapon(1,22,34);w.setPedCurrentWeapon(1,22);
  const id=m.peds.create(4,'MALE01',{x:p.x+16,y:-p.z,z:p.y});
  // CJ looks across the street. The pedestrian to his left is still in the
  // forward hemisphere and well within the pistol's acquisition range.
  const heading=Math.PI/2-64*Math.PI/180;
  g.turnPlayer(heading);g.render().yaw=heading-Math.PI;
  return id;
 });
 await page.waitForFunction(id=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(id);
  return g.weapons().ready&&p?.view.hasHitSpheres&&!p.collisionWait&&!p.collider.isSensor();
 },id);
 await page.evaluate(id=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezePedPosition(id,true);w.setPedIsTargetPriority(id,true);
 },id);
 const sample=()=>page.evaluate(id=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(id),r=g.render(),c=r.camera;
  const torso=p.view.bonePosition(3),ndc=c.position.clone().copy(torso).project(c);
  return {x:ndc.x,y:ndc.y,depth:ndc.z,yaw:r.yaw,locked:g.weapons().lock?.handle===p.collider.handle,
   selected:!!r.aimAssist&&c.position.clone().copy(torso).distanceTo(r.aimAssist)<.12,
   error:Math.hypot(ndc.x-.06,ndc.y-.2)};
 },id);
 await expect.poll(async()=>(await sample()).x).toBeLessThan(-1.5);
 const start=await sample();
 expect(start.depth).toBeGreaterThan(0);
 expect(start.depth).toBeLessThan(1);
 const aim=page.locator('.touch-button.aim');
 await aim.tap();
 await expect.poll(async()=>(await sample()).selected).toBe(true);
 console.log({start,selected:await sample()});
 await expect.poll(async()=>(await sample()).error).toBeLessThan(.06);
 await expect.poll(async()=>(await sample()).locked).toBe(true);
 const end=await sample();
 console.log({end});
 expect(end.yaw-start.yaw).toBeGreaterThan(.9);
 await aim.tap();
 await expect.poll(async()=>(await sample()).selected).toBe(false);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
