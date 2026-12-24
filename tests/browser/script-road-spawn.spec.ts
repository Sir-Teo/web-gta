import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('CREATE_CAR probes the road for ordinary threads and keeps authored mission heights',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 // Vehicle imports in MAIN use this spot and set the heading to 315.
 const dock={x:-1572.1682,y:63.2853,z:16.3281};
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x-6,y,z),dock);
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.player.grounded&&!s.terrainHold&&s.following.pending===null;
 });
 const results=await page.evaluate(async({dock,create})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const {x,y,z}=dock,ground=g.groundAt(x,-y,z+4);
  if(ground==null)throw Error('Missing dock');
  const rows=[];
  for(const model of [589,461])for(const mode of ['mission','raised','dock']){
   const cleanup=mode==='mission';
   // Put both probes within five metres of the surface. Read the initial
   // position before the physics solver can settle the vehicle.
   const bytes=new Uint8Array(34),view=new DataView(bytes.buffer);
   view.setUint16(0,create,true);bytes[2]=1;view.setInt32(3,model,true);
   [x,y,mode==='dock'?z:ground+2].forEach((n,i)=>{bytes[7+5*i]=6;view.setFloat32(8+5*i,n,true);});
   bytes[22]=3;bytes[25]=1;bytes[27]=1;view.setInt32(28,30000,true);bytes[32]=0x4e;
   const {thread}=r.start(0,[],{space:bytes});
   thread.usesMissionCleanup=cleanup;
   const handle=()=>thread.locals.getInt32(0,true);
   for(let i=0;i<120&&!handle();i++)await new Promise(requestAnimationFrame);
   const h=handle();if(!h||!await m.vehicles.whenSettled(h))throw Error('Missing vehicle '+model);
   const position=w.vehiclePosition(h);
   w.setVehicleHeading(h,315);
   rows.push({model,mode,ground,height:position.z-ground,heading:w.vehicleHeading(h),after:w.vehiclePosition(h).z-ground});
   w.deleteVehicle(h);
  }
  return rows;
 },{dock,create:scmOpcode('CREATE_CAR')});
 console.log('Dock',JSON.stringify(results));
 for(const row of results){
  expect(row.heading).toBeCloseTo(315,3);
  expect(row.after).toBeCloseTo(row.height,4);
  if(row.mode==='mission')expect(row.height).toBeGreaterThan(2);
  else expect(row.height).toBeCloseTo(row.model===589 ? .658 : .583,2);
 }
});

for(const mission of [false,true])test(`a ${mission?'mission':'non-mission'} bike waiting for a distant road keeps the placement request across a heading change`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 const spawn=await page.evaluate(async mission=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const h=w.createCar(461,-1572.1682,63.2853,mission?15.8:-100,!mission);
  if(!await m.vehicles.whenSettled(h))throw Error('Missing dock bike');
  const bike=m.vehicles.entity(h);
  w.setVehicleHeading(h,315);
  return {h,waiting:!!bike.settleSpawnGround,enabled:bike.body.isEnabled()};
 },mission);
 expect(spawn).toMatchObject({waiting:true,enabled:false});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1578,63,16.4));
 await page.waitForFunction(h=>{
  const g=(window as any).__game,b=g.missionForProfiling().vehicles.entity(h);
  return !g.state().terrainHold&&b.body.isEnabled()&&!b.settleSpawnGround;
 },spawn.h);
 const landed=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.vehiclePosition(h);
  return {heading:w.vehicleHeading(h),height:p.z-g.groundAt(p.x,-p.y,18)};
 },spawn.h);
 expect(landed.heading).toBeCloseTo(315,1);
 expect(landed.height).toBeCloseTo(.583,2);
});

test('Highjack settles the mission PCJ on the road before CJ mounts it',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-705,937,11.5));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return s.player.grounded&&!s.terrainHold&&s.following.pending===null&&g.groundAt(-712.5,-943.5,15)!=null;
 });
 const setup=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // CREATE_CAR with mission cleanup. SET_CAR_HEADING precedes the first road probes.
  const h=w.createCar(461,-712.5,943.5,10.8,false);
  w.setVehicleHeading(h,32.7);
  await m.vehicles.whenSettled(h);
  return {h,ground:g.groundAt(-712.5,-943.5,15),initial:w.vehiclePosition(h).z,now:g.gameTimeMs()};
 });
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+650,setup.now);
 const rest=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return {z:w.vehiclePosition(h).z,heading:w.vehicleHeading(h),speed:w.vehicleSpeed(h)};
 },setup.h);
 console.log('ranch placement',{setup,rest});
 expect(setup.initial).toBeLessThan(setup.ground+.1);
 expect(rest.z-setup.ground).toBeCloseTo(.583,1);
 expect(rest.heading).toBeCloseTo(32.7,1);
 expect(rest.speed).toBeLessThan(.1);
 const mounted=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,b=m.vehicles.entity(h).body;
  w.warpPedIntoCar(1,h);
  const start=g.gameTimeMs();let maxRise=0;
  while(g.gameTimeMs()-start<1600){
   await new Promise(requestAnimationFrame);
   maxRise=Math.max(maxRise,b.linvel().y);
  }
  return {maxRise,seat:w.pedVehicle(1),faults:g.state().subsystemFaults};
 },setup.h);
 expect(mounted).toMatchObject({seat:setup.h,faults:[]});
 expect(mounted.maxRise).toBeLessThan(1);
});

test('an immediate move replaces the outstanding mission bike placement',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold;});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const h=w.createCar(461,-712.5,943.5,10.8,false);
  if(!await m.vehicles.whenSettled(h))throw Error('Missing bike');
  const b=m.vehicles.entity(h),waiting=!!b.settleSpawnGround;
  const p=w.pedPosition(1);
  w.setVehicleCoordinates(h,p.x+3,p.y,p.z);
  return {waiting,pending:!!b.settleSpawnGround,h,x:p.x+3,y:p.y};
 });
 expect(result).toMatchObject({waiting:true,pending:false});
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).body.isEnabled(),result.h);
 const here=await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.vehiclePosition(h),result.h);
 expect(Math.hypot(result.x-here.x,result.y-here.y)).toBeLessThan(.5);
});
