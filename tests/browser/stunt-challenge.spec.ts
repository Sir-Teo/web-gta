import {test,expect} from '@playwright/test';
import {hudPointer} from './hudPointer';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
for(const [name,model,slotAt,count] of [['BMX',481,11196,19],['NRG-500',522,11212,18]] as const)
for(const timeout of [false,true])
test(name+' challenge on the parked bike '+(timeout?'times out':'sets a record'),async({page,browserName},info)=>{
 test.setTimeout(130000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 // Enter INITIAL's generator range and let the fleet create the parked
 // bike. Stage city access for San Fierro and the skill boundary for LS.
 const slot=await page.evaluate(slotAt=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const slot=r.globals.getInt32(slotAt,true),[x,y,z]=r.game.carGenerators.at(slot).position;
  if(slotAt===11212)r.game.stats.set(181,1);
  else r.game.stats.set(230,199);
  r.world.setPedCoordinates(1,x,y-160*g.fleet().generationMultiplier()+10,z);
  return slot;
 },slotAt);
 const read=()=>page.evaluate(slot=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,f=g.fleet();
  const b=[...f.bikes].find(b=>f.generated.get(b)==='script:'+slot);
  const t=r.namedThread('STUNT'),l=(n:number)=>t?.locals.getInt32(n*4,true),i=(n:number)=>r.globals.getInt32(n,true);
  return {bike:b?.modelId,position:b?.body.translation(),ready:!!b&&g.bikeMount().ready(b),rider:f.occupiedBike?.modelId,
   skill:r.game.stats.get(230),help:r.game.help.message,control:m.playerControl,brief:r.game.messages.briefs[0]?.key,
   active:!!t,off:l(35),passed:r.game.missionPassedKey,ride:l(34),playing:l(58),latch:l(80),elapsed:t&&i(64)-l(81),
   taken:l(59),nearRing:l(36+14),total:l(187),left:r.game.checkpoints.count,variant:i(2904),clock:i(33068),
   records:[i(11188),i(11192)],awards:[i(11180),i(11184)],best:[r.game.stats.get(49),r.game.stats.get(222)],cash:r.game.money,
   faults:[...m.gaveUp,...m.snapshot().skipped,...f.snapshot().failures,...g.state().subsystemFaults]};
 },slot);
 await expect.poll(read,{timeout:18000}).toMatchObject({bike:model,faults:[]});
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x+8,-z,y),(await read()).position);
 await expect.poll(read,{timeout:15000}).toMatchObject({ready:true});
 await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game;
  g.placePlayer(x+1.25,g.groundAt(x+1.25,z,y+5)+.05,z);
 },(await read()).position);
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return !s.terrainHold&&s.player.grounded;});
 const enter=page.locator('.touch-button.enter');
 await expect(enter).toBeVisible();
 await page.screenshot({path:info.outputPath('parked.png')});
 await enter.tap();
 if(model===481){
  await expect.poll(read,{timeout:12000}).toMatchObject({rider:model,skill:199,help:'MTBSKI2',active:false,left:0,faults:[]});
  await page.screenshot({path:info.outputPath('skill.png')});
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.stats.set(230,200));
 }
 await expect.poll(read,{timeout:12000,intervals:[50]}).toMatchObject({rider:model,total:count,playing:0,latch:1,faults:[]});
 // Both start paths restore control. Only the early Cross branch clears L80.
 const skip=page.getByRole('button',{name:'Skip',exact:true});
 await expect(skip).toBeVisible({timeout:1200});
 if(model===481&&!timeout)await skip.tap({timeout:1000});
 else await page.screenshot({path:info.outputPath('overview.png')});
 await expect.poll(read,{timeout:14000}).toMatchObject({playing:1,control:true,left:count,latch:model===481&&!timeout?0:1});
 await expect(skip).toBeHidden();
 const steering=page.locator('.touch-steering-choice [data-steering=stick]');
 if(await steering.isVisible())await steering.tap();
 await page.screenshot({path:info.outputPath('start.png')});
 const before=await read();
 console.log('start',JSON.stringify(before));
 expect(before.variant).toBe(model===481?0:1);
 expect(before.clock).toBeGreaterThan(12000);
 if(timeout){
  await enter.tap();
  await expect.poll(read,{timeout:7000}).toMatchObject({active:true,left:0,off:1,brief:'STUNT_1'});
  await page.screenshot({path:info.outputPath('dismount.png')});
  if(model===522){
   await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
   await enter.tap({timeout:4500});
   await expect.poll(read,{timeout:7000}).toMatchObject({rider:model,ride:before.ride,off:0,left:count});
   expect((await read()).clock).toBeLessThan(before.clock);
   await page.screenshot({path:info.outputPath('return.png')});
  }
  await expect.poll(read,{timeout:28000,intervals:[200]}).toMatchObject({
   active:false,control:true,left:0,brief:model===481?'STUNT_4':'STUNT_7',
   awards:[0,0],best:[0,0],cash:before.cash,faults:[]
  });
  console.log('timeout',JSON.stringify(await read()));
  await page.screenshot({path:info.outputPath('timeout.png')});
  expect(errors).toEqual([]);
  return;
 }

 if(model===481){
  // Aim down the slope from the parked position. The pedal, physics
  // and script handle the run through checkpoint 14.
  const pointer=await hudPointer(page,browserName);
  const b=(await page.getByRole('button',{name:'Gas',exact:true}).boundingBox())!;
  await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime,t=r.namedThread('STUNT');
   r.world.setVehicleHeading(t.locals.getInt32(34*4,true),151);
  });
  try{
   await pointer.down(b.x+b.width/2,b.y+b.height/2);
   await expect.poll(read,{intervals:[35],timeout:3200}).toMatchObject({nearRing:1,taken:1,left:count-1,brief:'STUNT_3'});
  }finally{await pointer.up();await pointer.detach();}
  await page.screenshot({path:info.outputPath('pedal.png')});
 }else await expect.poll(async()=>(await read()).elapsed).toBeGreaterThan(1200);
 // Stage the remaining positions. Only STUNT changes collection
 // flags, removes markers, adds time, records the win and pays out.
 const remaining=Array.from({length:count},(_,i)=>i).filter(n=>model!==481||n!==14);
 for(const [index,n] of remaining.entries()){
  await page.evaluate(n=>{
   const r=(window as any).__game.missionForProfiling().runtime,t=r.namedThread('STUNT');
   const i=(x:number)=>t.locals.getInt32(x*4,true);
   const {position:p}=r.game.checkpoints.at(i(102+n));
   // SET_CAR_COORDINATES would place the bike on the road below a high ring.
   const bike=(window as any).__game.fleet().occupiedBike;
   bike.place({x:p.x,y:p.z,z:-p.y},{x:0,y:0,z:0,w:1});
  },n);
  const left=remaining.length-index-1;
  if(!left)break;
  await expect.poll(read,{intervals:[20],timeout:2700}).toMatchObject({rider:model,taken:count-left,left,faults:[]});
  if(!n){
   const bonus=await read();
   expect(bonus.brief).toBe('STUNT_3');
   expect(Math.abs(bonus.clock+bonus.elapsed-16000-15000*bonus.taken)).toBeLessThan(300);
   console.log('bonus',JSON.stringify(bonus));
   await page.screenshot({path:info.outputPath('bonus.png')});
  }
 }
 // MAIN 161800 can independently award a landing bonus after the last ring.
 await expect.poll(read,{intervals:[20]}).toMatchObject({active:false,control:true,left:0,passed:model===481?'BMX':'NRG500',cash:before.cash+1000,faults:[]});
 const won=await read();
 expect(won.awards).toEqual(model===481?[1,0]:[0,1]);
 expect(won.best[won.variant]).toBeGreaterThan(0);
 expect(won.best[won.variant]).toBe(won.records[won.variant]);
 console.log('win',JSON.stringify(won));
 await page.screenshot({path:info.outputPath('win.png')});
 expect(errors).toEqual([]);
});
