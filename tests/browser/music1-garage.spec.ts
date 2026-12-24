import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('MUSIC1 drives the stolen van through the open garage and lets CJ out',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1643.42,-1524.69,12.61));
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold&&Math.abs(g.sim.player.position.x-1643.42)<3;});
 const van=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(413,{x:1643.42,y:-1524.69,z:12.61},0));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),van);
 await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  w.setVehicleTraction(h,2);w.warpPedIntoCar(1,h);r.loadAndLaunchMission(31);
  const t=r.active.find(({thread}:any)=>thread.base>0).thread;
  // Start at the final GOSUB with the wrapper's and caller's real return addresses.
  t.name='MUSIC1';t.ip=t.base+981620-969731;
  t.restoreMainStack([t.base+969749-969731,t.base+976536-969731]);
  t.locals.setInt32(47*4,h,true);
  [1643.42,-1524.69,12.61].forEach((n,j)=>t.locals.setFloat32((52+j)*4,n,true));
 },van);
 // The delivery starts with manual driving disabled. The autopilot takes
 // the driver seat for the first step of the authored drive/leave/walk task.
 let entered=false,exited=false,manual=false,final:any;
 await expect.poll(async()=>{
  const s=await page.evaluate(h=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const van=m.vehicles.entity(h),grip=van?.input.tires.vehicleGrip;
   const driver=w.pedVehicle(1)===h;
   return {active:r.active.some(({thread}:any)=>thread.name==='MUSIC1'),control:m.playerControl,
    open:r.game.garages.isOpen('MUL_LAN'),p:w.pedPosition(1),driver,scripted:van?.scriptDriven,
    physics:grip?.physicsStatus,traction:grip?.carTraction,step:r.missionLocals.getInt32(179*4,true),
    passed:r.game.missionPassedKey,failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },van);
  if(s.driver&&!s.scripted&&s.traction===2&&!s.physics)manual=true;
  if(!entered&&s.open&&s.scripted&&s.driver&&s.p.y>-1519){
   expect(s).toMatchObject({control:false,physics:true,traction:2,step:0});
   entered=true;
   await page.screenshot({path:info.outputPath('drive.png')});
  }
  if(s.open&&s.step>=1&&!s.driver)exited=true;
  final=s;
  return !s.active||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:40000,intervals:[100]}).toBe(true);
 expect(errors).toEqual([]);
 expect({manual,entered,exited}).toEqual({manual:true,entered:true,exited:true});
 expect(final).toMatchObject({active:false,control:true,open:false,driver:false,passed:'STRAP_1',failed:[],skipped:[]});
});
