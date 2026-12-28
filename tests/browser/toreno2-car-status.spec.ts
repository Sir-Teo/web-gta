import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('TORENO2 steers the driverless tanker while its driver struggles in a passenger seat',async({page})=>{
 test.setTimeout(90000);
 const bytes=readFileSync('public/play/world/files/scripts/main.scm');
 const {start}=readScmHeader(bytes).missions[76];
 const block=(from:number,to:number)=>[...bytes.subarray(start+from,start+to),0x4e,0];
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const cab=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(514,{x:2470,y:-1664,z:-100},0) as number);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.wheelsOnGround===4,cab);
 const driver=await page.evaluate(h=>(window as any).__game.missionForProfiling().peds.createRandomInCar(h,'driver') as number,cab);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.seat==='driver',driver);
 // Run the original WARP_FROM_CAR and WARP_INTO_CAR_AS_PASSENGER, then the
 // STATUS_PHYSICS, last left turn (500 ms) and cruise speed block during the struggle.
 const run=(code:number[])=>page.evaluate(({cab,driver,code})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const {thread}=r.start(0,[],{space:new Uint8Array(code),mission:true});
  thread.usesMissionCleanup=false;
  thread.locals.setInt32(34*4,cab,true);
  thread.locals.setInt32(35*4,driver,true);
  thread.run(g.gameTimeMs(),100,1);
  return g.gameTimeMs() as number;
 },{cab,driver,code});
 await run(block(6463,6493));
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.seat===0,driver);
 // Read the actual physics controls while the temporary action is still live.
 const sample=(startMs:number)=>page.evaluate(async({cab,driver,startMs})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(cab);
  while(g.gameTimeMs()-startMs<100)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  const v=c.body.linvel();
  return {seat:m.peds.rideOf(driver)?.seat,driver:m.peds.driverOf(cab)??null,occupied:c.occupied,
   status:c.scriptStatus,physics:c.input.tires.vehicleGrip.physicsStatus,temp:g.scriptCars().inTempAction(c),
   steer:c.steerAngle,gas:c.gasPedal,speed:Math.hypot(v.x,v.z),elapsed:g.gameTimeMs()-startMs,faults:g.state().subsystemFaults};
 },{cab,driver,startMs});
 const startMs=await run(block(7838,7865));
 const turn=await sample(startMs);
 console.log('TORENO2 turn',turn);
 expect(turn).toMatchObject({seat:0,driver:null,occupied:false,status:3,physics:true,temp:true,steer:1,gas:1,faults:[]});
 // Contrast STATUS_ABANDONED (as used at the end of LOWR) before the turn would expire.
 const changed=await page.evaluate(h=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setVehicleStatus(h,4);
  return g.gameTimeMs() as number;
 },cab);
 const abandoned=await sample(changed);
 console.log('Abandoned',abandoned);
 expect(changed-startMs+abandoned.elapsed).toBeLessThan(500);
 expect(abandoned).toMatchObject({seat:0,driver:null,occupied:false,status:4,physics:false,gas:0,steer:0,faults:[]});
});
