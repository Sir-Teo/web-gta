import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

/** CJ into the car the hooks placed (the starter car), then its horn and a 12 m/s launch. */
const seatAndLaunch=()=>{
 const g=(window as any).__game,cars=[...g.fleet().cars] as any[],at=(c:any)=>{const p=c.car.body.translation();return Math.hypot(p.x-2491,p.z-1680);};
 g.carEntry().warpIn(cars.sort((a,b)=>at(a)-at(b))[0]);g.setHorn(100);g.launchCar(12);
};

test('a ped in the path of a honking car steps or dives out of the way',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 await expect.poll(async()=>(await state()).pedestrians?.ready,{timeout:30000}).toBe(true);
 // The car hooks move the car nearest CJ, so he stands off to the side, nearer this car than the script's parked ones.
 await page.evaluate(()=>(window as any).__game.placePlayer(2480,12.6,1676));
 await page.evaluate(()=>(window as any).__game.placeCar(2491,13.3,1680,0));
 // Street civilians arrive once the popcycle targets and the zone roster exist; the debug ped is one of them.
 await expect.poll(async()=>(await state()).pedestrians.people.some((p:any)=>!p.officer&&p.health>0),{timeout:60000}).toBe(true);
 const id=await page.evaluate(()=>(window as any).__game.placePed(2491,12.55,1669));
 await page.waitForTimeout(500);
 const start=(await state()).pedestrians.people.find((p:any)=>p.id===id).position;
 // CJ drives the car at the ped with its horn going: nine in ten frames an unwarned ped would stay put. Only a
 // vehicle the player or the AI drives warns the peds in its path (SlowCarDownForPedsSectorList), not an empty one.
 await page.evaluate(seatAndLaunch);
 const seen:string[]=[];let lateralTravel=0;
 for(let i=0;i<40;i++){
  const ped=(await state()).pedestrians.people.find((p:any)=>p.id===id);
  if(ped?.evade&&seen.at(-1)!==ped.evade)seen.push(ped.evade);
  if(ped)lateralTravel=Math.max(lateralTravel,Math.abs(ped.position.x-start.x));
  await page.waitForTimeout(50);
 }
 expect(seen.length,JSON.stringify(seen)).toBeGreaterThan(0);
 // CTaskComplexEvasiveStep or CTaskComplexEvasiveDiveAndGetUp: turn first, then the move.
 expect(seen[0]).toMatch(/^(step|dive):/);expect(seen.some(s=>s.endsWith(':move'))).toBe(true);
 // Measure leaving the lane before the car and camera pass the civilian.
 expect(lateralTravel).toBeGreaterThan(.6);
 expect(errors).toEqual([]);
});

test('a beat cop in the path of a honking car gets out of the way too',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 await expect.poll(async()=>(await state()).pedestrians?.ready,{timeout:30000}).toBe(true);
 await page.evaluate(()=>(window as any).__game.placePlayer(2480,12.6,1676));
 await page.evaluate(()=>(window as any).__game.placeCar(2491,13.3,1680,0));
 // CEventPotentialGetRunOver::AffectsPed asks only for a live ped out of a vehicle: an officer answers it as well.
 expect(await page.evaluate(()=>(window as any).__game.placeCop(2491,12.55,1669))).toBe(true);
 const cop=async()=>(await state()).pedestrians.people.filter((p:any)=>p.officer&&p.health>0).sort((a:any,b:any)=>Math.hypot(a.position.x-2491,a.position.z-1669)-Math.hypot(b.position.x-2491,b.position.z-1669))[0];
 await expect.poll(async()=>{const c=await cop();return c?Math.hypot(c.position.x-2491,c.position.z-1669):99;},{timeout:20000}).toBeLessThan(1.5);
 const id=(await cop()).id;
 await page.evaluate(seatAndLaunch);
 const seen:string[]=[];
 for(let i=0;i<40;i++){
  const ped=(await state()).pedestrians.people.find((p:any)=>p.id===id);
  if(ped?.evade&&seen.at(-1)!==ped.evade)seen.push(ped.evade);
  await page.waitForTimeout(50);
 }
 expect(seen.length,JSON.stringify(seen)).toBeGreaterThan(0);
 expect(seen[0]).toMatch(/^(step|dive):/);
 expect(errors).toEqual([]);
});

test('a ped fighting CJ at the roadside still gets out of a car\'s way',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 await expect.poll(async()=>(await state()).pedestrians?.ready,{timeout:30000}).toBe(true);
 await page.evaluate(()=>(window as any).__game.placePlayer(2489.2,12.6,1669));
 await page.evaluate(()=>(window as any).__game.placeCar(2491,13.3,1680,0));
 await expect.poll(async()=>(await state()).pedestrians.people.some((p:any)=>!p.officer&&p.health>0),{timeout:60000}).toBe(true);
 const id=await page.evaluate(()=>(window as any).__game.placePed(2491,12.55,1669));
 // CEventPotentialGetRunOver (51) outranks the hated sighting's kill task (26): the fight does not keep him in the lane.
 await page.evaluate(async id=>{
  const path='/src/ped/nativeDecisionMaker.ts', {EVENT}=await import(/* @vite-ignore */ path);
  const p=(window as any).__game.pedestrians().people.find((q:any)=>q.id===id);
  p.retaliate=60;p.foe=undefined;p.event={type:EVENT.acquaintancePedHate};
 },id);
 await page.waitForTimeout(300);
 await page.evaluate(seatAndLaunch);
 const seen:string[]=[];
 for(let i=0;i<40;i++){
  const ped=(await state()).pedestrians.people.find((p:any)=>p.id===id);
  if(ped?.evade&&seen.at(-1)!==ped.evade)seen.push(ped.evade);
  await page.waitForTimeout(50);
 }
 expect(seen.length,JSON.stringify(seen)).toBeGreaterThan(0);
 expect(errors).toEqual([]);
});

test('a civilian ahead of the broad combine header evades along the short axis',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&g.pedestrians()?.people.some((p:any)=>!p.officer&&p.health>0);
 });
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const x=2491,z=1680,y=g.groundAt(x,z,20);
  g.placePlayer(2480,y+.025,1676);
  const id=m.vehicles.create(532,{x,y:-z,z:y+2.1},0);
  await m.vehicles.whenSettled(id);
  const c=m.vehicles.entity(id),body=c.car.body;
  w.warpPedIntoCar(1,id);
  const frame=()=>new Promise(requestAnimationFrame),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<800)await frame();
  const ahead=c.worldPoint({x:0,y:11,z:0}),pos=body.translation();
  const dx=ahead.x-pos.x,dz=ahead.z-pos.z,length=Math.hypot(dx,dz);
  const ped=g.placePed(ahead.x,g.groundAt(ahead.x,ahead.z,20)+.025,ahead.z);
  const person=g.pedestrians().people.find((p:any)=>p.id===ped);
  if(!person)throw Error('Missing pedestrian');
  person.anger=undefined;
  c.horn.counter=100;
  body.setLinvel({x:12*dx/length,y:0,z:12*dz/length},true);
  const deadline=g.gameTimeMs()+1200;
  while(!person.evade&&g.gameTimeMs()<deadline)await frame();
  const avoid=person.evade?.avoid;
  return {along:avoid&&(dx*avoid.x+dz*avoid.z)/length,kind:person.evade?.kind,anger:person.anger?.level,faults:g.state().subsystemFaults};
 });
 expect(result.faults).toEqual([]);
 expect(result.kind).toMatch(/^(step|dive)$/);
 expect(result.along).toBeGreaterThan(.99);
 expect(result.anger).toBe(2);
});

test('an idling car’s horn can draw a glance without a turn or dodge',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&g.pedestrians()?.people.some((p:any)=>!p.officer&&p.health>0);
 });
 const scene=await page.evaluateHandle(async()=>{
  const g=(window as any).__game,crowd=g.pedestrians(),x=2491,z=1680,y=g.groundAt(x,z,20);
  g.placePlayer(2480,y+.025,1676);
  g.placeCar(x,y+1,z,0);
  const car=[...g.fleet().cars].find((c:any)=>{
   const q=c.car.body.translation();
   return Math.hypot(q.x-x,q.z-z)<.5;
  });
  g.carEntry().warpIn(car);
  const frame=()=>new Promise(requestAnimationFrame),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<900)await frame();
  const q=car.worldPoint({x:2,y:5,z:0});
  const id=g.placePed(q.x,g.groundAt(q.x,q.z,20)+.025,q.z);
  const p=crowd.people.find((a:any)=>a.id===id);
  if(!p)throw Error('No civilian available');
  crowd.clearLookAt(p);p.anger=undefined;
  // Keep the response roll in [200,400) until the first warning. The
  // vehicle scan, head blend, target sampling and expiry run normally.
  const random=crowd.damageRandom;
  crowd.damageRandom={next:()=>250};
  return {p,crowd,car,random,g,frame};
 });
 try{
  await page.keyboard.down('h');
  await scene.evaluate(async({g,frame,p})=>{
   const deadline=g.gameTimeMs()+900;
   while(!p.trackedLook&&g.gameTimeMs()<deadline)await frame();
  });
 }finally{
  await page.keyboard.up('h');
  await scene.evaluate(({crowd,random})=>{crowd.damageRandom=random;});
 }
 const result=await scene.evaluate(async({g,frame,p,crowd,car})=>{
  const task=p.trackedLook?.task;
  if(!task)throw Error('No horn glance, visible='+crowd.onScreen(p));
  const remaining=task.endTime-crowd.clock*1000;
  const deadline=g.gameTimeMs()+1700;
  while(task.blend<.5&&p.look===task&&g.gameTimeMs()<deadline)await frame();
  const target=p.view.externalLook?.target,carPos=car.car.body.translation();
  const error=target?.distanceTo(carPos),blend=p.view.headLookBlend;
  const reacted=!!(p.carReact||p.evade||p.anger?.level);
  while(p.look===task&&g.gameTimeMs()<deadline)await frame();
  return {remaining,error,blend,reacted,expired:p.look!==task,faults:g.state().subsystemFaults};
 });
 expect(result.faults).toEqual([]);
 expect(result.remaining).toBeGreaterThan(1150);
 expect(result.remaining).toBeLessThanOrEqual(1301);
 expect(result.blend).toBeGreaterThanOrEqual(.5);
 expect(result.error).toBeLessThan(.15);
 expect(result.reacted).toBe(false);
 expect(result.expired).toBe(true);
});
