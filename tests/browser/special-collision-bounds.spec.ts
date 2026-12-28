import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('Andromada and Dumper retain the last extended COL bound after the part returns home',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const plane=m.vehicles.create(592,{x:p.x+40,y:p.y,z:p.z+100});
  const truck=m.vehicles.create(406,{x:p.x-25,y:p.y,z:p.z+15});
  await Promise.all([plane,truck].map(h=>m.vehicles.whenSettled(h)));
  const probe=(handle:number,angles:number[])=>{
   const v=m.vehicles.entity(handle),original=v.assets.collision;
   const sources=v.physical?.sources??v.car.sources;
   const mesh=[...sources.values()].find(s=>s.kind==='mesh'&&s.component!=='fixed').mesh;
   const vertices=original.mesh.positions.slice();
   const sample=()=>{
    const host=m.world.scriptVehicleBounds(v);
    const direct=v.modelId===592?[v.collisionBounds.min[2],v.collisionBounds.max[2]]:
     [v.nativeBody.boundsMin.z,v.nativeBody.boundsMax.z];
    return {direct,host:[host.min.z,host.max.z],source:[original.bounds.min[2],original.bounds.max[2]],
     offset:w.getCarMovingComponentOffset(handle),
     highPickup:v.modelId===406?v.sphereTouches(v.worldPoint({x:0,y:0,z:4}),.01):undefined,
     atRest:mesh.positions.every((n:number,i:number)=>Math.abs(n-vertices[i])<1e-5),
     unchanged:original.mesh.positions.every((n:number,i:number)=>n===vertices[i])};
   };
   const samples=[sample()];
   for(const angle of angles){
    w.controlMovableVehiclePart(handle,angle); // 08A4
    samples.push(sample());
   }
   return samples;
  };
  return {plane:probe(plane,[1,.75,.5,0]),truck:probe(truck,[1,0]),faults:g.state().subsystemFaults};
 });
 console.log('Special COL bounds',JSON.stringify(result));
 // UpdateMovingCollision compares each new extremum with the original model.
 // 75% still projects under the fuselage and rewrites the minimum. 50% does not.
 const floor=[-1.090146,-2.028858,-1.343600,-1.343600,-1.343600];
 // The Dumper's surface-65 triangle 0 sits just above its authored COL roof
 // even at zero angle. Its compressed Z therefore replaces the raised bound.
 const roof=[2.207855,5.387528,283/128];
 for(const [i,s] of result.plane.entries()){
  expect(s.direct[0]).toBeCloseTo(floor[i],4);
  expect(s.direct[1]).toBeCloseTo(9.216859,4);
  expect(s.offset).toBeCloseTo([0,.375,.28125,.1875,0][i],6);
 }
 for(const [i,s] of result.truck.entries()){
  expect(s.direct[0]).toBeCloseTo(-1.751325,4);
  expect(s.direct[1]).toBeCloseTo(roof[i],4);
  expect(s.highPickup).toBe(i===1);
  expect(s.offset).toBeCloseTo([0,.5,0][i],6);
 }
 for(const samples of [result.plane,result.truck])for(const s of samples){
  expect(s.source).toEqual(samples[0].direct);
  expect(s.unchanged).toBe(true);
  expect(s.atRest).toBe(s.offset===0);
  expect(s.host).toEqual(s.direct);
 }
 expect(result.faults).toEqual([]);
 expect(errors).toEqual([]);
});

test('a player-driven Fire Truck keeps the scripted ladder angle with a neutral stick',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const handle=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const h=m.vehicles.create(544,{x:p.x+15,y:p.y,z:-100});
  await m.vehicles.whenSettled(h);
  w.freezeVehiclePosition(h,true);
  w.warpPedIntoCar(1,h);
  w.setPlayerControl(0,true);
  return h;
 });
 const result=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(h);
  const ladder=car.car.root.getObjectByName('misc_b');
  const sample=()=>({angle:car.movingComponent.angle,pitch:ladder.matrix.elements[9],
   seated:w.pedIsSittingInCar(1,h)&&car.occupied,stick:car.pad.stick?.upDown??0});
  // 08A4 writes 70% of the 2500-unit range. The ladder has no moving COL offset.
  w.controlMovableVehiclePart(h,.7);
  const before=sample(),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<300)await new Promise(requestAnimationFrame);
  return {before,after:sample(),offset:w.getCarMovingComponentOffset(h),faults:g.state().subsystemFaults};
 },handle);
 console.log('Fire Truck ladder',JSON.stringify(result));
 for(const s of [result.before,result.after]){
  expect(s).toMatchObject({seated:true,stick:0,angle:1750});
  expect(s.pitch).toBeCloseTo(Math.sin(.175),6);
 }
 expect(result.offset).toBe(0);
 expect(result.faults).toEqual([]);
});
