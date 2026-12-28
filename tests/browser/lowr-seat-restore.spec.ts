import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('LOWR rewarping CJ into the same lowrider restores pedal control after status 4',async({page})=>{
 test.setTimeout(90000);
 const bytes=readFileSync('public/play/world/files/scripts/main.scm');
 const {start}=readScmHeader(bytes).missions[9];
 const block=(from:number,to:number)=>[...bytes.subarray(start+from,start+to),0x4e,0];
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const car=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(567,{x:2470,y:-1664,z:-100},0) as number);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.wheelsOnGround===4,car);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,h),car);
 await page.keyboard.down('KeyW');
 const state=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(h);
  return {status:c.scriptStatus,gas:c.gasPedal,driver:m.runtime.world.vehicleDriver(h),occupied:c.occupied,
   abandoned:c.abandoned,physics:c.input.tires.vehicleGrip.physicsStatus,faults:[...g.state().subsystemFaults,...m.gaveUp]};
 },car);
 const run=(code:number[])=>page.evaluate(({car,code})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const {thread}=r.start(0,[],{space:new Uint8Array(code),mission:true});
  thread.usesMissionCleanup=false;
  thread.locals.setInt32(68*4,car,true);
  thread.run(g.gameTimeMs(),100,1);
 },{car,code});
 const seated={driver:1,occupied:true,physics:false,faults:[]};
 await expect.poll(state).toMatchObject({...seated,gas:1});
 // Original LOWR cleanup. Hold status 4 for a few frames before the same-seat
 // warp to observe its effect, then isolate the warp by skipping only 0792.
 for(const from of [27377,27382]){
  await run(block(27299,27306));
  await expect.poll(state,{intervals:[30]}).toMatchObject({...seated,status:4,abandoned:true,gas:0});
  const blocked=await state();
  await run(block(from,27390));
  await expect.poll(state,{intervals:[30]}).toMatchObject({...seated,status:0,abandoned:false,gas:1});
  console.log('LOWR same-seat restore',{from,blocked,restored:await state()});
 }
 await page.keyboard.up('KeyW');
});
