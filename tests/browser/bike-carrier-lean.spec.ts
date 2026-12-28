import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const model of [461,481,471])test(`0683 takes the carrier pose for ${model}, while 0684 uses its chassis`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const parent=m.vehicles.create(model,{x:2498,y:-1676,z:32},0),child=m.vehicles.create(492,{x:2490,y:-1676,z:32},0);
  const [bike,car]=await Promise.all([parent,child].map(h=>m.vehicles.whenSettled(h)));
  w.freezeVehiclePosition(parent,true);
  const a=bike.body,b=car.body,vector=()=>bike.root.position.clone(),quaternion=()=>bike.root.quaternion.clone();
  const axis=vector().set(0,1,0),yaw=quaternion().setFromAxisAngle(axis,.7);
  a.setRotation(yaw,true);
  bike.lean=.38;
  const origin=vector().copy(a.translation()),chassis=quaternion().copy(a.rotation()).normalize();
  const position=origin.clone(),rotation=chassis.clone();
  bike.applyLean(position,rotation);
  const at=(p:any,q:any)=>vector().set(1.7,3,-.8).applyQuaternion(q).add(p);
  const expected=at(position,rotation),unleaned=at(origin,chassis);
  const read=()=>({attached:w.isVehicleAttached(child),distance:expected.distanceTo(b.translation()),
   angle:rotation.angleTo(quaternion().copy(b.rotation()).normalize()),rootDistance:expected.distanceTo(car.car.root.position)});
  w.attachVehicleToVehicle(child,parent,{x:1.7,y:.8,z:3},{x:0,y:0,z:0});
  const explicit=read();
  w.detachVehicle(child,0,90,.16,false);
  const push=vector().set(8,0,0).applyQuaternion(chassis).distanceTo(b.linvel());
  // 4ab6bc captures the sentinel offset on the chassis. 4aaba4 then
  // applies the lean to this relative pose immediately, in the same tick.
  b.setTranslation(unleaned,true);b.setRotation(chassis,true);
  w.attachVehicleToVehicle(child,parent,{x:-1000,y:0,z:0},{x:88,y:0,z:0});
  return {model,shift:expected.distanceTo(unleaned),explicit,push,sentinel:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },model);
 console.log('Bike carrier',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 if(model===471)expect(result.shift).toBe(0);
 else expect(result.shift).toBeGreaterThan(1);
 expect(result.push).toBeLessThan(.0001);
 for(const pose of [result.explicit,result.sentinel]){
  expect(pose.attached).toBe(true);
  expect(pose.distance).toBeLessThan(.001);
  expect(pose.angle).toBeLessThan(.0001);
  expect(pose.rootDistance).toBeLessThan(.001);
 }
});
