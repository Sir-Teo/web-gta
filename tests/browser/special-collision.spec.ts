import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function createVehicles(page:Page,models:number[]){
 test.setTimeout(180000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await endStoryMission(page);
 const handles=await page.evaluate(models=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return models.map((id,i)=>m.vehicles.create(id,{x:p.x+10+i*10,y:p.y,z:p.z+(id===592?100:14)}) as number);
 },models);
 await page.waitForFunction(hs=>hs.every(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)),handles,{timeout:60000});
 return {handles,errors};
}

async function createLoaders(page:Page){
 // Create the eventual waiter first. Slot assignment follows control calls,
 // independent of spawn order or the completion of asynchronous model loads.
 const {handles,errors}=await createVehicles(page,[530,406,443,486,530]);
 const loaders=await page.evaluateHandle(hs=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const [waiting,dumper,packer,dozer,forklift]=hs.map(handle=>{
   const car=m.vehicles.entity(handle);
   const parts=car.car.sources as Map<number,import('../../src/simulation/nativeCollision').NativeCollisionSource>;
   const entry=[...parts].find(([,s])=>s.kind==='mesh'&&s.component!=='fixed');
   if(!entry||entry[1].kind!=='mesh')throw Error('Missing loader collision mesh');
   const mesh=entry[1].mesh,vertices=new Set<number>();
   for(let i=0;i<mesh.materials.length;i++)if(mesh.materials[i]===65){
    for(let j=0;j<3;j++)vertices.add(3*mesh.indices[3*i+j]+1);
   }
   if(!vertices.size)throw Error('No surface-65 vertices on '+car.modelId);
   // Compare the real Rapier mesh against its rest pose, including the
   // unsplit meshes on the rotating components. Renderer Y is vertical.
   const collider=g.sim.world.getCollider(entry[0]),rest=collider.vertices();
   const frame=car.car.root.getObjectByName('misc_a'),initial=frame.matrix.clone();
   const sample=()=>{
    const live=collider.vertices();
    let lift=0;
    for(const i of vertices)lift=Math.max(lift,Math.abs(live[i]-rest[i]));
    return {angle:car.movingComponent.angle,offset:w.getCarMovingComponentOffset(handle),lift,
     drawn:frame.matrix.elements.some((v:number,i:number)=>Math.abs(v-initial.elements[i])>1e-6)};
   };
   return {handle,car,sample,move:(value:number)=>{w.controlMovableVehiclePart(handle,value);return sample();}};
  });
  return {waiting,dumper,packer,dozer,forklift,w};
 },handles);
 return {loaders,errors};
}

test('four mission loaders share moving collision slots until a vehicle is deleted',async({page})=>{
 const {loaders,errors}=await createLoaders(page);
 const result=await loaders.evaluate(({waiting,dumper,packer,dozer,forklift,w})=>{
  // 08A4 requests the special model before applying even a zero input.
  const raised=[dumper.move(1),packer.move(1),dozer.move(1)];
  const zero=forklift.move(0);
  const refused=waiting.move(1);
  const owner=forklift.move(.5);
  const lowered=dumper.move(0);
  const stillFull=waiting.move(1);
  w.deleteVehicle(dumper.handle);
  const destroyed=dumper.car.disposed&&!dumper.car.body.isValid();
  const reused=waiting.move(1);
  return {raised,zero,refused,owner,lowered,stillFull,destroyed,reused,retained:forklift.sample()};
 });
 await loaders.dispose();
 console.log('special collision',JSON.stringify(result));
 const rest={angle:0,offset:0,lift:0,drawn:false};
 result.raised.forEach((part,i)=>{
  expect(part.angle).toBe(2500);
  expect(part.offset).toBeCloseTo([.5,-.25,.5][i],6);
  expect(part.lift).toBeGreaterThan(.01);
  expect(part.drawn).toBe(true);
 });
 expect(result.zero).toEqual(rest);
 expect(result.refused).toEqual(rest);
 expect(result.owner.angle).toBe(1250);
 expect(result.owner.offset).toBeCloseTo(.75,6);
 expect(result.owner.lift).toBeCloseTo(.75,6);
 expect(result.owner.drawn).toBe(true);
 expect(result.lowered).toMatchObject({angle:0,offset:0,drawn:false});
 expect(result.lowered.lift).toBeCloseTo(0,5);
 expect(result.stillFull).toEqual(rest);
 expect(result.destroyed).toBe(true);
 expect(result.reused.angle).toBe(2500);
 expect(result.reused.offset).toBeCloseTo(1.5,6);
 expect(result.reused.lift).toBeCloseTo(1.5,6);
 expect(result.reused.drawn).toBe(true);
 expect(result.retained).toEqual(result.owner);
 expect(errors).toEqual([]);
});

test('removing a forklift hydraulic kit frees its collision slot while the forks stay raised',async({page})=>{
 const {loaders,errors}=await createLoaders(page);
 const result=await loaders.evaluate(({waiting,dumper,packer,dozer,forklift,w})=>{
  const owners=[dumper.move(1),packer.move(1),dozer.move(1)];
  const extended=forklift.move(1);
  const refused=waiting.move(.5);
  // Handling bit 18 prevents hydraulic controls, but 07FF still installs
  // the kit. Its removal discards this vehicle's entire special COL.
  w.setVehicleHydraulics(forklift.handle,true);
  const kit=w.vehicleHasHydraulics(forklift.handle),controls=!!forklift.car.hydraulics;
  const installedMod=w.getCurrentCarMod(forklift.handle,9);
  const fitted=forklift.sample();
  w.setVehicleHydraulics(forklift.handle,false);
  const removed=!w.vehicleHasHydraulics(forklift.handle),removedMod=w.getCurrentCarMod(forklift.handle,9);
  const original=forklift.sample();
  const replacement=waiting.move(.5);
  const locked=forklift.move(0);
  w.deleteVehicle(dumper.handle);
  // The saved angle already equals the new request. Reacquiring a slot
  // must still bring the physical tines back to their displayed height.
  const restored=forklift.move(1);
  return {owners,extended,refused,kit,controls,installedMod,fitted,removed,removedMod,original,replacement,locked,restored,retained:waiting.sample()};
 });
 await loaders.dispose();
 console.log('hydraulic forklift',JSON.stringify(result));
 expect(result.owners.map(x=>x.angle)).toEqual([2500,2500,2500]);
 expect(result.extended).toMatchObject({angle:2500,drawn:true});
 expect(result.extended.offset).toBeCloseTo(1.5,6);
 expect(result.extended.lift).toBeCloseTo(1.5,6);
 expect(result.refused).toEqual({angle:0,offset:0,lift:0,drawn:false});
 expect(result).toMatchObject({kit:true,controls:false,installedMod:1087,removed:true,removedMod:-1});
 expect(result.fitted).toEqual(result.extended);
 expect(result.original).toEqual({...result.extended,lift:0});
 expect(result.replacement).toMatchObject({angle:1250,drawn:true});
 expect(result.replacement.lift).toBeCloseTo(.75,6);
 expect(result.locked).toEqual(result.original);
 expect(result.restored).toEqual(result.extended);
 expect(result.retained).toEqual(result.replacement);
 expect(errors).toEqual([]);
});

test('the Andromada ramp, moving loaders and scripted wheel settings compete for the same slots',async({page})=>{
 // Greenwood has no random factory hydraulics. Work in one script tick so
 // a vehicle control step cannot consume the requested suspension levels.
 const {handles,errors}=await createVehicles(page,[524,544,492,492,406,530,592,486]);
 const result=await page.evaluate(([mixer,ladder,fitted,bare,dumper,lift,plane,dozer])=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const move=(handle:number)=>{
   w.controlMovableVehiclePart(handle,1);
   return w.getCarMovingComponentOffset(handle);
  };
  const request=(handle:number)=>{
   w.controlVehicleHydraulics(handle,1,.75,.5,.25);
   return {...m.vehicles.entity(handle).hydraulicWheels};
  };
  w.setVehicleHydraulics(fitted,true);
  const kit=w.vehicleHasHydraulics(fitted),unfitted=!w.vehicleHasHydraulics(bare);
  const angles=[mixer,ladder].map(h=>({offset:move(h),angle:m.vehicles.entity(h).movingComponent.angle}));
  const owners=[move(dumper),move(lift),move(plane)];
  const queued=request(bare);
  const refused=move(dozer),denied=request(fitted);
  w.setVehicleHydraulics(bare,true);
  const installed=w.vehicleHasHydraulics(bare);
  w.resetVehicleHydraulics(bare);
  const pending={...m.vehicles.entity(bare).hydraulicWheels};
  const afterReset=move(dozer);
  w.setVehicleHydraulics(bare,false);
  const removed=!w.vehicleHasHydraulics(bare),accepted=request(fitted);
  const fullAgain=move(dozer);
  w.deleteVehicle(plane);
  const afterPlane=move(dozer);
  return {kit,unfitted,angles,owners,queued,refused,denied,installed,pending,afterReset,removed,accepted,fullAgain,afterPlane};
 },handles);
 console.log('mixed collision',JSON.stringify(result));
 const corners={frontLeft:1,rearLeft:.75,frontRight:.5,rearRight:.25};
 expect(result).toMatchObject({kit:true,unfitted:true,installed:true,removed:true});
 expect(result.angles).toEqual([{offset:0,angle:2500},{offset:0,angle:2500}]);
 expect(result.owners[0]).toBeCloseTo(.5,6);
 expect(result.owners[1]).toBeCloseTo(1.5,6);
 expect(result.owners[2]).toBeCloseTo(.375,6);
 expect(result.queued).toEqual(corners);
 expect(result.refused).toBe(0);
 expect(result.denied).toEqual({frontLeft:0,rearLeft:0,frontRight:0,rearRight:0});
 expect(result.pending).toEqual(corners);
 expect(result.afterReset).toBe(0);
 expect(result.accepted).toEqual(corners);
 expect(result.fullAgain).toBe(0);
 expect(result.afterPlane).toBeCloseTo(.5,6);
 expect(errors).toEqual([]);
});
