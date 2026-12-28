import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const close of [true,false])
test('F during a sprint at a protected PCJ-600 '+(close?
 'starts door 18 inside 1.6 m but loses it while turning back':'starts the front kick at its line-up point'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount(),p=g.sim.player;
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(461,{x:2503,y:-1680,z:-100},90);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  g.placePlayer(2495,g.groundAt(2495,1680,25)+.025,1680);
  const until=g.gameTimeMs()+8000;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!m.peds.entity(driver)||!p.grounded||!mount.ready(bike)){
   if(g.gameTimeMs()>until)throw Error('Bike, driver and entry clips did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPedCantBeDraggedOut(driver,true);
  p.heading=Math.PI/2;g.render().yaw=-Math.PI/2;
  const path='/src/simulation/BikeApproach.ts',{BikeApproach}=await import(path);
  const at=bike.body.translation(),start=BikeApproach.start,frontDoor=mount.frontDoor;
  const sample=()=>({distance:bike.distance(),dx:at.x-p.position.x,dz:at.z-p.position.z,blend:p.moveBlend,
   grounded:p.grounded,clip:mount.pose()?.clip,approach:!!g.bikeApproach()});
  const probe=g.closeEntry={bike,id,driver,seat:m.peds.entity(driver),sample,
   selected:undefined as unknown,door:undefined as {x:number;z:number}|undefined,steps:[] as unknown[]};
  // Observe the selected door and the movement requested by the actual F
  // handler. CJ's feet may still be moving forward while he turns around.
  mount.frontDoor=function(...args:unknown[]){
   const door=frontDoor.apply(this,args);
   if(args[0]===bike)probe.door=door;
   return door;
  };
  BikeApproach.start=function(...args:unknown[]){
   const task=start.apply(this,args);
   if(args[0]!==bike)return task;
   probe.selected={...sample(),front:!!probe.door,protected:!!probe.seat.cantBeDraggedOut};
   if(task){
    const step=task.step;
    task.step=function(dt:number,player:any,input:any){
     const from=sample(),x=p.position.x,z=p.position.z,move=step.call(this,dt,player,input);
     const c=Math.cos(input.cameraYaw),s=Math.sin(input.cameraYaw);
     const dx=move&&move.x*c-move.y*s,dz=move&&-move.x*s-move.y*c;
     const goal=probe.door&&Math.hypot(probe.door.x-x,probe.door.z-z);
     const toward=move&&goal&&((probe.door!.x-x)*dx+(probe.door!.z-z)*dz)/goal;
     probe.steps.push({...from,angle:Math.atan2(Math.abs(from.dz),from.dx),front:!!probe.door,toward,goal});
     return move;
    };
   }
   return task;
  };
 });
 await page.keyboard.down('ShiftLeft');
 await page.keyboard.down('KeyW');
 // Slow the final metre so a slow redraw cannot skip the close approach.
 // Hold the clock at the threshold for the physical F key edge.
 const approach=await page.evaluate(async range=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,{bike,sample}=g.closeEntry;
  const until=g.gameTimeMs()+3500,trace:{distance:number}[]=[];
  while(g.gameTimeMs()<until){
   await new Promise(requestAnimationFrame);
   const at=sample();
   if(!trace.length||trace.at(-1)!.distance-at.distance>.25)trace.push(at);
   if(at.distance<range+1.3)w.setTimeScale(.1);
   if(at.distance<=range)break;
  }
  w.setTimeScale(0);
  return {trace,at:sample(),ready:g.bikeMount().ready(bike)};
 },close?1.54:2.99);
 console.log('Sprint to PCJ-600',JSON.stringify(approach));
 await page.keyboard.up('KeyW');
 await page.keyboard.up('ShiftLeft');
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const {bike,id,driver,sample,seat}=g.closeEntry;
  w.setTimeScale(1);
  const start=g.gameTimeMs(),trace:{elapsed:number}[]=[],clips=new Set<string>();
  let fall:string|undefined,jacked=false,last='';
  while(g.gameTimeMs()-start<6000){
   await new Promise(requestAnimationFrame);
   const at=sample(),elapsed=g.gameTimeMs()-start;
   if(at.clip)clips.add(at.clip);
   if(seat.bikeExit?.phase==='jacked')jacked=true;
   const actor=m.peds.entity(driver);
   if(actor?.down>0)fall??=actor.fallClip;
   const key=JSON.stringify([at.approach,at.clip,jacked,fall,bike.occupied]);
   if(key!==last||at.approach&&elapsed-trace.at(-1)!.elapsed>=200){
    trace.push({...at,elapsed,jacked,fall});last=key;
   }
   if(bike.occupied||elapsed>500&&!g.bikeApproach()&&!g.bikeMount().active)break;
  }
  return {selected:g.closeEntry.selected,steps:g.closeEntry.steps,trace,clips:[...clips],jacked,fall,seated:bike.occupied&&w.vehicleDriver(id)===1,
   retained:w.vehicleDriver(id)===driver&&m.peds.entity(driver)===seat&&w.pedVehicle(driver)===id&&!seat.bikeExit,
   free:!g.bikeApproach()&&!g.bikeMount().active&&g.sim.playerCollider.isEnabled(),
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('Close front F',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(approach.ready).toBe(true);
 expect(result.selected).toMatchObject({front:true,protected:true,grounded:true});
 expect(result.selected.blend).toBeGreaterThan(1.5);
 expect(Math.abs(result.selected.dz)).toBeLessThan(.2);
 if(close){
  expect(result.selected.distance).toBeLessThan(1.6);
  expect(result.selected.dx).toBeGreaterThan(1.2);
  const first=result.steps[0],lost=result.steps.at(-1);
  expect(first.front).toBe(true);
  expect(first.approach).toBe(true);
  expect(first.goal).toBeGreaterThan(.5);
  expect(first.toward).toBeGreaterThan(.99);
  // The 180-degree turn carries CJ out of the 30-degree cone. A new
  // side selection must respect 039E, unlike the initial front approach.
  expect(lost.angle).toBeGreaterThan(Math.PI/6);
  expect(lost.blend).toBeGreaterThan(1.5);
  expect(lost.front).toBe(false);
  expect(result).toMatchObject({clips:[],jacked:false,seated:false,retained:true,free:true,faults:[]});
 }else{
  expect(result.selected.distance).toBeGreaterThan(2.7);
  expect(result.selected.distance).toBeLessThan(3);
  expect(result.steps[0].goal).toBeLessThan(.5);
  expect(result).toMatchObject({clips:['bikes_kick'],jacked:true,fall:'bike_fallr',seated:true,retained:false,faults:[]});
 }
});
