import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a pistol shot swings the CASINO6 freezer carcass around its fixed hook',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.currentArea=1;
  r.world.setPedAreaVisible(1,1);
  r.world.setPedCoordinates(1,958.7,2117.2,1010.031);
  r.world.setCharHeading(1,305);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.sceneForProfiling();
  return s.area===1&&!s.installingScene&&!s.terrainPause&&!s.scriptAreaHold&&g.sim.player.grounded;
 },undefined,{timeout:45000});
 const handle=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.world.givePedWeapon(1,22,8);r.world.setPedCurrentWeapon(1,22);
  // CASINO6 2190500, l208. Unlike l142–144 this one has no parent object.
  const o=r.game.objects.create('AB_CARCASS',{x:962.4035,y:2119.8171,z:1016.288},{external:false,missionCleanup:false});
  o.areaCode=1;
  return o.handle;
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game,w=g.weapons(),body=g.scriptObjectViews()?.bodyOf(h);
  return w.ready&&w.inventory.selected===22&&body?.collider(0).translation().x>960;
 },handle);
 const shot=await page.evaluate(async h=>{
  const g=(window as any).__game,objects=g.missionForProfiling().runtime.game.objects;
  const body=g.scriptObjectViews().bodyOf(h),o=objects.at(h),hook={...o.position};
  // Aim at the lowest sphere, almost five metres below the object's origin.
  const low=body.collider(0),start=low.translation(),fired=g.fireAt(start.x,start.y,start.z);
  const turn=objects.getTurnSpeed(h),velocity=objects.getVelocity(h),health=o.health;
  let peak=0,returnPeak=0,drift=0;
  const until=g.gameTimeMs()+5000;
  while((turn.x||turn.y)&&g.gameTimeMs()<until){
   await new Promise(requestAnimationFrame);
   const p=o.position,b=body.translation(),q=low.translation();
   drift=Math.max(drift,Math.hypot(p.x-hook.x,p.y-hook.y,p.z-hook.z),Math.hypot(b.x-hook.x,-b.z-hook.y,b.y-hook.z));
   // The low sphere should swing past its starting point, then reverse again.
   const travel=q.x-start.x;
   peak=Math.max(peak,travel);
   returnPeak=Math.max(returnPeak,-travel);
   if(returnPeak>.08&&travel>0)break;
  }
  return {fired,health,turn,velocity,peak,returnPeak,drift};
 },handle);
 expect(shot).toMatchObject({fired:true,health:950});
 expect(Math.hypot(shot.velocity.x,shot.velocity.y,shot.velocity.z)).toBe(0);
 // Force points north-east below the hook, so torque is +X, −Y in native axes.
 expect(shot.turn.x).toBeGreaterThan(0);
 expect(shot.turn.y).toBeLessThan(0);
 expect(shot.drift).toBeLessThan(.001);
 expect(shot.peak).toBeGreaterThan(.2);
 expect(shot.returnPeak).toBeGreaterThan(.08);
 expect(shot.returnPeak).toBeLessThan(shot.peak);
});
