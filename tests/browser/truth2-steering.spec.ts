import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('TRUTH2 delays Camper steering for four game frames without delaying the brakes',async({page})=>{
 test.setTimeout(75000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const car=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(483,{x:2470,y:-1664,z:-100},0));
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.wheelsOnGround===4,car);
 await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(h),step=c.beforeStep;
  w.warpPedIntoCar(1,h);
  w.setDrunkInputDelay(0,4);
  (window as any).__camper=[];
  c.beforeStep=function(...args:any[]){
   const result=step.apply(this,args);
   (window as any).__camper.push({time:g.gameTimeMs(),axis:c.input.steering.steeringAxis,brake:args[2]});
   return result;
  };
 },car);
 await page.keyboard.down('Space');
 await page.keyboard.down('KeyD');
 await page.waitForFunction(()=>(window as any).__camper.some((f:any)=>f.axis>0));
 await page.keyboard.up('Space');
 await page.keyboard.up('KeyD');
 await page.waitForFunction(()=>{
  const samples=(window as any).__camper;
  return samples.at(-1).axis===0;
 });
 const frames=await page.evaluate(()=>(window as any).__camper as {time:number;axis:number;brake:boolean}[]);
 console.log('camper',JSON.stringify(frames));
 const brake=frames.find(f=>f.brake)!,turn=frames.find(f=>f.axis>0)!;
 expect(brake.axis).toBe(0);
 expect(turn.time-brake.time).toBeGreaterThanOrEqual(99);
 expect(frames.some(f=>!f.brake&&f.axis>0)).toBe(true);
});

test('TRUTH2 camera motion uses the mission intensity, then releases the fixed camera',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const {game}=(window as any).__game.missionForProfiling().runtime;
  game.camera.setCamPositionForFixedMode({x:2490,y:-1667,z:14},{x:0,y:0,z:0});
  game.camera.takeControlNoEntity({x:2490,y:-1650,z:14},2,1);
 });
 const view=()=>page.evaluate(()=>{
  const camera=(window as any).__game.render().camera,p=camera.position;
  return {radius:Math.hypot(p.x-2490,p.y-14),z:p.z,q:camera.quaternion.toArray()};
 });
 await expect.poll(async()=>(await view()).radius).toBeLessThan(.0001);
 const base=await view();
 const set=(n:number)=>page.evaluate(n=>(window as any).__game.missionForProfiling().runtime.game.playerInfo.setDrunkenness(n),n);
 await set(86);
 await expect.poll(async()=>(await view()).radius).toBeCloseTo(.02*86/255,6);
 const moving=await view();
 expect(moving.z).toBe(base.z);
 expect(moving.q).not.toEqual(base.q);
 await set(0);
 await expect.poll(view).toEqual(base);
});
