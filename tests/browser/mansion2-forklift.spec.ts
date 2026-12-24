import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('MANSIO2 forklift keeps the carrier floor as it crosses the edge of the dock scene',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1460.558,497.068,1.732));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return Math.abs(s.player.position.x+1460.558)<2&&!s.terrainHold;});
 // Keep the scene boundary on a clear stretch before the bulkhead. Create the
 // forklift through SCM so mission cleanup and load-collision flags apply.
 const op=(name:string,...args:number[])=>{const id=scmOpcode(name);return [id&255,id>>8,...args];};
 const float=(n:number)=>{const b=Buffer.alloc(4);b.writeFloatLE(n);return [6,...b];};
 const code=[
  ...op('CREATE_CAR',5,530&255,530>>8,...float(-1312.89),...float(506),...float(10.195),3,51,0),
  ...op('SET_CAR_HEADING',3,51,0,...float(270)),
  ...op('WAIT',1,0x60,0xea,0,0),
 ];
 const a=await page.evaluate(code=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  g.pedestrians().ambientCreationBlocked=()=>true;
  m.runtime.start(0,[],{mission:true,space:Uint8Array.from(code)});
  return m.peds.create(24,'WMYMECH',{x:-1316,y:506,z:10.195});
 },code);
 const v=await page.waitForFunction(a=>{
  const m=(window as any).__game.missionForProfiling(),v=m.runtime.missionLocals.getInt32(51*4,true);
  return m.vehicles.entity(v)&&m.peds.entity(a)&&v;
 },a).then(h=>h.jsonValue());
 const pair={v,a};
 await page.evaluate(({v,a})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(a,v),pair);
 await page.waitForFunction(({v,a})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(a)&&m.runtime.world.vehicleDriver(v)===a;
 },pair);
 const read=()=>page.evaluate(v=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(v),w=m.runtime.world;
  return {p:w.vehiclePosition(v),loaded:g.sim.collisionLoaded(-1305,-506),ghost:car.scriptGhostRoad,
   active:car.car.body.isEnabled(),driver:w.vehicleDriver(v)};
 },v);
 expect((await read()).loaded).toBe(false);
 await page.evaluate(({v,a})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleLoadCollisionFlag(v,false);
  w.givePedScriptedTask(a,{kind:'carDriveToCoord',vehicle:v,x:-1300,y:506,z:10.195,speed:2,driveStyle:2,model:0,drivingStyle:2},0x05d1);
 },pair);
 // 0587 can suppress vehicle requests even while the mission driver is active.
 await expect.poll(async()=>(await read()).p.x,{timeout:6000}).toBeGreaterThan(-1312);
 expect((await read()).loaded).toBe(false);
 await page.evaluate(v=>(window as any).__game.missionForProfiling().runtime.world.setVehicleLoadCollisionFlag(v,true),v);
 await expect.poll(async()=>{
  const s=await read();
  expect(s.p.z).toBeGreaterThan(10);
  expect(s.ghost).toBeUndefined();
  return s.p.x>-1305.5&&s.active&&s.loaded&&s.driver===a;
 },{timeout:16000,intervals:[150]}).toBe(true);
 const crossing=await read();
 console.log('Deck crossing',JSON.stringify(crossing));
 await expect.poll(async()=>(await read()).loaded,{timeout:10000}).toBe(false);
 expect((await read()).p.z).toBeGreaterThan(10);
});
