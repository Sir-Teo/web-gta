import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a rising Andromada ramp pushes a loose script crate without attaching it',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const setup=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,objects=m.runtime.game.objects,p=w.pedPosition(1);
  const h=m.vehicles.create(592,{x:p.x+30,y:p.y,z:p.z+25});
  await m.vehicles.whenSettled(h);
  w.freezeVehiclePosition(h,true);
  w.controlMovableVehiclePart(h,1);
  const box=objects.create('CJ_CARDBRD_PICKUP',{x:p.x+10,y:p.y,z:p.z+20},{external:false,missionCleanup:false}).handle;
  objects.setMass(box,1000);
  objects.setTurnMass(box,1000);
  objects.setDynamic(box,false);
  return {h,box};
 });
 await page.waitForFunction(({h,box})=>{
  const g=(window as any).__game,v=g.scriptObjectViews();
  const plane=g.missionForProfiling().vehicles.entity(h);
  return v.bodyOf(box)&&v.modelBounds('CJ_CARDBRD_PICKUP')&&plane.body.isKinematic()&&plane.body.isEnabled();
 },setup,{timeout:30000});
 const result=await page.evaluate(async({h,box})=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{THREE}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,objects=m.runtime.game.objects;
  const plane=m.vehicles.entity(h),views=g.scriptObjectViews(),sources=plane.physical.sources;
  const mesh=[...sources.values()].find(s=>s.kind==='mesh'&&s.component!=='fixed').mesh;
  // Use the actual rotated surface-65 triangle furthest from the hinge.
  const centres:number[][]=[];
  for(let t=0;t<mesh.materials.length;t++)if(mesh.materials[t]===65){
   const [a,b,c]=mesh.indices.slice(3*t,3*t+3);
   centres.push([0,1,2].map(k=>(mesh.positions[a*3+k]+mesh.positions[b*3+k]+mesh.positions[c*3+k])/3));
  }
  const [x,y,z]=centres.sort((a,b)=>a[1]-b[1])[0];
  const centre=new THREE.Vector3(x,z,-y).applyQuaternion(plane.body.rotation()).add(plane.body.translation());
  objects.setPosition(box,{x:centre.x,y:-centre.z,z:centre.y-views.modelBounds('CJ_CARDBRD_PICKUP').min.z+.20});
  objects.setDynamic(box,true);
  type Pair=import('@dimforge/rapier3d-compat').TempContactManifold;
  // A rendered frame can span multiple physics steps. Observe the eligible
  // contacts and velocities on either side of the actual plane response.
  const step=plane.afterStep;
  const records:{contacts:number;distance:number;angle:number;before:number;after:number;attached:boolean;dynamic:boolean}[]=[];
  plane.afterStep=function(...args:unknown[]){
   const body=views.bodyOf(box);
   let contacts=0,distance=Infinity;
   for(let j=0;j<plane.body.numColliders();j++){
    const vehicle=plane.body.collider(j),source=sources.get(vehicle.handle);
    if(source?.kind!=='mesh')continue;
    for(let i=0;i<body.numColliders();i++){
     const crate=body.collider(i),a=vehicle.solverGroups(),b=crate.solverGroups();
     if(!((a>>>16)&b)||!((b>>>16)&a))continue;
     g.sim.world.contactPair(vehicle,crate,(manifold:Pair,flipped:boolean)=>{
      const face=flipped?manifold.subshape2():manifold.subshape1();
      if(source.mesh.materials[face]!==65)return;
      for(let k=0;k<manifold.numContacts();k++){
       const d=manifold.contactDist(k);
       if(d<=.02){distance=Math.min(distance,d);contacts++;}
      }
     });
    }
   }
   const before=body.linvel().y,exploded=step.apply(this,args);
   if((contacts>0||records.length===1)&&records.length<2){
    records.push({contacts,distance,angle:plane.movingComponent.angle,before,after:body.linvel().y,attached:w.objectIsAttached(box),dynamic:body.isDynamic()});
    if(records.length===1)w.controlMovableVehiclePart(h,.96); // 08A4: 2500 → 2400
   }
   return exploded;
  };
  try{
   const start=g.gameTimeMs();
   while(records.length<2&&g.gameTimeMs()-start<1500)await new Promise(requestAnimationFrame);
   return {records,faults:g.state().subsystemFaults};
  }finally{plane.afterStep=step;}
 },setup);
 expect(result.faults).toEqual([]);
 expect(result.records).toHaveLength(2);
 const [rest,rising]=result.records;
 for(const s of result.records){
  expect(s.contacts).toBeGreaterThan(0);
  expect(s.distance).toBeLessThanOrEqual(.02);
  expect(s.dynamic).toBe(true);
  expect(s.attached).toBe(false);
 }
 expect(rest.angle).toBe(2500);
 expect(rising.angle).toBe(2400);
 expect(rest.after).toBeCloseTo(rest.before,5);
 expect(rising.after).toBeGreaterThan(2);
 expect(rising.after-rising.before).toBeGreaterThan(2);
});
