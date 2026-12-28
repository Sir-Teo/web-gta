import {readFileSync} from 'node:fs';
import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.setTimeout(90000);
const main=readFileSync('public/play/world/files/scripts/main.scm');
const segment=(start:number,end:number)=>[...main.subarray(start,end)];

async function stage(page:Page,model=478){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const car=await page.evaluate(model=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(model,{x:p.x+8,y:-p.z,z:p.y+5},0);
 },model);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezeVehiclePosition(h,true);w.setVehicleHeading(h,0);
 },car);
 return car;
}

test('a script gunner keeps his world heading inside a turning turret arc and obeys 0887',async({page})=>{
 const car=await stage(page);
 const ped=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(4,'MALE01',{x:p.x+4,y:-p.z,z:p.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),ped);
 const result=await page.evaluate(async({ped,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const measure=async()=>{
   const frame=g.gameFrame(),until=performance.now()+10000;
   while(g.gameFrame()-frame<3||!m.peds.entity(ped)){
    if(performance.now()>until)throw Error('Gunner did not publish');
    await new Promise(requestAnimationFrame);
   }
   return w.pedHeading(ped);
  };
  w.setCharHeading(ped,65);
  w.attachPedToCar(ped,car,{x:0,y:-1,z:2},1,Math.PI/4,28);
  const initial=await measure();
  w.setVehicleHeading(car,10);const inside=await measure();
  w.setVehicleHeading(car,60);const boundary=await measure();
  // 0887 SET_HEADING_LIMIT_FOR_ATTACHED_CHAR local 0, right, 20.0 degrees.
  m.runtime.start(0,[ped],{space:Uint8Array.of(0x87,8,3,0,0,4,3,6,0,0,0xa0,0x41,0x4e,0)});
  const changed=await measure();
  w.setCharHeading(ped,325);const within=await measure();
  w.setVehicleHeading(car,90);const acrossNorth=await measure();
  return {initial,inside,boundary,changed,within,acrossNorth,attached:w.isCharAttachedToAnyCar(ped),
   faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{car,ped});
 console.log('Gunner heading',JSON.stringify(result));
 expect(result).toMatchObject({attached:true,faults:[]});
 for(const [phase,angle] of Object.entries({initial:65,inside:65,boundary:105,changed:350,within:325,acrossNorth:340})){
  expect.soft(result[phase as keyof typeof result],phase).toBeCloseTo(angle,2);
 }
});

test('0A33 returns the vehicle handle for CJ on the truck and −1 after release',async({page})=>{
 const car=await stage(page);
 const result=await page.evaluate(async car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const query=async()=>{
   // STORE_CAR_CHAR_IS_ATTACHED_TO_NO_SAVE CJ, local 0
   const {thread}=m.runtime.start(0,[],{space:Uint8Array.of(0x33,0xa,4,1,3,0,0,0x4e,0)});
   while(!thread.terminated)await new Promise(requestAnimationFrame);
   return {parent:thread.locals.getInt32(0,true),attached:w.isCharAttachedToAnyCar(1)};
  };
  w.attachPedToCar(1,car,{x:0,y:-1,z:2},0,Math.PI,28);
  const riding=await query();
  w.detachPedFromCar(1);
  return {riding,after:await query(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },car);
 console.log('Player attachment',car,JSON.stringify(result));
 expect(result).toEqual({riding:{parent:car,attached:true},after:{parent:-1,attached:false},faults:[]});
});

test('LOWR clears the passenger before attaching her and only the seated rider uses the carrier stop check',async({page})=>{
 const car=await stage(page,567);
 const result=await page.evaluate(async({car,code})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const ped=m.peds.createInCar(24,63,car,0);
  const settle=async()=>{
   const start=g.gameFrame();
   while(!m.peds.entity(ped)||g.gameFrame()-start<3)await new Promise(requestAnimationFrame);
  };
  const check=(op:number)=>{
   const {thread}=r.start(0,[ped],{space:Uint8Array.of(op&255,op>>8,3,0,0,0x4e,0)});
   if(thread.run(g.gameTimeMs(),5,1)!=='terminated')throw Error('Ped query '+op);
   return thread.condition;
  };
  const state=()=>({onFoot:check(0x44b),inCar:check(0xdf),attached:check(0xa32),stopped:check(0x2a0)});
  await settle();
  w.setVehicleHeading(car,179);
  // An ordinary 0464 cannot take the live passenger out of her seat.
  w.attachPedToCar(ped,car,{x:.62,y:.31,z:-.167},0,0,0);
  const seated=state();
  // Original LOWR offset locals, CLEAR_CHAR_TASKS_IMMEDIATELY and 0464.
  const {thread}=r.start(0,[],{space:Uint8Array.from([...code,0x4e,0]),mission:true});
  thread.usesMissionCleanup=false;thread.thisMustBeTheOnlyMissionRunning=false;
  thread.locals.setInt32(68*4,car,true);thread.locals.setInt32(99*4,ped,true);
  thread.run(g.gameTimeMs(),100,1);
  await settle();
  const held=state(),heading=w.pedHeading(ped);
  w.setVehicleForwardSpeed(car,12);w.freezeVehiclePosition(car,false);
  await settle();
  return {seated,held,heading,moving:state(),carStopped:w.vehicleIsStopped(car),
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{car,code:[...segment(441056,441086),...segment(441137,441168)]});
 console.log('LOWR passenger',JSON.stringify(result));
 expect(result.seated).toEqual({onFoot:false,inCar:true,attached:false,stopped:true});
 expect(result.heading).toBeCloseTo(179,2);
 expect(result.held).toEqual({onFoot:true,inCar:false,attached:true,stopped:true});
 expect(result.carStopped).toBe(false);
 expect(result.moving).toEqual(result.held);
 expect(result.faults).toEqual([]);
});

test('SYN6 gunners use 0173 and 0639 independently after leaving the helicopter seats',async({page})=>{
 const car=await stage(page,487);
 const result=await page.evaluate(async({car,code})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  // Point away from CJ so the second gunner must visibly turn to face him.
  w.setVehicleHeading(car,270);
  const left=m.peds.createInCar(4,24,car,1),right=m.peds.createInCar(4,24,car,2);
  while(!m.peds.entity(left)||!m.peds.entity(right))await new Promise(requestAnimationFrame);
  const original=[w.pedVehicle(left),w.pedVehicle(right)];
  const {thread}=r.start(0,[],{space:Uint8Array.from([...code,0x4e,0]),mission:true});
  thread.usesMissionCleanup=false;thread.thisMustBeTheOnlyMissionRunning=false;
  for(const [i,h] of [[149,car],[151,left],[152,right]])thread.locals.setInt32(i*4,h,true);
  thread.run(g.gameTimeMs(),100,1);
  const start=g.gameTimeMs();
  do{
   await new Promise(requestAnimationFrame);
   if(g.gameTimeMs()-start>6000)throw Error('SYN6 stalled at '+thread.ip+' '+JSON.stringify(m.gaveUp));
  }while(!thread.terminated||!m.peds.entity(right)||m.world.scriptPedHasOrder(m.peds.entity(right))||w.scriptTaskStatus(right,0x639)!==7);
  const read=(ped:number)=>{
   const rider=m.peds.entity(ped),key='script:'+rider.car.car.body.handle+':on:'+rider.attachmentId;
   const matrix=g.occupants().views.get(key)?.view.root.matrixWorld.elements;
   return {attached:w.carCharIsAttachedTo(ped),heading:w.pedHeading(ped),
    drawn:matrix?(Math.atan2(matrix[8],matrix[10])*180/Math.PI+360)%360:undefined};
  };
  // Allow the final pose to reach the occupant renderer.
  const frame=g.gameFrame();while(g.gameFrame()-frame<3)await new Promise(requestAnimationFrame);
  const from=w.pedPosition(right),to=w.pedPosition(1);
  const target=Math.atan2(from.x-to.x,to.y-from.y)*180/Math.PI;
  return {original,left:read(left),right:read(right),target,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 // SYN6 gives both 04EB commands before the next WAIT. The earlier 0639
 // wins the tie between script events (CEventGroup 4e29d0–e8).
 },{car,code:[...segment(1638121,1638203),...segment(1638222,1638302),...segment(1638537,1638551)]});
 console.log('SYN6 gunners',JSON.stringify(result));
 expect(result.original).toEqual([car,car]);
 expect(result.left.heading).toBeCloseTo(200,2);
 for(const actor of [result.left,result.right]){
  expect(actor.attached).toBe(car);
  expect(actor.drawn).toBeCloseTo(actor.heading,2);
 }
 const error=(result.right.heading-result.target)*Math.PI/180;
 expect(Math.abs(Math.atan2(Math.sin(error),Math.cos(error)))).toBeLessThan(.2);
 expect(result.faults).toEqual([]);
});
