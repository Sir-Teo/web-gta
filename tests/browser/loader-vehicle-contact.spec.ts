import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import type {Collider,TempContactManifold} from '@dimforge/rapier3d-compat';

for(const free of [false,true])for(const step of [100,101])test(
 `${free?'Free':'Held'} Packer ramp against a Greenwood at ${step} units ${step===100?'adds upward speed':'only moves the mesh'}`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const handles=await page.evaluate(async free=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const truck=m.vehicles.create(443,{x:p.x+10,y:p.y,z:p.z+14});
  const car=m.vehicles.create(492,{x:p.x+17,y:p.y,z:p.z+14});
  await Promise.all([truck,car].map(h=>m.vehicles.whenSettled(h)));
  if(!free)w.freezeVehiclePosition(truck,true);
  return {truck,car,free};
 },free);
 await page.waitForFunction(({truck,car,free})=>{
  const vehicles=(window as any).__game.missionForProfiling().vehicles;
  const a=vehicles.entity(truck)?.body,b=vehicles.entity(car)?.body;
  return a?.isEnabled()&&(free?a.isDynamic():a.isKinematic())&&b?.isEnabled()&&b.isDynamic();
 },handles,{timeout:30000});
 const result=await page.evaluate(async({truck,car,step,free})=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{THREE}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,sim=g.sim;
  const packer=m.vehicles.entity(truck),greenwood=m.vehicles.entity(car),base=packer.body,body=greenwood.body;
  // Native Packer-local (0, -5.9693, .7359) places front bumper sphere 0
  // about 8 mm above the ramp. Keep the car free during the real solver step.
  const rotation=base.rotation(),start=base.translation();
  const target=new THREE.Vector3(0,.7359,5.9693).applyQuaternion(rotation).add(start);
  body.setTranslation(target,true);
  body.setRotation(rotation,true);
  // A 2 m/s landing on the free carrier is below the Greenwood damage
  // threshold by itself. The same landing against a rising ramp exceeds it.
  const health=greenwood.health;
  if(free){
   base.setLinvel({x:0,y:0,z:0},true);
   base.setAngvel({x:0,y:0,z:0},true);
  }
  body.setLinvel({x:0,y:free?-2:0,z:0},true);
  body.setAngvel({x:0,y:0,z:0},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  const part=(v:any,kind:'mesh'|'sphere',index?:number):Collider=>{
   for(const [id,s] of v.car.sources){
    if(s.kind===kind&&s.component!=='fixed'&&(index===undefined||s.index===index))return sim.world.getCollider(id);
   }
   throw Error('Missing vehicle '+kind+' collider');
  };
  const ramp=part(packer,'mesh'),bumper=part(greenwood,'sphere',0);
  const gap=ramp.contactCollider(bumper,.03)?.distance;
  // An armed car reacts to a vehicle contact even below the health-loss gate.
  greenwood.alarmArmed=true;
  const after=sim.afterWorldStep,carAfter=greenwood.afterStep;
  const sample=()=>{
   const before=body.linvel().y,truckY=base.linvel().y;
   after.call(sim);
   const velocity=body.linvel().y,recoil=truckY-base.linvel().y;
   let depth=0;
   sim.world.contactPair(ramp,bumper,(pair:TempContactManifold,flipped:boolean)=>{
    const face=flipped?pair.subshape2():pair.subshape1();
    if(face!==10||packer.car.sources.get(ramp.handle).mesh.materials[face]!==65)return;
    for(let i=0;i<pair.numContacts();i++)depth=Math.max(depth,-pair.contactDist(i));
   });
   const hit=greenwood.aircraftImpacts?.moving.impact(body,base);
   const rearward=hit&&new THREE.Vector3().copy(hit.point).sub(start)
    .applyQuaternion(new THREE.Quaternion().copy(rotation).invert()).z;
   return {angle:packer.movingComponent.angle,gap,depth,before,velocity,recoil,rearward,dynamic:body.isDynamic(),
    attached:w.isVehicleAttached(car)||packer.carriesLoad(body.handle)};
  };
  const damage=()=>({loss:health-greenwood.health,intensity:greenwood.collisionIntensity,threshold:greenwood.mass/1500*25,
   weapon:w.vehicleLastWeaponDamage(car),rammer:w.vehicleWasDamagedByVehicle(car,truck),
   alarm:greenwood.alarm,armed:greenwood.alarmArmed,truckAlarm:packer.alarm});
  let result:ReturnType<typeof sample>|undefined;
  let impact:ReturnType<typeof damage>|undefined;
  sim.afterWorldStep=()=>{sim.afterWorldStep=after;result=sample();};
  greenwood.afterStep=function(dt:number){
   carAfter.call(this,dt);
   if(result&&!impact)impact=damage();
  };
  try{
   // 08A4 multiplies by 2500 and truncates float32, so 101/2500 alone becomes 100.
   w.controlMovableVehiclePart(truck,(step+.5)/2500);
   const until=g.gameTimeMs()+1000;
   while(!impact&&g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   if(!result||!impact)throw Error('No physics step during ramp motion');
   return {...result,impact};
  }finally{sim.afterWorldStep=after;greenwood.afterStep=carAfter;}
 },{...handles,step});
 console.log('Packer against Greenwood',JSON.stringify(result));
 expect(result.angle).toBe(step);
 expect(result.gap).toBeCloseTo(.008,3);
 expect(result.depth).toBeGreaterThan(0);
 expect(result.dynamic).toBe(true);
 expect(result.attached).toBe(false);
 expect(result.impact).toMatchObject({alarm:15,armed:false,truckAlarm:0});
 if(step===100){
  expect(result.velocity-result.before).toBeGreaterThan(.1);
  // The world-space contact is on the rear deck, even when the order
  // of the two colliders in the manifold is reversed.
  expect(Math.abs(result.rearward-3.5)).toBeLessThan(.25);
 }else expect(result.velocity).toBeCloseTo(result.before,6);
 if(free&&step===100){
  expect(result.recoil).toBeGreaterThan(0);
  expect(result.impact.intensity).toBeGreaterThan(result.impact.threshold);
  expect(result.impact.loss).toBeGreaterThan(0);
  expect(result.impact).toMatchObject({weapon:49,rammer:true});
 }else{
  expect(result.recoil).toBeCloseTo(0,6);
  expect(result.impact.intensity).toBeLessThan(result.impact.threshold);
  expect(result.impact).toMatchObject({loss:0,weapon:-1,rammer:false});
 }
 expect(errors).toEqual([]);
});
