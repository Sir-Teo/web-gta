import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a pistol shot turns the LACRAK map door on its original hinge',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.switchEntryExit('LACRAK',true);
  const e=g.entryExits().pool.find((d:any)=>d.name==='LACRAK'&&d.area===0);
  // Keep the first push for this test. An ambient walker can reach the
  // hinge during the entrance fade, before we observe its closed pose.
  (e.link??e).pedCount=0;
  w.setPedCoordinatesDontWarpGang(1,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-.95);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  // The mission changes area before the streamed interior replaces the street.
  return g.missionForProfiling().runtime.game.currentArea===5&&g.terrainForProfiling()?.area===5&&
   g.entryExits().state===0&&g.state().fadeAlpha===0&&g.sim.player.grounded;
 },undefined,{timeout:45000});
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedCoordinatesDontWarpGang(1,310.4,1122.36,1082.89);
  w.setCharHeading(1,270);w.givePedWeapon(1,22,2);w.setPedCurrentWeapon(1,22);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return Math.abs(g.sim.player.position.x-310.4)<.3&&g.sim.player.grounded&&w.ready&&w.inventory.selected===22;
 });
 const shot=await page.evaluate(async()=>{
  const g=(window as any).__game,w=g.weapons(),terrain=g.terrainForProfiling();
  for(const [handle,source] of terrain.sources){
   if(source.modelName!=='gen_doorint04'||Math.abs(source.placement.position[0]-311.914)>.1)continue;
   const body=g.sim.world.getCollider(handle).parent(),panel=body.collider(2),original=w.onObjectShot;
   const sample=()=>({pivot:{...body.translation()},spin:body.angvel().y,angle:2*Math.atan2(body.rotation().y,body.rotation().w),panelX:panel.translation().x});
   const before=sample(),contacts:{arm:number;nx:number;weapon:number}[]=[];
   let fired=false;
   try{
    w.onObjectShot=function(...args:any[]){
     const [hit,point]=args;
     if(hit.collider.handle===panel.handle)contacts.push({arm:point.z-before.pivot.z,nx:hit.normal.x,weapon:args[4]});
     return original.apply(this,args);
    };
    fired=g.fireAt(before.pivot.x,g.sim.player.position.y+1.3,-1122.36);
   }finally{w.onObjectShot=original;}
   const hit=sample(),at=g.gameTimeMs();
   while(g.gameTimeMs()-at<150)await new Promise(requestAnimationFrame);
   return {fired,before,contacts,hit,later:sample()};
  }
  throw Error('Missing LACRAK back-room door');
 });
 expect(shot.fired).toBe(true);
 expect(shot.contacts).toHaveLength(1);
 const [{arm,nx,weapon}]=shot.contacts;
 expect(weapon).toBe(22);
 expect(arm).toBeCloseTo(-.805,2);
 expect(nx).toBeCloseTo(-1,5);
 expect(shot.before.spin).toBe(0);
 expect(shot.before.angle).toBeCloseTo(0,5);
 // Response 6 uses -10 × normal in Rapier units and GEN_DOORINT04 has turn mass 5.
 expect(shot.hit.spin).toBeCloseTo(arm*(-10*nx)/5,3);
 expect(shot.later.pivot).toEqual(shot.before.pivot);
 expect(shot.later.angle).toBeLessThan(-.1);
 expect(shot.later.panelX-shot.before.panelX).toBeGreaterThan(.06);
});
