import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {parkedCarEntry} from './carEntryFixture';

// Original Android front-left dummy Z + suspension lower limit - half the wheel size.
test.each([
 [400,1.136111],[432,1.099337],[441,.175],[483,1.095596],
 [492,.9],[596,.82],[609,1.21],
 [435,1.654183],[450,1.654183],[539,.65],[591,1.654183],[606,1.093706],
 [607,1.1],[608,1.573013],[610,.400358],[611,.69189],
])('a frozen model %i uses the front suspension endpoint for script floor coordinates',async(id,lift)=>{
 const {car}=await parkedCarEntry(id,2);
 const hull=car.nativeBody.boundsMin.z;
 expect(car.scriptBaseOffset).toBeCloseTo(lift,5);
 expect(car.nativeBody.boundsMin.z).toBe(car.assets.collision.bounds.min[2]);
 expect(car.scriptBaseOffset).toBeGreaterThan(-hull);
});

test.each([
 [406,1.751325],[444,.391744],[556,.391744],[557,.391744],[573,1.215448],
])('monster truck %i keeps the collision hull for script placement',async(id,lift)=>{
 const {car}=await parkedCarEntry(id,2);
 expect(car.scriptBaseOffset).toBeCloseTo(lift,5);
 expect(car.scriptBaseOffset).toBe(-car.nativeBody.boundsMin.z);
});

test.each([[435,1.596851],[539,.36]])('model %i settles to its road height after a script placement',async(id,rest)=>{
 const {car,sim}=await parkedCarEntry(id,2);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(6,.5,6).setTranslation(0,-.5,0));
 sim.world.step();
 car.body.setTranslation({x:0,y:car.scriptBaseOffset,z:0},true);
 expect(car.placeOnRoadProperly()).toBe(true);
 expect(car.body.translation().y).toBeCloseTo(rest,5);
});

test('BURGJB aligns the van with the San Fierro lockup floor under a low roof',async()=>{
 const {car,sim}=await parkedCarEntry(609,2);
 // mission_17_SFS and burgalrystore_SFS both cover the front and rear axle probes.
 const floor=34.3203125,roof=39.6484375;
 for(const y of [floor,roof])sim.world.createCollider(RAPIER.ColliderDesc.cuboid(6,.5,6).setTranslation(0,y-.5,0));
 sim.world.step();
 car.body.setTranslation({x:0,y:34.32+car.scriptBaseOffset,z:0},true);
 expect(car.placeOnRoadProperly()).toBe(true);
 const {frontY,rearY,frontHeight,rearHeight}=car.car.roadPose;
 const rideHeight=(frontHeight*rearY+rearHeight*frontY)/(frontY+rearY);
 expect(car.body.translation().y).toBeCloseTo(floor+rideHeight,4);
});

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
