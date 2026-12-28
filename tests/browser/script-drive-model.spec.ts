import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

function visibleAfterCut(ped:number){
 const r=(window as any).__game.missionForProfiling().runtime;
 return !r.game.camera.startInterScript&&r.world.pedIsOnScreen(ped);
}

for(const requested of [false,true])test(requested?'a visible driver keeps walking when a requested car cannot appear':
 'SCRASH2 keeps the destination on foot when no taxi is available',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ped=await page.evaluate(()=>{
  const g=(window as any).__game;
  return g.missionForProfiling().peds.create(4,18,{x:2515,y:-1681,z:g.sim.player.position.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),ped);
 if(requested){
  await page.evaluate(()=>{
   const camera=(window as any).__game.missionForProfiling().runtime.game.camera;
   camera.setCamPositionForFixedMode({x:2522,y:-1681,z:16},{x:0,y:0,z:0});
   camera.takeControlNoEntity({x:2515,y:-1681,z:14},2,1);
  });
  await page.waitForFunction(visibleAfterCut,ped);
 }
 const result=await page.evaluate(async({h,requested})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  // The parked Greenwood on Grove Street is within a mission actor's 30 m scan.
  // Keep this scene free of available cars for both destination fallbacks.
  w.clearAreaOfVehicles({x:2485,y:-1711,z:-10},{x:2545,y:-1651,z:50});
  // Original Snail Trail driver command. Give it a short walk on loaded ground with no vehicle available.
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const space=new Uint8Array([...bytes.slice(1436886,1436913),0x4e,0]);
  // VCR2 requests a Cheetah with selector 1. Vary only this operand in the second case.
  if(requested){
   if(space[space.length-5]!==0)throw Error('Unexpected drive model operand');
   space[space.length-5]=1;
  }
  const t=r.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(79*4,h,true);
  [2501,-1673,13].forEach((v,i)=>t.locals.setFloat32((135+i)*4,v,true));
  while(r.active.some((a:any)=>a.thread===t))await new Promise(resolve=>requestAnimationFrame(resolve));
  const order=m.peds.entity(h)?.order;
  return {kind:order?.kind,target:order?.target,move:order?.moveState,vehicle:w.pedVehicle(h),issues:m.gaveUp,skipped:[...m.skipped.values()]};
 },{h:ped,requested});
 console.log('on foot',requested,JSON.stringify(result));
 expect(result).toMatchObject({kind:'followNodeRoute',target:{x:2501,z:1673},move:6,issues:[],skipped:[]});
 expect(result.vehicle).toBeFalsy();
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedPosition(h).x<2512,ped,{timeout:15000});
});

test('the camera can come around while a driver is still walking to the last free seat',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const actors=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),camera=m.runtime.game.camera;
  camera.setCamPositionForFixedMode({x:2522,y:-1681,z:16},{x:0,y:0,z:0});
  camera.takeControlNoEntity({x:2535,y:-1681,z:14},2,1);
  return {bike:m.vehicles.create(481,{x:2510,y:-1680,z:-100},90),
   ped:m.peds.create(4,18,{x:2515,y:-1681,z:g.sim.player.position.y})};
 });
 await page.waitForFunction(({ped,bike})=>{
  const m=(window as any).__game.missionForProfiling(),b=m.vehicles.entity(bike);
  return !m.runtime.game.camera.startInterScript&&b?.body.isEnabled()&&m.peds.entity(ped)?.vehicleScanner?.entities?.includes(b)&&!m.runtime.world.pedIsOnScreen(ped);
 },actors);
 const chosen=await page.evaluate(({ped,bike})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  r.world.markVehicleNoLongerNeeded(bike);
  r.world.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:-1,x:2501,y:-1673,z:13,speed:10,driveStyle:0,model:415,drivingStyle:2},0x05d1);
  r.game.camera.takeControlNoEntity({x:2515,y:-1681,z:14},2,1);
  return m.peds.entity(ped).order?.vehicle;
 },actors);
 expect(chosen).toBe(actors.bike);
 await page.waitForFunction(visibleAfterCut,actors.ped);
 await page.evaluate(({bike})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,bike),actors);
 await expect.poll(()=>page.evaluate(({ped})=>{
  const m=(window as any).__game.missionForProfiling(),order=m.peds.entity(ped)?.order;
  return [order?.kind,order?.target?.x,order?.target?.z,order?.moveState];
 },actors)).toEqual(['followNodeRoute',2501,1673,6]);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedPosition(h).x<2512,actors.ped,{timeout:15000});
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1))).toBe(actors.bike);
});
