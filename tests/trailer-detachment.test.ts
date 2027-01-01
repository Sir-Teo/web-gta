import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {parkedCarEntry} from './carEntryFixture';

test('a detached tanker wakes and extends both legs before it can sleep again',async()=>{
 const {sim,car}=await parkedCarEntry(584,2.19);
 sim.placePlayerFeet(15,0,0);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(30,.5,30).setTranslation(0,-.5,0));
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 const legs=car['trailerLegs']!;
 legs.extension=0;
 car['fakeFrames']=10;
 car.body.sleep();
 const step=()=>{
  car.beforeStep(1/60,{x:0,y:0},false);
  sim.world.step();
  car.afterStep();
 };
 step();
 expect(legs.extension).toBeGreaterThan(0);
 expect(car['fakeFrames']).toBe(0);
 expect(car.body.isSleeping()).toBe(false);
 for(let i=1;i<810;i++)step();
 expect(legs.extension).toBe(1);
 expect(car.towHitchPos(true,car)!.z).toBeGreaterThan(1.2);
 for(let i=0;i<300;i++)step();
 expect(car.body.isSleeping()).toBe(true);
});
