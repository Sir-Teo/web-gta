import {test,expect} from '@playwright/test';
import {startAtPine} from './angelPine';
test.use({isMobile:true,hasTouch:true,viewport:{width:667,height:375}});

test('Badlands witness leaves the cabin and reaches the getaway car',async({page},info)=>{
 test.setTimeout(145000);
 await startAtPine(page,13);
 // Stage the travel and the four guards' deaths. The mission itself creates
 // the witness, assigns the escape route and unlocks the car.
 const place=(x:number,y:number,z:number)=>page.evaluate(([x,y,z])=>{
  (window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z);
 },[x,y,z]);
 await place(-2043.34,-2525.99,30);
 const ready=(stage:number)=>page.waitForFunction(stage=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return m.playerControl&&!g.state().terrainHold&&r.namedThread('BCRASH1')&&r.globals.getInt32(27860,true)===stage;
 },stage,{timeout:45000});
 await ready(-1);
 await place(-2346.7,-2240.18,17.29);
 await ready(0);
 await place(-2779,-1689,141);
 await ready(1);
 await place(-2793.85,-1557.72,140);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  for(const i of [291,292,293,294])r.world.setPedHealth(r.missionLocals.getInt32(i*4,true),0);
 });
 const escape=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,n=(i:number)=>r.missionLocals.getInt32(i*4,true);
  const h=n(284),v=n(322);
  return {stage:r.globals.getInt32(27860,true),pos:w.pedPosition(h),alive:w.pedHealth(h)>0,control:m.playerControl,
   inside:v>0&&h>1&&w.pedVehicle(h)===v,driver:w.vehicleDriver(v)===h,
   faults:g.state().subsystemFaults,errors:m.gaveUp,skips:[...m.skipped.values()]};
 });
 // The witness must pass through the door under the two original
 // TASK_FOLLOW_PATH_NODES_TO_COORD orders at 1196198 and 1196221.
 await expect.poll(async()=>{
  const s=await escape();
  return s.pos?.x;
 },{timeout:18000,intervals:[150]}).toBeLessThan(-2822);
 await expect.poll(escape,{timeout:25000,intervals:[240]}).toMatchObject({
  alive:true,inside:true,driver:true,faults:[],errors:[],skips:[],
 });
 const boarded=await escape();
 console.log('witness in car',boarded);
 // After recording 170 starts, BCRASH1 temporarily controls CJ for the
 // getaway shot. A stationary car with the right driver cannot pass.
 await expect.poll(async()=>{
  const s=await escape();
  return {...s,moving:Math.hypot(s.pos.x-boarded.pos.x,s.pos.y-boarded.pos.y)>8};
 },{timeout:20000}).toMatchObject({stage:4,moving:true,alive:true,control:true,inside:true,driver:true,
  faults:[],errors:[],skips:[]});
 await page.screenshot({path:info.outputPath('cabin.png')});
});
