import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {decodeScmInstructions,readScmHeader} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

for(const [mission,offset,opcode] of [[69,1793366,0x0815],[71,1846096,0x01bc]] as const)
test(`${opcode.toString(16).padStart(4,'0')} clears parked cars only where the moved crane's collision model overlaps`,async({page})=>{
 test.setTimeout(90000);
 const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const block=readScmHeader(main).missions[mission];
 const site=decodeScmInstructions(main,block.start,block.end).find(op=>op.offset===offset)!;
 expect(site.opcode).toBe(opcode);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1624,67,3));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold;});
 const target={x:-1600,y:82,z:55};
 const setup=await page.evaluate(async target=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const crane=m.runtime.game.objects.create(1380,{...target,x:target.x-30},{external:false,missionCleanup:false}).handle;
  // Beam 6 of MagnoCrane_01 covers local X 5.236..7.236, Y -7.23..7.25, Z -8.911..-6.911.
  // The third car is inside the model bounds but clear of the beam.
  const points=[[6,0],[6,4],[0,0]].map(([x,y])=>({x:target.x+x,y:target.z-8,z:-target.y-y}));
  const handles=points.map((_,i)=>w.createCar(492,target.x+10+6*i,target.y,target.z));
  await Promise.all(handles.map(h=>m.vehicles.whenSettled(h)));
  const bodies=handles.map((h,i)=>{
   const car=m.vehicles.entity(h),body=car.body;
   w.freezeVehiclePosition(h,true);
   car.missionCar=i===1;
   body.setTranslation(points[i],true);body.setNextKinematicTranslation(points[i]);
   return body.handle as number;
  });
  return {crane,handles,bodies,points};
 },target);
 await page.waitForFunction(({crane,bodies,points})=>{
  const g=(window as any).__game;
  if(!g.scriptObjectViews().bodyOf(crane)?.numColliders())return false;
  return bodies.every((h,i)=>{
   let seen=false;
   g.sim.world.collidersWithAabbIntersectingAabb(points[i],{x:.5,y:.5,z:.5},(c:any)=>{if(c.parent()?.handle===h)seen=true;return true;});
   return seen;
  });
 },setup);
 const result=await page.evaluate(({setup,target,code,vars})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,o=r.game.objects;
  const cars=setup.handles.map(h=>m.vehicles.entity(h));
  const before=cars.map(c=>({position:{...c.body.translation()},mission:c.missionCar,removed:c.disposed}));
  const [h,x,y,z]=vars,saved=vars.map(k=>r.globals.getInt32(k,true));
  r.globals.setInt32(h,setup.crane,true);r.globals.setFloat32(x,target.x,true);
  r.globals.setFloat32(y,target.y,true);r.globals.setFloat32(z,target.z,true);
  const run=r.start(0,[],{space:new Uint8Array([...code,0x4e,0])}).thread.run(0,5,.5);
  vars.forEach((k,i)=>r.globals.setInt32(k,saved[i],true));
  const crane=o.at(setup.crane);
  return {before,run,moved:crane.position,heading:crane.heading,velocity:crane.velocity,removed:cars.map(c=>c.disposed)};
 },{setup,target,code:Array.from(main.subarray(site.offset,site.end)),vars:site.parameters.map(p=>Number(p.value))});
 console.log('Object clearance',offset,JSON.stringify(result));
 expect(result.before).toEqual(setup.points.map((position,i)=>({position,mission:i===1,removed:false})));
 expect(result).toMatchObject({run:'terminated',moved:target,heading:0,velocity:{x:opcode===0x815?1:0,y:0,z:0},removed:[true,false,false]});
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
