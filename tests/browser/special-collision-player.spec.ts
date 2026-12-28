import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('player hydraulics discard a blocked horn press and keep the collision slot after exit',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const fixture=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const z=g.groundAt(2485,1732.25,30);
  if(z===null)throw Error('Missing road beneath Greenwood');
  const sedan=m.vehicles.create(492,{x:2485,y:-1732.25,z},90) as number;
  const loaders=Array.from({length:5},(_,i)=>m.vehicles.create(530,{x:2485+i*6,y:-1712,z:z+14}) as number);
  await Promise.all([sedan,...loaders].map(h=>m.vehicles.whenSettled(h)));
  for(const h of loaders)w.freezeVehiclePosition(h,true);
  w.setVehicleHydraulics(sedan,true);
  const owners=loaders.slice(0,4).map(h=>{
   w.controlMovableVehiclePart(h,1);
   return w.getCarMovingComponentOffset(h) as number;
  });
  return {sedan,owners,first:loaders[0],waiting:loaders[4],empty:!m.vehicles.entity(sedan).occupied,kit:w.vehicleHasHydraulics(sedan)};
 });
 expect(fixture).toMatchObject({empty:true,kit:true});
 for(const offset of fixture.owners)expect(offset).toBeCloseTo(1.5,6);
 await page.waitForFunction(h=>{
  const car=(window as any).__game.missionForProfiling().vehicles.entity(h);
  return car.wheelsOnGround===4&&car.canStepOut();
 },fixture.sedan,{timeout:15000});
 const probe=await page.evaluateHandle(({sedan,waiting,first})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(sedan);
  // Check that the actual input edge reached the driver, and observe line
  // writes to distinguish an idle pump from a blocked one at angle zero.
  const before=car.beforeStep,line=car.car.setSuspensionLine;
  let edges=0,writes=0,spring=0,peak=0;
  car.beforeStep=function(...args:unknown[]){
   if(this.occupied&&this.pad.hornJustDown)edges++;
   const result=before.apply(this,args);
   if(this.hydraulics)peak=Math.max(peak,this.hydraulics.angle);
   return result;
  };
  car.car.setSuspensionLine=function(wheel:string,start:number,length:number,total:number){
   if(wheel==='frontLeft'){writes++;spring=length;}
   return line.call(this,wheel,start,length,total);
  };
  const limits=car.hydraulics.limits;
  const waitingLift=()=>{
   w.controlMovableVehiclePart(waiting,1);
   return w.getCarMovingComponentOffset(waiting) as number;
  };
  w.warpPedIntoCar(1,sedan);
  return {
   sample:()=>({edges,writes,spring,peak,angle:car.hydraulics.angle as number,ms:g.gameTimeMs() as number,
    driving:car.occupied&&w.vehicleDriver(sedan)===1,canExit:car.canStepOut()}),
   idle:limits.idleUpper-limits.idleLower,extended:limits.extendedUpper-limits.extendedLower,
   release:()=>w.deleteVehicle(first),waitingLift,
   remove:()=>{
    w.setVehicleHydraulics(sedan,false);
    return {kit:w.vehicleHasHydraulics(sedan),lift:waitingLift()};
   },
   dispose:()=>{car.beforeStep=before;car.car.setSuspensionLine=line;},
  };
 },fixture);
 const read=()=>probe.evaluate(p=>p.sample());
 const advance=async(ms:number)=>{
  const until=(await read()).ms+ms;
  await expect.poll(async()=>(await read()).ms,{timeout:10000}).toBeGreaterThanOrEqual(until);
 };
 try{
  await expect.poll(async()=>(await read()).driving).toBe(true);
  await advance(250);
  expect(await read()).toMatchObject({angle:0,writes:0,edges:0});
  await page.keyboard.down('KeyH');
  await expect.poll(async()=>(await read()).edges).toBe(1);
  const blocked=await read();
  expect(blocked).toMatchObject({angle:0,writes:0,peak:0});
  await probe.evaluate(p=>p.release());
  // Continue holding the horn as the driver claims the newly available
  // slot. Idle line changes are expected, a delayed horn pulse is not.
  await advance(300);
  const idle=await read();
  expect(idle).toMatchObject({angle:0,peak:0,edges:1});
  expect(idle.writes).toBeGreaterThan(0);
  expect(idle.spring).toBeCloseTo(await probe.evaluate(p=>p.idle),6);
  expect(await probe.evaluate(p=>p.waitingLift())).toBe(0);
  await page.keyboard.up('KeyH');
  await advance(100);
  await page.keyboard.down('KeyH');
  await expect.poll(async()=>(await read()).angle).toBeGreaterThanOrEqual(500);
  await page.keyboard.up('KeyH');
  const raised=await read();
  expect(raised.edges).toBe(2);
  expect(raised.spring).toBeCloseTo(await probe.evaluate(p=>p.extended),6);
  expect(raised.spring).toBeGreaterThan(idle.spring);
  await expect.poll(async()=>(await read()).canExit).toBe(true);
  await page.keyboard.press('KeyF');
  await page.waitForFunction(h=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   return !m.vehicles.entity(h).occupied&&m.runtime.world.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled();
  },fixture.sedan,{timeout:10000});
  const afterExit=await probe.evaluate(p=>p.waitingLift());
  expect(afterExit).toBe(0);
  const removed=await probe.evaluate(p=>p.remove());
  expect(removed.kit).toBe(false);
  expect(removed.lift).toBeCloseTo(1.5,6);
  console.log('player hydraulics',JSON.stringify({blocked,idle,raised,afterExit,removed}));
 }finally{
  await page.keyboard.up('KeyH');
  await probe.evaluate(p=>p.dispose());
  await probe.dispose();
 }
 expect(errors).toEqual([]);
});
