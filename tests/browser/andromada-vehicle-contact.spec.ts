import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('raising the Andromada ramp pushes a free Greenwood through the chassis contact',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const setup=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const h=m.vehicles.create(592,{x:p.x+30,y:p.y,z:p.z+25});
  const car=m.vehicles.create(492,{x:p.x-12,y:p.y,z:p.z+5});
  await Promise.all([h,car].map(id=>m.vehicles.whenSettled(id)));
  w.freezeVehiclePosition(h,true);
  w.controlMovableVehiclePart(h,1);
  w.freezeVehiclePosition(car,true);
  return {h,car};
 });
 await page.waitForFunction(({h,car})=>{
  const m=(window as any).__game.missionForProfiling();
  return [h,car].every(id=>m.vehicles.entity(id).body.isEnabled()&&m.vehicles.entity(id).body.isKinematic());
 },setup,{timeout:30000});
 const result=await page.evaluate(async({h,car})=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{THREE}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const plane=m.vehicles.entity(h),vehicle=m.vehicles.entity(car),body=vehicle.body,sources=plane.physical.sources;
  const mesh=[...sources.values()].find(s=>s.kind==='mesh'&&s.component!=='fixed').mesh;
  // Use the actual rotated surface-65 triangle furthest from the hinge.
  const centres:number[][]=[];
  for(let t=0;t<mesh.materials.length;t++)if(mesh.materials[t]===65){
   const [a,b,c]=mesh.indices.slice(3*t,3*t+3);
   centres.push([0,1,2].map(k=>(mesh.positions[a*3+k]+mesh.positions[b*3+k]+mesh.positions[c*3+k])/3));
  }
  const [x,y,z]=centres.sort((a,b)=>a[1]-b[1])[0];
  const centre=new THREE.Vector3(x,z,-y).applyQuaternion(plane.body.rotation()).add(plane.body.translation());
  // Set the nose above the lip, then leave the car free to settle under gravity.
  w.setCarCoordinatesNoOffset(car,centre.x,-centre.z-1,centre.y+.80);
  w.setVehicleHeading(car,0);
  w.freezeVehiclePosition(car,false);
  type Pair=import('@dimforge/rapier3d-compat').TempContactManifold;
  const step=g.sim.afterWorldStep,flight=plane.beforeStep;
  const records:{contacts:number;distance:number;angle:number;before:number;after:number;held:boolean;dynamic:boolean}[]=[];
  // Apply 08A4 before the next vehicle update, not inside the physics step
  // that established the initial contact. Observe both at simulation rate.
  plane.beforeStep=function(...args:unknown[]){
   if(records.length===1)w.controlMovableVehiclePart(h,.96);
   return flight.apply(this,args);
  };
  g.sim.afterWorldStep=function(){
   let contacts=0,distance=Infinity;
   for(let j=0;j<plane.body.numColliders();j++){
    const ramp=plane.body.collider(j),source=sources.get(ramp.handle);
    if(source?.kind!=='mesh')continue;
    for(let i=0;i<body.numColliders();i++){
     const chassis=body.collider(i),a=ramp.solverGroups(),b=chassis.solverGroups();
     if(!((a>>>16)&b)||!((b>>>16)&a)||vehicle.car.sources.get(chassis.handle)?.surface?.material!==63)continue;
     g.sim.world.contactPair(ramp,chassis,(manifold:Pair,flipped:boolean)=>{
      const face=flipped?manifold.subshape2():manifold.subshape1();
      if(source.mesh.materials[face]!==65)return;
      for(let k=0;k<manifold.numContacts();k++){
       const d=manifold.contactDist(k);
       if(d<=.02){distance=Math.min(distance,d);contacts++;}
      }
     });
    }
   }
   const before=body.linvel().y;
   step.call(this);
   if((contacts>0||records.length===1)&&records.length<2&&body.isDynamic()){
    records.push({contacts,distance,angle:plane.movingComponent.angle,before,after:body.linvel().y,held:plane.body.isKinematic(),dynamic:body.isDynamic()});
   }
  };
  try{
   const start=g.gameTimeMs();
   while(records.length<2&&g.gameTimeMs()-start<1200)await new Promise(requestAnimationFrame);
   return {records,faults:g.state().subsystemFaults};
  }finally{g.sim.afterWorldStep=step;plane.beforeStep=flight;}
 },setup);
 console.log('Andromada vs Greenwood',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.records).toHaveLength(2);
 const [rest,rising]=result.records;
 for(const s of result.records){
  expect(s.contacts).toBeGreaterThan(0);
  expect(s.distance).toBeLessThanOrEqual(.02);
  expect(s.dynamic).toBe(true);
  expect(s.held).toBe(true);
 }
 expect(rest.angle).toBe(2500);
 expect(rising.angle).toBe(2400);
 expect(rest.after).toBeCloseTo(rest.before,5);
 expect(rising.after-rising.before).toBeGreaterThan(.5);
});
