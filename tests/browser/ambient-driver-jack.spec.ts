import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

test('pulling a dying traffic driver out cancels the later seat death without losing the scanned body',async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,400);
 await page.evaluate(async()=>{
  const g=(window as any).__game,car=g.scanVehicle,entry=g.carEntry();
  await entry.clips.load(car.animGroup);
  const door=car.worldPoint(entry.doorPoint(car,'left')),centre=car.car.body.translation();
  const dx=door.x-centre.x,dz=door.z-centre.z,k=.8/Math.hypot(dx,dz);
  const x=door.x+dx*k,z=door.z+dz*k,y=g.groundAt(x,z,door.y+4);
  if(y===null)throw Error('No ground at the driver door');
  g.placePlayer(x,y,z);
 });
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.carEntry().car===g.scanVehicle&&g.carEntry().phase==='open';
 },undefined,{timeout:10000});
 const jack=await page.evaluate(async()=>{
  const g=(window as any).__game,traffic=g.traffic(),car=g.scanVehicle,ref=g.scanDriver,entry=g.carEntry();
  const old=traffic.onDriverDiesOut,people=g.pedestrians().people;
  const record=g.jackedTraffic={seat:ref.body,old:new Set(people),extraExits:0};
  traffic.onDriverDiesOut=(v:any,...args:any[])=>{if(v===car)record.extraExits++;return old(v,...args);};
  const shot=traffic.driverShot(car,1000,false,'remote',22),start=traffic.simulationMs;
  while(!car.driverOut&&traffic.simulationMs-start<2000)await new Promise(requestAnimationFrame);
  return {shot,phase:entry.phase,driverOut:car.driverOut,elapsed:traffic.simulationMs-start,start};
 });
 console.log(JSON.stringify(jack));
 expect(jack).toMatchObject({shot:'killed',phase:'pullout',driverOut:true});
 expect(jack.elapsed).toBeLessThan(2000);
 await page.waitForFunction(()=>(window as any).__game.carEntry().seated,undefined,{timeout:14000});
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>!(window as any).__game.carEntry().active,undefined,{timeout:14000});
 const result=await page.evaluate(async start=>{
  const g=(window as any).__game,view=g.pedestrians().playerPedScanner,ref=g.scanDriver;
  const exit=g.traffic().simulationMs;
  while(g.traffic().simulationMs<Math.max(exit+1000,start+2500))await new Promise(requestAnimationFrame);
  const {seat,old,extraExits}=g.jackedTraffic;
  const bodies=g.pedestrians().people.filter((p:any)=>!old.has(p)&&p.health===0&&p.lastVehicle===g.scanVehicle);
  const i=view.references.indexOf(ref);
  return {extraExits,count:bodies.length,same:ref.body!==seat&&ref.body===bodies[0],
   projected:i>=0&&view.entities[i]===ref.body,unqueried:g.missionForProfiling().peds.handleOf(ref.body)===undefined};
 },jack.start);
 console.log(JSON.stringify(result));
 expect(result).toEqual({extraExits:0,count:1,same:true,projected:true,unqueried:true});
});
