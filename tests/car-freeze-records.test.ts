import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {parkedCarEntry} from './carEntryFixture';

test.each([2,3])('0519 on skips the recorded collision except in SIMPLE (status %i)',async status=>{
 const {car,sim}=await parkedCarEntry(492,1);
 car.scriptStatus=status;
 const other={car:{body:sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())}};
 car['stepBodyContacts'].add(other.car.body.handle);
 car.entitiesCollided=1;car.frontBlocked=true;
 car['damageIntensity']=140;car['fakeFrames']=6;
 car.collisionAge=.1;car.lastWeaponDamage=31;
 car.skipScriptPhysics();
 expect(car.hasBodyContact(other)).toBe(status===2);
 expect(car.frontBlocked).toBe(status===2);
 expect(car.entitiesCollided).toBe(status===2?1:0);
 expect(car.collisionIntensity).toBe(status===2?140:0);
 expect(car.collisionAge).toBe(.1);
 expect(car.lastWeaponDamage).toBe(31);
 expect(car['fakeFrames']).toBe(6);
});

test('0574 off only resets the rest counter and wakes a sleeping car',async()=>{
 const {car}=await parkedCarEntry(412,1);
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.body.sleep();
 car['fakeFrames']=10;car['fakeForce'].x=.07;car['fakeTorque'].z=.05;
 car.entitiesCollided=1;car['damageIntensity']=90;
 car.resetFakePhysicsCounter();
 expect(car.body.isSleeping()).toBe(false);
 expect(car['fakeFrames']).toBe(0);
 expect(car['fakeForce'].x).toBe(.07);
 expect(car['fakeTorque'].z).toBe(.05);
 expect(car.entitiesCollided).toBe(1);
 expect(car.collisionIntensity).toBe(90);
 car.body.setLinvel({x:0,y:1,z:-7},true);
 car.resetFakePhysicsCounter();
 expect(car.body.linvel()).toMatchObject({x:0,y:1,z:-7});
});
