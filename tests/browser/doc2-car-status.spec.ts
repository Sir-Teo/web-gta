import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {readScmHeader} from '../../src/assets/scm';

test('DOC2 restores CJ’s wheel when the hospital scene skips during 05D1',async({page})=>{
 test.setTimeout(90000);
 const bytes=readFileSync('public/play/world/files/scripts/main.scm');
 const {start,end}=readScmHeader(bytes).missions[95];
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,cityUnlocked:3,savedLocation:{x:1877,y:2236,z:10.82,heading:0,timeMinutes:720},
 })));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state();
  return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&Math.abs(s.player.position.x-1877)<2&&!!g.missionForProfiling();
 });
 const car=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.game.carDensityMultiplier=0;
  return m.vehicles.create(478,{x:1878.5455,y:2240.8198,z:-100},90) as number;
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.wheelsOnGround===4,car);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,h),car);
 // Keep DOC2's branch destinations intact. Run the westbound 05D1 and, once
 // driving, take the skip GOTO after button 16. End before deleting Madd Dogg.
 const run=(entry:number,stop:number)=>page.evaluate(({car,entry,stop,code})=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime,space=new Uint8Array(code);
   space.set([0x4e,0],stop);
   const {thread}=r.start(entry,[],{space,mission:true});
   thread.usesMissionCleanup=false;
   thread.locals.setInt32(34*4,car,true);
   thread.locals.setInt32(115*4,0,true);
   for(let i=118;i<=121;i++)thread.locals.setInt32(i*4,-1,true);
   thread.run(g.gameTimeMs(),100,1);
 },{car,entry,stop,code:[...bytes.subarray(start,end)]});
 const state=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(h),p=c.body.translation();
  return {x:p.x,y:-p.z,status:c.scriptStatus,scriptDriven:c.scriptDriven,control:m.playerControl,
   task:m.runtime.world.scriptTaskStatus(1,0x05d1),mission:g.scriptCars().mission(c),autopilot:!!c.autopilot,
   speed:Math.hypot(c.body.linvel().x,c.body.linvel().z),driver:m.runtime.world.vehicleDriver(h),physics:c.input.tires.vehicleGrip.physicsStatus,gas:c.gasPedal,
   faults:[...g.state().subsystemFaults,...m.gaveUp]};
 },car);
 await run(11017,11024); // SET_PLAYER_CONTROL 0
 await run(11040,11047); // APPLY_BRAKES_TO_PLAYERS_CAR 1
 await run(12563,12597);
 await expect.poll(state,{intervals:[30]}).toMatchObject({driver:1,task:1,status:3,physics:true,scriptDriven:true,control:false,autopilot:true});
 console.log('DOC2 active',await state());
 await run(12738,12947);
 const after=await state();
 console.log('DOC2 skipped',after);
 expect(after.x).toBeCloseTo(1867.3,0);
 expect(after.y).toBeCloseTo(2260.57,0);
 await page.keyboard.down('KeyW');
 await expect.poll(state,{intervals:[30]}).toMatchObject({driver:1,status:0,physics:false,scriptDriven:false,control:true,autopilot:false,gas:1,faults:[]});
 await expect.poll(async()=>(await state()).y-after.y,{intervals:[50]}).toBeGreaterThan(2);
 await page.keyboard.up('KeyW');
 await page.keyboard.down('Space');
 await expect.poll(async()=>(await state()).speed,{intervals:[50]}).toBeLessThan(.15);
 await page.keyboard.up('Space');
 // A driver who exits normally must release any residual 05D1 task too.
 await page.keyboard.press('KeyF');
 await expect.poll(state,{timeout:10000}).toMatchObject({driver:-1,status:4,task:7,autopilot:false,faults:[]});
 console.log('DOC2 out',await state());
});
