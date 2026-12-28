import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('GIVE and TAKE route status 8 to one RC Baron and REMOVE hands control back after the fade',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPlayerControl(0,true);
  w.setPedCoordinates(1,-2214.4363,123.9208,56.4219);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.position.x<-2100&&!g.state().terrainHold&&g.sim.player.grounded;
 });
 const main=readFileSync('public/play/world/files/scripts/main.scm');
 // ZERO2 initializes the spawn coordinates, then gives, reads and equips its Baron.
 const first=await page.evaluate(async code=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const t=r.start(0,[],{mission:true,space:Uint8Array.from(code)}).thread;
  while(!t.wakeTime){
   if(t.terminated)throw Error('ZERO2 RC grant interrupted at '+t.ip);
   await new Promise(requestAnimationFrame);
  }
  return t.locals.getInt32(34*4,true) as number;
 },[...main.subarray(1875131,1875161),...main.subarray(1875609,1875680),1,0,1,0x60,0xea,0,0]);
 const state=(id:number)=>page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,f=g.fleet(),plane=m.vehicles.entity(id);
  return {exists:m.vehicles.exists(id),handle:w.getRemoteControlledCar(0),mode:w.isPlayerInRemoteMode(0),
   selected:!!plane&&f.controlledPlane===plane,anyPlane:!!f.controlledPlane,linked:!!plane&&f.remoteVehicle===plane,
   status:plane?.scriptStatus,remote:plane?.remoteControlled,occupied:plane?.occupied,playerControl:plane?.playerFlightControl,
   model:plane?.modelId,health:plane?.health,throttle:plane?.throttle,engine:plane?.engineRunning,mission:plane?.planePilot?.mission,
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },id);
 const granted={exists:true,mode:true,selected:true,linked:true,status:8,remote:true,occupied:false,playerControl:true,model:464,engine:true,faults:[]};
 await expect.poll(()=>state(first)).toMatchObject({...granted,handle:first,health:1100});
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(async()=>(await state(first)).throttle).toBeGreaterThan(0);
  // Exercise ZERO4's existing-vehicle TAKE opcode on a second fixed-wing
  // aircraft with an active 04D2 order, so giving RC control must cancel it.
  const second=await page.evaluate(async code=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const id=m.vehicles.create(464,{x:-2240,y:148,z:110},0);
   const v=await m.vehicles.whenSettled(id);
   w.planeStartsInAir(id);w.setVehicleForwardSpeed(id,20);
   w.planeGotoCoords(id,-2240,500,110,-1,110);
   if(v.planePilot?.mission!==22||v.scriptStatus!==3)throw Error('Missing flight order before TAKE');
   const t=r.start(0,[],{mission:true,space:Uint8Array.from(code)}).thread;
   t.locals.setInt32(70*4,id,true);
   return id as number;
  },[...main.subarray(1893529,1893537),1,0,1,0x60,0xea,0,0]);
  await expect.poll(()=>state(second)).toMatchObject({...granted,handle:second,mission:0});
  await expect.poll(()=>state(first)).toMatchObject({exists:true,handle:second,selected:false,linked:false,remote:false,status:4,throttle:0});
  await expect.poll(async()=>(await state(second)).throttle).toBeGreaterThan(0);
  // KEEP the key down. An explicit status change must gate pad delivery
  // without clearing the remote pointer or releasing CJ's camera.
  const status=(value:number)=>page.evaluate(({second,value})=>(window as any).__game.missionForProfiling().runtime.world.setVehicleStatus(second,value),{second,value});
  await status(4);
  await expect.poll(()=>state(second)).toMatchObject({handle:second,mode:true,linked:true,selected:false,anyPlane:false,playerControl:false,status:4,throttle:0});
  await status(8);
  await expect.poll(async()=>(await state(second)).throttle).toBeGreaterThan(0);
  const active=await state(second);
  expect(active).toMatchObject({...granted,handle:second});
  await page.keyboard.up('KeyW');
  const release=await page.evaluate(async code=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
   r.start(0,[],{mission:true,space:Uint8Array.from(code)});
   while(!m.remote.afterExplosion)await new Promise(requestAnimationFrame);
   const plane=g.fleet().remoteVehicle,clock=m.remote.removalTimeMs;
   while(g.gameTimeMs()-clock<1100)await new Promise(requestAnimationFrame);
   const fade={status:plane.scriptStatus,selected:g.fleet().controlledPlane===plane,handle:r.world.getRemoteControlledCar(0)};
   while(m.remote.inRemoteMode)await new Promise(requestAnimationFrame);
   return {fade,elapsed:g.gameTimeMs()-clock,remote:plane.remoteControlled,status:plane.scriptStatus};
  },[...main.subarray(1878371,1878373),1,0,1,0x60,0xea,0,0]);
  const after=await state(second);
  console.log('RC status',JSON.stringify({first,second,active,release,after}));
  expect(release).toMatchObject({fade:{status:8,selected:true,handle:second},status:4,remote:false});
  expect(release.elapsed).toBeGreaterThan(2000);
  expect(after).toMatchObject({exists:false,anyPlane:false,linked:false,mode:false,handle:-1,faults:[]});
  expect(errors).toEqual([]);
 }finally{await page.keyboard.up('KeyW');}
});
