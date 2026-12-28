import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {decodeScmInstruction,readScmHeader} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

test('SWEET6 releases its show cars in simple status and the seated rival resumes cruising',async({page})=>{
 test.setTimeout(90000);
 const main=readFileSync('public/play/world/files/scripts/main.scm');
 const {start}=readScmHeader(main).missions[19];
 expect(decodeScmInstruction(main,start+36442).name).toBe('SET_CAR_STATUS');
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.carDensityMultiplier=0;r.game.pedDensityMultiplier=0;
  r.world.setPedCoordinates(1,1790,-1909,-100);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return p.grounded&&!g.state().terrainHold&&Math.abs(p.position.x-1790)<1;
 });
 const result=await page.evaluate(async bytes=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  const read=(slot:number)=>r.missionLocals.getInt32(slot*4,true) as number;
  const run=async(from:number,to:number)=>{
   const space=Uint8Array.from(bytes);space.set([0x4e,0],to);
   const t=r.start(from,[],{mission:true,space}).thread;
   t.usesMissionCleanup=false;
   t.run(g.gameTimeMs(),1000,1);
   while(!t.terminated){
    if(m.gaveUp.length)throw Error(JSON.stringify(m.gaveUp));
    await frame();
   }
  };
  // Stage the competition lineup. Leave the unrelated crowd off the lot.
  for(let i=80;i<102;i++)r.missionLocals.setInt32(i*4,-1,true);
  await run(19816,20096); // seven positions and headings
  await run(21256,21630); // create, place and freeze all but the rival's Remington
  const ids=Array.from({length:7},(_,i)=>read(72+i));
  await Promise.all(ids.map(id=>m.vehicles.whenSettled(id)));
  await run(22134,22146); // 0129 model 116 in l76
  const driver=read(101),id=ids[4],car=m.vehicles.entity(id);
  while(!m.peds.entity(driver)||!car.body.isEnabled())await frame();
  const rider=m.peds.entity(driver);
  const sample=()=>({
   at:g.gameTimeMs() as number,driver:w.vehicleDriver(id),same:m.peds.entity(driver)===rider,
   released:!!rider.released,keepTask:!!m.peds.said.get(driver)?.keepTask,pedOwned:m.peds.isMissionRider(driver),
   mission:g.scriptCars().mission(car)??null,
   cars:ids.map(h=>{
    const c=m.vehicles.entity(h),p=c.body.translation();
    return {id:h,model:c.modelId,status:c.scriptStatus,owned:m.vehicles.scriptOwned(h),missionCar:c.missionCar,
     frozen:c.frozen,enabled:c.body.isEnabled(),dynamic:c.body.isDynamic(),engine:c.engineOn,
     kit:c.hydraulicsInstalled,driver:w.vehicleDriver(h),x:p.x,z:p.z};
   }),
  });
  const before=sample();
  // The failure/death cleanup loops have no wait between 03A2, hydraulic
  // removal, releasing the cars and releasing the remaining actors.
  await run(36296,36575);
  const released=sample();
  while(g.gameTimeMs()-released.at<1500)await frame();
  const later=sample();
  return {before,released,later,driver,faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },[...main.subarray(start,start+36577)]);
 console.log('SWEET6 release',JSON.stringify(result));
 const {before,released,later,driver}=result;
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 expect(before).toMatchObject({driver,same:true,pedOwned:true,released:false,keepTask:false});
 expect(before.cars.map(c=>c.frozen)).toEqual([true,true,true,true,false,true,true]);
 expect(before.cars[4]).toMatchObject({model:534,status:3,kit:true,enabled:true,engine:true,owned:true,missionCar:true});
 expect(released.at).toBe(before.at);
 for(const s of [released,later]){
  expect(s).toMatchObject({driver,same:true,pedOwned:false,released:true});
  for(const [i,car] of s.cars.entries())
   expect(car).toMatchObject({status:2,frozen:false,kit:false,owned:false,missionCar:false,driver:i===4?driver:-1});
 }
 expect(later.mission).toBe('cruise');
 // The rival ran a streamed physics frame before release, so its two
 // road links can carry it. The empty cars have no driver to join them.
 for(const [i,end] of later.cars.entries()){
  const start=released.cars[i],travel=Math.hypot(end.x-start.x,end.z-start.z);
  if(i===4)expect(travel).toBeGreaterThan(.25);
  else expect(travel).toBeLessThan(.001);
 }
});
