import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {installTerrainReplyGate} from './terrainReplyGate';

test('a scripted aircraft landing waits for the hillside even after high flight',async({page})=>{
 test.setTimeout(90000);
 await installTerrainReplyGate(page,{watchCollision:true});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const heli=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(487,{x:2490,y:-1666,z:170},0);
  await m.vehicles.whenSettled(h);
  w.warpPedIntoCar(1,h);
  return h as number;
 });
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.aircraft?.altitude>100&&!s.terrainHold&&s.following?.pending===null;
 });

 // Use VCRASH1’s spare Maverick spawn, well above the 40 m flight threshold.
 // Neither ordinary terrain nor supplemental collision can supply its floor yet.
 const target={x:-1343.2197,y:2538.3367,z:87.0107};
 const before=await page.evaluate(({heli,target})=>{
  const host=window as any,g=host.__game,gate=host.terrainReplyGate;
  gate.hold=gate.holdCollision=true;
  g.missionForProfiling().runtime.world.setVehicleCoordinates(heli,target.x,target.y,target.z);
  return {time:g.gameTimeMs(),height:g.state().aircraft.position.y};
 },{heli,target});
 await page.waitForFunction(()=>(window as any).terrainReplyGate.replies.some((r:{id:number})=>r.id>0));
 const held=await page.evaluate(()=>{
  const host=window as any,g=host.__game,gate=host.terrainReplyGate,s=g.state();
  const state={time:g.gameTimeMs(),height:s.aircraft.position.y,held:s.terrainHold};
  gate.hold=gate.holdCollision=false;
  while(gate.replies.length)gate.release();
  return state;
 });
 expect(held).toEqual({...before,held:true});
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return !s.terrainHold&&s.aircraft?.grounded&&s.following?.pending===null;
 });
 const landed=await page.evaluate(({x,y})=>{
  const g=(window as any).__game;
  return {height:g.state().aircraft.position.y,floor:g.groundAt(x,-y,95),time:g.gameTimeMs()};
 },target);
 expect(landed.floor).toBeGreaterThan(85);
 expect(landed.height).toBeGreaterThan(landed.floor);
 expect(landed.time).toBeGreaterThan(before.time);
});

for(const route of [
 {name:'waits for an unloaded ridge',x:-760,y:2538,z:132,heading:90,hold:true},
 {name:'passes high above an unloaded ridge',x:-760,y:2538,z:350,heading:90,hold:false},
 {name:'continues above open sea within the map',x:1200,y:-2700,z:205,heading:90,hold:false},
 {name:'waits for a coastal cliff above a sea-level water polygon',x:-3200,y:2531,z:155,heading:270,hold:true},
])test('a jet losing its ground ray '+route.name,async({page})=>{
 test.setTimeout(90000);
 await installTerrainReplyGate(page);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const jet=await page.evaluate(async({x,y,z,heading})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(519,{x:2490,y:-1666,z:170},heading);
  await m.vehicles.whenSettled(id);
  w.warpPedIntoCar(1,id);
  w.planeStartsInAir(id);
  w.setVehicleCoordinates(id,x,y,z);
  w.setVehicleHeading(id,heading);
  return id as number;
 },route);
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.aircraft?.altitude>40&&!s.terrainHold&&s.following?.pending===null;
 });
 // Fly beyond the loaded seabed. Both the reservoir and the ocean extend beneath rising terrain.
 await page.evaluate(jet=>{
  const host=window as any;
  host.terrainReplyGate.hold=true;
  host.__game.missionForProfiling().runtime.world.setVehicleForwardSpeed(jet,30);
 },jet);
 await page.keyboard.down('KeyW');
 try{
  await page.waitForFunction(x=>{
   const s=(window as any).__game.state();
   return s.terrainHold||Math.abs(s.aircraft.position.x-x)>440;
  },route.x,{timeout:30000});
 }finally{await page.keyboard.up('KeyW');}
 const before=await page.evaluate(()=>{
  const host=window as any,g=host.__game,s=g.state(),gate=host.terrainReplyGate,p=s.aircraft.position;
  return {x:p.x,time:g.gameTimeMs(),held:s.terrainHold,pending:s.following.pending,
   floor:g.groundAt(p.x,p.z,300),waiting:gate.replies.map((r:{id:number})=>r.id)};
 });
 expect(Math.abs(before.x-route.x)).toBeGreaterThan(190);
 expect(before.held).toBe(route.hold);
 // The sea-level polygon extends to x = -2832, beyond the cliff face.
 if(route.heading===270)expect(before.x).toBeLessThan(-2950);
 expect(before.waiting).toContain(before.pending);
 expect(before.floor).toBeNull();
 await page.evaluate(()=>{
  const gate=(window as any).terrainReplyGate;
  gate.hold=false;gate.release();
 });
 await page.waitForFunction(before=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&g.gameTimeMs()>before.time+300&&Math.abs(s.aircraft.position.x-before.x)>10;
 },before);
 if(route.hold){
  const after=await page.evaluate(()=>{
   const g=(window as any).__game,p=g.state().aircraft.position;
   return {height:p.y,floor:g.groundAt(p.x,p.z,300)};
  });
  expect(after.floor).not.toBeNull();
  if(route.heading===90)expect(after.floor).toBeGreaterThan(0);
  expect(after.height).toBeGreaterThan(after.floor);
 }
});
