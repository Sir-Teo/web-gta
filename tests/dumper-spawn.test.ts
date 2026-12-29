import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {parkedCarEntry} from './carEntryFixture';

// QUARRY job three puts model 406 on se_bit_19, then turns it to 295.49°.
test.each(['spawn','raised','return'] as const)('Dumper collision wait on the quarry slope (%s)',async mode=>{
 const {sim,car}=await parkedCarEntry(406,0);
 const body=car.body;
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.driverless=true;car.missionCar=true;
 const angle=295.4882*Math.PI/180;
 const ground=(x:number,z:number)=>9.491+.085*x-.081*z;
 const floor=[[-12,-12],[-12,12],[12,-12],[12,12]].flatMap(([x,z])=>[x,ground(x,z),z]);
 sim.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(floor),new Uint32Array([0,1,2,2,1,3])));
 sim.world.step();
 const y=9.4934-car.collisionBounds.min[2]+(mode==='raised'?3:0);
 body.setTranslation({x:0,y,z:0},true);body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);
 let loaded=false;sim.collisionLoaded=()=>loaded;
 car.waitForCollision(false,false,undefined,mode!=='return');
 const tick=()=>car.beforeStep(sim.world.timestep,{x:0,y:0},false);
 tick();expect(car.waitingForCollision).toBe(true);
 body.setRotation({x:0,y:Math.sin(angle/2),z:0,w:Math.cos(angle/2)},true);
 loaded=true;
 for(let j=0;j<65&&car.waitingForCollision;j++)tick();
 expect(car.waitingForCollision).toBe(false);
 expect(body.translation().x).toBeCloseTo(0,4);expect(body.translation().z).toBeCloseTo(0,4);
 if(mode==='spawn'){
  expect(body.translation().y).toBeCloseTo(9.491+car.car.roadPose.frontHeight,2);
  expect(Math.abs(body.rotation().x)).toBeGreaterThan(.03);
 }else{
  expect(body.translation().y).toBeCloseTo(y,3);
  expect(body.rotation().x).toBeCloseTo(0,3);
 }
});
